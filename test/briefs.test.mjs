import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { briefRoute, pump } from '../src/briefs.ts'
import { existsSync } from 'node:fs'
import { invoiceGroup } from '../src/invoice-evidence.ts'
import { speedrunGroups } from '../src/speedrun-evidence.ts'
import { trialCSV } from '../public/trial.js'
import { supported } from '../public/handoff.js'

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
  async function send(method,body={},user='owner',origin=host,feedback=false){
    const path=feedback==='recheck'?'/api/briefs/recheck':feedback?'/api/briefs/outcome':method==='PREVIEW'?'/api/briefs/preview':'/api/briefs'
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

function selectedFixture(t){
  const f=fixture(t)
  const {db}=f
  db.exec(`INSERT INTO directory_meta VALUES(1,'v-22','{"revision":"v-22","total":4}')`)
  const add=db.prepare(`INSERT INTO directory_profiles
    (version,id,name,website,summary,status,ai,aiBasis,tags,links,checked,search,kinds,stamp,priority)
    VALUES('v-22',?,?,?,'财务 · 发票处理','Active',1,'YC · tag:AI','["AI"]',?,'2026-12-25','',1,1,1)`)
  for(let n=1;n<=4;n++){
    const link={kind:'yc',source:'https://www.ycombinator.com/companies/firm-'+n,year:2025,batch:'W25',externalId:String(n)}
    add.run('yc-'+n,'Firm '+n,'https://firm'+n+'.test/',JSON.stringify([link]))
  }
  const selection={revision:'v-22',ids:['yc-3','yc-1','yc-4']}
  return {...f,selection,body:{...submission,question:'财务部门想比较发票处理工具，哪些操作需要审批？',selection,source:'shortlist'}}
}

test('selected preview and owner-only delivery pin exact identities, evidence and order across directory changes',async t=>{
  const {env,db,job,list,run,activate,send,body,selection}=selectedFixture(t)
  const preview=await send('PREVIEW',{...body,selection:{...selection,data:['forged']},usd:0},'guest')
  assert.equal(preview.status,200)
  assert.equal(preview.data.usd,199)
  assert.deepEqual(preview.data.selection,selection)
  assert.deepEqual(preview.data.examples.map(m=>m.name),['Firm 3','Firm 1','Firm 4'])
  assert.equal(job(),undefined)
  assert.equal((await send('POST',body,'guest')).status,401)
  assert.equal((await send('POST',{...body,consent:false})).status,400)
  assert.equal((await send('POST',{...body,selection_snapshot:'forged'})).status,201)
  assert.equal(job().status,'waiting')
  assert.equal(run.mock.callCount(),0)
  assert.ok(!job().selection_snapshot.includes('forged'))
  assert.deepEqual(await list('other'),[])
  assert.equal(Object.hasOwn((await list('owner'))[0],'selection_snapshot'),false)
  db.exec('DELETE FROM directory_profiles; DELETE FROM directory_meta')
  run.mock.mockImplementation(async()=>({response:{...response,priority:[3,1,2]}}))
  activate()
  assert.equal((await pump(env)).delivered,1)
  const [delivered]=await list('owner')
  assert.equal(delivered.status,'delivered')
  assert.equal(delivered.report.revision,selection.revision)
  assert.deepEqual(delivered.report.matches,preview.data.examples)
  assert.deepEqual(await list('other'),[])
  assert.equal((await send('DELETE',{id:job().id})).status,200)
  assert.equal(job(),undefined)
})

test('shortlist cannot fall through to generic recommendations with stale or missing facts',async t=>{
  const {db,job,send,selection,body,activate,env,run}=selectedFixture(t)
  for(const question of [query.question,'请只列 YC 2024 年的发票处理企业。']){
    for(const method of ['POST','PREVIEW']){
      const result=await send(method,{...body,question})
      assert.equal(result.status,422)
      assert.equal(result.data.usd,undefined)
    }
  }
  for(const invalid of [undefined,null,{}, {...selection,revision:'retired'}, {...selection,ids:['yc-1','yc-1','yc-4']},
    {...selection,ids:['yc-1','yc-2','yc-22']}]){
    for(const method of ['PREVIEW','POST']){
      const r=await send(method,{...body,selection:invalid})
      assert.ok([400,422].includes(r.status))
      assert.equal(r.data.usd,undefined)
    }
  }
  assert.equal(job(),undefined)
  const english=await send('PREVIEW',{...body,source:'research',locale:'en',question:'Compare invoice processing for a finance team.'})
  assert.equal(english.status,200)
  assert.equal(db.prepare("SELECT measured FROM acquisition_daily WHERE source='en-shortlist'").get().measured,1)
  assert.equal((await send('POST',body)).status,201)
  db.exec('UPDATE agent_briefs SET selection_snapshot=NULL')
  activate()
  assert.equal((await pump(env)).retried,1)
  assert.equal(run.mock.callCount(),0)
  assert.equal(job().report,null)
})
test('reviewed cohort groups preserve both sources and prevent changes or substitutions after a purchase',
  {skip:!existsSync('exports/directory.sqlite')},async t=>{
  const {db,job,send,activate,env,list}=fixture(t)
  const cols=db.prepare('PRAGMA table_info(directory_profiles)').all().map(c=>c.name).join(',')
  const ids=[invoiceGroup,...speedrunGroups].flatMap(g=>g.companies.map(p=>p.id))
  db.exec("ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS snap; INSERT INTO directory_meta SELECT * FROM snap.directory_meta")
  db.prepare(`INSERT INTO directory_profiles(${cols}) SELECT ${cols} FROM snap.directory_profiles WHERE id IN (SELECT value FROM json_each(?))`).run(JSON.stringify(ids))
  const industrial='a16z Speedrun 近三年工业品销售团队怎样从客户询价生成报价单？'
  const invoice='推荐三家 YC 2025 年的发票处理工具，哪些步骤要审批？'
  for(const [question,group] of [[invoice,invoiceGroup],[industrial,speedrunGroups[0]]]){
    const {data:r,status}=await send('PREVIEW',{...query,question})
    assert.equal(status,200)
    assert.ok(supported(r.examples))
    assert.deepEqual(r.examples.map(c=>[c.name,c.source,c.documentation]),group.companies.map(p=>[p.name,p.profile,p.source]))
    assert(!supported([r.examples[0],r.examples[1],{...r.examples[2],source:r.examples[1].source}]))
    assert(!supported(r.examples.map(c=>({...c,documentation:'javascript:alert(1)'}))))
  }
  for(const question of [industrial.replace('近三年','SR005'),industrial.replace('近三年','2026 年'),
    invoice.replace('2025','2024'),invoice.replace('YC','YC 和 a16z'),invoice.replace('2025 年','W25')]){
    const result=await send('PREVIEW',{...query,question})
    assert.equal(result.status,422,question)
    assert.equal(result.data.usd,undefined)
  }
  const proposal={...submission,question:industrial}
  const preview=await send('PREVIEW',proposal)
  assert.equal((await send('POST',proposal)).status,201)
  assert.equal(job().source,'industrial-quotes')
  assert.equal(job().status,'waiting')
  db.exec('DELETE FROM directory_profiles')
  activate()
  assert.equal((await pump(env)).delivered,1)
  const [item]=await list()
  assert.deepEqual(item.report.matches,preview.data.examples)
  const csv=trialCSV(item,false)
  for(const c of item.report.matches){
    assert(csv.includes(c.documentation))
    assert(csv.includes(c.source))
  }
  assert(!csv.includes(industrial))
})

test('a pending receipt belongs to its owner, contains only validated terms and an ordered identity snapshot',async t=>{
  const {db,send,body,list,job,selection}=selectedFixture(t)
  assert.equal((await send('POST',{...body,volume:25,plan:'team',usd:1,receipt:{names:['Forged']}})).status,201)
  const [item]=await list('owner')
  assert.equal(item.plan,'studio')
  assert.deepEqual(item.receipt,{volume:25,quota:240,usd:1490,names:['Firm 3','Firm 1','Firm 4'],revision:selection.revision})
  for(const k of ['selection_snapshot','source','selection','buyer','campaign','referral','account_id','order_id'])assert.ok(!(k in item))
  assert.deepEqual(await list('other'),[])
  assert.equal(job().opened,null)
  db.exec("DELETE FROM directory_profiles; UPDATE agent_briefs SET selection_snapshot='{}'")
  const [damaged]=await list('owner')
  assert.equal(damaged.receipt,null)
  assert.equal(damaged.report,null)
  assert.equal((await send('DELETE',{id:job().id})).status,200)
  assert.deepEqual(await list('owner'),[])
})
test('unscoped receipts never imply a pinned selection or use a client-supplied quote',async t=>{
  const {db,send,list}=fixture(t)
  assert.equal((await send('POST',{...submission,usd:1,volume:24})).status,201)
  assert.deepEqual((await list('owner'))[0].receipt,{volume:24,quota:24,usd:199})
  db.exec('UPDATE agent_briefs SET usd=10')
  assert.equal((await list('owner'))[0].receipt,null)
})

test('feedback is optional, owner scoped, tied to delivery, reversible and cannot alter a source, price, expiry or allowance',async t=>{
  const {env,send,list,job,db,activate,run}=fixture(t)
  const {data:{id}}=await send('POST',submission)
  const write=(body,user='owner',method='POST',origin=host)=>send(method,body,user,origin,true)
  const value={decision:'advance',reason:'time',choice:0,issue:null,subject:null}
  const body={id,consent:true,previous:null,value}
  assert.equal((await write(body)).status,409)
  activate()
  assert.equal((await pump(env)).delivered,1)
  const original=job()
  for(const [method,user,origin,code] of [['POST','guest',host,401],['POST','other',host,409],
    ['POST','owner','https://example.org',403],['GET','owner',host,405]]){
    assert.equal((await write(body,user,method,origin)).status,code)
  }
  for(const adjust of [{choice:null},{choice:3},{choice:'1'},{choice:0.2},{decision:'purchased'},{reason:null},
    {decision:'stop'},{subject:0},{issue:'identity'},{note:'PRIVATE'}, {decision:null,choice:null,reason:null}]){
    assert.equal((await write({...body,value:{...value,...adjust}})).status,400)
  }
  for(const edited of [{...body,consent:false},{...body,email:'private'},{...body,previous:{}},{...body,raw:[1]}]){
    assert.equal((await write(edited)).status,400)
  }
  assert.equal(job().outcome,null)
  const saved=await write(body)
  assert.equal(saved.status,200)
  const previous=saved.data.outcome
  assert.ok(previous.updated>0)
  assert.deepEqual(previous,{...value,updated:previous.updated})
  assert.equal(job().opened,null)
  assert.deepEqual((await list('owner'))[0].outcome,previous)
  assert.deepEqual(await list('other'),[])
  const both={...body,previous,value:{decision:'stop',reason:'risk',choice:null,issue:'source',subject:2}}
  const {data:{outcome:changed}}=await write(both)
  assert.equal(changed.subject,2)
  assert.equal(changed.decision,'stop')
  assert.equal((await write(both)).status,409)
  assert.equal((await write({id,previous},'owner','DELETE')).status,409)
  assert.equal((await write({id,previous:changed},'other','DELETE')).status,409)
  assert.equal((await write({id,previous:changed},'owner','DELETE')).status,200)
  assert.equal(job().outcome,null)
  const correction={...body,value:{decision:null,reason:null,choice:null,issue:'identity',subject:1}}
  assert.equal((await write(correction)).status,200)
  for(const k of ['report','delivered','attempts','expires','order_id','scope','usd','plan'])assert.equal(job()[k],original[k])
  assert.equal(run.mock.callCount(),1)
  assert.equal(db.prepare('SELECT attempts FROM agent_usage').get().attempts,1)
  db.exec('UPDATE agent_briefs SET expires=1')
  assert.equal((await write({id,previous:JSON.parse(job().outcome)},'owner','DELETE')).status,409)
  assert.deepEqual(await list('owner'),[])
  await send('DELETE',{id})
  assert.equal(job(),undefined)
})

test('recheck requires owner opt-in and a pinned delivery, deduplicates UTC days and supports deletion',async t=>{
  const {db,job,run,list,send,body,env,activate,selection}=selectedFixture(t)
  await send('POST',body)
  const id=job().id,check=(method='POST',payload={id,consent:true},user='owner',origin=host)=>send(method,payload,user,origin,'recheck')
  assert.equal((await check()).status,409)
  activate()
  assert.equal((await pump(env)).delivered,1)
  await list('owner')
  const before=job(),used=run.mock.callCount()
  assert.equal((await check('GET')).status,405)
  assert.equal((await check('POST',undefined,'guest')).status,401)
  assert.equal((await check('POST',undefined,'other')).status,409)
  assert.equal((await check('POST',undefined,'owner','https://example.org')).status,403)
  for(const input of [{id},{id,consent:'yes'},{id,consent:true,selection},{id,consent:false}]){
    assert.equal((await check('POST',input)).status,400)
  }
  const count=()=>db.prepare('SELECT count(*) AS n FROM brief_rechecks').get().n
  assert.equal(count(),0)
  for(let i=0;i<2;i++){
    const {status,data}=await check()
    assert.equal(status,200)
    assert.equal(data.state,'same')
    assert.deepEqual(data.selection,selection)
    assert.deepEqual(data.rows.map(r=>r.after.name),['Firm 3','Firm 1','Firm 4'])
    assert.ok(data.rows.every(r=>r.changes.length===0&&!r.tracking&&!r.releases.length))
    const [item]=await list('owner')
    assert.equal(item.lastCheck,data.checked)
    assert.equal(item.reviewedFrom,before.delivered)
    assert.equal(count(),1)
  }
  assert.deepEqual(job(),before)
  assert.equal(run.mock.callCount(),used)
  await check('DELETE',{id},'other')
  assert.equal(count(),1)
  await check('DELETE',{id})
  assert.equal(count(),0)
  assert.deepEqual(job(),before)
  await check()
  assert.equal((await send('DELETE',{id})).status,200)
  assert.equal(count(),0)
})

test('recheck separates new evidence from date changes, blocks identity drift and never silently substitutes',async t=>{
  const {db,job,send,body,env,activate}=selectedFixture(t)
  await send('POST',body);activate();await pump(env)
  const id=job().id,check=()=>send('POST',{id,consent:true},'owner',host,'recheck')
  db.exec(`UPDATE directory_profiles SET version='v-23',checked='2026-12-26';
    UPDATE directory_meta SET version='v-23',stats=json_set(stats,'$.revision','v-23')`)
  const fresh=await check()
  assert.equal(fresh.data.state,'same')
  assert.equal(fresh.data.selection.revision,'v-23')
  assert.equal(fresh.data.original,'v-22')
  db.exec(`UPDATE directory_profiles SET links=json_set(links,'$[0].source','https://www.ycombinator.com/companies/firm-new') WHERE id='yc-1'`)
  const updated=await check()
  assert.equal(updated.data.state,'changed')
  assert.ok(updated.data.rows[1].changes.includes('source'))
  for(const [change,state] of [
    ["name='New Name'",'replaced'],
    ["name='Firm 1',website='https://else.test/'",'replaced'],
    ["website='https://firm1.test/',status='Acquired'",'unavailable'],
    ["website=NULL",'unavailable']
  ]){
    db.exec("UPDATE directory_profiles SET "+change+" WHERE id='yc-1'")
    const {data}=await check()
    assert.equal(data.state,state)
    assert.equal(data.rows,undefined)
    assert.equal(data.selection,undefined)
  }
  db.exec("UPDATE agent_briefs SET report=json_set(report,'$.matches[0].name','Tampered')")
  assert.equal((await check()).status,409)
  db.exec("UPDATE agent_briefs SET expires=unixepoch()-1")
  assert.equal((await check()).status,409)
})

test('only reviewed feeds and release links strictly after the delivery date are presented',async t=>{
  const {db,job,send,body,env,activate}=selectedFixture(t)
  body.question='产品团队想比较这三家公司，有哪些具体能力需要验证？'
  body.selection.ids[0]='org-browser-use-com'
  db.exec(`UPDATE directory_profiles SET id='org-browser-use-com',slug='org-browser-use-com',name='Browser Use',
    summary='为开发者提供可由 AI 智能体操控的云浏览器和网页任务执行服务。',website='https://browser-use.com/',
    links='[{"kind":"core","label":"精研资料","source":"https://browser-use.com/","externalId":"org-browser-use-com"},{"kind":"yc","source":"https://www.ycombinator.com/companies/browser-use","label":"YC · Winter 2025","externalId":"30341","year":2025,"batch":"W25"}]' WHERE id='yc-3';
    INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
    VALUES('browser-use','Browser Use','https://browser-use.com/','browser-use.com','research','coding','https://browser-use.com/','curated',CURRENT_DATE)`)
  assert.equal((await send('POST',body)).status,201);activate();await pump(env)
  db.exec('UPDATE agent_briefs SET created=created-172800,delivered=delivered-172800')
  const add=db.prepare(`INSERT INTO source_news(domain,version,title,url,date,feed,observed)
    VALUES('browser-use.com',?,'ignored',?,date('now',?),'https://api.github.com/repos/browser-use/browser-use/releases',unixepoch())`)
  const prefix='https://github.com/browser-use/browser-use/releases/tag/v'
  add.run('1.0.0',prefix+'1.0.0','-2 days')
  add.run('1.0.1',prefix+'1.0.1','+1 day')
  add.run('1.0.2',prefix+'1.0.2','-1 day')
  add.run('1.0.3',prefix+'1.0.5','-1 day')
  add.run('1.0.4','https://github.com/example/browser-use/releases/tag/v1.0.4','-1 day')
  const {data}=await send('POST',{id:job().id,consent:true},'owner',host,'recheck')
  assert.equal(data.state,'changed')
  assert.ok(data.rows[0].tracking)
  assert.deepEqual(data.rows.map(r=>r.releases.map(s=>s.version)),[['1.0.2'],[],[]])
})

// Public rows frozen from exports/venturescope.sqlite. This runs entirely in memory.
// The account, entitlement and model output below are synthetic. No payment occurs.
import {trialPrompt} from '../public/trial-prompts.js'
const trialRows=[
  ['org-decisionslab-io','Decisions Lab','https://www.decisionslab.io','decisionslab.io',
    '用 AI 模拟潜在买家，帮助产品团队在上市前开展市场调研。',
    'https://appworks.tw/appworks-demo-day-32-x-wistron-demo-day-10/','2026-12-24'],
  ['conveo','Conveo','https://conveo.ai/','conveo.ai',
    '为品牌和产品团队主持 AI 视频访谈，归纳消费者在购买决策与使用体验中的反馈。',
    'https://conveo.ai/insights/conveo-raises-5-3m-to-revolutionize-market-research-with-ai-powered-video-interviews','2026-12-25'],
  ['org-feedbackintelligence-ai','Feedback Intelligence','https://www.feedbackintelligence.ai/','feedbackintelligence.ai',
    '通过分析大模型产品的使用记录，帮助开发团队发现用户需求和助手的失误。',
    'https://skydeck.berkeley.edu/batch19/','2026-12-25']
]
function trialFixture(t,locale,stage){
  const f=fixture(t)
  const insert=f.db.prepare(`INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
    VALUES(?,?,?,?,?,'research',?,'curated',?)`)
  for(const row of trialRows)insert.run(...row)
  const body={question:trialPrompt(stage,locale==='zh'),locale,source:locale==='zh'?'direct':'trial',
    role:'founder',buyer:'exploring',days:90,volume:1}
  return {...f,body}
}
for(const locale of ['en','zh'])for(const stage of ['setup','value','tie','full','teamwork','card']){
  test('trial handoff (simulated entitlement and AI) '+locale+' '+stage+' delivers only to the owner',async t=>{
    const {body,send,job,activate,list,run,env}=trialFixture(t,locale,stage)
    const synthetic=locale==='en'?{
      position:'Start by interviewing volunteers about the last task they attempted.',
      workflow:'Review consented activity records with the person who performed the task.',
      experiment:'For 14 days compare completed tasks across two consenting groups.',
      pivot:'If completion stays flat, narrow the test to one use case.'
    }:{
      position:'先请自愿参与的用户复盘最近一次试用任务。',
      workflow:'请用户对照已获授权的行为记录人工确认操作步骤。',
      experiment:'在接下来 14 天对比两组用户的实际任务完成率。',
      pivot:'如果完成率没有提高，就缩小到一个场景重新测试。'
    }
    run.mock.mockImplementation(async()=>({response:{...synthetic,priority:[1,2,3]}}))
    const preview=await send('PREVIEW',body,'guest')
    assert.equal(preview.status,200)
    const q=preview.data
    assert.deepEqual([q.plan,q.usd,q.qualified,q.discovery],['team',199,false,true])
    assert.deepEqual(q.examples.map(c=>c.source).sort(),trialRows.map(row=>row[5]).sort())
    assert.equal(job(),undefined)
    const saved=await send('POST',{...body,consent:true})
    assert.equal(saved.status,201)
    assert.equal(saved.data.status,'waiting')
    assert.equal(job().question,body.question)
    assert.equal(job().qualified,0)
    activate('other')
    assert.equal((await pump(env)).delivered,0)
    assert.equal(run.mock.callCount(),0)
    assert.equal((await list('owner'))[0].report,null)
    const order=activate('owner')
    assert.equal((await pump(env)).delivered,1)
    assert.equal((await pump(env)).delivered,0)
    assert.equal(run.mock.callCount(),1)
    assert.equal(job().order_id,order)
    const request=run.mock.calls[0].arguments[1]
    const input=JSON.parse(request.messages.find(m=>m.role==='user').content)
    assert.equal(input.question,body.question)
    assert.deepEqual(input.candidates.map(c=>c.activity).sort(),q.examples.map(c=>c.summary).sort())
    assert.equal((await send('GET',{},'guest')).status,401)
    assert.deepEqual(await list('other'),[])
    assert.equal(job().opened,null)
    const [item]=await list('owner')
    assert.deepEqual([item.id,item.status,item.locale,item.question],[saved.data.id,'delivered',locale,body.question])
    assert.deepEqual(item.report.matches,q.examples)
    for(const [key,value] of Object.entries(synthetic))assert.equal(item.report.strategy[key],value)
    assert.equal(item.report.trial?.stage,stage)
    assert.equal(item.report.trial.decision,q.focus)
    assert.equal(item.report.guide,undefined)
    for(const key of ['decision','experiment','metric']){
      const text=item.report.trial[key]
      assert.match(text,locale==='en'?/[A-Za-z]{3}/:/[\u4e00-\u9fff]/,key)
      if(locale==='en')assert.doesNotMatch(text,/[\u4e00-\u9fff]/,key)
    }
  })
}
for(const [kind,mutation] of [
  ['missing',"DELETE FROM companies WHERE slug='conveo'"],
  ['changed',"UPDATE companies SET source='https://example.org/other' WHERE slug='conveo'"]
]){
  test('trial handoff rejects English quotes and saves with a '+kind+' source',async t=>{
    const {db,send,body,run,job}=trialFixture(t,'en','value')
    assert.equal((await send('PREVIEW',body,'guest')).status,200)
    db.exec(mutation)
    const blocked=await send('PREVIEW',body,'guest')
    assert.equal(blocked.status,422)
    for(const key of ['usd','plan','examples'])assert(!Object.hasOwn(blocked.data,key))
    assert.equal((await send('POST',{...body,consent:true})).status,422)
    assert.equal(job(),undefined)
    assert.equal(run.mock.callCount(),0)
  })
}

test('queue wait shows only verified owner allowance, with no attempt charged for deferral',async t=>{
  const {db,send,list,activate,run,env,job,users}=fixture(t)
  const id=activate()
  db.prepare('UPDATE billing_orders SET paid_until=unixepoch()+172800 WHERE id=?').run(id)
  db.prepare('INSERT INTO agent_usage(scope,account_id,attempts) VALUES(?,?,24)').run(scope,users.owner.id)
  // A larger volume suggests Studio. The subscriber actually has Team.
  assert.equal((await send('POST',{...submission,volume:25})).status,201)
  const before=job()
  assert.equal(before.status,'queued')
  assert.equal(before.attempts,0)
  assert.equal(before.plan,'studio')
  const [item]=await list()
  const midnight=db.prepare("SELECT unixepoch('now','start of day','+1 day') n").get().n
  assert.deepEqual(item.wait,{kind:'allowance',until:midnight})
  assert.doesNotMatch(JSON.stringify(item),/wait_kind|wait_until|order_id|attempts|next_attempt|lease|error|subscription|price_team/)
  assert.deepEqual(await list('other'),[])
  assert.equal((await send('GET',{},'guest')).status,401)
  await pump(env)
  assert.deepEqual(job(),before)
  assert.equal(run.mock.callCount(),0)
  assert.equal(db.prepare('SELECT attempts FROM agent_usage').get().attempts,24)
  db.exec("UPDATE agent_usage SET day=date('now','-1 day')")
  assert(!Object.hasOwn((await list())[0],'wait'))
  db.exec('UPDATE agent_briefs SET next_attempt=unixepoch()')
  assert.equal((await pump(env)).delivered,1)
  assert.equal(run.mock.callCount(),1)
  assert(!Object.hasOwn((await list())[0],'wait'))
})

test('queue wait omits stale, unrelated or inconsistent evidence for allowance deferral',async t=>{
  const {db,send,list,activate,users}=fixture(t)
  activate('owner',scope,'studio')
  db.exec('UPDATE billing_orders SET paid_until=unixepoch()+172800')
  db.prepare('INSERT INTO agent_usage(scope,account_id,attempts) VALUES(?,?,240)').run(scope,users.owner.id)
  await send('POST',submission)
  // A Team quote must never lower the actual Studio limit.
  assert.equal((await list())[0].wait.kind,'allowance')
  for(const sql of [
    'UPDATE agent_usage SET attempts=24',
    "UPDATE agent_usage SET scope='other'",
    "UPDATE billing_orders SET price='price_changed'",
    "UPDATE billing_orders SET status='canceled'",
    'UPDATE billing_orders SET paid_until=(SELECT next_attempt FROM agent_briefs)',
    'UPDATE agent_briefs SET next_attempt=unixepoch()',
    'UPDATE agent_briefs SET next_attempt=next_attempt+1',
    'UPDATE agent_briefs SET expires=next_attempt',
    "UPDATE agent_briefs SET status='failed'",
    "UPDATE agent_briefs SET error='private_unknown'",
    "UPDATE agent_briefs SET lease='private_token'",
    'UPDATE agent_briefs SET attempts=3'
  ]){
    db.exec('SAVEPOINT snapshot')
    db.exec(sql)
    const [item]=await list()
    assert(!Object.hasOwn(item,'wait'),sql)
    assert.doesNotMatch(JSON.stringify(item),/wait_kind|wait_until|private_unknown|private_token|allowance/)
    db.exec('ROLLBACK TO snapshot; RELEASE snapshot')
  }
})

test('queue wait exposes bounded retry time only during a scheduled generation backoff',async t=>{
  const {db,send,list,activate,run,env,job}=fixture(t)
  await send('POST',submission)
  assert(!Object.hasOwn((await list())[0],'wait'))
  activate()
  db.exec("UPDATE agent_briefs SET status='queued'")
  assert(!Object.hasOwn((await list())[0],'wait'))
  run.mock.mockImplementation(async()=>{throw Error('private exception')})
  for(let i=1;i<=3;i++){
    await pump(env)
    const row=job(),[item]=await list()
    assert.equal(run.mock.callCount(),i)
    assert.doesNotMatch(JSON.stringify(item),/private exception|generation|lease|attempts|wait_kind|wait_until|next_attempt/)
    assert.deepEqual(await list('other'),[])
    if(i===3){
      assert.equal(item.status,'failed')
      assert(!Object.hasOwn(item,'wait'))
      break
    }
    assert.deepEqual(item.wait,{kind:'retry',until:row.next_attempt})
    db.exec('UPDATE agent_briefs SET next_attempt=unixepoch()+301')
    assert(!Object.hasOwn((await list())[0],'wait'))
    db.exec('UPDATE agent_briefs SET next_attempt=unixepoch()')
    assert(!Object.hasOwn((await list())[0],'wait'))
  }
})

// The preview labels the three evidence columns A/B/C. The model may change
// the recommendation, but its priority must not move any of those columns.
for(const locale of ['zh','en'])for(const stage of ['review','teamwork']){
  test('trial evidence order '+locale+' '+stage+' survives reverse model priority in report and CSV',async t=>{
    const {body,send,activate,run,list,env}=trialFixture(t,locale,stage)
    const en=locale==='en'
    const strategy=en?{
      position:'Interview volunteers who attempted the same task during their trial.',
      workflow:'Ask each participant to reconstruct the last step from authorized records.',
      experiment:'Compare completed tasks across two groups for 14 days.',
      pivot:'If only invitation clicks increase, stop expanding the test.'
    }:{
      position:'访谈试用期间主动尝试过同一项任务的用户。',
      workflow:'请每位参与者对照已获授权的操作记录复盘最后一步。',
      experiment:'用 14 天对比两组用户真正完成任务的比例。',
      pivot:'如果只有邀请点击量上升，就暂停扩大试验。'
    }
    run.mock.mockImplementation(async()=>({response:{...strategy,priority:[3,2,1]}}))
    const preview=await send('PREVIEW',body,'guest')
    assert.equal(preview.status,200)
    assert.equal(preview.data.discovery,true)
    const {examples}=preview.data
    assert.equal(examples.length,3)
    assert.equal((await send('POST',{...body,consent:true})).status,201)
    activate()
    assert.equal((await pump(env)).delivered,1)
    const [item]=await list()
    assert.deepEqual(item.report.strategy,strategy)
    assert.equal(item.report.trial?.stage,stage==='teamwork'?'teamwork':undefined)
    const rows=trialCSV(item,en).split('\r\n')
    const columnValues=row=>row.split('","').slice(-3).map(value=>value.replace(/"$/,''))
    const fromEvidence=label=>columnValues(rows.find(row=>row.startsWith(en?'"Public evidence","'+label+'"':'"公开资料","'+label+'"')))
    assert.deepEqual({
      report:item.report.matches.map(m=>m.name),
      columns:columnValues(rows[0]),
      sources:fromEvidence(en?'Source URL':'来源'),
      checked:fromEvidence(en?'Source checked':'资料核对日')
    },{
      report:examples.map(m=>m.name),
      columns:examples.map(m=>m.name),
      sources:examples.map(m=>m.source),
      checked:examples.map(m=>m.checked)
    })
    assert.deepEqual(item.report.matches,examples)
    if(!en&&stage==='review')assert.deepEqual(item.report.guide.ask,examples.map(m=>m.name+' · '+m.reason))
  })
}

// Keep the search entry's public plan, server preview and the owner-only
// pending quote in agreement, including the first day above the Team limit.
for(const locale of ['zh','en'])for(const [volume,plan,usd,quota] of [[24,'team',199,24],[25,'studio',1490,240]]){
  test('search quote and saved terms '+locale+' '+volume,async t=>{
    const {body,send,list,db,run}=trialFixture(t,locale,'card')
    const draft={...body,volume,plan:'untrusted',usd:5,quota:2}
    const preview=await send('PREVIEW',draft,'guest')
    assert.equal(preview.status,200)
    const offer=preview.data
    assert.deepEqual([offer.plan,offer.usd,offer.quota,offer.qualified],[plan,usd,quota,false])
    assert.equal(offer.examples.length,3)
    const bucket=db.prepare('SELECT source,measured,intent FROM acquisition_daily').all()
    assert.deepEqual(bucket.map(b=>[b.source,b.measured,b.intent]),[[locale==='zh'?'direct':'organic-en-direct',1,0]])
    const saved=await send('POST',{...draft,consent:true})
    assert.equal(saved.status,201)
    const [record]=await list('owner')
    assert.deepEqual([record.id,record.plan,record.receipt?.volume,record.receipt?.quota,record.receipt?.usd,record.status],
      [saved.data.id,plan,volume,quota,usd,'waiting'])
    assert.deepEqual(await list('other'),[])
    assert.equal(run.mock.callCount(),0)
    assert.equal(db.prepare('SELECT count(*) AS n FROM billing_orders').get().n,0)
  })
}
