import {stageEvidence,observations} from './observations.ts'
import {opportunity} from './opportunity.ts'
import {research} from './research.ts'
import {recordProjectWatch} from './watch.ts'
import {retention} from './retention.ts'
import {fulfilment} from './fulfilment.ts'
import {economics} from './economics.ts'
import {day,closeStages,currentPolicy,policyWhere,recordStages,type Stages,type Policy} from './stages.ts'
import {decide,type Prior} from './strategy.ts'
import {offer} from './offer.ts'

const historySQL=`SELECT tick,segment,variant,action,outcome,reason,start_day,review_at
  FROM gs_choices WHERE revision=? ORDER BY tick DESC LIMIT 24`
const damaged=(s:Stages)=>s.core!=='ok'||s.staff==='failed'||s.demand==='failed'||s.demand==='partial'
async function evidence(db:D1Database,tick:number,policy:Policy,stages:Stages,history:Prior[]){
  const [market,funnel,orders,success,publicResearch]=await Promise.all([
    opportunity(db,tick),observations(db,tick),fulfilment(db,tick),retention(db,tick),research(db,tick)
  ])
  const continuity=history.length?await db.prepare(`SELECT count(*) AS n FROM gs_stages
    WHERE tick>=? AND tick<? AND revision=? AND core='ok' AND strategy IN ('idle','applied')
      AND demand IN ('idle','ok') AND staff!='failed'`)
    .bind(funnel.start,funnel.end,policy.revision).first<{n:number}>():null
  const continuous=continuity?.n===7*288
  const ledger=economics({mode:'live',asOf:new Date(tick*1000).toISOString()})
  return {market,funnel,orders,success,stages,continuous,publicResearch,
    finance:{targetCents:ledger.targetCents,net:ledger.actual.netCents,contribution:ledger.actual.contributionCents,
      nineReady:ledger.nineReady,score:ledger.score,gap:ledger.gap,blockers:ledger.blockers}}
}
async function cycle(db:D1Database,tick:number,policy:Policy,stages:Stages){
  const history=(await db.prepare(historySQL).bind(policy.revision).all<Prior>()).results
  const last=history[0]
  if(last&&last.tick>=tick)return 'blocked'
  const urgent=damaged(stages)&&last&&last.action!=='protect'&&last.action!=='stop'
  // Avoid expensive business queries per visitor or every 5 minutes.
  const today=Math.floor(tick/day)*day
  const refresh=last&&last.tick<today&&!urgent&&tick<last.review_at
  if(last&&!urgent&&!refresh&&tick<last.review_at)return 'idle'
  if(refresh&&await db.prepare('SELECT 1 FROM gs_daily WHERE day=? AND revision=? AND choice=?')
    .bind(today/day,policy.revision,last.tick).first())return 'idle'
  const data=await evidence(db,tick,policy,stages,history)
  const choice=decide(tick,policy.mode,data,history)
  // On daily checks keep the original measurement window unless protecting clients.
  if(refresh&&!(choice.action==='protect'&&last.action!=='protect')&&
      !(choice.action==='stop'&&['hold','show'].includes(last.action)&&damaged(stages)))
    return refreshSnapshot(db,tick,policy,last,data)
  // Materialise a bilingual brief only for fixed, reviewed actions. No
  // campaign URL, model output or unsanitised D1 row is served to visitors.
  const copy=(['zh','en'] as const).map(lang=>{
    const card=offer(choice.segment,choice.variant,lang)
    return {lang,title:card.title,lead:card.lead,cta:card.cta,href:card.href}
  })
  const previous=last?.tick??0
  const payload=JSON.stringify({v:1,asOf:tick,evidence:data,decision:choice.strategy,copy})
  // Single-statement compare-and-swap. An expired policy, newer tick or
  // concurrent decision invalidates this action before it becomes visible.
  const r=await db.prepare(`INSERT INTO gs_choices
    (tick,revision,parent,start_day,review_at,segment,variant,action,outcome,reason,payload)
    SELECT ?,revision,?,?,?,?,?,?,?,?,? FROM gs_policy WHERE ${policyWhere} AND revision=? AND mode=?
    AND expires>unixepoch() AND (SELECT max(tick) FROM gs_stages)=?
    AND coalesce((SELECT max(tick) FROM gs_choices WHERE revision=?),0)=?
    AND ?>=unixepoch()-900 ON CONFLICT DO NOTHING RETURNING tick`)
    .bind(tick,previous,choice.start_day,choice.review_at,choice.segment,choice.variant,
      choice.action,choice.outcome,choice.reason,payload,policy.revision,policy.mode,tick,
      policy.revision,previous,tick).first()
  if(!r)return 'blocked'
  return 'applied'
}
type Snapshot=Awaited<ReturnType<typeof evidence>>
async function refreshSnapshot(db:D1Database,tick:number,policy:Policy,last:Prior,data:Snapshot){
  const changed=await db.prepare(`INSERT INTO gs_daily(day,revision,tick,choice,summary)
    SELECT ?,revision,?,?,? FROM gs_policy WHERE ${policyWhere} AND revision=? AND expires>unixepoch()
    AND (SELECT max(tick) FROM gs_stages)=? AND (SELECT max(tick) FROM gs_choices WHERE revision=?)=?
    ON CONFLICT DO NOTHING RETURNING tick`)
    .bind(Math.floor(tick/day),tick,last.tick,JSON.stringify(data),policy.revision,tick,policy.revision,last.tick).first()
  return changed?'applied' as const:'idle' as const
}
export async function runAgent(db:D1Database,now:number,coreError=false){
  if(!await currentPolicy(db,now))return 'off'
  const stages=await stageEvidence(db,now)
  if(coreError)stages.core='failed'
  const active=await recordStages(db,now,stages)
  if(!active)return 'off'
  const {tick,policy}=active
  try {
    const outcome=await cycle(db,tick,policy,stages)
    await closeStages(db,tick,outcome)
    if(!coreError&&outcome!=='blocked'){
      try{await recordProjectWatch(db,tick,policy)}
      catch{console.warn({event:'site_watch_deferred'})}
    }
    return outcome
  }catch{
    await closeStages(db,tick,'failed')
    throw Error('Operating decision unavailable')
  }
}
