import test from 'node:test'
import assert from 'node:assert/strict'
import {notices,procurementSources} from '../src/procurement.ts'

const now=Date.parse('2026-12-26T00:00:00Z')/1000
const iso=offset=>new Date((now+offset)*1000).toISOString()
const endpoint={
  finder:'https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search',
  tender:'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages'
}
const query={finder:'stages=tender&limit=50',tender:'stages=tender&limit=80'}
const boundary={finder:'publishedTo=2026-12-26T00:00:02Z',tender:'updatedTo=2026-12-26T00:00:02'}
const next=kind=>endpoint[kind]+'?'+query[kind]+'&'+boundary[kind]+'&cursor=Y3Vyc29yMQ=='
function release(n,kind='tender'){
  const uuid='12345678-0000-0000-0000-'+String(n).padStart(12,'0')
  return {id:kind==='finder'?uuid+'-21':String(100000+n)+'-2026',
    ocid:kind==='finder'?'ocds-b5fd17-'+uuid:'ocds-h6vhtk-'+String(n).padStart(6,'0'),
    date:iso(-3600),tag:['tender'],tender:{status:'active',title:'Market mapping',
      description:'Contact someone@example.org',tenderPeriod:{endDate:iso(3600)}}}
}
function feed(t,pages){
  const requests=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.redirect,'error')
    assert(options.signal instanceof AbortSignal)
    const data=pages[requests.length]
    requests.push(url)
    if(data instanceof Response)return data
    assert(data,'Unexpected extra request')
    return Response.json(data)
  })
  return requests
}

for(const [kind,source] of [['finder','contracts_finder'],['tender','find_a_tender']]){
  test(source+' uses its own snapshot boundary, follows one opaque cursor and keeps the latest revision',async t=>{
    const original=release(1,kind),additional=release(2,kind)
    const revision={...release(3,kind),ocid:original.ocid,date:iso(-60),tag:[kind==='finder'?'tenderAmendment':'tenderUpdate']}
    const requests=feed(t,[{releases:[original,original],links:{next:next(kind)}},
      {releases:[revision,additional,original],links:{next:next(kind)}}])
    const rows=await procurementSources[source](now)
    assert.equal(requests.length,2)
    assert.equal(requests[0].href,endpoint[kind]+'?'+query[kind])
    const expected=new URL(next(kind))
    assert.equal(requests[1].origin+requests[1].pathname,endpoint[kind])
    assert.deepEqual([...requests[1].searchParams],[...expected.searchParams])
    assert.equal(rows.length,2)
    assert.deepEqual(rows.map(x=>x.procurementId),[original.ocid,additional.ocid])
    assert.equal(rows[0].date,now-60)
    assert.equal(rows[0].url,new URL('/Notice/'+(kind==='finder'?revision.id.slice(0,36):revision.id),endpoint[kind]).href)
    assert.doesNotMatch(JSON.stringify(rows),/example.org/)
  })
}

test('unsafe continuations never dispatch a second request or report a complete scan',async t=>{
  const link=next('tender')
  const pages=[
    link.replace('https:','http:'),link.replace('https://','https://user@'),link.replace('.uk/','.uk.invalid/'),
    link.replace('.uk/','.uk:444/'),link.replace('ocdsReleasePackages','other'),link+'#fragment',
    link+'&forward=elsewhere',link+'&cursor=aaa',link+'&limit=80',link.replace('80','200'),
    link.replace('stages=tender','stages=award'),link.replace('updatedTo','publishedTo'),
    link.replace('12-26','02-31'),link.replace('Y3Vyc29yMQ==',''),link.replace('Y3Vyc29yMQ==','x'.repeat(301)),
    link.replace('Y3Vyc29yMQ==','%0d%0a'),link.split('&cursor')[0],{}
  ].map(next=>({releases:[],links:{next}}))
  const requests=feed(t,pages)
  for(let i=0;i<pages.length;i++){
    await assert.rejects(notices(now,'tender'),/pagination/)
    assert.equal(requests.length,i+1)
  }
  assert(requests.every(url=>url.href===endpoint.tender+'?'+query.tender))
})

test('a failed, oversized or malformed page fails the entire provider scan',async t=>{
  const first={releases:[release(1)],links:{next:next('tender')}}
  const calls=feed(t,[first,new Response(null,{status:503}),first,new Response(' '.repeat(2250001)),
    {releases:[...Array(81).fill(release(2))]},{releases:{}}])
  for(const error of [/unavailable/,/Excess data/,/response/,/response/])await assert.rejects(notices(now,'tender'),error)
  assert.equal(calls.length,6)
})

test('closures suppress older versions across pages, including same-time conflicts, without leaking text',async t=>{
  const edits=[
    {tag:['tenderCancellation'],tender:undefined},{tag:['award'],tender:undefined},
    {tag:['tender','awardUpdate']},{tender:{status:'withdrawn'}},{tender:{status:'unsuccessful'}},
    {tender:{status:'complete'}},{tender:{status:'active',tenderPeriod:{endDate:iso(0)}}}
  ]
  const originals=edits.map((_,i)=>release(i))
  const closed=edits.map((patch,i)=>({...release(i+100),ocid:originals[i].ocid,date:iso(i?-20:-3600),...patch}))
  const active=release(23),olderClose={...active,tag:['tenderCancellation'],date:iso(-7200)}
  feed(t,[{releases:[...closed.slice(0,3),...originals.slice(3),active],links:{next:next('tender')}},
    {releases:[...closed.slice(3),...originals.slice(0,3),olderClose]}])
  const rows=await notices(now,'tender')
  assert.equal(rows.length,edits.length+1)
  assert.deepEqual(rows.filter(x=>!x.closed).map(x=>x.procurementId),[active.ocid])
  assert(rows.filter(x=>x.closed).every(x=>!x.title&&!x.excerpt&&x.procurementId))
})

test('only trustworthy process IDs, dates, open stages and canonical IDs produce active signals',async t=>{
  const cases=[
    {date:iso(1)},{date:iso(-30*86400)},{date:'2026-12-23T02:00:00'},{date:0},
    {ocid:'ocds-h6vhtk-000001-integration'},{ocid:release(1,'finder').ocid},{ocid:'ocds-h6vhtk-000001?a'},{ocid:[]},
    {id:'123456-2026@example.org'},{tag:['planning']},{tender:{status:'active',title:'Test'}},
    ...['2027-02-29','2027-01-02T24:00:00Z','2027-01-02T09:00:00','2027-01-02T09:00:00+24:00']
      .map(endDate=>({tender:{...release(1).tender,tenderPeriod:{endDate}}}))
  ]
  const dated=(n,endDate)=>({...release(n),tender:{...release(n).tender,tenderPeriod:{endDate}}})
  const calls=feed(t,[{releases:[...cases.map((p,i)=>({...release(i),...p})),null,
    dated(20,'2026-12-26'),dated(21,'2026-12-27'),dated(22,'2026-12-26T01:00:10+01:00')]}])
  const rows=await notices(now,'tender')
  assert.equal(calls.length,1)
  assert.deepEqual(rows.filter(x=>!x.closed).map(x=>x.deadline),[now+86400,now+10])
  assert.deepEqual(rows.filter(x=>x.closed).map(x=>x.procurementId),[release(20).ocid])
})

test('a missing process ID cannot duplicate a known URL or revive an incomplete correction',async t=>{
  const a=release(1),b=release(2),c=release(3)
  const correction={...release(4),ocid:a.ocid,tag:['tenderUpdate'],date:iso(-100),tender:{...a.tender,tenderPeriod:{}}}
  const shorter={...release(5),ocid:b.ocid,tender:{...b.tender,tenderPeriod:{endDate:iso(120)}}}
  const rows=[a,{...a,ocid:undefined},correction,b,shorter,{...c,ocid:undefined},c]
  feed(t,[{releases:rows},{releases:rows.toReversed()}])
  for(let i=0;i<2;i++){
    const active=await notices(now,'tender')
    assert.equal(active.length,2)
    assert.equal(active.find(r=>r.procurementId===b.ocid)?.deadline,now+120)
    assert(active.some(r=>r.procurementId===c.ocid))
  }
})
