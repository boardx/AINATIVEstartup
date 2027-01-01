// Local composition only. Not imported by the public Worker. The Foundation
// package and verified identity lookup must be supplied by the project harness.
const project='global-startup'
export const order=['overview','customers','gtm','finance','agents','support','resources','decisions','audit']
export function projectSnapshot(ops,online){
  const s=online?.['mail-summary']
  const m={
    overview:['reports_delivered',ops?.delivered,ops?.at_utc],
    customers:['active_subscriptions',online?.funnel?.active,online?.funnel?.checked_utc],
    gtm:['saved_intent_not_qualified_buyers',ops?.saved_intent,ops?.at_utc],
    finance:['signed_paid_invoices',ops?.signed_paid,ops?.at_utc],
    agents:['public_sources_in_failure',ops?.failing_sources,ops?.at_utc],
    support:['requests_needing_review',s?.needs_review,s?.observed_utc],
    resources:['account_credits_available',null,null],
    decisions:['pending_authorized_decisions',null,null],
    audit:['project_admin_events',null,null]
  }
  return order.map(area=>{
    const [metric,count,utc]=m[area]
    const ts=typeof utc==='string'&&/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(utc)?Date.parse(utc.replace(' ','T')+'Z'):NaN
    const ok=Number.isSafeInteger(count)&&count>=0&&Number.isFinite(ts)
    return Object.freeze({project_id:project,area,metric,observed_at:ok?new Date(ts).toISOString():null,
      state:ok?'verified':'unknown',count:ok?count:null})
  })
}
// Synthetic compatibility exercise. Access signature verification must occur in
// the trusted Access layer. This helper cannot authenticate a real request.
export function isolatedFixture({projectWorker,owner,resolveVerified,rows,now}){
  if(!owner?.email?.endsWith('@example.invalid')||owner.project!==project||owner.role!=='owner'||!owner.sub||
    !owner.audience||owner.issuer!=='https://access.example.invalid'||!Number.isSafeInteger(now))throw Error('fixture only')
  return projectWorker(project,async(p,identity)=>{
    const v=await resolveVerified(identity)
    if(!v||v.mock!==true||p!==project||v.project!==project||v.actorType!=='human'||v.email!==owner.email||
      v.email!==identity.email||v.sub!==owner.sub||v.role!==owner.role||v.issuer!==owner.issuer||v.audience!==owner.audience||
      !Number.isSafeInteger(v.exp)||v.exp<=now||!Number.isSafeInteger(v.iat)||v.iat>now||v.verified!==true)throw Error('denied')
    return {verified:true,project,role:'owner',id:v.sub,kind:'human'}
  },async(p,area)=>{
    const found=rows.filter(row=>row.area===area&&row.project_id===p)
    if(found.length!==1||p!==project)throw Error('denied')
    const row=found[0],age=now-Date.parse(row.observed_at)/1000
    const ok=row.state==='verified'&&Number.isSafeInteger(row.count)&&row.count>=0&&age>=0&&age<=300
    return {project_id:p,area,state:ok?'verified':'unknown',count:ok?row.count:null}
  })
}
