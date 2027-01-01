import test from 'node:test'
import assert from 'node:assert/strict'
import {reachWindow} from '../scripts/reach-window.mjs'
const at='2026-12-28 00:31:57'
const raw={notifications:[{checked_utc:at,pricing_visits:1,pricing_previews:0,pricing_intent:0}],
  acquisition:[{visits:92,case_visits:2,measured:1}],funnel:[{checked_utc:at,previews:0,legacy:7,orders:1}],
  orders:[{checked_utc:at,all_orders:1,signed_paid_invoices:1}],inbound:[{customer_requests:0}],extra:'private'}
test('stored aggregate windows never imply article attribution, revenue or a unique buyer',()=>{
 const w=reachWindow(raw,{source:'Telegraph getViews',observedUTC:'2026-12-28T00:31:58Z',pageViews:2})
 assert.equal(w.brand.lifetimeViews,2)
 assert.equal(w.brand.attributedPreviews,null)
 assert.equal(w.pricing7UtcDates.assessment,'visits_without_preview')
 assert.equal(w.site30UtcDates.commercialPreviews,0)
 assert.equal(w.retainedProjectRecords.paidInvoices,1)
 assert.equal(w.retainedProjectRecords.independentlyVerifiedCustomers,null)
 assert.equal(w.retainedProjectRecords.netRevenue,null)
 assert.doesNotMatch(JSON.stringify(w),/private|case_visits/)
})
test('missing, stale-format and synthetic data cannot stand in for observed records',()=>{
 const w=reachWindow({notifications:[{pricing_visits:2}]},{pageViews:2})
 assert.equal(w.brand.lifetimeViews,null)
 assert.equal(w.site30UtcDates.customerRequests,null)
 assert.equal(w.pricing7UtcDates.assessment,'unknown')
 assert.throws(()=>reachWindow({...raw,synthetic:true},{}))
 assert.throws(()=>reachWindow(raw,{fixtureOrders:1}))
})
test('pricing preview and intent remain separate signals',()=>{
 for(const [p,i,status] of [[1,0,'preview_observed'],[1,1,'verify_intent'],[0,1,'review_counters']]){
  const input={notifications:[{...raw.notifications[0],pricing_previews:p,pricing_intent:i}]}
  assert.equal(reachWindow(input,null).pricing7UtcDates.assessment,status)
 }
})
