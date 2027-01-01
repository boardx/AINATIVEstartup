import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed,match,primaryProfile,claims,blocks,bucket} from '../src/cloud-research.ts'
const today='2026-12-27'
const url='https://www.ycombinator.com/companies/example'
const yc={id:55,slug:'example',name:'Example',website:'https://example.com',url,status:'Active',team_size:5,batch:'Winter 2026',one_liner:'customer support for developers',long_description:'We have reached our targets.'}
const ref={id:'fixture',name:'Example',site:yc.website,src:url,key:'55',flags:1,ai:1}
const parse=x=>parseFeed('yc',JSON.stringify([x]),today)
test('require exact YC identity and reject conflicting or ambiguous claims',()=>{
 assert.equal(parse({...yc,url:'https://invalid.test'}).length,0)
 assert.equal(match('yc',parse({...yc,website:'https://different.test'}),[ref]).cards.length,0)
 assert.equal(match('yc',parse(yc),[ref,{...ref,id:'different'}]).stats.conflicts,1)
 assert.equal(match('yc',parse(yc),[]).cards[0].pending,true)
 const {cards}=match('yc',parse(yc),[ref])
 assert.equal(JSON.parse(blocks(cards)[bucket(ref.id)])[ref.id].fields.length,cards[0].fields.length)
})
test('do not treat targets, client revenue or amounts raised as revenue',()=>{
 const [c]=parse(yc)
 claims(c,'Our customers reached $80M ARR. We hope to reach $1M in ARR. We raised $10M from Example.')
 assert(c.fields.some(([k])=>k==='融资'))
 assert(!c.fields.some(([k])=>k==='收入'||k==='估值'))
 claims(c,'We hit $2M ARR. We are valued at $5M.')
 assert(c.fields.some(([k,,v])=>k==='收入'&&v==='$2M ARR'))
 assert(c.fields.some(([k])=>k==='估值'))
})
test('Speedrun requires a complete issuer revenue claim, never a buyer threshold or a goal',()=>{
 const report=oneLiner=>{
  const companies=[{name:'Demo',slug:'demo',cohort:'SR001',oneLiner,teamSize:3}]
  const page='<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{list:{companies}}}})+'</script>'
  return parseFeed('speedrun',page,today)[0].fields.filter(f=>f[0]==='收入')
 }
 for(const text of ['AI automation for teams at $3M ARR','Helping founders reach $1M ARR',
  'We reached $3M ARR for our partners.','We hit $2M ARR target','We have $20K MRR in pipeline',
  'We have $1M ARR?','They hit $2M ARR.','Our users hit $1M ARR.','Build for $1M ARR']){
  assert.deepEqual(report(text),[],text)
 }
 assert.deepEqual(report('Workflow AI. We reached $1 million in annual recurring revenue.'),
  [['收入','披露指标（待核）','$1 million annual recurring revenue','公司自报线索']])
 assert.equal(report('Our company has crossed $100K MRR!')[0][2],'$100K MRR')
})
test('reject mismatched profile URLs and suppress founder bios and contact details',()=>{
 const page=props=>'data-page="'+JSON.stringify({props}).replaceAll('"','&quot;')+'"'
 const company={...yc,founders:[{is_active:true,full_name:'A Founder',founder_bio:'private@example.com',user_id:555}]}
 const card=primaryProfile(page({company}),{...ref,url},today)
 assert.match(JSON.stringify(card),/A Founder/)
 assert.doesNotMatch(JSON.stringify(card),/private|user_id|@/)
 assert.throws(()=>primaryProfile(page({company:{...company,id:33}}),{...ref,url},today))
 assert.throws(()=>primaryProfile(page({company,disabledPublicVisibility:true}),{...ref,url},today))
})
test('funding requires real date, credible URL scheme, domain and explicit amount',()=>{
 const x={company:'Fixture',domain:'example.com',amount_text:'$42M',date:'2026-11-01',sources:[{url:'https://example.com/announcement'}]}
 const run=cfg=>parseFeed('funding',JSON.stringify({...x,...cfg}),today)
 assert.equal(run({}).length,1)
 for(const patch of [{date:'2026-02-31'},{date:'2027-01-01'},{amount_text:'n/a'},{sources:[{url:'javascript:alert(1)'}]}])assert.equal(run(patch).length,0)
})
test('reject an explicit sample even if it matches the minimum count',()=>{
 assert.throws(()=>parseFeed('proof',JSON.stringify({license:'https://creativecommons.org/licenses/by/4.0/',sample_only:true,count:25,companies:[]}),today),/sample_only/)
})
test('market data matches only attributed rows and never infers valuation',()=>{
 const header='company_name,category,country_code,year_founded,funding_range,profile_url'
 const input=header+'\n"Example, Inc",AI Agents,US,2024,$1M-$10M,https://www.ai-market-watch.com/company/example\nFake,AI,US,2025,$1M,https://invalid.example/company/fake'
 const rows=parseFeed('market',input,today)
 assert.equal(rows.length,1)
 assert.equal(rows[0].name,'Example, Inc')
 assert(rows[0].fields.some(f=>f[0]==='融资'))
 assert(!rows[0].fields.some(f=>f[0]==='估值'))
})

test('10x enriched extractor captures named-issuer rounds, inline valuations, grown ARR, named customers and news valuations without false positives',()=>{
 const [c]=parse({...yc,name:'SingleStore',former_names:['MemSQL'],long_description:
  'We have raised over $250 million for charity. Previous experience as co-founder of OtherCo valued at $1B. MemSQL has raised over $100M from top investors at a $940M valuation. We’ve grown to $50M ARR with a lean team. Its customers include Uber, Akamai, and Samsung.'})
 assert.equal(c.fields.find(f=>f[0]==='融资')?.[2],'$100M')
 assert.equal(c.fields.find(f=>f[0]==='估值')?.[2],'$940M')
 assert.equal(c.fields.find(f=>f[0]==='收入')?.[2],'$50M ARR')
 assert.equal(c.fields.find(f=>f[0]==='客户'&&f[1]==='公司自述客户（待核）')?.[2],'Uber、Akamai、Samsung')
 const page=props=>'data-page="'+JSON.stringify({props}).replaceAll('"','&quot;')+'"'
 const exa={...yc,id:24893,slug:'exa',name:'Exa',url:'https://www.ycombinator.com/companies/exa'}
 const card=primaryProfile(page({company:exa,newsItems:[
  {title:'Scoop: AI search platform Exa in talks to raise Series D at $4B valuation',date:'Nov 24, 2026'},
  {title:'Andreessen-Backed AI Search Startup Exa Valued at $2.2 Billion - Bloomberg',date:'May 20, 2026'},
  {title:'Exa raises $17M from Lightspeed, Nvidia, Y Combinator',date:'Jul 16, 2024'}
 ]}),{id:'yc-24893',name:'Exa',site:exa.website,url:exa.url,key:'24893'},today)
 assert.equal(card.fields.find(f=>f[0]==='估值')?.[2],'$2.2 Billion')
 assert.equal(card.fields.find(f=>f[0]==='融资')?.[2],'$17M')
})
