import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readdirSync,readFileSync} from 'node:fs'
import {createHash,randomBytes} from 'node:crypto'
import worker from '../src/index.ts'
import {founderView} from '../public/founder.js'
import {model} from '../src/model.ts'

const thin='想创业'
const ready='我们想为中小电商提供售后退款审核工具，团队只有两人，如何切入？'
const response={position:'为门店经理提供附订单依据的退款建议单。',workflow:'逐项核对付款记录，由主管复核后执行。',
  experiment:'用 20 份脱敏订单对比人工复核耗时。',pivot:'若漏报关键差异，先缩小自动处理范围。',priority:[]}
const scope='acct_fixture/test'
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const m of readdirSync('migrations').filter(m=>m.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+m,'utf8'))
  const DB={prepare(sql,...args){
    const s=db.prepare(sql)
    return {bind:(...values)=>DB.prepare(sql,...values),first:()=>s.get(...args)??null,
      all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}
  }}
  const hash=x=>createHash('sha256').update(x).digest('base64url')
  const cookies={guest:''}
  for(const account of ['owner','other']){
    const browser=randomBytes(32).toString('base64url'),token=randomBytes(32).toString('base64url')
    cookies[account]='gs-browser='+browser+'; gs-session='+token
    db.prepare('INSERT INTO accounts(id,username) VALUES(?,?)').run(account,account)
    db.prepare('INSERT INTO account_sessions(browser_hash,token_hash,account_id,expires) VALUES(?,?,?,unixepoch()+3600)')
      .run(hash(browser),hash(token),account)
  }
  db.prepare("INSERT INTO billing_customers(scope,account_id) VALUES(?,'owner')").run(scope)
  db.prepare(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,status,subscription,paid_until)
    VALUES('fixture',?,'owner','team','price_team','http://localhost','fixture','active','sub_test',unixepoch()+3600)`).run(scope)
  db.exec(`INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
    VALUES('sample','Sample','https://sample.example','sample.example','为工程师提供代码审查工具','coding','https://sample.example/about','curated',CURRENT_DATE)`)
  let calls=0
  const env={DB,WRITE_LIMIT:{limit:async()=>({success:true})},
    STRIPE_CONFIG:JSON.stringify({mode:'test',account:'acct_fixture',team:'price_team',studio:'price_studio',
      key:'rk_test_fixture',webhook:'whsec_fixture',portal:'bpc_test'}),
    AI:{run:async()=>{calls++;return {response}}}}
  async function ask(query,who='owner',fields={},verify=false){
    const req=new Request('http://localhost/venturescope/api/analyze',{method:'POST',headers:{
      'Content-Type':'application/json',cookie:cookies[who],...(verify?{'X-GS-Verification':'public-check'}:{})
    },body:JSON.stringify({query,localOnly:false,...fields})})
    const res=await worker.fetch(req,env,{})
    return {status:res.status,...await res.json()}
  }
  const counters=()=>[calls,db.prepare('SELECT coalesce(sum(attempts),0) n FROM agent_usage').get().n,
    ...db.prepare('SELECT coalesce(sum(attempts),0) a,coalesce(sum(generated),0) g FROM daily').all().flatMap(r=>[r.a,r.g])]
  return {ask,env,db,counters}
}
function clarification(r){
  assert.deepEqual([r.status,r.engine,r.fallback,r.subject],[200,'rules','clarify',null])
  assert.equal(r.founder.context.ready,false)
  assert.equal(r.founder.aiUsed,false)
  assert.match(r.clarification,/未调用模型.*未消耗深度分析额度.*补充.*客户.*任务/)
  assert.ok(founderView(r).includes(r.clarification))
}

test('deep clarification keeps authentication, active grant and price checks',async t=>{
  const {db,ask,counters}=setup(t)
  for(const q of [thin,ready]){
    assert.equal((await ask(q,'guest')).status,401)
    assert.equal((await ask(q,'other')).status,402)
  }
  for(const change of ["status='review'","status='canceled'","price='price_wrong'","paid_until=unixepoch()","subscription=NULL"]){
    db.exec('SAVEPOINT invalid; UPDATE billing_orders SET '+change)
    assert.equal((await ask(thin)).status,402,change)
    db.exec('ROLLBACK TO invalid; RELEASE invalid')
  }
  assert.deepEqual(counters(),[0,0,0,0])
  assert.equal(db.prepare('SELECT count(*) n FROM daily').get().n,0)
})
test('unclear deep requests display questions without reserving either counter, even without a model',async t=>{
  const {db,env,ask,counters}=setup(t)
  clarification(await ask(thin,'owner',{subject:'invented',ready:true}))
  clarification(await ask('今天天气怎样'))
  delete env.AI
  clarification(await ask('AI'))
  assert.equal((await ask(ready)).status,503)
  assert.deepEqual(counters(),[0,0,0,0])
  assert.equal(db.prepare('SELECT count(*) n FROM agent_usage').get().n,0)
  assert.equal(db.prepare('SELECT requests FROM daily').get().requests,3)
})
test('an eligible task spends only the last available attempt and clarification remains possible at zero',async t=>{
  const {ask,db,counters}=setup(t)
  db.prepare("INSERT INTO agent_usage(scope,account_id,attempts) VALUES(?,'owner',23)").run(scope)
  clarification(await ask(thin))
  assert.deepEqual(counters(),[0,23,0,0])
  const ok=await ask(ready,'owner',{action:'clarify',clarify:true,ready:false,founder:{context:{ready:false}}})
  assert.deepEqual([ok.status,ok.engine,ok.fallback,ok.founder.context.ready],[200,model,'',true])
  assert.equal(ok.strategy.position,response.position)
  assert.ok(!Object.hasOwn(ok,'clarification'))
  assert.equal((await ask(ready)).status,429)
  clarification(await ask(thin))
  assert.deepEqual(counters(),[1,24,1,1])
})
test('a real company subject still receives ordinary deep analysis when startup context is sparse',async t=>{
  const {ask,counters}=setup(t)
  const r=await ask('42','owner',{focus:'sample'})
  assert.deepEqual([r.status,r.subject,r.founder.context.ready,r.engine],[200,'Sample',false,model])
  assert.deepEqual(counters(),[1,1,1,1])
})
test('free rules preserve their existing response and verification probes skip analytics',async t=>{
  const {ask,counters,db,env}=setup(t)
  for(const query of [thin,ready]){
    const r=await ask(query,'guest',{localOnly:true},true)
    assert.deepEqual([r.status,r.engine,r.fallback],[200,'rules','local'])
  }
  delete env.STRIPE_CONFIG
  clarification(await ask(thin,'guest',{},true))
  assert.equal(db.prepare('SELECT count(*) n FROM daily').get().n,0)
  assert.deepEqual(counters(),[0,0,0,0])
})
test('a real inference attempt still counts if an invalid response requires the existing rules fallback',async t=>{
  const {ask,env,counters}=setup(t)
  const invoke=env.AI.run
  env.AI.run=async()=>{await invoke();return {response:'{bad'}}
  const r=await ask(ready)
  assert.deepEqual([r.status,r.engine,r.fallback],[200,'rules','unavailable'])
  assert.deepEqual(counters(),[1,1,1,0])
})
