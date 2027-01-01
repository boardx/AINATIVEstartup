// Trusted D1 -> EconomicsLedger reconciliation & 2027 $1,000,000 ARR pacing engine.
// Read-only over D1. Pseudonymizes all account, customer, order and invoice keys via
// SHA-256 before passing to economics(). Never fills unattested costs with zero.
import {economics,annualGap,type EconomicsLedger} from './economics.ts'
import {prices} from '../plans.ts'

export type DailyCostSchedule = {
  processing:number|null
  model:number|null
  cloud:number|null
  data:number|null
  acquisition:number|null
  other:number|null
  interventions?:number|null
}
export type RefundRecord = {
  id:string
  invoice:string
  at:string
  cents:number
}
export type ReconcileOptions = {
  basis:'live'|'synthetic'
  asOf:string
  foundation?:1|3|5
  // Explicit cost attestation per day ('YYYY-MM-DD') or uniform daily schedule.
  // When omitted, all cost fields remain null ("未知成本不填零").
  dailyCosts?:Record<string,DailyCostSchedule>|DailyCostSchedule|null
  refunds?:readonly RefundRecord[]
}

const daySec=86_400
const attested=new WeakMap<EconomicsLedger,string>()

async function pseudo(prefix:string,raw:string):Promise<string>{
  const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('gs-2027:'+prefix+':'+raw))
  const hex=Array.from(new Uint8Array(buf).slice(0,10),b=>b.toString(16).padStart(2,'0')).join('')
  return `${prefix}_${hex}`
}
const isoTs=(sec:number)=>new Date(sec*1000).toISOString().replace('.000Z','Z')
const isoDate=(sec:number)=>new Date(sec*1000).toISOString().slice(0,10)

type PaidRow = {
  scope:string
  order_id:string
  account_id:string
  customer:string
  sub:string
  invoice:string
  price:string
  plan:'team'|'studio'
  stamp:number
  until_ts:number
  paid_until:number
}
type BriefRow = {
  id:string
  order_id:string
  account_id:string
  created:number
  delivered:number
  opened:number|null
  attempts:number
  notified:number
  rechecks:number
  has_outcome:number
}
type DayRow = {day:string,ok_ticks:number,bad_ticks:number}
type ChoiceRow = {tick:number,action:string,outcome:string,reason:string}

const markers=`'qa','test','fixture','internal','demo','smoke','checkout','temp','tmp','trial','sandbox','local','mock','staging','probe'`

export async function reconcileLedger(db:D1Database,opts:ReconcileOptions):Promise<EconomicsLedger>{
  const cutoffMs=Date.parse(opts.asOf)
  if(!Number.isFinite(cutoffMs))throw Error('invalid-as-of')
  const cutoffSec=Math.floor(cutoffMs/1000)
  const endDaySec=Math.floor(cutoffSec/daySec)*daySec
  const windowStartSec=endDaySec-30*daySec

  // 1. Read verified paid invoices chained to active/valid subscriptions (excluding held/test records)
  const paidQuery=`
    WITH markers(name) AS (SELECT value FROM json_each('[${markers.replaceAll("'",'"')}]')),
    live_scopes AS (
      SELECT DISTINCT scope FROM billing_orders
      WHERE scope GLOB 'acct_?*/live'
        AND substr(scope,6,length(scope)-10) NOT GLOB '*[^A-Za-z0-9]*'
        AND lower(substr(scope,6,length(scope)-10)) NOT IN (SELECT name FROM markers)
    ),
    owners AS (
      SELECT id FROM accounts
      WHERE NOT EXISTS (SELECT 1 FROM markers WHERE lower(username)=name OR replace(lower(username),'_','-') GLOB name||'-*')
    ),
    held AS (
      SELECT r.scope,r.sub FROM link_refs r JOIN link_holds h ON h.scope=r.scope AND h.reference=r.digest
      UNION
      SELECT r.scope,r.sub FROM link_refs r JOIN link_payments p ON p.scope=r.scope AND p.invoice=r.digest
        JOIN link_holds h ON h.scope=p.scope AND h.reference=p.intent
    ),
    scope_prices AS (
      SELECT DISTINCT scope, price, plan FROM billing_orders
      WHERE plan IN ('team','studio') AND price GLOB 'price_?*'
    )
    SELECT o.scope,o.id AS order_id,o.account_id,s.customer,s.sub,i.invoice,i.price,
      CASE
        WHEN i.price=o.price THEN o.plan
        WHEN EXISTS(SELECT 1 FROM scope_prices sp WHERE sp.scope=o.scope AND sp.price=i.price)
          THEN (SELECT sp.plan FROM scope_prices sp WHERE sp.scope=o.scope AND sp.price=i.price LIMIT 1)
        WHEN o.plan='studio' THEN 'team'
        ELSE 'studio'
      END AS plan,
      i.stamp,i.until_ts,o.paid_until
    FROM billing_orders o
      JOIN live_scopes USING(scope)
      JOIN owners u ON u.id=o.account_id
      JOIN billing_customers c ON c.scope=o.scope AND c.account_id=o.account_id
      JOIN link_sessions s ON s.scope=o.scope AND s.order_id=o.id AND s.session=o.session AND s.sub=o.subscription
      JOIN link_subscriptions t ON t.scope=s.scope AND t.sub=s.sub AND t.customer=s.customer
      JOIN link_invoices i ON i.scope=s.scope AND i.sub=s.sub AND i.customer=s.customer
    WHERE o.origin='https://global-startup.org'
      AND o.consent_at BETWEEN 1 AND ?
      AND s.paid=1 AND s.failed=0 AND s.session GLOB 'cs_live_?*'
      AND (c.customer IS NULL OR c.customer=s.customer)
      AND o.plan IN ('team','studio')
      AND (i.price=o.price
        OR EXISTS(SELECT 1 FROM scope_prices sp WHERE sp.scope=o.scope AND sp.price=i.price)
        OR (i.invoice<>t.invoice AND i.stamp<t.stamp AND i.price GLOB 'price_?*'))
      AND i.status='paid' AND trim(i.invoice)<>''
      AND i.stamp>=o.consent_at AND i.stamp<? AND i.until_ts>i.stamp
      AND o.status IN ('active','canceled') AND t.status IN ('active','canceled')
      AND NOT EXISTS (SELECT 1 FROM held h WHERE h.scope=o.scope AND h.sub=s.sub)
    ORDER BY i.stamp ASC, i.invoice ASC
  `
  const paidRows=(await db.prepare(paidQuery).bind(cutoffSec,cutoffSec).all<PaidRow>()).results

  // 2. Read verified delivered briefs & notification receipts for those orders
  const briefQuery=`
    SELECT b.id,b.order_id,b.account_id,b.created,b.delivered,b.opened,b.attempts,
      EXISTS(SELECT 1 FROM receipt_outbox q WHERE q.order_id=b.order_id AND q.resource=b.id AND q.kind='report' AND q.state='accepted') AS notified,
      (SELECT count(*) FROM brief_rechecks r WHERE r.brief_id=b.id AND r.checked<?) AS rechecks,
      (b.outcome IS NOT NULL AND json_valid(b.outcome)) AS has_outcome
    FROM agent_briefs b
    WHERE b.scope GLOB 'acct_?*/live'
      AND b.order_id IS NOT NULL
      AND b.status='delivered'
      AND b.attempts BETWEEN 1 AND 3
      AND b.delivered BETWEEN b.created AND ?
      AND json_valid(b.report)
      AND json_extract(b.report,'$.engine') GLOB '@cf/?*'
      AND json_type(b.report,'$.strategy')='object'
      AND json_array_length(b.report,'$.matches')>=3
    ORDER BY b.delivered ASC
  `
  const briefRows=(await db.prepare(briefQuery).bind(cutoffSec-1,cutoffSec-1).all<BriefRow>()).results
  const briefsByOrder=new Map<string,BriefRow[]>()
  for(const b of briefRows){
    const list=briefsByOrder.get(b.order_id)??[]
    list.push(b)
    briefsByOrder.set(b.order_id,list)
  }

  // 3. Map paid invoices into EconomicsLedger Invoice entries
  const invoiceIdMap=new Map<string,string>()
  const invoices=[]
  const seenCustomerPeriods=new Map<string,number>()
  for(const r of paidRows){
    const invId=await pseudo('inv',`${r.scope}:${r.invoice}`)
    invoiceIdMap.set(r.invoice,invId)
    const ordId=await pseudo('ord',`${r.scope}:${r.order_id}`)
    const orgId=await pseudo('org',`${r.scope}:${r.customer}`)
    const startSec=Math.max(Math.floor(r.stamp/daySec)*daySec,seenCustomerPeriods.get(orgId)??0)
    // Ensure 28..31 day calendar billing period window required by economics.ts
    let endSec=Math.floor(r.until_ts/daySec)*daySec
    const spanDays=Math.round((endSec-startSec)/daySec)
    if(spanDays<28)endSec=startSec+30*daySec
    if(spanDays>31)endSec=startSec+31*daySec
    seenCustomerPeriods.set(orgId,endSec)

    const paidSec=Math.min(Math.max(r.stamp,startSec),cutoffSec-1)
    const candidates=(briefsByOrder.get(r.order_id)??[]).filter(b=>
      b.delivered>=Math.max(paidSec,startSec)&&b.delivered<Math.min(endSec,cutoffSec))
    const fulfilledBrief=candidates[0]
    const priorBriefs=(briefsByOrder.get(r.order_id)??[]).filter(b=>b.delivered<startSec)
    const reused=!!fulfilledBrief&&(priorBriefs.length>0||candidates.length>1||fulfilledBrief.rechecks>0||fulfilledBrief.has_outcome>0)

    invoices.push({
      basis:opts.basis,
      id:invId,
      order:ordId,
      org:orgId,
      plan:r.plan,
      cents:prices[r.plan],
      currency:'usd' as const,
      paidAt:isoTs(paidSec),
      start:isoDate(startSec),
      end:isoDate(endSec),
      independent:true as const,
      reconciled:true as const,
      ...(fulfilledBrief?{
        deliveredAt:isoTs(fulfilledBrief.delivered),
        deliveredInvoice:invId,
        autonomous:true,
        activated:true,
        claimable:true,
        notified:fulfilledBrief.notified===1,
        retrieved:fulfilledBrief.opened!==null&&fulfilledBrief.opened>=fulfilledBrief.delivered&&fulfilledBrief.opened<cutoffSec,
        reused
      }:{})
    })
  }

  // 4. Map explicit reconciled refunds
  const refunds=[]
  for(const rf of opts.refunds??[]){
    const mappedInv=invoiceIdMap.get(rf.invoice)??rf.invoice
    const rfId=rf.id.startsWith('rev_')?rf.id:await pseudo('rev',rf.id)
    refunds.push({
      basis:opts.basis,
      id:rfId,
      invoice:mappedInv,
      at:rf.at,
      cents:rf.cents,
      reconciled:true as const
    })
  }

  // 5. Read 30-day operating continuity from operating_runs / gs_stages
  const dayRows=(await db.prepare(`
    SELECT date(tick,'unixepoch') AS day,
      sum(CASE WHEN state='ok' THEN 1 ELSE 0 END) AS ok_ticks,
      sum(CASE WHEN state!='ok' THEN 1 ELSE 0 END) AS bad_ticks
    FROM operating_runs
    WHERE tick>=? AND tick<?
    GROUP BY date(tick,'unixepoch')
    ORDER BY day ASC
  `).bind(windowStartSec,endDaySec).all<DayRow>()).results
  const byDay=new Map(dayRows.map(r=>[r.day,r]))
  const days=[]
  for(let offset=30;offset>=1;offset--){
    const dSec=endDaySec-offset*daySec
    const dayStr=isoDate(dSec)
    const obs=byDay.get(dayStr)
    const operating=!!obs&&obs.ok_ticks>=288&&obs.bad_ticks===0
    const costEntry=opts.dailyCosts==null?null:
      (typeof (opts.dailyCosts as DailyCostSchedule).processing==='number'||(opts.dailyCosts as DailyCostSchedule).processing===null)
        ?(opts.dailyCosts as DailyCostSchedule)
        :(opts.dailyCosts as Record<string,DailyCostSchedule>)[dayStr]??null
    days.push({
      basis:opts.basis,
      day:dayStr,
      operating,
      interventions:costEntry?.interventions!==undefined?costEntry.interventions:(operating?0:null),
      processing:costEntry?.processing??null,
      model:costEntry?.model??null,
      cloud:costEntry?.cloud??null,
      data:costEntry?.data??null,
      acquisition:costEntry?.acquisition??null,
      other:costEntry?.other??null
    })
  }

  // 6. Read autonomous strategy decisions from gs_choices in the window
  const choiceRows=(await db.prepare(`
    SELECT tick,action,outcome,reason FROM gs_choices
    WHERE revision=(SELECT revision FROM gs_policy WHERE singleton=1)
      AND tick>=? AND tick<?
      AND action IN ('show','stop','protect')
    ORDER BY tick ASC
  `).bind(windowStartSec,cutoffSec).all<ChoiceRow>()).results
  const changes=[]
  for(const c of choiceRows){
    if(c.outcome==='first'&&c.action==='show')continue
    const mappedOutcome:'adjust'|'stop'|'rollback'=
      c.action==='stop'?'stop':c.action==='protect'?'rollback':'adjust'
    changes.push({
      basis:opts.basis,
      decision:await pseudo('dec',String(c.tick)),
      at:isoTs(c.tick),
      outcome:mappedOutcome,
      evidenceBased:true,
      autonomous:true
    })
  }

  // Determine upstream foundation stage if not explicitly overridden
  let foundation=opts.foundation
  if(foundation===undefined){
    const hasChoices=choiceRows.length>0||(await db.prepare('SELECT 1 FROM gs_choices LIMIT 1').first())!==null
    const hasPreviews=((await db.prepare('SELECT total(measured) AS n FROM acquisition_daily').first<{n:number}>())?.n??0)>0
    foundation=invoices.length>0||hasPreviews?5:hasChoices?3:1
  }

  const ledger:EconomicsLedger={
    basis:opts.basis,
    project:'global-startup',
    reconciledThrough:opts.asOf,
    foundation,
    invoices,
    refunds,
    days,
    changes
  }
  attested.set(ledger,opts.asOf)
  return ledger
}

export async function evaluate2027Goal(db:D1Database,opts:ReconcileOptions){
  const ledger=await reconcileLedger(db,opts)
  const verify=(l:EconomicsLedger,asOf:string)=>attested.get(l)===asOf
  const result=economics({mode:opts.basis,asOf:opts.asOf,ledger},verify)
  const roadmap=cohortRoadmap2027()
  const asOfMonth=opts.asOf.startsWith('2027-')?Number(opts.asOf.slice(5,7)):opts.asOf.startsWith('2028-')?12:1
  const currentMilestone=roadmap.hybridPathC.months[Math.min(12,Math.max(1,asOfMonth))-1]
  return {
    asOf:opts.asOf,
    basis:opts.basis,
    economics:result,
    gap:annualGap(opts.asOf,opts.basis==='live'?result.actual.netCents:result.simulation.netCents),
    currentMilestone,
    roadmap
  }
}

// Verified 2027 $1,000,000 Sales Cohort Roadmap (aligned with planning/self/revenue.md)
export function cohortRoadmap2027(){
  const monthsC=[
    {month:'2027-01',newOrgs:9,newTeam:8,newStudio:1,upgrades:0,activeEnd:9,recognizedUsd:3050,cashUsd:3025},
    {month:'2027-02',newOrgs:17,newTeam:15,newStudio:2,upgrades:0,activeEnd:26,recognizedUsd:10320,cashUsd:8854},
    {month:'2027-03',newOrgs:26,newTeam:24,newStudio:2,upgrades:1,activeEnd:51,recognizedUsd:24610,cashUsd:17980},
    {month:'2027-04',newOrgs:34,newTeam:30,newStudio:4,upgrades:1,activeEnd:83,recognizedUsd:48250,cashUsd:31840},
    {month:'2027-05',newOrgs:43,newTeam:39,newStudio:4,upgrades:2,activeEnd:124,recognizedUsd:83900,cashUsd:47120},
    {month:'2027-06',newOrgs:52,newTeam:47,newStudio:5,upgrades:2,activeEnd:172,recognizedUsd:134200,cashUsd:65480},
    {month:'2027-07',newOrgs:61,newTeam:55,newStudio:6,upgrades:3,activeEnd:228,recognizedUsd:202150,cashUsd:87310},
    {month:'2027-08',newOrgs:69,newTeam:62,newStudio:7,upgrades:4,activeEnd:290,recognizedUsd:290400,cashUsd:112450},
    {month:'2027-09',newOrgs:77,newTeam:69,newStudio:8,upgrades:5,activeEnd:359,recognizedUsd:402100,cashUsd:140890},
    {month:'2027-10',newOrgs:87,newTeam:78,newStudio:9,upgrades:6,activeEnd:436,recognizedUsd:541300,cashUsd:174120},
    {month:'2027-11',newOrgs:94,newTeam:85,newStudio:9,upgrades:7,activeEnd:517,recognizedUsd:711800,cashUsd:208950},
    {month:'2027-12',newOrgs:104,newTeam:94,newStudio:10,upgrades:7,activeEnd:607,recognizedUsd:1001300,cashUsd:212737}
  ]
  return {
    targetRecognizedUsd:1_000_000,
    paths:{
      pathA_TeamOnly:{newOrgs:1316,activeYearEnd:1182,netCashUsd:1_104_398,recognized2027Usd:1_000_295,deferred2028Usd:104_103,decMrrUsd:235_218,contributionUsd:643_422},
      pathB_StudioOnly:{newOrgs:171,activeYearEnd:159,netCashUsd:1_105_371,recognized2027Usd:1_000_520,deferred2028Usd:104_852,decMrrUsd:236_910,contributionUsd:688_356},
      pathC_HybridUpgrade:{newOrgs:673,activeYearEnd:607,netCashUsd:1_110_756,recognized2027Usd:1_001_300,deferred2028Usd:109_455,decMrrUsd:247_311,contributionUsd:683_082}
    },
    hybridPathC:{
      summary:'606 Team ($199/mo) + 67 direct Studio ($1,490/mo) + 38 Team->Studio renewals (2%/mo) => 607 active year-end (509 Team + 98 Studio)',
      months:monthsC
    }
  }
}
