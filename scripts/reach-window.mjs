// Offline. Summarize existing project aggregates without attaching a person
// or attributing a conversion to an article. No collector and no scheduling.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
function count(n){return Number.isSafeInteger(n)&&n>=0?n:null}
function observed(value){
 if(typeof value!=='string')return null
 const utc=/^\d{4}-\d{2}-\d{2} \d\d:\d\d:\d\d$/.test(value)?value.replace(' ','T')+'Z':value
 return utc.endsWith('Z')&&Number.isFinite(Date.parse(utc))?new Date(utc).toISOString():null
}
export function reachWindow(review,article){
 for(const input of [review,article])assert(!input?.synthetic&&!input?.fixtureOrders,'Synthetic data cannot be a production snapshot')
 const funnel=review?.funnel?.[0],pricing=review?.notifications?.[0],inbox=review?.inbound?.[0],orders=review?.orders?.[0]
 const at=observed(funnel?.checked_utc)
 const visits=count(pricing?.pricing_visits),previews=count(pricing?.pricing_previews),intent=count(pricing?.pricing_intent)
 const assessment=!observed(pricing?.checked_utc)||[visits,previews,intent].includes(null)?'unknown':
   intent>previews?'review_counters':intent?'verify_intent':previews?'preview_observed':visits?'visits_without_preview':'no_visit_record'
 const publicPage=article?.source==='Telegraph getViews'&&observed(article.observedUTC)?article:null
 return {
   project:'global-startup',liveRead:false,
   brand:{at:observed(publicPage?.observedUTC),lifetimeViews:count(publicPage?.pageViews),distinctReaders:null,attributedPreviews:null,attributedOrders:null},
   pricing7UtcDates:{at:observed(pricing?.checked_utc),visits,previews,intent,assessment,sourceAttribution:null},
   site30UtcDates:{at,visits:count(review?.acquisition?.[0]?.visits),commercialPreviews:count(funnel?.previews),
    reportedIntent:count(funnel?.intent),customerRequests:count(inbox?.customer_requests),mailAt:observed(review?.support?.[0]?.observed_utc)},
   retainedProjectRecords:{at:observed(orders?.checked_utc),orders:count(orders?.all_orders),paidInvoices:count(orders?.signed_paid_invoices),
    delivered:count(funnel?.delivered),retrieved:count(funnel?.retrieved),independentlyVerifiedCustomers:null,netRevenue:null}
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [a,b]=process.argv.slice(2)
 assert(/^planning\/first\/review-\d{4}-\d\d-\d\d-\d{4}\.json$/.test(a))
 assert(/^planning\/reach\/views-[0-9TZ-]+\.json$/.test(b))
 const read=p=>JSON.parse(readFileSync(p,'utf8'))
 console.log(JSON.stringify(reachWindow(read(a),read(b)),null,2))
}
