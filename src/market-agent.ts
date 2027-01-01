import {currentUser} from './accounts.ts'
import {pickLocale,resolveLocale,type Locale} from './locale.ts'
import {marketDigest,compareWatched,compareMarketValue,type Entry} from './market-digest.ts'
import {bucket,type Feed,type Card} from './cloud-research.ts'

// This agent can only read an existing public snapshot and replace its own
// private research cards. It has no provider, email, billing or model handle.
const day=86400, batchSize=8
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(v)
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9:_-]{1,142}$/.test(v)
function validWatch(v:unknown):v is string[]{
  return Array.isArray(v)&&v.length<=3&&v.every(validId)&&new Set(v).size===v.length
}
function keywords(value:unknown){
  return typeof value==='string'?value.normalize('NFKC').toLowerCase().split(/[\s,，、;；|]+/u)
    .filter(s=>s.length>=2&&s.length<=60&&!['ai','saas','b2b'].includes(s)&&/[\p{L}\p{N}]/u.test(s)).slice(0,12):[]
}
type Signal=Entry&{feed:Feed,checked:number,previousChecked:number}
type Digest={
  status:string,changes:Signal[],sources:{feed:Feed,checked:number|null,previousChecked:number|null,status:string,truncated:boolean}[]
}
type Config={revision:string,profile_revision:string|null,watch:string,history:string}
type Job=Config&{account_id:string,goal:string,keywords:string}
const unavailable=(locale:Locale='zh')=>reply({error:pickLocale(locale,'云端研究暂不可用，请稍后再试。','Cloud research is temporarily unavailable. Please try again later.')},503)
const conflict=(locale:Locale='zh')=>reply({error:pickLocale(locale,'账户、画像或授权已更新，请刷新后重新确认。','Account, profile or authorization changed. Refresh and confirm again.')},409)
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{
  'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'
}})
function validReview(x:Review){
  return x.state!=='change'||compareMarketValue(x.field!,x.before!,x.after!)==='different'
}
function snapshot(actor:string,row:Config|null){
  const enabled=!!row?.profile_revision
  const history:Review[]=enabled?JSON.parse(row!.history):[]
  return reply({actor,enabled,revision:row?.revision??null,watch:enabled?JSON.parse(row!.watch):[],
    ...(enabled?{profileRevision:row!.profile_revision}:{}),
    history:history.filter(validReview).map(({watermarks,...visible})=>visible)})
}
async function digest(db:D1Database,now:number){
  // In-process projection; this URL is never fetched.
  const r=await marketDigest(db,new URL('https://global-startup.org/venturescope/api/market-digest'),now)
  return r.ok?await r.json<Digest>():null
}
export async function marketAgent(req:Request,env:Env,body:Record<string,unknown>|null){
  const method=req.method,url=new URL(req.url),origin=req.headers.get('Origin')
  const locale=resolveLocale(req,'zh')
  const err=(zh:string,en:string,status:number)=>reply({error:pickLocale(locale,zh,en)},status)
  if(!['GET','POST','DELETE'].includes(method))return err('不支持这种操作。','Method not allowed.',405)
  if(url.search)return err('请勿使用查询参数。','Query parameters are not allowed.',400)
  if((method!=='GET'||origin!==null)&&origin!==url.origin)return err('请在本站操作。','Please submit from this site.',403)
  if(method!=='GET'&&!/^application\/json\s*(?:;|$)/i.test(req.headers.get('Content-Type')||''))return err('请使用 JSON 提交。','Submit JSON content.',415)
  try{
    const user=await currentUser(req,env)
    if(!user)return err('请先登录。','Please sign in first.',401)
    const actor=user.id,db=env.DB
    if(method==='GET'){
      const current=await db.prepare(`SELECT a.revision,a.profile_revision,a.watch,a.history FROM market_agents a
        JOIN market_profiles p ON p.account_id=a.account_id WHERE a.account_id=? AND
        (a.profile_revision IS NULL OR (a.profile_revision=p.revision AND p.profile IS NOT NULL))`).bind(actor).first<Config>()
      return snapshot(actor,current)
    }
    const keys=method==='POST'?['actor','consent','revision','watch','previous']:['actor','consent','previous']
    if(!body||Object.keys(body).length!==keys.length||keys.some(k=>!Object.hasOwn(body,k)))return err('请核对请求字段。','Check the request fields.',400)
    if(body.actor!==actor)return conflict(locale)
    if(body.consent!==true)return err('需要本次明确授权。','Explicit authorization is required.',403)
    const previous=body.previous,revision=crypto.randomUUID()
    if(previous!==null&&!uuid(previous))return err('请核对授权版本。','Check the authorization revision.',400)
    if(method==='DELETE'){
      if(!previous)return conflict(locale)
      // Keep a fresh, empty version to defeat a stale first-time opt-in.
      const row=await db.prepare(`UPDATE market_agents SET profile_revision=NULL,watch='[]',history='[]',revision=?
        WHERE account_id=? AND revision=? AND profile_revision IS NOT NULL
        RETURNING revision,profile_revision,watch,history`).bind(revision,actor,previous).first<Config>()
      return row?snapshot(actor,row):conflict(locale)
    }
    const watch=body.watch,profile=body.revision
    if(!uuid(profile)||!validWatch(watch))return err('请先保存画像并选择最多三家不同的公开公司。','Save your profile first and choose up to three distinct public companies.',400)
    const selected=await db.prepare(`SELECT json_extract(p.profile,'$.keywords') AS keywords,a.revision,a.watch
      FROM market_profiles p LEFT JOIN market_agents a ON a.account_id=p.account_id
      WHERE p.account_id=? AND p.revision=? AND p.profile IS NOT NULL`)
      .bind(actor,profile).first<{keywords:string,revision:string|null,watch:string|null}>()
    if(!selected||selected.revision!==previous)return conflict(locale)
    if(!watch.length&&!keywords(selected.keywords).length)return err('请先在画像中填写至少两个字的关键词，或选择关注公司。','Add keywords of at least two characters to your profile or select companies to watch.',400)
    // A retained ID can fall out of the daily top twenty. Only additions
    // need a fresh public match. The final write still compares both versions.
    const existing:string[]=selected.watch?JSON.parse(selected.watch):[]
    const additions=watch.filter(id=>!existing.includes(id))
    if(additions.length){
      const view=await digest(db,Math.floor(Date.now()/1000))
      if(!view)return unavailable(locale)
      const rest=additions.filter(id=>!view.changes.some(c=>c.id===id&&view.sources.some(s=>s.feed===c.feed&&s.status==='current')))
      // An exact core ID can be followed before its first change. A match
      // to the catalog alone does not imply comparable source observations.
      if(rest.length){
        const rows=await db.prepare(`SELECT p.id,p.name,p.slug,p.links FROM directory_profiles p
          JOIN directory_meta m ON m.id=1 AND m.version=p.version AND json_extract(m.stats,'$.revision')=m.version
          WHERE p.id IN (SELECT value FROM json_each(?)) AND (p.slug=p.id OR p.slug IS NULL)
          AND p.ai=1 AND coalesce(p.status,'')!='Inactive'`)
          .bind(JSON.stringify(rest)).all<DirectoryIdentity>()
        for(const id of rest){
          const company=rows.results.find(row=>row.id===id)
          if(!company)return err('请从当前情报或在库的 AI 公司中选择。未核实的公司请先移除。','Choose from the current digest or listed AI companies. Remove unverified entries first.',400)
          if(company.slug===null&&!(await exact(db,view,id,company)).compared)
            return err('目录公司暂缺同一来源的两期可比资料，请先仅在本机关注。原云端监测保持不变。','This directory company lacks two comparable snapshots from the same source. Keep it as a local watch for now.',400)
        }
      }
    }
    const values=[revision,profile,JSON.stringify(watch),actor,profile]
    const query=previous===null?db.prepare(`INSERT INTO market_agents(revision,profile_revision,watch,account_id)
        SELECT ?,?,?,account_id FROM market_profiles WHERE account_id=? AND revision=? AND profile IS NOT NULL
        ON CONFLICT(account_id) DO NOTHING RETURNING revision,profile_revision,watch,history`).bind(...values):
      db.prepare(`UPDATE market_agents SET revision=?,profile_revision=?,watch=?,history='[]',next_try=0
        WHERE account_id=? AND EXISTS(SELECT 1 FROM market_profiles p WHERE p.account_id=market_agents.account_id
          AND p.revision=? AND p.profile IS NOT NULL) AND revision=? RETURNING revision,profile_revision,watch,history`)
        .bind(...values,previous)
    const row=await query.first<Config>()
    return row?snapshot(actor,row):conflict(locale)
  }catch{return unavailable(locale)}
}

type Lookup={feed:Feed,checked:number,previousChecked:number,prior:string,current:string}
type Confirmation={feed:Feed,field:string,value:string,provenance:string,source:string,previousSource:string,checked:number,previousChecked:number}
type Exact={signals:Signal[],compared:number|null,steady:Confirmation[]}
type DirectoryIdentity={id:string,name:string,slug:string|null,links:string}
function aligned(company:DirectoryIdentity,feed:Feed,card:Card){
  if(!['yc','speedrun','portfolio'].includes(feed)||card.name!==company.name||!card.ai||
     card.fields.some(f=>f[1]==='YC 状态'&&f[2]==='非活跃'))return false
  const links=JSON.parse(company.links)
  return Array.isArray(links)&&links.some(l=>l?.kind===feed&&l.identityConfirmed!==false&&
    l.externalId!=null&&String(l.externalId)===card.key&&
    [l.source,l.listing].some(url=>typeof url==='string'&&url.replace(/\/$/,'')===card.url.replace(/\/$/,'')))
}
// Index into the two committed generations only. Paths are built from IDs
// validated above. One bounded lookup per distinct watched ID per invocation.
export async function exact(db:D1Database,view:Digest,id:string,company?:DirectoryIdentity):Promise<Exact>{
  const result:Exact={signals:[],compared:null,steady:[]}
  if(!validId(id))return result
  const rows=await db.prepare(`SELECT s.feed,s.checked,d.previous_checked AS previousChecked,
      json_extract(p.payload,?1) AS prior,json_extract(c.payload,?1) AS current
    FROM directory_meta m JOIN enrich_state s ON m.version=s.revision AND m.id=1
    JOIN market_digest d ON d.feed=s.feed AND d.revision=s.revision AND d.checked=s.checked
    JOIN enrich_blocks c ON c.revision=s.revision AND c.feed=s.feed AND c.token=s.active AND c.bucket=?2
    JOIN enrich_blocks p ON p.revision=s.revision AND p.feed=s.feed AND p.token=s.previous AND p.bucket=?2
    WHERE s.issue IS NULL AND s.lease=0 AND d.previous_checked IS NOT NULL AND d.compared>0 LIMIT 8`)
    .bind('$."'+id+'"',bucket(id)).all<Lookup>()
  for(const r of rows.results){
    if(!r.current||!r.prior||!view.sources.some(s=>s.feed===r.feed&&s.status==='current'&&s.checked===r.checked&&s.previousChecked===r.previousChecked))continue
    const previous=JSON.parse(r.prior) as Card,current=JSON.parse(r.current) as Card
    if(previous?.id!==id||current?.id!==id||!Array.isArray(previous.fields)||!Array.isArray(current.fields)||
       previous.fields.length>64||current.fields.length>64||
       !previous.fields.every(Array.isArray)||!current.fields.every(Array.isArray))continue
    if(company&&(!aligned(company,r.feed,previous)||!aligned(company,r.feed,current)))continue
    const comparison=compareWatched(r.feed,previous,current)
    if(!comparison.compared)continue
    result.compared=Math.max(result.compared??0,r.checked)
    // Compare each stable field separately: a still-present company is not
    // proof that yesterday's individual observation has been confirmed.
    for(const [,field,value,provenance] of current.fields){
      const oldFields=previous.fields.filter(f=>f[1]===field)
      const newFields=current.fields.filter(f=>f[1]===field)
      if(newFields.length!==1||oldFields.length!==1||compareMarketValue(field,oldFields[0][2],value)!=='same'||oldFields[0][3]!==provenance)continue
      if(!compareWatched(r.feed,{...previous,fields:oldFields},{...current,fields:newFields}).compared)continue
      result.steady.push({feed:r.feed,field,value,provenance,source:current.url,previousSource:previous.url,checked:r.checked,previousChecked:r.previousChecked})
    }
    for(const field of JSON.parse(comparison.changes) as Entry[]){
      result.signals.push({...field,feed:r.feed,checked:r.checked,previousChecked:r.previousChecked})
    }
  }
  return result
}

const goals={
  reach:'复核目标客群是否仍有未解决的任务，只按真实合格咨询决定是否扩大。',
  activate:'用相同任务对照首次使用流程，七天后比较独立完成比例。',
  sell:'保持价格不变，核对交付差异和采购阻碍，试用结束后再看实付。',
  retain:'核实下次任务能否复用已有成果，等账户到期后再看续费。'
}
function recommendation(category:string,goal:string){
  const focus=Object.hasOwn(goals,goal)?goals[goal as keyof typeof goals]:goals.reach
  const inspect=category==='客户'?'先核实新客群是否与目标用户重叠。':
    category==='业务'?'复做一项同场景任务，验证是否真的可替代。':
    category==='现状'?'核对原始公告和产品可用性，再评估替代机会。':
    category==='团队'?'用实际发布记录核对交付变化，人数不能证明产能。':
    '先核对披露时间和金额口径，不能据此推断需求或购买意愿。'
  return inspect+focus
}

type Review=Partial<Signal>&{state:'watch'|'change'|'unknown',watermarks?:Partial<Record<Feed,number>>}
// Consume a source generation as one batch, even when more than one
// changed field matches. An observation date is never the scheduler date.
function advance(job:Job,view:Digest,now:number){
  const [last]=JSON.parse(job.history) as Review[]
  const watermarks:Partial<Record<Feed,number>>={...last?.watermarks}
  if(last?.feed&&last.checked&&!watermarks[last.feed])watermarks[last.feed]=last.checked
  const fresh=new Set<Feed>()
  for(const s of view.sources){
    if(!s.checked||s.checked>now||now-s.checked>=day+3600||s.checked<=(watermarks[s.feed]??0))continue
    if(s.status!=='current'&&s.status!=='baseline')continue
    fresh.add(s.feed)
    watermarks[s.feed]=s.checked
  }
  // No progress yet: leave the queue eligible for a later tick today.
  // On the final hourly check emit a transparent gap instead of old news.
  if(!fresh.size&&now%day<23*3600)return
  const sources=view.sources.map(s=>fresh.has(s.feed)?s:{...s,status:'pending'})
  return {watermarks,window:{...view,sources,status:fresh.size===sources.length?view.status:'partial'}}
}
const same=(a:Signal,b:Review)=>a.feed===b.feed&&a.field===b.field&&a.id===b.id
function nextCard(job:Job,watch:string[],view:Digest,lookups:Map<string,Exact>,now:number){
  const terms=keywords(job.keywords)
  const seen=JSON.parse(job.history) as Review[]
  const prior=seen.find(item=>item.state==='change'&&validReview(item))
  const sources=view.sources.filter(s=>s.status==='current')
  const changes=view.changes.filter(c=>sources.some(s=>s.feed===c.feed&&s.checked===c.checked))
  const watched=watch.map(id=>lookups.get(id)!)
  const exactMatches=watched.flatMap(x=>x.signals)
  // Explicit watches outrank general topic matches. A previously shown
  // observation cannot turn into another change simply by crossing midnight.
  const sorted=(values:Signal[])=>values.sort((a,b)=>b.checked-a.checked)
  const matches=[...sorted(exactMatches),...sorted(changes.filter(c=>watch.includes(c.id))),
    ...sorted(changes.filter(c=>{
      const text=[c.name,c.field,c.before,c.after].join(' ').normalize('NFKC').toLowerCase()
      return terms.some(term=>text.includes(term))
    }))]
  const hit=matches.find(c=>!seen.some(h=>same(c,h)&&h.checked===c.checked))
  const partial=view.status!=='ready'||view.sources.some(s=>s.truncated)||watched.some(w=>!w?.compared)
  const date=new Date(now*1000).toISOString().slice(0,10)
  const steady=prior?.id&&watch.includes(prior.id)?lookups.get(prior.id)?.steady.find(c=>
    c.feed===prior.feed&&c.field===prior.field&&compareMarketValue(c.field,c.value,prior.after!)==='same'&&c.provenance===prior.provenance&&
    c.previousSource===prior.source&&c.previousChecked===prior.checked):undefined
  const review=!prior?'尚无上一条变化可复核。':
    steady?'上一条变化在连续两次同字段比对中保持，仍需核实业务影响。':
    hit&&same(hit,prior)&&hit.previousChecked===prior.checked&&compareMarketValue(hit.field,hit.before,prior.after!)==='same'&&
      hit.previousSource===prior.source&&hit.provenance===prior.provenance?
      (compareMarketValue(hit.field,hit.after,prior.before!)==='same'?'上一项变化已回到原记录，撤回据此提出的判断。':'同一指标再次变化，请用新旧记录复查原假设。'):
      '上次变化尚无连续的新记录可供验证，原假设仍待核。'
  const observedDay=hit?new Date(hit.checked*1000).toISOString().slice(0,10):null
  if(hit)return {day:date,state:'change',...hit,action:recommendation(hit.category,job.goal),
    review:(observedDay!==date?'使用 '+observedDay+' UTC 的跨日观察，不能认定变化发生在今天。':'')+
      review+(partial?' 部分来源不完整，只依据本条记录。':''),partial}
  const observed=watch.length?watched.map(w=>w?.compared??null):sources.map(s=>s.checked)
  const checked=observed.length&&observed.every(n=>n!==null)?Math.min(...observed as number[]):null
  const unknown=partial||!checked
  return {day:date,state:unknown?'unknown':'watch',name:steady?prior?.name:'',field:steady?.field??'',
    source:steady?.source??'',previousSource:steady?.previousSource??'',previousChecked:steady?.previousChecked??null,
    partial,checked:steady?.checked??checked,review,
    action:unknown?'比对范围不完整或来源待核，暂不更改战略。':'当前可比记录未发现新的匹配项，继续观察。'}
}

// No external I/O. Empty queues cost one indexed read. The compare-and-swap
// guards a concurrent consent withdrawal, profile replacement or duplicate tick.
export async function runMarketAgent(db:D1Database,now:number){
  if(!Number.isSafeInteger(now)||now<=0||now>253402300799)return
  try{
    const today=Math.floor(now/day)
    const pending=await db.prepare(`SELECT a.account_id,a.revision,a.profile_revision,a.watch,a.history,
        json_extract(p.profile,'$.goal') AS goal,json_extract(p.profile,'$.keywords') AS keywords
      FROM market_agents a JOIN market_profiles p ON a.account_id=p.account_id AND a.profile_revision=p.revision
      WHERE a.profile_revision IS NOT NULL AND p.profile IS NOT NULL AND a.last_day<? AND a.next_try<=?
        AND ? BETWEEN unixepoch()-900 AND unixepoch()+60
      ORDER BY a.next_try,a.last_day,a.account_id LIMIT ?`).bind(today,now,now,batchSize).all<Job>()
    if(!pending.results.length)return
    const view=await digest(db,now)
    if(!view)return // Missing or corrupt projection: never infer zero changes.
    const lookups=new Map<string,Exact>()
    for(const job of pending.results){
      const watch:unknown=JSON.parse(job.watch)
      if(!validWatch(watch))continue
      const progress=advance(job,view,now)
      if(!progress){
        await db.prepare(`UPDATE market_agents SET next_try=?
          WHERE account_id=? AND revision=? AND last_day<? AND next_try<=?`)
          .bind(now+3300,job.account_id,job.revision,today,now).run()
        continue
      }
      const selected=new Map<string,Exact>()
      for(const id of watch){
        if(!lookups.has(id))lookups.set(id,await exact(db,view,id))
        const result=lookups.get(id)!
        const isNew=(x:{feed:Feed,checked:number})=>progress.window.sources.some(s=>
          s.feed===x.feed&&s.status==='current'&&s.checked===x.checked)
        const signals=result.signals.filter(isNew),steady=result.steady.filter(isNew)
        selected.set(id,{signals,steady,compared:Math.max(0,...signals.map(x=>x.checked),...steady.map(x=>x.checked))||null})
      }
      const card={...nextCard(job,watch,progress.window,selected,now),watermarks:progress.watermarks}
      const history=JSON.stringify([card,...JSON.parse(job.history).slice(0,6)])
      await db.prepare(`UPDATE market_agents SET history=?,last_day=?,next_try=? WHERE account_id=? AND revision=?
        AND profile_revision=? AND last_day<? AND ? BETWEEN unixepoch()-900 AND unixepoch()+60
        AND EXISTS(SELECT 1 FROM market_profiles p WHERE p.account_id=market_agents.account_id
          AND p.revision=market_agents.profile_revision AND p.profile IS NOT NULL)`)
        .bind(history,today,(today+1)*day,job.account_id,job.revision,job.profile_revision,today,now).run()
    }
  }catch{
    // No customer fields, credentials, stack traces or status claims in logs.
    console.warn({event:'market_agent_deferred'})
  }
}
