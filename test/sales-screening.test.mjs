import test from 'node:test'
import assert from 'node:assert/strict'
import {classify} from '../src/demand.ts'
import {notices} from '../src/procurement.ts'

// Minimal title from CPI, Sell2Wales DEC689976, rechecked 2026-12-26. The
// summary and body disagree on the date. Use the earlier deadline in the body.
const at=s=>Date.parse(s)/1000
const now=at('2026-12-26T00:00:00Z')
const cpi={title:'API and Public and Private Investment Tracking Database',excerpt:'',
  date:at('2026-12-18T00:00:00Z'),deadline:at('2027-01-20T23:59:00Z'),
  url:'https://www.find-tender.service.gov.uk/Notice/119802-2026'}
const screen=patch=>classify({...cpi,...patch},now)

test('CPI investment tracking reaches research screening without inferring a contact channel',()=>{
  const result=screen({})
  assert.equal(result?.topic,'research')
  assert.equal(result.channel,0)
  assert.equal(result.expires,cpi.date+30*86400)
  for(const title of ['Investment-tracking database','Private equity data subscription',
    'Venture capital database','Start-up funding database','Private markets datasets']){
    assert.equal(screen({title})?.topic,'research',title)
  }
  for(const title of ['AI tool comparison','AI software selection','AI tools evaluation']){
    assert.equal(screen({title})?.topic,'market',title)
  }
})

test('Broader topics keep exclusions, age limits, host checks and request requirement',()=>{
  for(const patch of [
    {title:'Contract awarded for '+cpi.title},{title:'Award notice: '+cpi.title},
    {title:'Investment tracking database withdrawn'},{title:'Real estate investment tracking database'},
    {title:'Pension fund investment tracking database'},{title:'Investment advisory services'},
    {title:'Public investment in road infrastructure'},{title:'IT asset tracking database'},
    {title:'Annual employee evaluation software'},{title:'No sales: AI tool comparison'},
    {url:'https://www.find-tender.service.gov.uk.example/Notice/119802-2026'},
    {url:cpi.url+'?forward=test'},{url:cpi.url.replace('https:','http:')},
    {url:'https://www.sell2wales.gov.wales/search/show/search_view.aspx?ID=DEC689976'},
    {date:now+1},{date:now-30*86400},{deadline:now},{deadline:now-1},
    {deadline:undefined,url:'https://news.ycombinator.com/item?id=42'}
  ])assert.equal(screen(patch),null,JSON.stringify(patch))
})

test('Only an active procurement can reach topic screening from OCDS',async t=>{
  const tender={title:cpi.title,status:'active',tenderPeriod:{endDate:new Date(cpi.deadline*1000).toISOString()}}
  const item={id:'119802-2026',date:new Date(cpi.date*1000).toISOString(),tag:['tender'],tender}
  t.mock.method(globalThis,'fetch',async()=>Response.json({releases:[
    item,{...item,tag:['award']},{...item,tender:{...tender,status:'complete'}},
    {...item,tender:{...tender,tenderPeriod:{endDate:new Date(now*1000).toISOString()}}}
  ]}))
  const rows=await notices(now,'tender')
  assert.equal(rows.length,1)
  assert.equal(classify(rows[0],now)?.url,cpi.url)
})
