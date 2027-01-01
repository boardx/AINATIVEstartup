import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read, readdirSync as ls} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {merge} from '../../scripts/merge.mjs'
import {domain,catalog} from '../../src/store.ts'
import {briefDesk} from '../../public/briefs.js'
import {example} from '../../public/gtm/engine.js'
import {decisionPreview,offer,safeDraft,previewMeta,restorePreview} from '../../public/gtm/offer.js'
import {cohortCSV} from '../../public/trial.js'
import {trialDecision} from '../../src/trial-decision.ts'
import {audienceQuoteAllowed,briefRoute} from '../../src/briefs.ts'
const day='2026-12-30'
// Use the same public source and cohort evidence fields as the seeded catalog.
// Synthetic customer inputs below never leave the in-memory request handler.
const {records,memberships}=merge()
const methods=['Decisions Lab','Conveo','Feedback Intelligence']
const names=[...methods,'Sourcera AI','MemStore','SpaceFlow']
const companies=records.filter(x=>names.includes(x.name)).map(x=>({
 ...x,cohorts:memberships.filter(row=>row.domain===domain(x.website))
}))
const topics=[
 {product:'磐石提案',audience:'小型设计公司',pain:'设计师提交首份提案后无法获得客户认可'},
 {product:'粒度清单',audience:'餐饮连锁店长',pain:'新店长不会独立完成首次盘点'},
 {product:'星桥排期',audience:'内容工作室',pain:'每次拟订下周排期仍需手工整理资料'}
]
const run=(s,c=companies)=>decisionPreview(s,c,day)
const fixtures=[
  ['value',{},'Sourcera AI',/63 家/,/样例/,/审批/],
  ['setup',{activated:15},'Feedback Intelligence',/85 家/,/示例/,/任务/],
  ['full',{trials:20,activated:20,paid:20,delivered:20},'MemStore',/续费/,/复用/,/到期/],
  ['tie',{trials:21,activated:14,paid:7,delivered:7},'Feedback Intelligence',/7 家/,/等量/,/环节|障碍|两组/]
]
function localDB(t,limit=names.length){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 for(const f of ls('migrations').filter(n=>n.endsWith('.sql')).sort())db.exec(read('migrations/'+f,'utf8'))
 for(const name of names.slice(0,limit)){
  const row=companies.find(x=>x.name===name)
  const host=domain(row.website)
  db.prepare("INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked) VALUES(?,?,?,?,?,?,?,'curated',?)")
    .run(row.slug,name,row.website,host,row.summary,row.sector,row.source,row.checked||'2026-12-24')
  for(const m of row.cohorts)db.prepare('INSERT INTO memberships(domain,program,region,year,batch,source,proof,aiBasis,checked) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(host,m.program,m.region,m.year,m.batch,m.source,m.proof,m.aiBasis,m.checked||'2026-12-24')
 }
 const DB={prepare(q,...a){
    const s=db.prepare(q)
    return {bind:(...v)=>DB.prepare(q,...v),first:async()=>s.get(...a)??null,all:async()=>({results:s.all(...a)}),run:async()=>({meta:s.run(...a),success:true})}
 }}
 return DB
}
async function mockQuote(t,question,volume){
 // Read back the actual signed-out form, not a copy of its expected markup.
 const desk=briefDesk({member:{key:()=>null},icon:()=>'',esc:String})
 desk.fromAdvisor(question,volume)
 const form=desk.page()
 assert.equal(form.match(/<textarea name="question"[^>]*>([^<]*)<\/textarea>/)?.[1],question)
 assert.equal(form.match(/name="volume"[^>]*value="(\d+)"/)?.[1],String(volume))
 assert.match(form,/<option value="exploring" selected>/)
 assert.doesNotMatch(form,/id="brief-order"|name="consent"/)
 const DB=localDB(t)
 const path='/api/briefs/preview',origin='https://local.invalid',pending=[]
 const r=await briefRoute(new Request(origin+path,{method:'POST',headers:{Origin:origin}}),{DB},{waitUntil:x=>pending.push(x)},path,{question,volume,source:'direct',role:'founder',buyer:'exploring',days:90})
 await Promise.all(pending)
 const body=await r.json()
 assert.equal(r.status,200,JSON.stringify(body).slice(0,170))
 assert.equal(body.examples.length,3)
 assert.equal(new Set(body.examples.map(x=>x.source)).size,3)
 assert.equal(body.qualified,false)
 assert.deepEqual(body.examples.map(x=>x.name).sort(),methods.slice().sort())
 for(const table of ['agent_briefs','billing_orders'])assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM '+table).first()).n,0)
 return body
}
for(const [stage,patch,name,number,action,measure] of fixtures){
 test('local preview reaches existing worksheet and in-memory preview '+stage,async t=>{
   const x=run({...example,...patch})
   assert.equal(x.source?.name,name)
   assert.match(x.fact,number)
   assert.match(x.action,action)
   assert(x.missing&&x.hypothesis&&x.measure&&x.artifact)
   assert.equal(x.stage,stage)
   assert(audienceQuoteAllowed(x.question))
   const sheet=trialDecision(x.question,false)
   assert.equal(sheet.stage,stage);assert.match(sheet.decision+sheet.metric,measure)
   const q=await mockQuote(t,x.question,1)
   assert.equal(q.focus,sheet.decision)
   assert.deepEqual([q.usd,q.plan,q.quota],[199,'team',24])
 })
}
test('same business, different trial results produce distinct evidence and experiments',()=>{
 const all=fixtures.slice(0,3).map(([,p])=>({...example,...p}))
 const next=all.map(v=>run(v))
 for(const f of ['heading','question','fact','hypothesis','action','missing','measure','artifact'])assert.equal(new Set(next.map(x=>x[f])).size,3,f)
 assert.equal(new Set(next.map(x=>x.source.url)).size,3)
 assert.equal(new Set(next.map(x=>x.source.lesson)).size,3)
})
test('delivery gap blocks proposal even when goal was growth',()=>{
 const x=run({...example,delivered:6})
 assert.equal(x.blocked,true);assert.equal(x.question,'');assert.match(x.fact,/差 1 家/)
 assert.equal(x.source.name,'SpaceFlow');assert(!previewMeta(x,1))
})
test('blank, inconsistent, oversized or sensitive inputs never create a decision draft',()=>{
 for(const s of [null,{},...([{product:' '},{pain:null},{product:'x'.repeat(151)},{paid:88},{trials:-1},{paid:'7'},{delivered:11},{audience:'someone@example.org'}]).map(x=>({...example,...x}))]){
  const x=run(s);assert(x.blocked);assert.equal(x.question,'')
 }
})
test('missing period or goal assumption cannot invent a measured stage',()=>{
 const x=run({...example,trials:null,activated:null,paid:null,delivered:null})
 assert.equal(x.stage,null);assert.equal(x.basis,null);assert.match(x.fact,/缺/)
 const y=run({...example,goal:'retain'})
 assert.equal(y.stage,null);assert(!y.question.includes('全部付费'))
 assert.equal(run({...example,target:120}).lane,'reach')
})
test('wrong or unverified sources are never rendered as references',()=>{
 const ref=companies.find(x=>x.name==='Sourcera AI')
 const flat={name:ref.name,source:ref.cohorts[0].proof,summary:ref.summary,checked:ref.checked}
 const canonical=run(example,[ref]).source
 assert.deepEqual(run(example,[flat]).source,canonical)
 assert.equal(run(example,[{...flat,source:'https://invalid.example/'}]).source,null)
 assert.equal(run(example,[{...ref,cohorts:[...ref.cohorts,...ref.cohorts]}]).source,null)
 for(const edit of [{source:'http://sourcera.ai/'},{source:'https://invalid.example/'},{checked:'2027-01-01'},{summary:'保证销量翻倍'},{inactiveListing:true},{checked:'2026-02-31'},{proof:'data:text/plain,xyz'}]){
  assert.equal(run(example,[{...ref,...edit}]).source,null)
 }
 assert.equal(run(example,[ref,ref]).source,null)
 assert.equal(run(example,[]).source,null)
 assert(run(example,[{...ref,checked:'2025-01-01'}]).source.stale)
})
test('edited question cannot promise unsupported outcomes or initiate outreach',()=>{
 for(const val of ['保证成交','保证 ROI 翻倍','代发邮件','自动群发','保证增长','稳赚','承诺每月收益','guaranteed ROI']){
  const q='我需要创业调研方案'+val
  assert(!safeDraft(q,1),val);assert(run({...example,pain:q}).blocked)
 }
})
test('only public task and qualitative stage can enter the question',()=>{
 const v=run({...example,buyer:'内部岗位',log:'内部备注',partners:['合成伙伴'],recordSource:'内部表格',periodEnd:'2026-12-30',today:day})
 assert.match(v.basis,/内部表格/)
 assert(!/内部|伙伴|63|100|Sourcera|https|\$|时薪|订单编号/.test(v.question))
})
test('metadata has no original text, stale quotes, saved permissions or authorization',()=>{
 const x=run(example)
 const meta=previewMeta(x,24)
 assert.deepEqual(meta,{schema:1,kind:'gtm-decision',lane:'value',stage:'value',volume:24})
 assert.equal(restorePreview(meta,example,companies,day).view.question,x.question)
 assert.equal(restorePreview(meta,example,[],day).view.source,null)
 for(const patch of [{stage:'setup'},{schema:2},{volume:241},{volume:'1'},{consent:true},{price:1},{question:'old'}])assert.equal(restorePreview({...meta,...patch},example,companies,day),null)
 assert.equal(restorePreview(meta,{...example,activated:15},companies,day),null)
 assert.equal(restorePreview(meta,{...example,delivered:0},companies,day),null)
})
test('volume affects only established pricing and quota',async t=>{
 for(const v of [0,1,24,25,240,241]){
  const {question}=run(example)
  const eligible=v>=1&&v<=240
  assert.equal(safeDraft(question,v),eligible)
  assert.equal(offer(example,v).eligible,eligible)
  if(!eligible)continue
  const q=await mockQuote(t,question,v)
  assert.deepEqual([q.usd,q.plan,q.quota],v<=24?[199,'team',24]:[1490,'studio',240])
 }
})

test('unsupported regional and valuation constraints cannot silently reach purchase',()=>{
 for(const pain of ['欧洲采购团队如何选型','仅限美国用户的需求','创业公司融资额和估值','市场规模分析']){
  assert.equal(run({...example,pain}).question,'')
  assert(!safeDraft(run(example).question+pain,1))
 }
 assert.equal(run({...example,pain:'欧洲采购团队',delivered:6}).lane,'hold')
})
test('incomplete retention and target overrides have no specialized worksheet',()=>{
 for(const patch of [{goal:'retain'},{target:72},{target:120}]){
  const x=run({...example,...patch})
  assert(x.question&&audienceQuoteAllowed(x.question))
  assert.equal(x.stage,null)
  assert.equal(trialDecision(x.question,false),undefined)
 }
})
test('equal losses do not prematurely decide the experiment',()=>{
 for(const goal of ['sell','activate']){
  const x=run({...example,goal,trials:100,activated:55,paid:10,delivered:10,target:null})
  assert.equal(x.lane,'tie')
  assert.equal(x.stage,'tie');assert.match(x.action,/等量/)
 }
})

test('worksheet preview rows match existing export with blank measurements',()=>{
 for(const [stage,patch] of fixtures){
  const v=run({...example,...patch})
  const trial=trialDecision(v.question,false)
  assert.equal(trial.stage,stage)
  const csv=cohortCSV({status:'delivered',report:{trial}})
  assert.equal(cohortCSV({status:'waiting',report:{trial}}),'')
  for(const label of v.sheet.rows){
   const row=csv.split('\r\n').find(x=>x.includes(',"'+label+'",'))
   assert(row&&row.endsWith(',"",""'),stage+' '+label)
  }
 }
 for(const patch of [{goal:'retain'},{target:72},{delivered:6}])
  assert.equal(run({...example,...patch}).sheet,null)
})

test('insufficient evidence returns no quote or order through existing handler',async t=>{
 const origin='https://local.invalid',path='/api/briefs/preview',pending=[],DB=localDB(t,2)
 const response=await briefRoute(new Request(origin+path,{method:'POST',headers:{Origin:origin}}),{DB},{waitUntil:x=>pending.push(x)},path,{question:run(example).question,volume:1,role:'founder',buyer:'exploring',days:90})
 await Promise.all(pending)
 assert.equal(response.status,422)
 const json=await response.json()
 for(const field of ['usd','plan','quota','qualified','url'])assert(!Object.hasOwn(json,field))
 for(const table of ['agent_briefs','billing_orders'])assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM '+table).first()).n,0)
})
test('zero actual payers does not ask to interview nonexistent buyers',async t=>{
 const x=run({...example,paid:0,delivered:0})
 assert.equal(x.stage,'value')
 assert(!x.question.includes('已付费用户'))
 const q=await mockQuote(t,x.question,1)
 assert.equal(q.focus,trialDecision(x.question,false).decision)
})

test('seeded nested evidence survives the actual catalog and rejects unrelated proofs',async t=>{
 const list=await catalog(localDB(t,names.length))
 for(const [index,topic] of topics.entries()){
  const [stage,patch,name]=fixtures[index]
  const view=run({...example,...patch,...topic},list)
  assert.equal(view.source?.name,name)
  const c=list.find(x=>x.name===name)
  assert.equal(view.source.url,c.cohorts[0].proof)
  assert.equal(view.stage,stage)
  for(const field of Object.values(topic))assert(view.question.includes(field))
  const q=await mockQuote(t,view.question,1)
  assert.equal(q.focus,trialDecision(view.question,false).decision)
  for(const bad of [{source:'https://invalid.example/'},{proof:'https://invalid.example/'}]){
   const altered={...c,cohorts:[{...c.cohorts[0],...bad}]}
   assert.equal(run({...example,...patch,...topic},[altered]).source,null)
  }
 }
})
test('a customer who stops after trial does not imply a negative purchase instruction',async t=>{
 const v=run({...example,pain:'用户试用后不买'})
 assert(v.question.includes('未购买'))
 assert(audienceQuoteAllowed(v.question))
 assert.equal((await mockQuote(t,v.question,1)).focus,trialDecision(v.question,false).decision)
 for(const pain of ['我不买','我们不采购'])assert(run({...example,pain}).blocked)
})
test('a specialized software buying task cannot pass as a user research offer',()=>{
 for(const product of ['代码审查助手','合同审查工具','发票识别助手','竞争对手监控系统','YC 公司数据库']){
   const v=run({...example,product})
   assert(v.blocked,product)
   assert.equal(v.question,'')
   assert.match(v.reason,/选型|名录/)
   assert(!safeDraft(run(example).question+product,1))
 }
})
