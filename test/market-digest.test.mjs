import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {marketDigest,publishDigest,compareWatched,compareMarketValue,projectMarket} from '../src/market-digest.ts'
import {blocks,feeds,match,parseFeed} from '../src/cloud-research.ts'
import {cycle} from '../src/cloud-cycle.ts'

const day=86400,first=Date.parse('2026-12-27T01:07:00Z')/1000,second=first+day
const url=new URL('https://local.invalid/venturescope/api/market-digest')
const checkedDate=stamp=>new Date(1000*stamp).toISOString().slice(0,10)
const sql=name=>readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8')
function fixture(t,migrated=true){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(`CREATE TABLE directory_meta(id INTEGER,version TEXT);
    INSERT INTO directory_meta VALUES(1,'r');
    CREATE TABLE directory_profiles(version TEXT,id TEXT,name TEXT,website TEXT,ai INTEGER,kinds INTEGER,links TEXT)`)
  db.exec(sql('0021_enrichment'))
  if(migrated)db.exec(sql('0024_market_digest'))
  const api={prepare(query){
    const stmt=db.prepare(query)
    const bind=(...args)=>({first:async()=>stmt.get(...args),run:async()=>stmt.run(...args),all:async()=>({results:stmt.all(...args)})})
    return {bind,...bind()}
  },batch:async list=>Promise.all(list.map(s=>s.run()))}
  let n=0
  const write=async (cards,now,feed='yc',options={})=>{
    const token='synthetic-token-'+(++n)
    const payloads=blocks(cards)
    const store=db.prepare('INSERT INTO enrich_blocks(revision,feed,token,bucket,payload) VALUES(?,?,?,?,?)')
    payloads.forEach((v,i)=>{if(i!==options.skip)store.run('r',feed,token,i,v)})
    db.prepare(`INSERT INTO enrich_state(revision,feed,active,checked) VALUES('r',?,?,?)
       ON CONFLICT(revision,feed) DO UPDATE SET previous=active,active=excluded.active,checked=excluded.checked,issue=NULL`).run(feed,token,now)
    db.prepare("INSERT INTO enrich_history VALUES('r',?,?,?,'{}')").run(feed,checkedDate(now),now)
    if(!options.skipPublish)await publishDigest(api,'r',feed,token,now,cards)
    return token
  }
  const read=async(now=second)=>(await marketDigest(api,url,now)).json()
  return {db,api,write,read}
}
const stat=status=>['现状','YC 状态',status,'目录记录']
const card=(n=1,...fields)=>({name:'Test '+n,id:'test-'+n,key:String(n),url:'https://www.ycombinator.com/companies/test-'+n,
  ai:true,pending:false,site:'',flags:1,fields,peers:[]})
const source=(body,k='yc')=>body.sources.find(s=>s.feed===k)
test('scheduled catch-up uses both committed snapshots once and retains their UTC dates',async t=>{
  const {db,api,write,read}=fixture(t)
  const skip={skipPublish:true}
  await write([card(1,stat('运营中'))],first,'yc',skip)
  await write([card(1,stat('已收购'))],second,'yc',skip)
  await projectMarket(api,second+600)
  await projectMarket(api,second+900)
  const data=await read(second+900)
  assert.equal(source(data).previousChecked,first)
  assert.equal(source(data).checked,second)
  assert.equal(data.changes[0].after,'已收购')
  assert.equal(db.prepare('SELECT count(*) n FROM market_digest').get().n,1)
})
test('scheduled catch-up never promotes an incomplete snapshot',async t=>{
  const {db,api,write}=fixture(t)
  await write([card(1,stat('运营中'))],first,'yc',{skipPublish:true})
  await write([card(1,stat('已收购'))],second,'yc',{skipPublish:true,skip:60})
  await projectMarket(api,second+300)
  assert.equal(db.prepare('SELECT count(*) n FROM market_digest').get().n,0)
})

test('read is public and parameter-free, missing migration is explicit and never invents zero results',async t=>{
  const {api}=fixture(t,false)
  const r=await marketDigest(api,url,first)
  assert.equal(r.status,503)
  assert.equal((await r.json()).status,'unavailable')
  assert.equal((await marketDigest(api,new URL(url.href+'?id=example'),first)).status,400)
})
test('first snapshot, zero observed shifts and lost coverage remain distinct',async t=>{
  const {write,read}=fixture(t)
  const c=card(1,stat('运营中'))
  assert.equal((await read()).asOf,null)
  await write([c],first)
  const initial=await read(first)
  assert.equal(initial.status,'pending')
  assert.equal(source(initial).status,'baseline')
  assert.equal(source(initial).total,null)
  await write([c],second)
  const same=await read()
  assert.equal(source(same).status,'current')
  assert.equal(source(same).total,0)
  assert.equal(source(same).compared,1)
  await write([card(2,stat('上市'))],second+day)
  const gap=await read(second+day)
  assert.equal(source(gap).status,'baseline')
  assert.equal(source(gap).total,null)
  assert.deepEqual(gap.changes,[])
})
test('compare real parser output, preserve public attribution, exclude estimates and non-comparable claims',async t=>{
  const {write,read}=fixture(t)
  const x={id:43,slug:'fixture',name:'Fixture',website:'https://fixture.example',url:'https://www.ycombinator.com/companies/fixture',
    status:'Active',team_size:7,tags:['AI','Devtools'],long_description:'We hit $1M ARR. We are valued at $15M.'}
  const parse=(edits,ts)=>match('yc',parseFeed('yc',JSON.stringify([{...x,...edits}]),checkedDate(ts)),[
    {id:'fixture',name:x.name,key:'43',site:x.website,src:x.url,flags:1,ai:1}
  ]).cards
  await write(parse({},first),first)
  await write(parse({status:'Acquired',team_size:11,tags:['Devtools','AI'],long_description:'We hit $2M ARR. Our customers reached $30M.'},second),second)
  const digest=await read()
  assert.equal(digest.asOf,second)
  assert.equal(source(digest).total,3)
  assert.deepEqual(digest.changes.map(x=>[x.category,x.before,x.after]),[
    ['现状','运营中','已收购'],['团队','7 人','11 人'],['收入','$1M ARR','$2M ARR']])
  for(const change of digest.changes){
    assert.equal(change.checked,second)
    assert.equal(change.previousChecked,first)
    assert.equal(change.source,x.url)
    assert.equal(change.previousSource,x.url)
  }
  assert.equal(digest.changes[2].provenance,'公司自报线索')
  assert.doesNotMatch(JSON.stringify(digest),/synthetic-token|15M|30M/)
  assert.deepEqual((await read(first)).changes,[])
})
test('changed units, removed claims, founders, disallowed URLs and identity ambiguity yield no public delta',async t=>{
  const {write,read}=fixture(t)
  const income=s=>['收入','披露指标（待核）',s,'公司自报线索']
  const staff=s=>['团队','公开创始人',s,'目录记录']
  const edits=[{pending:true},{key:'changed'},{url:'https://wrong.example/link'},{url:'https://www.ycombinator.com/companies/test?secret=1'},
    {fields:[stat('无效@example.org')]},{fields:[stat('上市'),stat('已收购')]},{fields:[stat('未知')]},{fields:[stat('新状态').slice(0,3).concat('文本线索')]},
    {fields:[staff('Other')]},{fields:[income('$2M MRR')]},{ai:false}]
  await write(edits.map((_,n)=>card(n,stat('运营中'),income('$1M ARR'),staff('Test'))),first)
  await write(edits.map((e,n)=>({...card(n,stat('上市')),...e})),second)
  assert.deepEqual((await read()).changes,[])
})
test('successful daily snapshots keep freshness and prior history separate, retain only bounded field rows',async t=>{
  const {db,write,read,api}=fixture(t)
  const all=x=>Array.from({length:23},(_,i)=>card(i,stat(x)))
  await write(all('运营中'),first)
  const token=await write(all('上市'),second)
  const digest=await read()
  assert.deepEqual([source(digest).total,source(digest).shown,source(digest).truncated],[23,20,true])
  await publishDigest(api,'r','yc',token,second,all('已收购'))
  assert.deepEqual(await read(),digest)
  db.exec("UPDATE enrich_state SET issue='format'")
  const failed=await read(second+1)
  assert.equal(source(failed).status,'failed')
  assert.equal(failed.asOf,second)
  assert.deepEqual(failed.changes,digest.changes)
  db.exec("UPDATE enrich_state SET issue=NULL")
  assert.equal(source(await read(second+90000)).status,'stale')
  await write(all('运营中'),second+31*day)
  assert.equal(db.prepare('SELECT count(*) AS n FROM market_digest').get().n,1)
  db.exec("UPDATE directory_meta SET version='other'")
  assert.deepEqual((await read(second+31*day)).changes,[])
})
test('failed writes, token races and incomplete buckets cannot publish a partial day',async t=>{
  const {write,read,api}=fixture(t)
  const one=await write([card(1,stat('运营中'))],first)
  const two=await write([card(1,stat('已收购'))],second,'yc',{skip:23,skipPublish:true})
  await publishDigest(api,'r','yc',one,second,[card(1,stat('上市'))])
  await publishDigest(api,'r','yc',two,second,[card(1,stat('已收购'))])
  const output=await read()
  assert.equal(source(output).status,'pending')
  assert.deepEqual(output.changes,[])
})
test('full existing cycle publishes the new a16z comparison only after its own CAS, without another fetch',async t=>{
  const {db,api,read}=fixture(t)
  const insert=db.prepare("INSERT INTO directory_profiles VALUES('r',?,?,NULL,1,4,?)")
  const records=Array.from({length:700},(_,i)=>{
    const name='Demo '+i
    insert.run('org-'+i,name,JSON.stringify([{kind:'portfolio',externalId:'pf:'+i,source:feeds.portfolio}]))
    return {name,key:'pf:'+i,site:'',url:feeds.portfolio,ai:true,flags:4,fields:[['现状','投资组合分类','Seed','目录记录']]}
  })
  for(const feed of Object.keys(feeds))if(feed!=='portfolio')
    db.prepare("INSERT INTO enrich_state(revision,feed,due) VALUES('r',?,?)").run(feed,second+day)
  let calls=0
  const collect=async feed=>{assert.equal(feed,'portfolio');calls++;return records}
  await cycle(api,first,collect)
  records[0].fields[0][2]='Growth'
  await cycle(api,second,collect)
  await cycle(api,second+1,collect)
  assert.equal(calls,2)
  const data=await read()
  assert.equal(source(data,'portfolio').compared,700)
  assert.equal(data.changes.length,1)
  assert.deepEqual([data.changes[0].before,data.changes[0].after],['Seed','Growth'])
})

test('exact watch for an omitted company differentiates no data from no change',()=>{
  const prev=card(23,stat('运营中'))
  const same=compareWatched('yc',prev,prev)
  assert.deepEqual(same,{total:0,compared:1,changes:'[]'})
  const unavailable=compareWatched('yc',prev,card(24,stat('上市')))
  assert.deepEqual(unavailable,{total:null,compared:null,changes:'[]'})
  const exact=compareWatched('yc',prev,card(23,stat('已收购')))
  assert.deepEqual(JSON.parse(exact.changes).map(c=>[c.id,c.before,c.after]),[['test-23','运营中','已收购']])
})
test('YC equivalent monetary units yield no alerts, while an actual increase keeps both original spellings',async t=>{
  const {write,read}=fixture(t)
  const issuer={id:7,slug:'demo',name:'Demo',one_liner:'AI software',url:'https://www.ycombinator.com/companies/demo'}
  const project=s=>match('yc',parseFeed('yc',JSON.stringify([{...issuer,long_description:s}]),checkedDate(first)),[
    {id:'demo',name:'Demo',key:'7',site:null,src:issuer.url,flags:1,ai:1}
  ]).cards
  const a=project('We raised $1M. We are valued at $10M. We hit $200K ARR.')
  const b=project('We raised $1 million. We are valued at $10.0M. We hit $0.2M annual recurring revenue.')
  const c=project('We raised $1M. We are valued at $10M. We hit $220K ARR.')
  assert.deepEqual(compareWatched('yc',a[0],b[0]),{compared:1,total:0,changes:'[]'})
  await write(a,first)
  await write(b,second)
  assert.equal(source(await read()).total,0)
  await write(c,second+day)
  assert.deepEqual((await read(second+day)).changes.map(c=>[c.before,c.after]),
    [['$0.2M annual recurring revenue','$220K ARR']])
})
test('monetary comparisons preserve period, recurring definition, currency and range bounds',()=>{
  const income=(a,b)=>compareMarketValue('披露指标（待核）',a,b)
  assert.equal(income('$1M MRR','$1,000,000 monthly recurring revenue'),'same')
  assert.equal(income('$1.001B ARR','$1001M ARR'),'same')
  assert.equal(income('$0.001K ARR','$1.01 ARR'),'different')
  assert.equal(income('$1M ARR','$1M annual revenue'),'unknown')
  assert.equal(income('$1M ARR','$2M MRR'),'unknown')
  assert.equal(income('$1M ARR','€1M ARR'),'unknown')
  assert.equal(income('$1M ARR','$2M ARR target'),'unknown')
  assert.equal(compareMarketValue('第三方融资区间（非估值）','$1000K-$1B','$1M-$1000M'),'same')
  assert.equal(compareMarketValue('第三方融资区间（非估值）','$1000K-$1B','$1M+'),'different')
  assert.equal(compareMarketValue('报道金额 · 2026-12-30','USD 1,000,000','$1M'),'same')
  assert.equal(compareMarketValue('报道金额 · 2026-12-30','undisclosed','$1M'),'unknown')
})
test('legacy Speedrun amounts cannot qualify as changed or unchanged in exact watches or committed blocks',async t=>{
  const {api,write,read}=fixture(t)
  const legacy=s=>({...card(7,['收入','项目页披露（待核）',s,'公司自报线索']),
    url:'https://speedrun.a16z.com/companies/demo'})
  const a=legacy('$1M ARR'),b=legacy('$3M ARR')
  for(const current of [a,b])assert.deepEqual(compareWatched('speedrun',a,current),{compared:null,total:null,changes:'[]'})
  await write([a],first,'speedrun',{skipPublish:true})
  await write([b],second,'speedrun',{skipPublish:true})
  await projectMarket(api,second)
  const data=await read()
  assert.equal(source(data,'speedrun').status,'baseline')
  assert.deepEqual(data.changes,[])
  const upgraded=amount=>({...a,fields:[['收入','披露指标（待核）',amount,'公司自报线索']]})
  assert.equal(compareWatched('speedrun',a,upgraded('$3M ARR')).compared,null)
  assert.equal(compareWatched('speedrun',upgraded('$1M ARR'),upgraded('$3M ARR')).total,1)
})
test('read-time filtering handles already materialised alerts without editing D1 or dropping real changes',async t=>{
  const {db,write,read}=fixture(t)
  const company=s=>({...card(8,['团队','目录团队规模',s,'目录记录']),url:'https://speedrun.a16z.com/companies/demo'})
  await write([company('3 人')],first,'speedrun')
  await write([company('4 人')],second,'speedrun')
  const row=db.prepare('SELECT changes FROM market_digest WHERE checked=?').get(second)
  const good=JSON.parse(row.changes)[0]
  const bad={...good,category:'收入',field:'项目页披露（待核）',before:'$1M ARR',after:'$3M ARR',provenance:'公司自报线索'}
  const cache=(entries,n=entries.length)=>db.prepare('UPDATE market_digest SET total=?,changes=? WHERE checked=?')
    .run(n,JSON.stringify(entries),second)
  cache([bad,good])
  const data=await read()
  assert.deepEqual(data.changes.map(c=>c.field),['目录团队规模'])
  assert.equal(source(data,'speedrun').shown,1)
  assert.equal(source(data,'speedrun').total,null)
  assert.equal(db.prepare('SELECT total FROM market_digest WHERE checked=?').get(second).total,2)
  cache([bad])
  const pending=await read()
  assert.equal(source(pending,'speedrun').compared,null)
  assert.equal(source(pending,'speedrun').status,'pending')
  assert.deepEqual(pending.changes,[])
  cache([{...bad,field:'披露指标（待核）',after:'$1000K ARR'},good])
  assert.equal(source(await read(),'speedrun').total,1)
  cache(Array(20).fill(bad),23)
  assert.equal(source(await read(),'speedrun').truncated,true)
  assert.equal(source(await read(),'speedrun').total,null)
})
