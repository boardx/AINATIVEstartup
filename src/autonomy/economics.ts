// Pure, project-local projection. No HTTP, D1, Stripe, payouts or external telemetry.
// A future trusted adapter must attest a complete history, including previous
// periods, payment reversals, fulfillment status and continuity through the cutoff.
// Caller-supplied JSON alone never proves live data. All keys are private pseudonyms.
// Invoice, order and organization identities are distinct. "retrieved" requires
// actual receipt evidence and "reused" requires new use, never an API GET or renewal.
import {prices} from '../plans.ts'

type Basis = 'live' | 'synthetic'
type Plan = keyof typeof prices
type Evidence = {basis:Basis}
type Invoice = Evidence & {
  id:string, order:string, org:string, plan:Plan, cents:number, currency:'usd',
  paidAt:string, start:string, end:string, independent:true, reconciled:true,
  // Only attach an independently verified, active-entitlement fulfillment.
  deliveredAt?:string, deliveredInvoice?:string, autonomous?:boolean, activated?:boolean,
  notified?:boolean, claimable?:boolean, retrieved?:boolean, reused?:boolean
}
type Refund = Evidence & {id:string, invoice:string, at:string, cents:number, reconciled:true}
type Daily = Evidence & {
  day:string, operating:boolean, interventions:number|null,
  processing:number|null, model:number|null, cloud:number|null,
  data:number|null, acquisition:number|null, other:number|null
}
type Change = Evidence & {
  decision:string, at:string, outcome:'adjust'|'stop'|'rollback', evidenceBased:boolean, autonomous:boolean
}
export type EconomicsLedger = Evidence & {
  project:'global-startup', reconciledThrough:string,
  // Upstream independently accepted consecutive operating, decision, acquisition stages.
  foundation?:1|3|5,
  invoices:readonly Invoice[], refunds:readonly Refund[],
  days?:readonly Daily[], changes?:readonly Change[]
}
export type EconomicsInput = {mode:Basis, asOf:string, ledger?:EconomicsLedger|null}
type VerifyLedger = (ledger:EconomicsLedger, asOf:string)=>boolean

const dayMs=86_400_000, targetCents=100_000_000
const yearStart=Date.UTC(2027,0,1), yearEnd=Date.UTC(2028,0,1)
const floorDay=(ms:number)=>Math.floor(ms/dayMs)*dayMs
const isoDay=(ms:number)=>new Date(ms).toISOString().slice(0,10)
function utc(value:string, dateOnly=false){
  if(typeof value!=='string'||!(dateOnly?/^\d{4}-\d\d-\d\d$/:/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/).test(value)) return NaN
  const ms=Date.parse(value)
  if(!Number.isFinite(ms))return NaN
  const canonical=dateOnly?isoDay(ms):new Date(ms).toISOString()
  return canonical===(dateOnly?value:value.replace(/(\d\d:\d\d:\d\d)Z$/,'$1.000Z'))?ms:NaN
}
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
const key=(v:unknown):v is string=>typeof v==='string'&&/^[\w-]{1,96}$/.test(v)
const ratio=(n:number,d:number)=>Number(BigInt(n)*10000n/BigInt(d))
const clamp=(value:number,max:number)=>Math.min(max,Math.max(0,value))
// Allocate cumulative cents once. Adjacent service windows sum exactly, even across 31 Dec.
function portion(cents:number,start:number,end:number,from:number,until:number){
  const span=(end-start)/dayMs
  const accrued=(t:number)=>Math.floor(cents*clamp((t-start)/dayMs,span)/span)
  return accrued(until)-accrued(from)
}

// Planning only. USD cents. Assume all new subscriptions start on the next complete
// UTC day, renew on the same monthly anniversary, no churn/refunds or existing book.
export function annualGap(asOf:string,verifiedNetCents:number|null=null){
  const now=utc(asOf)
  const start=Number.isFinite(now)?Math.max(yearStart,Math.ceil(now/dayMs)*dayMs):null
  const daysLeft=start===null?null:Math.max(0,(yearEnd-start)/dayMs)
  const gapCents=start!==null&&count(verifiedNetCents)?Math.max(0,targetCents-verifiedNetCents):null
  function customers(need:number,plan:Plan){
    if(need===0)return 0
    if(start===null||start>=yearEnd)return null
    const d=new Date(start),anchor=d.getUTCDate()
    let value=0
    for(let month=d.getUTCMonth(),a=start;a<yearEnd;month++){
      const last=new Date(Date.UTC(2027,month+2,0)).getUTCDate()
      const b=Date.UTC(2027,month+1,Math.min(anchor,last))
      value+=portion(prices[plan],a,b,yearStart,yearEnd)
      a=b
    }
    return Math.ceil(need/value)
  }
  const scenario=(need:number)=>({teamCustomers:customers(need,'team'),studioCustomers:customers(need,'studio')})
  return {targetCents,gapCents,daysLeft,
    dailyRequiredCents:gapCents===0?0:gapCents!==null&&daysLeft?Math.ceil(gapCents/daysLeft):null,
    fromVerifiedGap:gapCents===null?null:scenario(gapCents),
    zeroBaseScenario:scenario(targetCents)}
}

const empty={
  cashCents:null,netCents:null,progressBps:null,paidInvoices:null,paidOrders:null,customers:null,
  delivered:null,notified:null,claimable:null,retrieved:null,renewals:null,repeatCustomers:null,
  eligibleCustomers:null,retainedCustomers:null,retentionBps:null,windowPaidCustomers:null,windowFulfilled:null,windowCashCents:null,windowCostCents:null,
  contributionCents:null,unitContributionCents:null,interventions:null,continuousDays:null
}
type Metrics = {[K in keyof typeof empty]:number|null}
function requireEvidence(ok:unknown):asserts ok{if(!ok)throw Error('invalid-evidence')}
function unique<T extends Evidence>(rows:readonly T[],basis:Basis,id:(r:T)=>string){
  requireEvidence(Array.isArray(rows))
  const seen=new Map<string,T>()
  // Records are flat, so field order cannot fragment duplicate receipts.
  const signature=(r:T)=>JSON.stringify(r,Object.keys(r).sort())
  for(const r of rows){
    requireEvidence(r.basis===basis)
    const k=id(r)
    requireEvidence(key(k))
    const prev=seen.get(k)
    if(prev)requireEvidence(signature(prev)===signature(r))
    else seen.set(k,r)
  }
  return [...seen.values()]
}

function calculate(l:EconomicsLedger,now:number){
  const end=floorDay(now), start=end-30*dayMs
  const invoices=unique(l.invoices,l.basis,r=>r.id)
  const refunds=unique(l.refunds,l.basis,r=>r.id)
  const days=unique(l.days??[],l.basis,r=>r.day)
  const changes=unique(l.changes??[],l.basis,r=>r.decision)
  const byId=new Map(invoices.map(i=>[i.id,i]))
  const reversed=new Map<string,number>()
  let cash=0,windowCash=0,net=0
  function record(at:number,cents:number){
    if(at>=yearStart&&at<yearEnd)cash+=cents
    if(at>=start&&at<end)windowCash+=cents
  }
  for(const r of refunds){
    const invoice=byId.get(r.invoice),at=utc(r.at)
    requireEvidence(invoice&&r.reconciled===true&&at>=utc(invoice.paidAt)&&at<now&&count(r.cents)&&r.cents>0)
    const total=(reversed.get(r.invoice)??0)+r.cents
    requireEvidence(total<=invoice.cents)
    reversed.set(r.invoice,total)
    record(at,-r.cents)
  }
  const orders=new Set<string>(), customers=new Set<string>(), repeat=new Set<string>()
  const eligible=new Set<string>(), windowCustomers=new Set<string>(), delivered=new Set<string>()
  const prior=new Map<string,Invoice>(), orgForOrder=new Map<string,string>()
  const retainedOrgs=new Set<string>(), firstRepeat=new Set<string>()
  let renewals=0,paidInvoices=0,notified=0,claimable=0,retrieved=0
  let sameOrderComplete=false,windowFulfilled=0,repeatUse=false,unresolved=false
  for(const i of invoices.sort((a,b)=>utc(a.start,true)-utc(b.start,true))){
    const paid=utc(i.paidAt),a=utc(i.start,true),b=utc(i.end,true)
    requireEvidence(key(i.order)&&key(i.org)&&i.independent===true&&i.reconciled===true&&
      i.currency==='usd'&&(i.plan==='team'||i.plan==='studio')&&i.cents===prices[i.plan]&&
      paid<now&&paid<b&&b-a>=28*dayMs&&b-a<=31*dayMs)
    requireEvidence(!orgForOrder.has(i.order)||orgForOrder.get(i.order)===i.org)
    orgForOrder.set(i.order,i.org)
    record(paid,i.cents)
    const retained=i.cents-(reversed.get(i.id)??0)
    if(!retained)continue
    if(end>yearStart)net+=portion(retained,a,b,yearStart,Math.min(end,yearEnd))
    const prev=prior.get(i.org)
    // One entitlement per organization at a time in this model. Overlaps need reconciliation.
    requireEvidence(!prev||utc(prev.end,true)<=a)
    prior.set(i.org,i)
    if(a>=now)continue
    paidInvoices++
    orders.add(i.order)
    customers.add(i.org)
    const inWindow=paid>=start&&paid<end
    if(inWindow)windowCustomers.add(i.org)
    if(b<=now)eligible.add(i.org)
    const renewal=prev&&prev.order===i.order&&prev.end===i.start
    if(prev){
      repeat.add(i.org)
      if(renewal){
        renewals++
        // Cohort denominator is organizations whose first paid period ended.
        // A new order or returning after a gap is a repurchase, not retention.
        if(!firstRepeat.has(i.org))retainedOrgs.add(i.org)
      }
      firstRepeat.add(i.org)
    }
    const when=utc(i.deliveredAt??'')
    const fulfilled=i.autonomous===true&&i.activated===true&&i.deliveredInvoice===i.id&&
      when>=Math.max(paid,a)&&when<Math.min(b,now)
    const ready=fulfilled&&i.claimable===true
    const complete=ready&&i.notified===true
    if(fulfilled)delivered.add(i.id)
    if(ready)claimable++
    if(fulfilled&&i.notified===true)notified++
    if(ready&&i.retrieved===true)retrieved++
    if(complete)sameOrderComplete=true
    if(complete&&inWindow&&when<end)windowFulfilled++
    if(inWindow&&(!complete||when>=end))unresolved=true
    if(renewal&&delivered.has(prev.id)&&prev.retrieved===true&&prev.claimable===true&&
       complete&&i.reused===true&&i.retrieved===true)repeatUse=true
  }
  const diary=new Map<number,Daily>()
  for(const row of days){
    const d=utc(row.day,true)
    requireEvidence(d<end)
    diary.set(d,row)
  }
  let costs:number|null=0,interventions:number|null=0,continuousDays=0
  for(let offset=1;offset<=30;offset++){
    const day=diary.get(end-offset*dayMs)
    if(day?.operating===true&&continuousDays===offset-1)continuousDays++
    interventions=interventions!==null&&count(day?.interventions)?interventions+day.interventions:null
    for(const c of [day?.processing,day?.model,day?.cloud,day?.data,day?.acquisition,day?.other]){
      costs=costs!==null&&count(c)?costs+c:null
    }
  }
  const actions=changes.filter(c=>{
    const t=utc(c.at)
    requireEvidence(t<now&&['adjust','stop','rollback'].includes(c.outcome))
    return t>=start&&t<end&&c.evidenceBased===true&&c.autonomous===true
  })
  const contribution=costs===null?null:windowCash-costs
  for(const n of [net,cash,windowCash,costs,contribution,interventions])requireEvidence(n===null||Number.isSafeInteger(n))
  const unit=contribution===null||!windowCustomers.size?null:Math.floor(contribution/windowCustomers.size)
  const metrics:Metrics={
    cashCents:cash,netCents:net,progressBps:ratio(net,targetCents),paidInvoices,paidOrders:orders.size,
    customers:customers.size,delivered:delivered.size,notified,claimable,retrieved,renewals,
    repeatCustomers:repeat.size,eligibleCustomers:eligible.size,
    retainedCustomers:retainedOrgs.size,retentionBps:eligible.size?ratio(retainedOrgs.size,eligible.size):null,
    windowPaidCustomers:windowCustomers.size,windowFulfilled,windowCashCents:windowCash,windowCostCents:costs,
    contributionCents:contribution,unitContributionCents:unit,interventions,
    continuousDays:diary.has(end-dayMs)?continuousDays:null
  }
  const blockers:string[]=[]
  function need(ok:unknown,why:string){if(!ok)blockers.push(why)}
  need(l.foundation===5,'prior-stages')
  need(sameOrderComplete,'same-order-delivery')
  need(repeatUse,'renewal-and-reuse')
  need(unit!==null,'unit-contribution')
  need(customers.size>=6,'six-independent-customers')
  need(repeat.size>=3,'three-repeat-customers')
  need(continuousDays===30,'thirty-days')
  need(interventions===0,'interventions')
  need(windowFulfilled>0&&!unresolved,'window-fulfillment')
  need(contribution!==null&&contribution>0,'positive-contribution')
  need(actions.length>=2,'two-decisions')
  need(actions.some(c=>c.outcome==='stop'||c.outcome==='rollback'),'stop-or-rollback')
  const stage=!blockers.length?9:l.foundation!==5?(l.foundation===3||l.foundation===1?l.foundation:null):
    !sameOrderComplete?5:!repeatUse||unit===null?7:8
  return {metrics,blockers,stage}
}

// asOf is exclusive. All time windows use UTC. Annual service uses completed days,
// while cash is net of dated reversals. 30-day contribution includes all six costs.
// An optional live verifier belongs to trusted server code, never request data.
export function economics(input:EconomicsInput,verify?:VerifyLedger){
  const {mode,asOf,ledger}=input
  const now=utc(asOf)
  const actual:Metrics={...empty},simulation:Metrics={...empty}
  let score:number|null=null,simulatedScore:number|null=null
  let blockers:string[]=[]
  try{
    if(!Number.isFinite(now))blockers=['invalid-as-of']
    else if(!ledger||ledger.project!=='global-startup'||ledger.basis!==mode||
      utc(ledger.reconciledThrough)!==now)blockers=['missing-reconciliation']
    else if(mode!=='synthetic'&&(mode!=='live'||verify?.(ledger,asOf)!==true))blockers=['unverified-live']
    else {
      const result=calculate(ledger,now)
      blockers=result.blockers
      if(mode==='live'){
        Object.assign(actual,result.metrics)
        score=result.stage
      }else{
        Object.assign(simulation,result.metrics)
        simulatedScore=result.stage
      }
    }
  }catch{blockers=['invalid-evidence']}
  if(mode==='synthetic')blockers=['synthetic-only',...blockers]
  return {mode,targetCents,actual,simulation,score,simulatedScore,nineReady:score===9,
    blockers,gap:annualGap(asOf,actual.netCents)}
}
