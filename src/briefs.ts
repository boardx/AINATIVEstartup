import { englishCandidates } from './buyer.ts'
import { selectedResearch } from './selection.ts'
import { productGroups, ycProfile } from './reviewed-products.ts'
import { conflictsWithSelection, decisionTask } from './decision-task.ts'
import { ycResearch } from './brief-research.ts'
import { recheck } from './recheck.ts'
import { readOutcome, updateOutcome } from './outcomes.ts'
import { currentUser } from './accounts.ts'
import { allowances, prices, priceBook, requestScope } from './billing.ts'
import { advise } from './advisor.ts'
import {supportInterviews} from './support-interviews.ts'
import { audienceChecks, audienceIdea, audienceTask, inferredBasis } from './audience.ts'
import { founderContext } from './founder-context.ts'
import { caseEvidence, cases, decisionFor } from './acquisition.ts'
import { selectPool } from './scope.ts'
import { catalog } from './store.ts'
import { model, reason } from './model.ts'
import { notices } from './receipts.ts'
import { trialDecision } from './trial-decision.ts'
import { pickLocale, resolveLocale } from './locale.ts'

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}})
const error=(message:string,status=400)=>json({error:message},status)
type Plan=keyof typeof prices
type Book=NonNullable<ReturnType<typeof priceBook>>
type Advice=ReturnType<typeof advise>&{panel?:{key:string,revision:string},discovery?:boolean}
type Job={id:string,locale:string,question:string,account_id:string,attempts:number,oid:string,plan:Plan,
  source:string,selection_snapshot:string|null}
type Selection={revision:string,ids:string[]}
type Snapshot={selection:Selection,data:Advice}
function pinned(job:Pick<Job,'source'|'selection_snapshot'>):Snapshot|undefined{
  if(job.source!=='shortlist'&&!productGroups.some(group=>group.key===job.source)){
    if(job.selection_snapshot)throw Error('Unexpected shortlist')
    return
  }
  if(!job.selection_snapshot)throw Error('Missing shortlist')
  const {data,selection}=JSON.parse(job.selection_snapshot) as Snapshot
  if(job.source!=='shortlist'&&(data.panel?.key!==job.source||data.panel.revision!==selection.revision))
    throw Error('Invalid product group')
  if(!selection?.revision||!Array.isArray(selection.ids)||selection.ids.length!==3||new Set(selection.ids).size!==3||
    data?.matches?.length!==3||!data.matches.every((m,i)=>m.company.slug===selection.ids[i]&&m.company.source.startsWith('https://')))
    throw Error('Invalid shortlist')
  return {selection,data}
}
// Show only the owner's saved terms, selection and version. Never expose
// the prompt context, model input, internal IDs or the snapshot itself.
function receipt(job:Pick<Job,'source'|'selection_snapshot'|'plan'>&{usd:number,volume:number}){
  const {plan,usd,volume}=job
  try{
    const snapshot=pinned(job)
    if(usd!==prices[plan]/100||!Number.isInteger(volume)||volume<1||volume>allowances[plan])return null
    const names=snapshot?.data.matches.map(m=>m.company.name)
    if(names?.some(name=>typeof name!=='string'||!name.trim()||name.length>240))return null
    return {usd,volume,quota:allowances[plan],names,revision:snapshot?.selection.revision}
  }catch{return null}
}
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
  const source=typeof body.source==='string'&&(Object.hasOwn(cases,body.source)||['market','research'].includes(body.source)||(locale==='en'&&['guide-coding','guide-market'].includes(body.source))||
    (locale==='zh'&&/^launch-(coding|refunds|contracts)$/.test(body.source)))?body.source:'direct'
  const plan:Plan=volume<=allowances.team?'team':'studio'
  const qualified=role!=='other' && buyer!=='exploring' && days<=90
  return {question,source,campaign,referral,locale,role,buyer,days,volume,plan,usd:prices[plan]/100,qualified}
}

export function count(db:D1Database,source:string,field:'visits'|'previews'|'insufficient',intent=false){
  const good=Number(field==='previews')
  return db.prepare(`INSERT INTO acquisition_daily(source,visits,previews,measured,insufficient,intent) VALUES(?,?,?,?,?,?)
    ON CONFLICT(day,source) DO UPDATE SET visits=visits+excluded.visits,previews=previews+excluded.previews,
    measured=measured+excluded.measured,insufficient=insufficient+excluded.insufficient,intent=intent+excluded.intent`)
    .bind(source,Number(field==='visits'),good,good,Number(field==='insufficient'),good*Number(intent)).run()
    .catch(()=>console.warn({event:'counter_failed'}))
}
const unsupportedScope=(question:string)=>/20\d\d年?(之前|之后|以前|以后)|以外|除去|总部|位于|坐落于|成立于|成立的|融资额|估值|季度|\b(?:(?:before|after) 20\d\d|headquartered|based in|located in|incorporated in|founded in|valuation|Q[1-4])\b/i.test(question.normalize('NFKC'))
// This comparison is a cross-market review of methods, never a filtered
// directory search. Regional, named-program or mixed-task requests cannot
// silently fall back to this product.
// Both endpoints derive the worksheet type from the question and evidence.
// An edited preview or a client-supplied guide key cannot select a report.
function discoveryPlan(data:Advice|null,question:string,english:boolean){
  const trial=data?.discovery?trialDecision(question,english):undefined
  const interview=!english&&data?.discovery&&!trial?supportInterviews(question,inferredBasis(question)):undefined
  return {trial,interview}
}

export function audienceQuoteAllowed(raw:string){
  const question=raw.normalize('NFKC')
  return question.length>=10&&question.length<=600&&audienceIdea(question)&&
    !unsupportedScope(question)&&!selectPool(question,[]).scope&&!decisionTask(question)&&!conflictsWithSelection(question)&&
    !/只看|仅限|仅看|限于|欧洲|亚洲|北美|美国|中国|拉美|中东|非洲|大洋洲|英国|日本|新加坡|加拿大|澳洲|入选|投过|投了|获投|融资轮|20\d{2}年|\b(?:U\.?S\.?A?|UK|EU|European?|Asian?|American?|China|Canada|only)\b/i.test(question)
}
// Translations for the reviewed records. Do not transfer claims to a new
// company, a name collision or a changed source during catalogue refresh.
const trialMethods=new Map([
  ['org-decisionslab-io',{name:'Decisions Lab',source:'https://appworks.tw/appworks-demo-day-32-x-wistron-demo-day-10/',
    summary:'Simulates potential buyers for pre-launch product research.',
    reason:'Use simulated objections to write interview questions. Count only real user behavior as evidence.'}],
  ['conveo',{name:'Conveo',source:'https://conveo.ai/insights/conveo-raises-5-3m-to-revolutionize-market-research-with-ai-powered-video-interviews',
    summary:'Runs AI video interviews about purchase decisions and product experiences.',
    reason:'Ask volunteers to reconstruct the last task they tried. Check conclusions against what they actually did.'}],
  ['org-feedbackintelligence-ai',{name:'Feedback Intelligence',source:'https://skydeck.berkeley.edu/batch19/',
    summary:'Analyzes usage records from language model products to identify user needs and assistant errors.',
    reason:'If you have permission to examine usage records, compare the observed steps with the interview. Keep missing events separate.'}]
])
export async function research(db:D1Database,question:string,english=false):Promise<Advice> {
  question=question.normalize('NFKC')
  const task=decisionTask(question)
  const empty=()=>advise(question,[])
  const {scope}=selectPool(question,[])
  const yc=scope.split(' / ').includes('YC')
  if(unsupportedScope(question))return empty()
  const trial=/\btrials?\b/i.test(question)&&/\binterviews?\b/i.test(question)&&/\b(?:activation|activated|paying|paid|payment|renewals?)\b/i.test(question)
  if(!task&&!scope&&(!english||trial)&&audienceQuoteAllowed(question)){
    const advice=advise(question,selectPool(question,await catalog(db)).pool)
    const context=founderContext(question,advice)
    if(advice.subject||!context.ready||context.task!==audienceTask)return empty()
    const three=audienceChecks(advice.matches.map(m=>m.company))
    if(three.length!==3||new Set(three.map(c=>c.name)).size!==3||new Set(three.map(c=>c.source)).size!==3)return empty()
    const matches=advice.matches.filter(m=>three.includes(m.company))
    if(english){
      if(matches.length!==3||new Set(matches.map(m=>m.company.slug)).size!==3)return empty()
      for(const m of matches){
        const reviewed=trialMethods.get(m.company.slug)
        if(!reviewed||reviewed.name!==m.company.name||reviewed.source!==m.company.source||!m.company.checked)return empty()
        m.company={...m.company,summary:reviewed.summary}
        m.reason=reviewed.reason
      }
    }
    return {...advice,discovery:true,matches}
  }
  const group=productGroups.find(g=>g.key===task)
  if(group){
    const program=ycProfile(group.companies[0].profile)?'YC':'a16z'
    if(scope&&!scope.split(' / ').some(s=>s===program||s===program+' speedrun'))return empty()
    if(scope&&scope.split(' / ').some(v=>v!==program&&v!==program+' speedrun'&&!/^(?:20\d\d|SR\d{3}|[WPSF]\d\d)$/.test(v)))return empty()
    const manifest=await db.prepare("SELECT version FROM directory_meta WHERE id=1 AND version=json_extract(stats,'$.revision')").first<{version:string}>()
    if(manifest){
      const selection={ids:group.companies.map(p=>p.id),revision:manifest.version}
      const data=await selectedResearch(db,question,english,selection,false)
      if(!data)return empty()
      const valid=selectPool(question,data.matches.map(m=>m.company)).pool
      if(valid.length!==3)return empty()
      return {...data,panel:{key:group.key,revision:manifest.version}}
    }
  }
  // Keep narrow YC tasks that have independent activity labels. A cohort
  // restriction cannot fall through to unscoped, editorial alternatives.
  if(!task&&!(yc&&!english&&/电话接听|语音合成|销售线索|招聘筛选|医疗编码|理赔|对账/.test(question)
    &&!/不要|除外|不做|不是|不需要|排除|不含|无需/.test(question)))return empty()
  const {pool}=selectPool(question,(await catalog(db)).filter(c=>c.origin==='curated'))
  if(yc&&!english)return ycResearch(db,question,pool,scope)
  if(!task||group)return empty()
  const data=englishCandidates(question,pool,task,english)
  if(!english&&Object.hasOwn(caseEvidence,task)){
    const topic=decisionFor(data.matches.map(m=>m.company.name))
    if(!topic)return empty()
    data.matches.forEach((match,i)=>{match.reason=topic.ask[i]??match.reason})
  }
  return data
}
function evidence(data:Advice) {
  return data.matches.map(({company:{name,summary,source,documentation,checked},reason})=>({name,summary,source,documentation,checked,reason}))
}
// A buyer can compare a mixed selection for exploration. When the question
// names a specific workflow, each selected company needs evidence of it.
function coversTask(data:Advice,question:string){
  const task=decisionTask(question)
  if(unsupportedScope(question)||conflictsWithSelection(question))return false
  const normalized=question.normalize('NFKC').toLowerCase()
  if(/\b(?:exclud(?:e|ing)|omit|except|without)\b|排除|不要|不考虑|不含|剔除/.test(normalized)&&
    data.matches.some(m=>normalized.includes(m.company.name.normalize('NFKC').toLowerCase())))return false
  const scoped=selectPool(normalized,data.matches.map(m=>m.company))
  const labels=scoped.scope.split(' / ')
  if(labels.includes('YC')&&labels.some(s=>s.startsWith('a16z'))&&
    (!scoped.pool.some(c=>c.cohorts?.some(l=>l.program.startsWith('Y Combinator')))||
     !scoped.pool.some(c=>c.cohorts?.some(l=>l.program.startsWith('a16z ')))))return false
  if(scoped.scope&&scoped.pool.length!==3)return false
  if(!task)return true
  const group=productGroups.find(g=>g.key===task)
  return data.matches.every(({company:c})=>{
    if(group?.companies.some(p=>p.id===c.slug&&p.source===c.documentation&&c.source===p.profile))return true
    if(c.documentation)return false
    const entry=caseEvidence[task]?.find(m=>m.name===c.name)
    if(entry)return entry.source===c.source
    if(task==='research'&&['Harmonic','Dealroom','Crunchbase','Tracxn'].includes(c.name))return true
    if(task==='market'&&['Harmonic','Trissino','Extruct AI'].includes(c.name))return true
    return decisionTask(c.summary)===task
  })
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
    const snapshot=pinned(job)
    const data=snapshot?.data??await research(db,job.question,english)
    if(data.matches.length<3||!env.AI)throw Error('No evidence or model')
    const {trial,interview}=discoveryPlan(data,job.question,english)
    const input=interview?{...data,strategy:{...data.strategy,position:interview.decision,workflow:interview.ask.join(' '),experiment:interview.steps.join(' '),pivot:interview.gate}}:trial?{...data,strategy:{...data.strategy,experiment:trial.experiment,workflow:trial.decision}}:data
    const result=await reason(env.AI,job.question,input,english)
    if(JSON.stringify(input.strategy)===JSON.stringify(result.strategy))throw Error('No model contribution')
    // Keep the worksheet aligned with the three methods shown in the preview.
    // The model can prioritize actions without reassigning the evidence columns.
    const ordered=snapshot?.data??(data.discovery?data:result)
    const report={engine:model,time:new Date().toISOString(),strategy:result.strategy,
      revision:snapshot?.selection.revision,matches:evidence(ordered),
      trial,guide:english||trial?undefined:interview?{
        key:'support-interviews',decision:interview.decision,ask:interview.ask,steps:interview.steps,pass:interview.gate
      }:data.discovery?{
        key:'audience',
        decision:'用同一份创业项目介绍，比较模拟、访谈和行为分析能否帮助团队选出下一批值得验证的客户。',
        ask:ordered.matches.map(m=>m.company.name+' · '+m.reason),
        steps:['先记下创始人最想访谈的两类人和排序，隐藏后续试点结果。','用同一份授权材料分别推荐访谈对象，记录每次排序的证据和反例。','两周后对照两组实际完成访谈、启动试点和付款的人数。模拟回答单列。'],
        pass:'建议只在同样访谈预算下获得更多真实付费试点时扩大使用。样本太少就继续对照，不把模拟意愿算作成交。'
      }:decisionFor(result.matches.slice(0,3).map(m=>m.company.name))}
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
  await notices(env,book,limit!==1)
  const db=env.DB
  const abandoned=await db.prepare(`UPDATE agent_briefs SET status='failed',lease=NULL,error='timeout'
    WHERE scope=? AND status='running' AND lease_until<=unixepoch() AND attempts>=3`).bind(book.scope).run()
  totals.failed=abandoned.meta.changes
  const jobs=await db.prepare(`SELECT b.id,b.account_id,b.locale,b.question,b.attempts,b.source,b.selection_snapshot,o.id AS oid,o.plan
     FROM agent_briefs b ${join} WHERE ${access} AND ${due} ORDER BY b.created,b.id LIMIT ?`)
    .bind(...args(book),limit).all<Job>()
  for(const job of jobs.results)totals[await processJob(env,book,job)]++
  if(totals.delivered)await notices(env,book)
  return totals
}
export function wake(env:Env,ctx:ExecutionContext){
  ctx.waitUntil(pump(env,1).catch(()=>console.warn({event:'brief_deferred'})))
}

export async function briefRoute(req:Request,env:Env,ctx:ExecutionContext,path:string,body:Record<string,unknown>){
  const url=new URL(req.url),method=req.method,db=env.DB
  const locale=resolveLocale(req,'zh',body.locale)
  const err=(zh:string,en:string,status=400)=>error(pickLocale(locale,zh,en),status)
  if(method!=='GET'&&req.headers.get('Origin')!==url.origin)return err('请在本站操作。','Please submit from this site.',403)
  const preview=path==='/api/briefs/preview'
  if(preview?method!=='POST':!['GET','POST','DELETE'].includes(method))return err('不支持这种操作。','Method not allowed.',405)
  const user=preview?null:await currentUser(req,env)
  if(!preview&&!user)return err('请登录后操作。','Please sign in first.',401)
  const scope=preview?null:requestScope(env,url)
  if(!preview&&!scope)return err('暂未开启订阅简报。','Subscription briefs are not currently enabled.',503)
  if(path==='/api/briefs/recheck'){
    if(method!=='POST'&&method!=='DELETE')return err('不支持这种操作。','Method not allowed.',405)
    const result=await recheck(db,scope!,user!.id,body,method==='DELETE',pinned,coversTask,locale)
    return json(result.body,result.status)
  }
  if(path==='/api/briefs/outcome'){
    if(method!=='POST'&&method!=='DELETE')return err('不支持这种操作。','Method not allowed.',405)
    const result=await updateOutcome(db,scope!,user!.id,body,method==='DELETE',locale)
    return json(result.body,result.status)
  }
  if(method==='GET'){
    // A failed slot reservation can also mean access changed. Only describe
    // the wait if the linked subscription and recorded schedule support it.
    // The order's plan governs usage, even when the quote suggested another.
    const book=priceBook(env)!
    const result=await db.prepare(`SELECT id,question,status,plan,created,expires,report,locale,usd,volume,source,outcome,
      next_attempt AS wait_until,
      CASE WHEN status='queued' AND lease IS NULL AND lease_until=0 AND attempts BETWEEN 0 AND 2
        AND next_attempt>unixepoch() AND next_attempt<expires THEN (
          SELECT CASE
            WHEN agent_briefs.error='allowance' AND next_attempt=unixepoch('now','start of day','+1 day')
              AND u.attempts>=CASE o.plan WHEN 'team' THEN ? WHEN 'studio' THEN ? END THEN 'allowance'
            WHEN agent_briefs.error='generation' AND next_attempt<=unixepoch()+
              CASE agent_briefs.attempts WHEN 1 THEN 60 WHEN 2 THEN 300 END THEN 'retry'
          END FROM billing_orders o
          LEFT JOIN agent_usage u ON u.scope=o.scope AND u.account_id=o.account_id AND u.day=CURRENT_DATE
          WHERE o.id=agent_briefs.order_id AND o.account_id=agent_briefs.account_id
            AND o.scope=agent_briefs.scope AND o.paid_until>next_attempt AND ${access}
        ) END AS wait_kind,
      CASE WHEN status='delivered' AND selection_snapshot IS NOT NULL THEN delivered END AS reviewedFrom,
      (SELECT max(checked) FROM brief_rechecks WHERE brief_id=agent_briefs.id) AS lastCheck,
      CASE WHEN status='waiting' THEN selection_snapshot END AS selection_snapshot FROM agent_briefs
      WHERE account_id=? AND scope=? AND expires>unixepoch() ORDER BY created DESC,rowid DESC LIMIT 50`)
      .bind(allowances.team,allowances.studio,...args(book),user!.id,scope)
      .all<Pick<Job,'source'|'selection_snapshot'|'plan'>&{id:string,question:string,status:string,created:number,report:string|null,outcome:string|null,usd:number,volume:number,
        wait_kind:'allowance'|'retry'|null,wait_until:number}>()
    const items=result.results.map(({source,selection_snapshot,usd,volume,outcome,wait_kind,wait_until,...item})=>({...item,
      wait:wait_kind&&Number.isSafeInteger(wait_until)?{kind:wait_kind,until:wait_until}:undefined,
      outcome:item.status==='delivered'?readOutcome(outcome):undefined,
      receipt:item.status==='waiting'?receipt({source,selection_snapshot,usd,volume,plan:item.plan}):undefined,
      report:item.status==='delivered'&&item.report?JSON.parse(item.report):null}))
    const ids=items.filter(i=>i.report).map(i=>i.id)
    if(ids.length)await db.prepare(`UPDATE agent_briefs SET opened=unixepoch() WHERE account_id=? AND scope=? AND
      opened IS NULL AND id IN (SELECT value FROM json_each(?))`).bind(user!.id,scope,JSON.stringify(ids)).run()
    return json({items})
  }
  if(method==='DELETE'){
    if(typeof body.id!=='string'||!body.id||body.id.length>64)return err('请输入有效编号。','Please enter a valid brief ID.')
    await db.prepare('DELETE FROM agent_briefs WHERE id=? AND scope=? AND account_id=?').bind(body.id,scope,user!.id).run()
    return json({ok:true})
  }
  const q=quote(body)
  if(!q)return err('请填写具体的业务问题、角色、采购计划和每天 1 至 240 次的分析需求。','Enter a specific business question, role, timeline and daily volume between 1 and 240.')
  if(!preview&&body.consent!==true)return err('请确认云端保存和自动生成简报。','Please confirm cloud storage and automatic brief generation.')
  const english=q.locale==='en'
  const custom=Object.hasOwn(body,'selection')||body.source==='shortlist'
  const input=body.selection as Selection|undefined
  let selection:Selection|undefined
  if(custom){
    if(!input||typeof input.revision!=='string'||!Array.isArray(input.ids))
      return error(english?'Reselect three companies from the list.':'请从名单中重新选择三家公司。')
    q.source='shortlist'
    selection={revision:input.revision,ids:input.ids}
  }
  const data:Advice|null=selection?await selectedResearch(db,q.question,english,selection):await research(db,q.question,english)
  if(data?.panel)q.source=data.panel.key
  const examples=data&&(!selection||coversTask(data,q.question))?evidence(data).slice(0,3):[]
  if(preview && req.headers.get('X-GS-Verification')!=='public-check')
    ctx.waitUntil(count(db,english?(selection?'en-shortlist':q.campaign+'-en-'+q.source):q.source,examples.length<3?'insufficient':'previews',q.qualified))
  if(selection&&examples.length<3)return error(english?'Check the directory version, task and cohort. We could not verify all three selections. No substitutions were made.':'请核对名单版本、业务任务和批次，所选公司的证据不足。本次未替换任何公司。',422)
  if(examples.length<3)return error(english?'We could not verify three comparable companies for this request. Give one specific task and check any cohort constraints.':'无法在指定范围核实三家可比较的公司。请描述一项具体任务，并核对机构和批次。',422)
  if(preview){
    const {trial,interview}=discoveryPlan(data,q.question,english)
    return json({plan:q.plan,usd:q.usd,quota:allowances[q.plan],qualified:q.qualified,examples,selection,
      focus:trial?.decision??interview?.decision,guideKey:interview?'support-interviews':undefined,...(data?.discovery?{discovery:true}:{}),
      reason:english?(q.plan==='team'?'Team covers the daily volume you entered.':'Your daily volume exceeds the Team limit of 24 attempts.'):q.plan==='team'?'在两个方案中，Team 已满足你填写的日用量。':'你填写的日用量超过了 Team 的 24 次上限。'})
  }
  await db.prepare('DELETE FROM agent_briefs WHERE account_id=? AND scope=? AND expires<=unixepoch()').bind(user!.id,scope).run()
  const book=priceBook(env)!
  const active=await db.prepare(`SELECT o.id FROM billing_orders o WHERE o.account_id=? AND ${access}`)
    .bind(user!.id,...args(book)).first<{id:string}>()
  const id=crypto.randomUUID(),status=active?'queued':'waiting'
  const approved=selection??(data?.panel?{ids:data.matches.map(m=>m.company.slug),revision:data.panel.revision}:null)
  const snapshot=approved?JSON.stringify({selection:approved,data}):null
  const saved=await db.prepare(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,source,qualified,plan,usd,status,locale,campaign,referral,selection_snapshot)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`)
    .bind(id,scope,user!.id,active?.id??null,q.question,q.role,q.buyer,q.days,q.volume,q.source,+q.qualified,q.plan,q.usd,status,q.locale,q.campaign,q.referral,snapshot).run()
  if(!saved.meta.changes)return err('已有一份简报在等待处理，请先查看或删除。','A brief is already waiting or queued. Check or delete it before submitting another.',409)
  if(active)wake(env,ctx)
  return json({id,status},201)
}
