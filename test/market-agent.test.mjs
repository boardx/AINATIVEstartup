import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,createHash} from 'node:crypto'
import {fixture,day} from './autonomy-fixture.mjs'
import {marketAgent,runMarketAgent} from '../src/market-agent.ts'
import {publishDigest} from '../src/market-digest.ts'
import {blocks} from '../src/cloud-research.ts'
import worker from '../src/index.ts'

const host='https://global-startup.org',url=host+'/venturescope/api/market-agent'
const digest=x=>createHash('sha256').update(x).digest('base64url')
const id='zz-demo'
function company(value,slug=id){
  return {id:slug,key:slug,name:'Fixture '+slug,site:'',flags:1,url:'https://www.ycombinator.com/companies/'+slug,
    pending:false,ai:true,fields:[['业务','工作场景',value,'目录记录']],peers:[]}
}
function setup(t){
  const {DB,db,now}=fixture(t)
  const clock={utc:now}
  db.function('unixepoch',()=>clock.utc)
  db.exec("INSERT INTO directory_meta(id,version,stats) VALUES(1,'r','{}')")
  const limit=async()=>({success:true})
  const env={DB,READ_LIMIT:{limit},WRITE_LIMIT:{limit}}
  function owner(actor='a',keywords='研发，审查',goal='activate'){
    const revision=crypto.randomUUID(),browser=randomBytes(32).toString('base64url'),token=randomBytes(32).toString('base64url')
    const profile={goal,keywords,product:'only-private-label',buyer:'not-for-report'}
    db.prepare('INSERT INTO accounts(id,username) VALUES(?,?)').run(actor,'test-'+actor)
    db.prepare('INSERT INTO account_sessions(browser_hash,token_hash,account_id,expires) VALUES(?,?,?,?)')
      .run(digest(browser),digest(token),actor,now+day*30)
    db.prepare('INSERT INTO market_profiles(account_id,revision,profile) VALUES(?,?,?)').run(actor,revision,JSON.stringify(profile))
    const cookie='__Host-gs-browser='+browser+'; __Secure-gs-session='+token
    const create={actor,previous:null,consent:true,watch:[],revision}
    async function send(method='GET',body={},status=200,extra={},address=url,throughWorker=false){
      const headers={origin:host,'Content-Type':'application/json',cookie,...extra}
      const req=new Request(address,{method,headers,...method==='GET'?{}:{body:JSON.stringify(body)}})
      const r=throughWorker?await worker.fetch(req,env,{}):await marketAgent(req,env,body)
      const data=await r.json()
      assert.equal(r.status,status,JSON.stringify(data))
      assert.equal(r.headers.get('cache-control'),'no-store')
      assert.equal(r.headers.get('cross-origin-resource-policy'),'same-origin')
      if(status===200)assert.equal(data.actor,actor)
      else assert.deepEqual(Object.keys(data),['error'])
      return data
    }
    return {send,create}
  }
  const publish=async(cards,checked=clock.utc)=>{
    const token=crypto.randomUUID()
    const insert=db.prepare("INSERT INTO enrich_blocks(revision,feed,token,bucket,payload) VALUES('r','yc',?,?,?)")
    blocks(cards).forEach((x,i)=>insert.run(token,i,x))
    db.prepare(`INSERT INTO enrich_state(revision,feed,active,checked) VALUES('r','yc',?,?)
      ON CONFLICT(revision,feed) DO UPDATE SET previous=active,active=excluded.active,checked=excluded.checked,issue=NULL`).run(token,checked)
    db.prepare("INSERT INTO enrich_history VALUES('r','yc',?,?,'{}')").run(new Date(checked*1000).toISOString().slice(0,10),checked)
    await publishDigest(DB,'r','yc',token,checked,cards)
  }
  const run=(time=clock.utc)=>runMarketAgent(DB,time)
  return {DB,db,now,env,owner,publish,run,clock}
}
test('agent route requires opt-in, authenticated owner, current profile and same-origin writes',async t=>{
  const {db,owner,run}=setup(t)
  const a=owner(),b=owner('b','')
  assert.deepEqual(await a.send('GET',{},200,{},url,true),{actor:'a',revision:null,enabled:false,history:[],watch:[]})
  await a.send('GET',{},401,{cookie:''})
  await a.send('GET',{},400,{},url+'?owner=b')
  await a.send('GET',{},403,{origin:'https://bad.invalid'})
  await a.send('POST',a.create,403,{origin:''})
  await a.send('POST',a.create,415,{'Content-Type':'text/plain'})
  await a.send('POST',{...a.create,consent:false},403)
  await a.send('POST',{...a.create,revision:crypto.randomUUID()},409)
  await a.send('POST',{...a.create,run:'outreach'},400)
  await a.send('POST',{...a.create,watch:['abc','abc']},400)
  await a.send('POST',{...a.create,watch:['abc@sample.invalid']},400)
  await a.send('POST',{...a.create,watch:['one','two','three','four']},400)
  await a.send('POST',{...a.create,watch:['nonexistent']},400)
  await b.send('POST',a.create,409)
  await b.send('POST',b.create,400)
  await run()
  assert.equal(db.prepare('SELECT count(*) AS n FROM market_agents').get().n,0)
  const conf=await a.send('POST',a.create,200,{},url,true)
  assert.equal(conf.enabled,true)
  assert.equal(conf.profileRevision,a.create.revision)
  assert.equal((await a.send()).profileRevision,a.create.revision)
  assert.equal((await b.send()).enabled,false)
  await a.send('POST',a.create,409)
  const remove={actor:'a',previous:conf.revision,consent:true}
  await b.send('DELETE',remove,409)
  await a.send('DELETE',remove,403,{origin:'https://bad.invalid'})
  await a.send('DELETE',{...remove,consent:false},403)
  const stopped=await a.send('DELETE',remove,200,{},url,true)
  assert.equal(stopped.enabled,false)
  assert(!Object.hasOwn(stopped,'profileRevision'))
  assert.notEqual(stopped.revision,conf.revision)
  await a.send('DELETE',remove,409)
  await a.send('POST',a.create,409)
  assert.equal((await a.send('POST',{...a.create,previous:stopped.revision})).enabled,true)
})
test('bounded daily run, source-linked findings, prior reversal, seven-day retention and immediate opt-out',async t=>{
  const {db,owner,publish,run,clock}=setup(t)
  const a=owner(),b=owner('b','烘焙','sell')
  await publish([company('审批')],clock.utc-day)
  await publish([company('审查')])
  const cfg=await a.send('POST',{...a.create,watch:[id]})
  await b.send('POST',b.create)
  await run(clock.utc-3600)
  await run(clock.utc+3600)
  assert.deepEqual((await a.send()).history,[])
  await Promise.all([run(),run()])
  const reports=(await a.send()).history
  assert.equal(reports.length,1)
  assert.equal(reports[0].state,'change')
  assert.equal(reports[0].checked,clock.utc)
  assert.equal(reports[0].previousChecked,clock.utc-day)
  assert.equal(reports[0].source,company('审查').url)
  assert.equal(reports[0].after,'审查')
  assert.match(reports[0].action,/首次使用/)
  assert.doesNotMatch(JSON.stringify(reports),/only-private-label|not-for-report|研发，审查/)
  assert.equal((await b.send()).history[0].state,'unknown')
  clock.utc+=day
  await publish([company('审批')])
  await run()
  const update=(await a.send()).history
  assert.equal(update.length,2)
  assert.match(update[0].review,/回到原记录/)
  for(let i=0;i<8;i++){clock.utc=(Math.floor(clock.utc/day)+1)*day+23*3600+57*60;await run()}
  const history=(await a.send()).history
  assert.equal(history.length,7)
  assert.equal(history[0].state,'unknown')
  assert(!history.some(c=>c.state==='change'))
  await a.send('DELETE',{actor:'a',previous:cfg.revision,consent:true})
  assert.deepEqual((await a.send()).history,[])
  assert.equal(db.prepare("SELECT history FROM market_agents WHERE account_id='a'").get().history,'[]')
})
test('explicit watch resolves a comparable competitor outside the public top twenty, missing reverts to unknown',async t=>{
  const {owner,publish,run,clock,db}=setup(t)
  const a=owner('a','')
  const rows=word=>Array.from({length:22},(_,i)=>company(word,'aa-'+i))
  await publish([...rows('销售'),company('零售')],clock.utc-day)
  await publish([...rows('销售'),company('采购')])
  await a.send('POST',{...a.create,watch:[id]})
  await run()
  clock.utc+=day
  await publish([...rows('研发'),company('医疗')])
  const digest=db.prepare('SELECT changes,total FROM market_digest ORDER BY checked DESC LIMIT 1').get()
  assert.equal(digest.total,23)
  assert(!JSON.parse(digest.changes).some(s=>s.id===id))
  await run()
  const entry=(await a.send()).history[0]
  assert.equal(entry.state,'change')
  assert.equal(entry.partial,true)
  assert.equal(entry.after,'医疗')
  assert.equal(entry.before,'采购')
  clock.utc+=day
  await publish(rows('开发'))
  await run()
  const missing=(await a.send()).history[0]
  assert.equal(missing.state,'unknown')
  assert.equal(missing.checked,null)
})
test('profile changes and deletion revoke policy and history, a stale worker cannot restore withdrawn consent',async t=>{
  const {db,DB,now,owner,run,publish}=setup(t)
  await publish([company('研发')])
  const a=owner(),b=owner('b')
  await a.send('POST',a.create)
  await b.send('POST',b.create)
  const racedDB={prepare(q){
    if(q.includes('UPDATE market_agents SET history=')){
      db.prepare("UPDATE market_profiles SET profile=NULL,revision=? WHERE account_id='a'").run(crypto.randomUUID())
    }
    return DB.prepare(q)
  }}
  await runMarketAgent(racedDB,now)
  assert.equal((await a.send()).enabled,false)
  assert.equal((await b.send()).history.length,1)
  assert.equal(db.prepare("SELECT count(*) n FROM market_agents WHERE account_id='a'").get().n,0)
  db.prepare("UPDATE market_profiles SET revision=? WHERE account_id='b'").run(crypto.randomUUID())
  await run()
  assert.deepEqual((await b.send()).history,[])
  await b.send('POST',b.create,409)
})
test('missing staging migration is recoverable and does not publish findings',async t=>{
  const {db,run,owner,publish}=setup(t)
  await publish([company('研发')])
  const a=owner()
  await a.send('POST',a.create)
  db.exec('DROP TABLE market_digest')
  await run()
  assert.deepEqual((await a.send()).history,[])
  db.exec('DROP TABLE market_agents')
  await run()
  await a.send('GET',{},503)
})
test('eight account batch cap, second invocation serves the next due account',async t=>{
  const {db,run,owner,publish}=setup(t)
  await publish([company('研发')])
  for(let i=0;i<9;i++){
    const account=owner('test'+i)
    await account.send('POST',account.create)
  }
  const count=()=>db.prepare('SELECT count(*) AS n FROM market_agents WHERE last_day>=0').get().n
  await run()
  assert.equal(count(),8)
  await run()
  assert.equal(count(),9)
})

test('retaining a verified watch does not require a new public change; unverified additions still fail',async t=>{
  const {owner,publish,run,clock}=setup(t)
  const a=owner('a','AI SaaS B2B')
  await a.send('POST',a.create,400)
  await publish([company('审批')],clock.utc-day)
  await publish([company('审查')])
  const cfg=await a.send('POST',{...a.create,watch:[id]})
  await run()
  clock.utc+=day
  await publish([company('审查')])
  const update={...a.create,watch:[id],previous:cfg.revision}
  await a.send('POST',{...update,watch:[id,'not-seen']},400)
  const newer=await a.send('POST',update)
  assert.notEqual(newer.revision,cfg.revision)
  assert.deepEqual(newer.history,[])
  await a.send('POST',update,409)
  await run()
  const report=(await a.send()).history[0]
  assert.notEqual(report.state,'change')
  assert.equal(report.checked,clock.utc)
})
test('keyword targeting affects strategy and never draws a conclusion from failed evidence',async t=>{
  const {owner,publish,run,clock,db}=setup(t)
  const a=owner('a','审查','sell'),b=owner('b','审查','retain')
  await publish([company('审批')],clock.utc-day)
  await publish([company('审查')])
  await a.send('POST',a.create)
  await b.send('POST',b.create)
  await run()
  assert.match((await a.send()).history[0].action,/采购阻碍/)
  assert.match((await b.send()).history[0].action,/续费/)
  clock.utc+=day
  await publish([company('新审查')])
  db.exec("UPDATE enrich_state SET issue='network'")
  clock.utc=Math.floor(clock.utc/day)*day+23*3600+57*60
  await run()
  const latest=(await a.send()).history[0]
  assert.equal(latest.state,'unknown')
  assert.equal(latest.name,'')
  assert.equal(latest.source,'')
  assert.equal(latest.checked,null)
})
test('a prior shift is confirmed only when the very same field is observed in the next generation',async t=>{
  const {clock,run,owner,publish}=setup(t)
  const a=owner('a','')
  await publish([company('销售')],clock.utc-day)
  await publish([company('文档')])
  await a.send('POST',{...a.create,watch:[id]})
  await run()
  clock.utc+=day
  await publish([company('文档')])
  await run()
  const steady=(await a.send()).history[0]
  assert.match(steady.review,/同字段比对中保持/)
  assert.equal(steady.source,company('文档').url)
  assert.notEqual(steady.state,'change')
  clock.utc+=day
  await publish([{...company('文档'),fields:[['现状','YC 状态','Active','目录记录']]}])
  await run()
  const lost=(await a.send()).history[0]
  assert.equal(lost.state,'unknown')
  assert.doesNotMatch(lost.review,/同字段比对中保持/)
})


test('a feed generation with multiple matching companies is consumed once across midnight; new data is retried',async t=>{
  const {db,clock,owner,publish,run}=setup(t)
  clock.utc=Math.floor(clock.utc/day)*day+22*3600+57*60
  const a=owner()
  await a.send('POST',a.create)
  await publish([company('前期'),company('原始','second')],clock.utc-day)
  await publish([company('研发'),company('审查','second')])
  await run()
  const yesterday=await a.send()
  assert.equal(yesterday.history.length,1)
  assert(!Object.hasOwn(yesterday.history[0],'watermarks'))
  clock.utc+=2*3600
  const first=owner('first')
  await first.send('POST',first.create)
  await run()
  assert.deepEqual((await a.send()).history,yesterday.history)
  assert.equal(db.prepare("SELECT last_day FROM market_agents WHERE account_id='a'").get().last_day,Math.floor(clock.utc/day)-1)
  const initial=(await first.send()).history[0]
  assert.equal(initial.checked,clock.utc-7200)
  assert.match(initial.review,/跨日观察/)
  clock.utc+=3600
  await publish([company('新研发'),company('审查','second')])
  await run()
  const today=(await a.send()).history
  assert.equal(today.length,2)
  assert.equal(today[0].checked,clock.utc)
  assert.equal(today[0].after,'新研发')
})
test('a deferred batch cannot starve a ninth account awaiting its first digest',async t=>{
  const {db,clock,owner,publish,run}=setup(t)
  clock.utc=Math.floor(clock.utc/day)*day+22*3600+57*60
  await publish([company('审批')],clock.utc-day)
  await publish([company('审查')])
  for(let i=0;i<9;i++){
    const a=owner('test'+i)
    await a.send('POST',a.create)
  }
  await run()
  clock.utc+=2*3600
  await run()
  assert.equal(db.prepare("SELECT count(*) n FROM market_agents WHERE last_day>=0").get().n,9)
  assert.equal(db.prepare("SELECT count(*) n FROM market_agents WHERE last_day=?").get(Math.floor(clock.utc/day)).n,1)
})


test('core catalog watch before any public change requires published AI identity and gives no false baseline',async t=>{
  const {db,owner,run,clock,publish}=setup(t)
  const a=owner('a','')
  const insert=db.prepare(`INSERT INTO directory_profiles(version,id,name,slug,ai,status,tags,links,checked,search,kinds,stamp,priority)
    VALUES(?,?,'Same Name',?,?,?,'[]','[{}]','2026-12-25','',1,1,1)`)
  insert.run('r',id,id,1,'Active')
  insert.run('other','staging','staging',1,'Active')
  insert.run('r','other-id',id,1,'Active')
  insert.run('r','inactive','inactive',1,'Inactive')
  insert.run('r','non-ai','non-ai',0,'Active')
  const request=watch=>({...a.create,watch})
  await a.send('POST',request([id]),400)
  db.prepare('UPDATE directory_meta SET stats=? WHERE id=1').run(JSON.stringify({revision:'r'}))
  for(const invalid of ['inactive','staging','other-id','non-ai','missing'])
    await a.send('POST',request([id,invalid]),400)
  assert.deepEqual((await a.send('POST',request([id]))).watch,[id])
  clock.utc=Math.floor(clock.utc/day)*day+23*3600+57*60
  await run()
  assert.deepEqual((await a.send()).history.map(x=>x.state),['unknown'])
  clock.utc+=day
  await publish([company('初次核对')])
  await run()
  assert.equal((await a.send()).history[0].state,'unknown')
  clock.utc+=day
  await publish([company('有了新证据')])
  await run()
  const {history}=await a.send()
  assert.deepEqual(history.map(x=>x.state),['change','unknown','unknown'])
  assert.equal(history[0].before,'初次核对')
  assert.equal(history[0].after,'有了新证据')
})

test('directory-only company can be monitored before its first change only on two matching public generations',async t=>{
  const {db,owner,publish,clock}=setup(t)
  const a=owner('a','')
  const row=company('研究')
  const request={...a.create,watch:[id]}
  db.prepare("UPDATE directory_meta SET stats=?").run(JSON.stringify({revision:'r'}))
  const link={kind:'yc',externalId:row.key,source:row.url}
  db.prepare(`INSERT INTO directory_profiles(version,id,name,slug,ai,status,tags,links,checked,search,kinds,stamp,priority)
    VALUES('r',?,?,NULL,1,'Active','[]',?,'2026-12-25','',1,1,1)`).run(id,row.name,JSON.stringify([link]))
  await publish([row],clock.utc-day)
  await a.send('POST',request,400)
  await publish([row])
  for(const bad of [{externalId:'other'},{kind:'speedrun'},{identityConfirmed:false},{source:row.url+'-twin'}]){
    db.prepare("UPDATE directory_profiles SET links=?").run(JSON.stringify([{...link,...bad}]))
    await a.send('POST',request,400)
  }
  assert.equal((await a.send()).enabled,false)
  db.prepare("UPDATE directory_profiles SET links=?").run(JSON.stringify([link]))
  db.exec("UPDATE directory_profiles SET status='Inactive'")
  await a.send('POST',request,400)
  db.exec("UPDATE directory_profiles SET status='Active'")
  assert.deepEqual((await a.send('POST',request,200,{},url,true)).watch,[id])
})

test('private cards keep source watermarks while suppressing historical ambiguous revenue and equivalent amounts',async t=>{
  const {db,owner,run,publish,clock}=setup(t)
  const a=owner()
  await a.send('POST',a.create)
  const old={day:'2026-12-29',state:'change',field:'项目页披露（待核）',before:'$1M ARR',after:'$2M ARR',watermarks:{yc:clock.utc}}
  const equivalent={...old,field:'披露估值（待核）',before:'$1 million',after:'$1.00M'}
  db.prepare('UPDATE market_agents SET history=?').run(JSON.stringify([old,equivalent]))
  assert.equal((await a.send()).history.length,0)
  await publish([company('开发')],clock.utc-day)
  await publish([company('研发')])
  await run()
  assert.ok(!(await a.send()).history.some(x=>x.state==='change'))
  assert.equal(JSON.parse(db.prepare('SELECT history FROM market_agents').get().history).at(-1).watermarks.yc,clock.utc)
})

test('equivalent ARR spelling confirms one observation without an extra change',async t=>{
  const {owner,publish,clock,run}=setup(t),a=owner('a','')
  const card=v=>({...company(''),fields:[['收入','披露指标（待核）',v,'公司自报线索']]})
  await publish([card('$1M ARR')],clock.utc-day)
  await publish([card('$2M ARR')])
  await a.send('POST',{...a.create,watch:[id]})
  await run()
  clock.utc+=day
  await publish([card('$2 million annual recurring revenue')])
  await run()
  assert.match((await a.send()).history[0].review,/同字段比对中保持/)
})
