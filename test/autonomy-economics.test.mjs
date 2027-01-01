import assert from 'node:assert/strict'
import test from 'node:test'
import {annualGap,economics} from '../src/autonomy/economics.ts'
import {prices} from '../src/plans.ts'

const basis='synthetic', asOf='2027-03-03T00:00:00Z', mode=basis
const utc=d=>d+'T00:00:00Z'
function invoice(n,renew=false){
  const id='invoice_'+n+'_'+Number(renew)
  const start=renew?'2027-02-01':'2027-01-01'
  return {basis,id,order:'order_'+n,org:'org_'+n,independent:true,reconciled:true,
    plan:'team',currency:'usd',cents:prices.team,start,end:renew?'2027-03-01':'2027-02-01',
    paidAt:utc(start),deliveredAt:start+'T01:00:00Z',deliveredInvoice:id,
    autonomous:true,activated:true,notified:true,claimable:true,retrieved:true,reused:renew}
}
function sample(){
  const invoices=Array.from({length:6},(_,i)=>invoice(i)).concat([0,1,2].map(i=>invoice(i,true)))
  const days=Array.from({length:30},(_,i)=>({
    basis,day:new Date(Date.UTC(2027,1,1+i)).toISOString().slice(0,10),operating:true,
    interventions:0,processing:1,model:2,cloud:3,data:4,acquisition:5,other:6
  }))
  const changes=['adjust','stop'].map((outcome,i)=>({basis,decision:'decision_'+i,
    outcome,evidenceBased:true,autonomous:true,at:utc(days[i].day)}))
  return {basis,project:'global-startup',reconciledThrough:asOf,foundation:5,
    invoices,days,changes,refunds:[]}
}
const refund=(i,cents=prices.team)=>({basis,id:'reverse_'+i,invoice:'invoice_'+i+'_1',
  cents,at:'2027-02-11T09:00:00Z',reconciled:true})
function run(mutate=()=>{}){
  const ledger=sample()
  mutate(ledger)
  const out=economics({mode,asOf,ledger})
  assert.equal(out.nineReady,false)
  assert.equal(out.score,null)
  assert.equal(out.gap.gapCents,null)
  assert(Object.values(out.actual).every(v=>v===null))
  assert(out.blockers.includes('synthetic-only'))
  assert.doesNotMatch(JSON.stringify(out),/invoice_|org_|order_|decision_|reverse_/)
  return out
}

test('unavailable ledger never fills the annual gap or counts with zero',()=>{
  for(const mode of ['synthetic','live']){
    const r=economics({mode,asOf})
    assert.equal(r.gap.gapCents,null)
    assert.equal(r.gap.fromVerifiedGap,null)
    assert.equal(r.score,null)
    assert.equal(r.nineReady,false)
    assert(Object.values(r.actual).concat(Object.values(r.simulation)).every(v=>v===null))
  }
})
test('calendar scenarios use full days, exact price and monthly anniversaries',()=>{
  const jan=annualGap(utc('2027-01-01'))
  assert.equal(jan.daysLeft,365)
  assert.deepEqual(jan.zeroBaseScenario,{teamCustomers:419,studioCustomers:56})
  assert.deepEqual(annualGap(utc('2026-10-31')),jan)
  const dec=annualGap(utc('2027-12-31'),100_000_000-642)
  assert.equal(dec.daysLeft,1)
  assert.equal(dec.dailyRequiredCents,642)
  assert.deepEqual(dec.fromVerifiedGap,{teamCustomers:2,studioCustomers:1})
  assert.equal(annualGap('2027-12-31T00:00:00.001Z',1).daysLeft,0)
  assert.equal(annualGap(utc('2028-01-01'),1).fromVerifiedGap.teamCustomers,null)
  assert.equal(annualGap(utc('2028-01-01'),100_000_001).dailyRequiredCents,0)
  for(const n of [-1,0.2,NaN,Infinity,'5',Number.MAX_SAFE_INTEGER+1]){
    assert.equal(annualGap(asOf,n).gapCents,null)
  }
  for(const date of ['2027-02-29T00:00:00Z','2027-02-01','2027-01-01T00:00:00+08:00']){
    assert.equal(annualGap(date,0).gapCents,null)
    assert.equal(economics({mode,asOf:date}).blockers.at(-1),'invalid-as-of')
  }
})
test('a full synthetic proof remains exclusively a simulated score',()=>{
  const r=run(), a=r.simulation
  assert.equal(r.simulatedScore,9)
  assert.deepEqual(r.blockers,['synthetic-only'])
  assert.deepEqual([a.paidOrders,a.paidInvoices,a.customers,a.delivered,a.notified,
    a.claimable,a.retrieved,a.renewals,a.repeatCustomers,a.eligibleCustomers,
    a.retainedCustomers,a.retentionBps],[6,9,6,9,9,9,9,3,3,6,3,5000])
  assert.deepEqual([a.netCents,a.cashCents,a.progressBps],[179100,179100,17])
  assert.deepEqual([a.windowCashCents,a.windowCostCents,a.contributionCents,
    a.windowPaidCustomers,a.unitContributionCents,a.interventions,a.continuousDays],
    [59700,630,59070,3,19690,0,30])
})
test('mode text cannot assert trust, stubbed attestations cannot promote mixed records',()=>{
  const ledger=sample()
  const request={mode:'live',asOf,ledger}
  assert.equal(economics(request,()=>true).score,null)
  ledger.basis='live'
  for(const verify of [undefined,()=>false,()=>{throw new Error('redacted')},()=>true]){
    const r=economics(request,verify)
    assert.equal(r.actual.netCents,null)
    assert.equal(r.nineReady,false)
    assert.doesNotMatch(JSON.stringify(r),/redacted/)
  }
  assert.equal(economics({mode,asOf,ledger:sample()},()=>true).score,null)
})
test('service year and dated cash are separate even on cross-year refunds',()=>{
  const ledger=sample()
  ledger.days=[]
  ledger.changes=[]
  ledger.reconciledThrough=utc('2028-01-10')
  ledger.invoices=[2026,2027].map((year,i)=>({...invoice(i),start:year+'-12-24',
    paidAt:utc(year+'-12-24'),end:(year+1)+'-01-24',deliveredAt:utc(year+'-12-25')}))
  const project=()=>economics({mode,asOf:ledger.reconciledThrough,ledger}).simulation
  assert.equal(project().netCents,19900)
  assert.equal(project().cashCents,19900)
  ledger.refunds=[{...refund(1),invoice:'invoice_1_0',at:utc('2028-01-02')}]
  assert.equal(project().netCents,19900-Math.floor(19900*8/31))
  assert.equal(project().cashCents,19900)
  ledger.refunds.push({...refund(0,500),invoice:'invoice_0_0',at:utc('2027-01-02')})
  assert.equal(project().netCents,19400-Math.floor(19400*8/31))
  assert.equal(project().cashCents,19400)
})
test('partial day cash does not front-load unearned service',()=>{
  const ledger=sample(), cutoff='2027-01-01T12:00:00Z'
  Object.assign(ledger,{invoices:[invoice(0)],changes:[],days:[],reconciledThrough:cutoff})
  const r=economics({mode,asOf:cutoff,ledger}).simulation
  assert.equal(r.cashCents,prices.team)
  assert.equal(r.netCents,0)
  assert.equal(r.retentionBps,null)
})
test('event order and exact duplicate rows do not alter a projection or inputs',()=>{
  const ledger=sample(), before=structuredClone(ledger)
  const baseline=economics({mode,asOf,ledger})
  assert.deepEqual(ledger,before)
  assert.deepEqual(run(l=>{
    for(const key of ['invoices','days','changes']){
      const a=l[key]
      a.push(Object.fromEntries(Object.entries(a[0]).reverse()))
      a.reverse()
    }
  }),baseline)
  const partial=run(l=>{l.refunds=[refund(1,800),refund(1,800)]}).simulation
  assert.equal(partial.windowCashCents,58900)
  assert.equal(partial.customers,6)
  assert.equal(partial.renewals,3)
  const full=run(l=>{l.refunds=[refund(1,800),{...refund(1,19100),id:'other'}]})
  assert.equal(full.simulation.repeatCustomers,2)
  assert.equal(full.simulation.delivered,8)
  assert(full.blockers.includes('three-repeat-customers'))
})
test('conflicts, overlap, invalid charges, unrelated reversals and missing provenance fail closed',()=>{
  const bad=[
    l=>l.invoices.push({...invoice(0),notified:false}),
    l=>l.invoices.push({...invoice(0),id:'another'}),
    l=>l.invoices[0].independent=false,l=>l.invoices[0].reconciled=false,
    l=>l.invoices[0].cents--,l=>l.invoices[0].currency='eur',l=>l.invoices[0].basis='live',
    l=>l.invoices[0].start='2027-01-33',l=>l.invoices[0].order='order_1',
    l=>l.invoices[8].paidAt=asOf,l=>l.invoices[0].org='sensitive@example.invalid',
    l=>l.refunds.push(refund(8)),l=>l.refunds.push(refund(2,19901)),
    l=>l.refunds.push(refund(1,1),refund(1,2)),
    l=>l.refunds.push({...refund(1),at:utc('2027-01-01')}),
    l=>l.refunds.push({...refund(1),reconciled:false}),
    l=>l.days.push({...l.days[0],interventions:1}),
    l=>l.changes.push({...l.changes[0],outcome:'stop'}),
    l=>l.reconciledThrough=utc('2027-03-02'),l=>l.project='other',
    l=>l.refunds=undefined,l=>l.days[1].other=Number.MAX_SAFE_INTEGER
  ]
  for(const mutate of bad){
    const r=run(mutate)
    assert.equal(r.simulatedScore,null,String(mutate))
    assert.equal(r.simulation.netCents,null,String(mutate))
  }
})
test('autonomous proof cannot skip prior stages or conflate report, notice, availability and use',()=>{
  for(const foundation of [undefined,1,3,5]){
    const r=run(l=>{l.foundation=foundation})
    assert.equal(r.simulatedScore,foundation===5?9:foundation??null)
  }
  for(const patch of [{activated:false},{autonomous:false},{deliveredInvoice:'other'},{deliveredAt:asOf}]){
    const r=run(l=>l.invoices.forEach(i=>Object.assign(i,patch)))
    assert.equal(r.simulation.delivered,0)
    assert.equal(r.simulatedScore,5)
  }
  const noNotice=run(l=>l.invoices.forEach(i=>i.notified=false))
  assert.equal(noNotice.simulation.delivered,9)
  assert.equal(noNotice.simulation.notified,0)
  assert.equal(noNotice.simulation.claimable,9)
  assert.equal(noNotice.simulatedScore,5)
  const noRead=run(l=>l.invoices.forEach(i=>i.retrieved=false))
  assert.equal(noRead.simulatedScore,7)
  assert.equal(noRead.simulation.claimable,9)
  assert.equal(noRead.simulation.retrieved,0)
  assert.equal(run(l=>l.invoices.forEach(i=>i.reused=false)).simulatedScore,7)
  const reopened=run(l=>l.invoices.slice(6).forEach(i=>i.order+='new'))
  assert.equal(reopened.simulation.repeatCustomers,3)
  assert.equal(reopened.simulation.renewals,0)
  assert.equal(reopened.simulation.retentionBps,0)
  assert.equal(reopened.simulatedScore,7)
})
test('missing costs, partial records and idle windows cannot earn level nine',()=>{
  for(const field of ['acquisition','cloud','model','processing','data','other']){
    const r=run(l=>l.days[17][field]=null)
    assert.equal(r.simulation.cashCents,179100)
    assert.equal(r.simulation.contributionCents,null)
    assert.equal(r.simulation.unitContributionCents,null)
    assert.equal(r.simulatedScore,7)
  }
  const missed=run(l=>l.days.splice(0,1))
  assert.equal(missed.simulation.continuousDays,29)
  assert.equal(missed.simulation.interventions,null)
  const idle=run(l=>{l.invoices=[]})
  assert.equal(idle.simulation.paidOrders,0)
  assert.equal(idle.simulation.unitContributionCents,null)
  assert.equal(idle.simulation.retentionBps,null)
  assert(idle.blockers.includes('window-fulfillment'))
})
test('daily continuity, intervention, profitability, completed orders and real decisions are separate gates',()=>{
  for(const [mutate,expected] of [
    [l=>l.days[0].operating=false,'thirty-days'],
    [l=>l.days[29].interventions=1,'interventions'],
    [l=>l.days[5].interventions=null,'interventions'],
    [l=>l.days[5].other+=59070,'positive-contribution'],
    [l=>l.changes[1]={...l.changes[0]},'two-decisions'],
    [l=>l.changes[0].at=utc('2027-01-31'),'two-decisions'],
    [l=>l.changes[1].evidenceBased=false,'two-decisions'],
    [l=>l.changes[1].outcome='adjust','stop-or-rollback'],
    [l=>l.invoices[7].activated=false,'window-fulfillment'],
    [l=>l.invoices.splice(4,1),'six-independent-customers']
  ]){
    const r=run(mutate)
    assert.equal(r.simulatedScore,8,String(mutate))
    assert(r.blockers.includes(expected),String(mutate))
  }
})

test('missing diary is unknown, historical payments and present uptime alone cannot show active business',()=>{
  const missing=run(l=>{delete l.days})
  assert.equal(missing.simulation.continuousDays,null)
  assert.equal(missing.simulation.interventions,null)
  assert.equal(missing.simulation.windowCostCents,null)
  const noRecent=run(l=>{l.invoices=l.invoices.slice(0,6)})
  assert.equal(noRecent.simulation.customers,6)
  assert.equal(noRecent.simulation.continuousDays,30)
  assert.equal(noRecent.simulation.windowPaidCustomers,0)
  assert.equal(noRecent.simulation.windowFulfilled,0)
  assert(noRecent.blockers.includes('window-fulfillment'))
})
test('one minute before the rolling cutoff changes the business window, not the annual ledger',()=>{
  const out=run(l=>l.invoices[6].paidAt='2027-01-31T23:59:00Z')
  assert.equal(out.simulation.windowCashCents,39800)
  assert.equal(out.simulation.windowPaidCustomers,2)
  assert.equal(out.simulation.windowFulfilled,2)
  assert.equal(out.simulation.cashCents,179100)
  const rollback=run(l=>l.changes[1].outcome='rollback')
  assert.equal(rollback.simulatedScore,9)
})
test('a change of tier at renewal is counted once, according to the independently paid plan',()=>{
  const r=run(l=>Object.assign(l.invoices[6],{plan:'studio',cents:prices.studio}))
  assert.equal(r.simulation.windowCashCents,prices.studio+2*prices.team)
  assert.equal(r.simulation.paidOrders,6)
  assert.equal(r.simulation.renewals,3)
  assert.equal(r.simulation.retentionBps,5000)
})
