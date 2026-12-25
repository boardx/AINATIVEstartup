import { englishCandidates } from './buyer.ts'
import { currentUser } from './accounts.ts'
import { allowances, prices, priceBook, requestScope } from './billing.ts'
import { advise } from './advisor.ts'
import { caseEvidence, cases, decisionFor } from './acquisition.ts'
import { selectPool } from './scope.ts'
import { catalog } from './store.ts'
import { model, reason } from './model.ts'

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}})
const error=(message:string,status=400)=>json({error:message},status)
type Plan=keyof typeof prices
type Book=NonNullable<ReturnType<typeof priceBook>>
type Advice=ReturnType<typeof advise>
type Job={id:string,locale:string,question:string,account_id:string,attempts:number,oid:string,plan:Plan}
function quote(body:Record<string,unknown>){
  const {role,buyer,days,volume}=body
  const question=typeof body.question==='string'?body.question.trim():''
  if(question.length<10||question.length>600||question.includes('\0')||[...question].length<10||
    typeof role!=='string'||!['product','founder','investor','other'].includes(role)||
    typeof buyer!=='string'||!['owner','sponsor','exploring'].includes(buyer)||
    typeof days!=='number'||![30,90,180].includes(days)||
    typeof volume!=='number'||!Number.isInteger(volume)||volume<1||volume>allowances.studio)return
  const locale=body.locale==='en'?'en':'zh'
  const referral=typeof body.referral==='string'&&/^[a-f0-9]{24}$/.test(body.referral)&&body.campaign==='invited'?body.referral:null
  const campaign=referral?'invited':'organic'
  const source=typeof body.source==='string'&&(Object.hasOwn(cases,body.source)||(locale==='en'&&['market','research'].includes(body.source)))?body.source:'direct'
  const plan:Plan=volume<=allowances.team?'team':'studio'
  const qualified=role!=='other' && buyer!=='exploring' && days<=90
  return {question,source,campaign,referral,locale,role,buyer,days,volume,plan,usd:prices[plan]/100,qualified}
}

export function count(db:D1Database,source:string,field:'visits'|'previews'){
  return db.prepare(`INSERT INTO acquisition_daily(source,${field}) VALUES(?,1)
    ON CONFLICT(day,source) DO UPDATE SET ${field}=${field}+1`).bind(source).run().catch(()=>console.warn({event:'counter_failed'}))
}
export async function research(db:D1Database,question:string,english=false) {
  const {pool}=selectPool(question,(await catalog(db)).filter(c=>c.origin==='curated'))
  if(english)return englishCandidates(question,pool)
  const result=advise(question,pool)
  const topic=decisionFor(result.matches.slice(0,3).map(m=>m.company.name))
  if(topic){
    result.matches=result.matches.slice(0,3)
    for(const {company} of result.matches){
      const detail=caseEvidence[topic.key].find(c=>c.name===company.name)!
      Object.assign(company,detail,{checked:topic.checked})
    }
  }
  return result
}
function evidence(data:Advice) {
  return data.matches.map(({company:{name,summary,source,checked},reason})=>({name,summary,source,checked,reason}))
}
const access=`o.scope=? AND o.status='active' AND o.paid_until>unixepoch() AND length(o.subscription)>0 AND
  ((o.plan='team' AND o.price=?) OR (o.plan='studio' AND o.price=?))`
const args=(book:Book)=>[book.scope,book.team,book.studio]
const join=`JOIN billing_orders o ON o.scope=b.scope AND o.account_id=b.account_id AND (b.order_id IS NULL OR b.order_id=o.id)`
const due=`b.expires>unixepoch() AND b.next_attempt<=unixepoch() AND b.attempts<3 AND
 (b.status IN ('waiting','queued') OR (b.status='running' AND b.lease_until<=unixepoch()))`
const owned=`id=? AND lease=? AND status='running'`
async function processJob(env:Env,book:Book,job:Job) {
  const {DB:db}=env
  const token=crypto.randomUUID()
  const lock=await db.prepare(`UPDATE agent_briefs AS b SET status='running',lease=?,lease_until=unixepoch()+180,
      order_id=?,attempts=attempts+1 WHERE b.id=? AND ${due} AND (b.order_id IS NULL OR b.order_id=?)
      AND EXISTS (SELECT 1 FROM billing_orders o WHERE o.id=? AND o.account_id=b.account_id AND o.scope=b.scope AND ${access})
      RETURNING attempts`).bind(token,job.oid,job.id,job.oid,job.oid,...args(book)).first<{attempts:number}>()
  if(!lock)return 'skipped'
  try{
    const slot=await db.prepare(`INSERT INTO agent_usage(scope,account_id)
      SELECT o.scope,o.account_id FROM agent_briefs b ${join} WHERE b.id=? AND b.lease=? AND b.expires>unixepoch()
      AND o.id=? AND o.plan=? AND ${access}
      ON CONFLICT(scope,account_id,day) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts`)
      .bind(job.id,token,job.oid,job.plan,...args(book),allowances[job.plan]).first()
    if(!slot) {
      await db.prepare(`UPDATE agent_briefs SET status='queued',lease=NULL,lease_until=0,attempts=attempts-1,
        next_attempt=unixepoch('now','start of day','+1 day'),error='allowance' WHERE ${owned}`).bind(job.id,token).run()
      return 'deferred'
    }
    const english=job.locale==='en'
    const data=await research(db,job.question,english)
    if(data.matches.length<3||!env.AI)throw Error('No evidence or model')
    const result=await reason(env.AI,job.question,data,english)
    if(JSON.stringify(data.strategy)===JSON.stringify(result.strategy))throw Error('No model contribution')
    const report={engine:model,time:new Date().toISOString(),strategy:result.strategy,matches:evidence(result),guide:english?undefined:decisionFor(result.matches.slice(0,3).map(m=>m.company.name))}
    const saved=await db.prepare(`UPDATE agent_briefs SET report=?,status='delivered',delivered=unixepoch(),
       lease=NULL,lease_until=0,error=NULL WHERE ${owned} AND expires>unixepoch() AND lease_until>unixepoch()
       AND EXISTS (SELECT 1 FROM billing_orders o WHERE o.id=agent_briefs.order_id AND o.account_id=agent_briefs.account_id
         AND o.scope=agent_briefs.scope AND ${access})`)
      .bind(JSON.stringify(report),job.id,token,...args(book)).run()
    if(saved.meta.changes)return 'delivered'
  }catch{/* Persist only a bounded error code. */}
  const final=lock.attempts>=3
  await db.prepare(`UPDATE agent_briefs SET status=?,lease=NULL,lease_until=0,error='generation',
      next_attempt=unixepoch()+? WHERE ${owned}`).bind(final?'failed':'queued',lock.attempts===1?60:300,job.id,token).run()
  return final?'failed':'retried'
}

export async function pump(env:Env,limit=3) {
  const totals={delivered:0,retried:0,failed:0,deferred:0,skipped:0}
  const book=priceBook(env)
  if(!book)return totals
  const db=env.DB
  const abandoned=await db.prepare(`UPDATE agent_briefs SET status='failed',lease=NULL,error='timeout'
    WHERE scope=? AND status='running' AND lease_until<=unixepoch() AND attempts>=3`).bind(book.scope).run()
  totals.failed=abandoned.meta.changes
  const jobs=await db.prepare(`SELECT b.id,b.account_id,b.locale,b.question,b.attempts,o.id AS oid,o.plan
     FROM agent_briefs b ${join} WHERE ${access} AND ${due} ORDER BY b.created,b.id LIMIT ?`)
    .bind(...args(book),limit).all<Job>()
  for(const job of jobs.results)totals[await processJob(env,book,job)]++
  return totals
}
export function wake(env:Env,ctx:ExecutionContext){
  ctx.waitUntil(pump(env,1).catch(()=>console.warn({event:'brief_deferred'})))
}

export async function briefRoute(req:Request,env:Env,ctx:ExecutionContext,path:string,body:Record<string,unknown>){
  const url=new URL(req.url),method=req.method,db=env.DB
  if(method!=='GET'&&req.headers.get('Origin')!==url.origin)return error('请在本站操作。',403)
  const preview=path==='/api/briefs/preview'
  if(preview?method!=='POST':!['GET','POST','DELETE'].includes(method))return error('不支持这种操作。',405)
  const user=preview?null:await currentUser(req,env)
  if(!preview&&!user)return error('请登录后操作。',401)
  const scope=preview?null:requestScope(env,url)
  if(!preview&&!scope)return error('暂未开启订阅简报。',503)
  if(method==='GET'){
    const result=await db.prepare(`SELECT id,question,status,plan,created,expires,report,locale FROM agent_briefs
      WHERE account_id=? AND scope=? AND expires>unixepoch() ORDER BY created DESC,rowid DESC LIMIT 50`)
      .bind(user!.id,scope).all<{id:string,question:string,status:string,plan:string,created:number,report:string|null}>()
    const items=result.results.map(item=>({...item,report:item.status==='delivered'&&item.report?JSON.parse(item.report):null}))
    const ids=items.filter(i=>i.report).map(i=>i.id)
    if(ids.length)await db.prepare(`UPDATE agent_briefs SET opened=unixepoch() WHERE account_id=? AND scope=? AND
      opened IS NULL AND id IN (SELECT value FROM json_each(?))`).bind(user!.id,scope,JSON.stringify(ids)).run()
    return json({items})
  }
  if(method==='DELETE'){
    if(typeof body.id!=='string'||!body.id||body.id.length>64)return error('请输入有效编号。')
    await db.prepare('DELETE FROM agent_briefs WHERE id=? AND scope=? AND account_id=?').bind(body.id,scope,user!.id).run()
    return json({ok:true})
  }
  const q=quote(body)
  if(!q)return error('请填写具体的业务问题、角色、采购计划和每天 1 至 240 次的分析需求。')
  if(!preview&&body.consent!==true)return error('请确认云端保存和自动生成简报。')
  const english=q.locale==='en'
  const examples=evidence(await research(db,q.question,english)).slice(0,3)
  if(examples.length<3)return error(english?'We could not verify three alternatives. Try one of the five supported research topics and include your workflow.':'暂时没找到三家可核对的候选公司。请补充行业、买家与具体任务，或从研究案例开始。',422)
  if(preview){
    ctx.waitUntil(count(db,english?q.campaign+'-en-'+q.source:q.source,'previews'))
    return json({plan:q.plan,usd:q.usd,quota:allowances[q.plan],qualified:q.qualified,examples,
      reason:english?(q.plan==='team'?'Team covers the daily volume you entered.':'Your daily volume exceeds the Team limit of 24 attempts.'):q.plan==='team'?'在两个方案中，Team 已满足你填写的日用量。':'你填写的日用量超过了 Team 的 24 次上限。'})
  }
  await db.prepare('DELETE FROM agent_briefs WHERE account_id=? AND scope=? AND expires<=unixepoch()').bind(user!.id,scope).run()
  const book=priceBook(env)!
  const active=await db.prepare(`SELECT o.id FROM billing_orders o WHERE o.account_id=? AND ${access}`)
    .bind(user!.id,...args(book)).first<{id:string}>()
  const id=crypto.randomUUID(),status=active?'queued':'waiting'
  const saved=await db.prepare(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,source,qualified,plan,usd,status,locale,campaign,referral)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`)
    .bind(id,scope,user!.id,active?.id??null,q.question,q.role,q.buyer,q.days,q.volume,q.source,+q.qualified,q.plan,q.usd,status,q.locale,q.campaign,q.referral).run()
  if(!saved.meta.changes)return error('已有一份简报在等待处理，请先查看或删除。',409)
  if(active)wake(env,ctx)
  return json({id,status},201)
}
