import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { briefRoute, pump } from '../src/briefs.ts'

const host='https://global-startup.org'
const scope='acct_fixture/live'
const hash=value=>createHash('sha256').update(value).digest('base64url')
const query={question:'针对 Shopify 电商售后退货和订单退款，商家如何选择客服自动化产品或自研？',
  role:'product',buyer:'owner',days:30,volume:5,source:'refunds'}
const submission={...query,consent:true}
const response={position:'先为电商售后团队建立证据明确的退款审核流程',workflow:'核对商家订单并交由主管确认异常申请',
  experiment:'用两周时间对照 100 条工单并记录审批耗时',pivot:'如果耗时未减少百分之二十，优先缩小到单一场景',priority:[1,2,3]}

function database(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const dir=new URL('../migrations/',import.meta.url)
  for(const name of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())
    db.exec(readFileSync(new URL(name,dir),'utf8'))
  const insert=db.prepare(`INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
    VALUES(?,?,?,?,?,'support',?,'curated',CURRENT_DATE)`)
  for(const [name,domain] of [['Gorgias','gorgias.com'],['Minimal AI','gominimal.ai'],['Yuma AI','yuma.ai'],['Fixture','fixture.example']]){
    const url='https://'+domain
    insert.run(domain.split('.')[0],name,url,domain,'Shopify 电商客服自动化，核验退货与订单退款申请',url)
  }
  const DB={
    prepare(sql,...args){
      const s=db.prepare(sql)
      return {
        bind:(...args)=>DB.prepare(sql,...args),
        first:async()=>s.get(...args)??null,
        run:async()=>({meta:s.run(...args),success:true}),
        all:async()=>({results:s.all(...args),success:true})
      }
    },
    async batch(statements){
      db.exec('BEGIN')
      try{
        const results=[]
        for(const statement of statements)results.push(await statement.run())
        db.exec('COMMIT')
        return results
      }catch(e){
        db.exec('ROLLBACK')
        throw e
      }
    }
  }
  return {db,DB}
}

// Only the signed billing state is simulated. No network, account credentials or API keys.
function fixture(t){
  const {db,DB}=database(t)
  const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected network access')})
  t.after(()=>assert.equal(network.mock.callCount(),0))
  const config={mode:'live',account:'acct_fixture',team:'price_team',studio:'price_studio',
    webhook:['whsec',randomUUID()].join('_'),portal:'bpc_fixture',
    links:{team:{id:'plink_team',url:'https://buy.stripe.com/team'},
      studio:{id:'plink_studio',url:'https://buy.stripe.com/studio'},portal:'https://billing.stripe.com/p/login/test'}}
  const run=t.mock.fn(async()=>({response}))
  const env={DB,AI:{run},STRIPE_WEBHOOK_CONFIG:JSON.stringify(config)}
  const users={}
  for(const username of ['owner','other']){
    const browser=randomBytes(32).toString('base64url'),token=randomBytes(32).toString('base64url')
    const id=randomUUID()
    db.prepare('INSERT INTO accounts (id,username) VALUES (?,?)').run(id,username)
    db.prepare('INSERT INTO account_sessions (browser_hash,token_hash,account_id,expires) VALUES (?,?,?,unixepoch()+3600)')
      .run(hash(browser),hash(token),id)
    users[username]={id,cookie:'__Host-gs-browser='+browser+'; __Secure-gs-session='+token}
  }
  function activate(user='owner',merchant=scope,plan='team'){
    const account=users[user].id,id=randomUUID()
    db.prepare('INSERT INTO billing_customers (scope,account_id,customer) VALUES (?,?,?)').run(merchant,account,'cus_'+id)
    db.prepare(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,session,subscription,status,paid_until)
      VALUES(?,?,?,?,?,?,?,?,?,'active',unixepoch()+86400)`).run(id,merchant,account,plan,config[plan],host,'fixture','cs_'+id,'sub_'+id)
    return id
  }
  async function send(method,body={},user='owner',origin=host){
    const path=method==='PREVIEW'?'/api/briefs/preview':'/api/briefs'
    const req=new Request(host+'/venturescope'+path,{method:method==='PREVIEW'?'POST':method,
      headers:{origin,cookie:users[user]?.cookie||'','Content-Type':'application/json'}})
    const pending=[]
    const result=await briefRoute(req,env,{waitUntil:task=>pending.push(task)},path,body)
    await Promise.all(pending)
    assert.equal(result.headers.get('Cache-Control'),'no-store')
    return {status:result.status,data:await result.json()}
  }
  const list=async user=>{
    const {status,data}=await send('GET',{},user)
    assert.equal(status,200)
    return data.items
  }
  const job=()=>db.prepare('SELECT * FROM agent_briefs').get()
  return {db,env,run,activate,send,list,job,users}
}

test('anonymous previews use server pricing and leave no private brief or charge',async t=>{
  const {db,send,run,job}=fixture(t)
  for(const [volume,plan,usd,quota] of [[5,'team',199,24],[24,'team',199,24],[25,'studio',1490,240],[240,'studio',1490,240]]){
    const {status,data}=await send('PREVIEW',{...query,volume},'guest')
    assert.equal(status,200)
    assert.deepEqual([data.plan,data.usd,data.quota],[plan,usd,quota])
    assert.ok(data.reason && data.qualified && data.examples.length===3)
    for(const example of data.examples)assert.ok(example.name && example.checked && example.source && example.summary)
  }
  const {data}=await send('PREVIEW',{...query,buyer:'exploring',source:'unexpected',usd:1,plan:'studio',qualified:true},'guest')
  assert.equal(data.qualified,false)
  assert.equal(data.usd,199)
  assert.deepEqual(db.prepare('SELECT source,previews FROM acquisition_daily ORDER BY source').all().map(row=>[row.source,row.previews]),
    [['direct',1],['refunds',4]])
  assert.equal(job(),undefined)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM billing_orders').get().n,0)
  assert.equal(run.mock.callCount(),0)
})

test('saving requires same origin, paired login cookies, valid input and affirmative consent',async t=>{
  const {send,job,users}=fixture(t)
  for(const method of ['POST','GET','DELETE'])assert.equal((await send(method,submission,'guest')).status,401)
  users.mixed={cookie:users.owner.cookie.split(';')[0]+';'+users.other.cookie.split(';')[1]}
  assert.equal((await send('POST',submission,'mixed')).status,401)
  assert.equal((await send('POST',submission,'owner','https://other.example')).status,403)
  for(const overrides of [{consent:false},{consent:'true'},{question:'短'},{question:'字'.repeat(601)},
    {role:'invalid'},{buyer:'invalid'},{volume:0},{volume:241},{volume:1.2},{days:0}]){
    assert.equal((await send('POST',{...submission,...overrides})).status,400,JSON.stringify(overrides))
  }
  assert.equal(job(),undefined)
})

test('concurrent submissions cannot replace an open request or expose another account',async t=>{
  const {send,list,job,run,env}=fixture(t)
  const results=await Promise.all([send('POST',submission),send('POST',submission)])
  const success=results.filter(r=>r.status<300)
  assert.equal(success.length,1)
  assert.equal(results.filter(r=>r.status===409).length,1)
  const {id,status}=success[0].data
  assert.equal(status,'waiting')
  assert.equal(job().id,id)
  assert.deepEqual(await list('other'),[])
  await send('DELETE',{id},'other')
  assert.equal((await send('DELETE',{id},'owner','https://other.example')).status,403)
  await pump(env)
  const items=await list()
  assert.equal(items.length,1)
  assert.equal(items[0].id,id)
  assert.equal(items[0].report,null)
  assert.equal(run.mock.callCount(),0)
  assert.ok((await send('DELETE',{id})).status<300)
  assert.deepEqual(await list(),[])
})

test('only an eligible paid account delivers, once, even across concurrent scheduled runs',async t=>{
  const {db,send,list,activate,env,run,job}=fixture(t)
  const {data:{id}}=await send('POST',submission)
  activate('other')
  activate('owner','acct_fixture/test')
  await pump(env)
  assert.equal(run.mock.callCount(),0)
  const order=activate()
  for(const [key,value] of [['status','pending'],['paid_until',1],['price','price_wrong'],['subscription',null]]){
    const original=db.prepare('SELECT * FROM billing_orders WHERE id=?').get(order)
    const update=db.prepare('UPDATE billing_orders SET '+key+'=? WHERE id=?')
    update.run(value,order)
    await pump(env)
    assert.equal(run.mock.callCount(),0,key)
    update.run(original[key],order)
  }
  await Promise.all([pump(env),pump(env),pump(env)])
  await pump(env)
  assert.equal(run.mock.callCount(),1)
  assert.equal(job().order_id,order)
  assert.equal(job().attempts,1)
  assert.equal(db.prepare('SELECT attempts FROM agent_usage').get().attempts,1)
  const [item]=await list()
  assert.equal(item.id,id)
  assert.equal(item.status,'delivered')
  assert.ok(item.report.engine)
  assert.ok(item.report.matches.length>=3)
  assert.equal(item.report.strategy.experiment,response.experiment)
  assert.deepEqual(await list('other'),[])
  assert.ok(job().opened>0)
  await send('DELETE',{id})
  assert.equal(job(),undefined)
})

test('failed inference backs off and stops after three attempts without inventing a delivery',async t=>{
  const {db,send,activate,run,env,job,list}=fixture(t)
  await send('POST',submission)
  activate()
  run.mock.mockImplementation(async()=>{throw Error('private diagnostic')})
  for(let i=1;i<=3;i++){
    db.exec('UPDATE agent_briefs SET next_attempt=0')
    await pump(env)
    assert.equal(job().attempts,i)
    assert.equal(job().report,null)
    await pump(env)
    assert.equal(run.mock.callCount(),i)
  }
  db.exec('UPDATE agent_briefs SET next_attempt=0')
  await pump(env)
  assert.equal(run.mock.callCount(),3)
  const items=await list()
  assert.equal(items[0].status,'failed')
  assert.doesNotMatch(JSON.stringify(items),/private diagnostic/)
})

test('revocation during model execution prevents a late private delivery',async t=>{
  const {db,send,activate,run,env,job}=fixture(t)
  await send('POST',submission)
  activate()
  let status
  run.mock.mockImplementation(async()=>{
    status=job().status
    db.exec("UPDATE billing_orders SET status='canceled',revision=revision+1")
    return {response}
  })
  await pump(env)
  await pump(env)
  assert.equal(status,'running')
  assert.equal(db.prepare('SELECT status FROM billing_orders').get().status,'canceled')
  assert.equal(run.mock.callCount(),1)
  assert.equal(job().report,null)
  assert.notEqual(job().status,'delivered')
})

test('expired requests cannot run after payment',async t=>{
  const {db,send,activate,run,env,list}=fixture(t)
  await send('POST',submission)
  db.exec('UPDATE agent_briefs SET expires=unixepoch()-1')
  activate()
  await pump(env)
  assert.equal(run.mock.callCount(),0)
  assert.deepEqual(await list(),[])
})

test('a customer deleting an in-flight request cannot have the report restored by a late model response',async t=>{
  const {send,activate,run,env,job,list}=fixture(t)
  const {data:{id}}=await send('POST',submission)
  activate()
  let deletion
  run.mock.mockImplementation(async()=>{
    deletion=await send('DELETE',{id})
    return {response}
  })
  assert.equal((await pump(env)).delivered,0)
  assert.equal(deletion.status,200)
  assert.equal(job(),undefined)
  assert.deepEqual(await list(),[])
})

test('already paid submissions run through waitUntil, capped by the actual subscription',async t=>{
  const {db,send,activate,run,env,job,users}=fixture(t)
  const order=activate()
  db.prepare('INSERT INTO agent_usage (scope,account_id,attempts) VALUES (?,?,24)').run(scope,users.owner.id)
  const saved=await send('POST',{...submission,volume:30})
  assert.equal(saved.data.status,'queued')
  assert.equal(job().order_id,order)
  assert.equal(job().plan,'studio')
  assert.equal(job().error,'allowance')
  assert.equal(job().attempts,0)
  assert.equal(job().next_attempt,db.prepare("SELECT unixepoch('now','start of day','+1 day') n").get().n)
  await pump(env)
  assert.equal(run.mock.callCount(),0)
  db.exec("UPDATE agent_usage SET day=date('now','-1 day'); UPDATE agent_briefs SET next_attempt=0")
  assert.equal((await pump(env)).delivered,1)
  assert.equal(run.mock.callCount(),1)
  assert.equal(job().status,'delivered')
  assert.equal(job().attempts,1)
  assert.equal((await send('POST',submission)).status,201)
  assert.equal(run.mock.callCount(),2)
})

test('a stalled worker is recovered once its lease lapses, with the same attempt limit',async t=>{
  const {db,send,activate,env,job,run}=fixture(t)
  await send('POST',submission)
  const order=activate()
  const stall=db.prepare("UPDATE agent_briefs SET status='running',lease='dead',attempts=?,lease_until=unixepoch()+?,order_id=? WHERE id=?")
  stall.run(1,60,order,job().id)
  await pump(env)
  assert.equal(run.mock.callCount(),0)
  stall.run(1,-1,order,job().id)
  assert.equal((await pump(env)).delivered,1)
  assert.equal(job().attempts,2)
  assert.equal(job().lease,null)
  await send('DELETE',{id:job().id})
  db.exec("UPDATE billing_orders SET status='pending'")
  await send('POST',submission)
  stall.run(3,-1,order,job().id)
  db.exec("UPDATE billing_orders SET status='active'")
  assert.equal((await pump(env)).failed,1)
  assert.equal(job().status,'failed')
  assert.equal(job().report,null)
  assert.equal(run.mock.callCount(),1)
})

test('evidence below three curated matches cannot be quoted or saved',async t=>{
  const {db,send,job,run}=fixture(t)
  db.exec("UPDATE companies SET origin='wikidata' WHERE name IN ('Fixture','Gorgias')")
  assert.equal((await send('PREVIEW',query,'guest')).status,422)
  assert.equal((await send('POST',submission)).status,422)
  assert.equal(job(),undefined)
  assert.equal(run.mock.callCount(),0)
})

test('a rejected generation cannot be sold as AI work and retries may recover',async t=>{
  const {db,send,activate,env,run,job,list}=fixture(t)
  await send('POST',submission)
  activate()
  const bad='市面上目前没有这样的竞品'
  run.mock.mockImplementationOnce(async()=>({response:{position:bad,workflow:bad,experiment:bad,pivot:bad,priority:[]}}))
  assert.equal((await pump(env)).retried,1)
  assert.equal(job().status,'queued')
  assert.equal(job().report,null)
  db.exec('UPDATE agent_briefs SET next_attempt=0')
  assert.equal((await pump(env)).delivered,1)
  assert.equal(job().attempts,2)
  const [item]=await list()
  assert.equal(item.report.strategy.position,response.position)
  assert.equal(JSON.stringify(item).includes(bad),false)
})

test('the account is bound to the configured merchant even with a valid login',async t=>{
  const {send,env,activate,list,job,run}=fixture(t)
  const {data:{id}}=await send('POST',{...submission,account_id:'injected',status:'delivered',qualified:false,usd:0})
  assert.equal(job().qualified,1)
  assert.equal(job().usd,199)
  assert.equal(job().status,'waiting')
  const original=env.STRIPE_WEBHOOK_CONFIG
  env.STRIPE_WEBHOOK_CONFIG=JSON.stringify({...JSON.parse(original),account:'acct_different'})
  activate('owner','acct_different/live')
  assert.deepEqual(await list(),[])
  await send('DELETE',{id})
  await pump(env)
  assert.equal(run.mock.callCount(),0)
  env.STRIPE_WEBHOOK_CONFIG=original
  assert.equal((await list())[0].id,id)
})
