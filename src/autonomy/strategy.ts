import type {opportunity} from './opportunity.ts'
import type {Research} from './research.ts'
import type {observations} from './observations.ts'
import type {fulfilment} from './fulfilment.ts'
import type {retention} from './retention.ts'
import {day,type Policy,type Stages} from './stages.ts'

export type Segment='founder'|'operator'|'investor'
export type Variant='problem'|'proof'|'value'
export type Action='stage'|'show'|'hold'|'stop'|'protect'
type Outcome='first'|'insufficient'|'directional'|'negative'|'incident'|'changed'|'resumed'
export type Prior={tick:number,segment:Segment,variant:Variant,action:Action,outcome:Outcome,
  start_day:number,review_at:number,reason:string}
export type Evidence={market:Awaited<ReturnType<typeof opportunity>>, funnel:Awaited<ReturnType<typeof observations>>,
  orders:Awaited<ReturnType<typeof fulfilment>>, success:Awaited<ReturnType<typeof retention>>,
  stages:Stages, continuous:boolean, publicResearch?:Research|null}
export const variantOrder:Variant[]=['problem','proof','value']
const isTest=(r:Prior)=>r.action==='show'||r.action==='hold'
export function decide(now:number,mode:Policy['mode'],e:Evidence,history:Prior[]){
  const {market:m,funnel:f,orders:o,success:s,stages}=e
  const last=history[0], date=Math.floor(now/day)*day
  const learning=history.filter(isTest)
  const ranked=m.ranked.map(r=>{
    const failures=history.filter((p,i)=>p.outcome==='negative'&&history[i+1]?.segment===r.segment).length
    const focus=r.score-Math.min(24,failures*8)
    return {segment:r.segment,marketScore:r.score,priorMisses:failures,focus,confidence:r.confidence}
  }).sort((a,b)=>b.focus-a.focus)
  const leader=ranked[0]
  // Site-wide counters never prove attribution. Rank hypotheses and limit
  // repetition. No conversion percentage, budget increase or causal verdict.
  const pendingOrders=((o as {pending?:number}).pending??0)>0
  const bottleneck=o.stalled||o.flags||o.invalidReports||o.unverified?'fulfilment':
    s.action==='repair_evidence'?'sources':o.paid&&o.delivered<o.paid?'check_delivery':
    o.delivered&&!o.renewed?'retention':(f.intents||pendingOrders)&&!o.paid?'checkout':
    f.quotes&&!f.intents?'value':f.insufficient?'evidence':f.requests?'activation':'reach'
  const preferred:Variant=bottleneck==='value'||bottleneck==='checkout'?'value':
    bottleneck==='evidence'||bottleneck==='retention'?'proof':'problem'
  const risk=stages.core!=='ok'||bottleneck==='fulfilment'||bottleneck==='sources'||
    s.action==='evidence_unavailable'||stages.staff==='failed'
  const focus=last?.segment??leader.segment
  const nextStart=date+day // exclude the mixed day of the change
  const make=(action:Action,outcome:Outcome,reason:string,segment:Segment,variant:Variant,
    start=nextStart,due=start+7*day)=>{
    const applied:Action=mode==='observe'&&(action==='show'||action==='hold')?'stage':action
    return {action:applied,segment,variant,outcome,reason,start_day:start,review_at:due,
      strategy:{bottleneck,ranked,unchanged:{accepted:applied==='hold'||applied==='stop'||applied==='protect'||applied==='stage',
        alternative:'keep_original'},scope:'research_directory',cashBudgetCents:0,
        primary:'qualified_independent_order_and_delivery',proxy:'aggregate_intent',attribution:null,
        rejectIf:'unreliable_data_or_order_incident',rollback:'original_directory',
        distribution:{site:applied==='show'||applied==='hold',outbound:false,paid:false},
        nextReview:due}}
  }
  if(risk)return make('protect','incident',stages.core!=='ok'?'core_risk':stages.staff==='failed'?'review_failed':
    s.action==='evidence_unavailable'?'evidence_missing':bottleneck,focus,last?.variant??preferred,date,now+3600)
  if(stages.demand==='failed'||stages.demand==='partial')
    return make('stop','insufficient','source_incomplete',focus,last?.variant??preferred,date,now+3600)
  if(mode==='observe')return make('stage',last?'insufficient':'first','observe_only',leader.segment,preferred)
  if(!last||last.action==='protect'||last.action==='stage'||last.reason==='source_incomplete'){
    return make('show',last?'resumed':'first',leader.marketScore?'ranked_market':'founder_hypothesis',leader.segment,preferred)
  }
  if(last.action==='stop'){
    if((!f.requests||last.reason==='exhausted')&&(leader.segment===focus||leader.marketScore<15))
      return make('stop','insufficient',last.reason,focus,last.variant,date,date+7*day)
    return make('show','resumed','signal_returned',leader.segment,preferred)
  }
  if(!e.continuous||f.start<last.start_day||f.end>last.review_at+day)
    return make('hold','insufficient','incomplete_window',focus,last.variant,date,date+7*day)
  if(f.intents>0||o.paid>0||pendingOrders){
    if(!o.paid&&pendingOrders&&!f.intents&&last.variant!=='value'&&
      !learning.some(p=>p.segment===focus&&p.variant==='value'))
      return make('show','directional','pending_checkout_value',focus,'value')
    return make('hold','directional',o.paid?'prioritise_retention':'check_purchase_path',focus,last.variant,date,date+7*day)
  }
  if(!f.requests){
    if(last.reason==='no_reach')return make('stop','insufficient','two_empty_windows',focus,last.variant,date,date+7*day)
    return make('hold','insufficient','no_reach',focus,last.variant,date,date+7*day)
  }
  // Low traffic is not a losing test. An actual change in market evidence
  // may nevertheless justify examining a different use case.
  if(leader.marketScore>0&&leader.segment!==focus&&leader.focus>=(ranked.find(r=>r.segment===focus)?.focus??0)+15)
    return make('show','changed','market_shift',leader.segment,last.variant)
  if(f.requests<10)return make('hold','insufficient','low_traffic',focus,last.variant,date,date+7*day)
  const used=new Set(learning.filter(p=>p.segment===focus).map(p=>p.variant))
  // Only an otherwise eligible, closed-window test can use the new evidence.
  // Never infer demand, expand the audience or repeat a tried proof variant.
  const signal=e.publicResearch?.topics[focus]
  if(signal&&signal.checked>=f.start&&signal.checked<=now&&now-signal.checked<25*3600&&
    (bottleneck==='activation'||bottleneck==='value')&&!used.has('proof'))
    return make('show','negative','public_task_overlap',focus,'proof')
  const other=[preferred,...variantOrder].find(v=>!used.has(v))
  if(other)return make('show','negative',bottleneck,focus,other)
  const alternative=ranked.find(r=>r.segment!==focus&&r.marketScore>0&&
    !learning.some(p=>p.segment===r.segment&&p.variant===last.variant))
  if(alternative)return make('show','negative','different_market',alternative.segment,last.variant)
  return make('stop','negative','exhausted',focus,last.variant,date,date+7*day)
}
