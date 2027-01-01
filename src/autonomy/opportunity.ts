// Topics are hypotheses about a use case, not the author's job or identity.
// Match demand.ts retention windows even before the next scheduled cleanup.
const day=86400
const segments=['founder','operator','investor'] as const
type Segment=typeof segments[number]
type Group={
  segment:Segment,signals:number,tenders:number,eligible:number,due7d:number,providers:number
}

// Only aggregate counts leave D1. A tender has an explicit procurement process.
// A channel hint is a reason to check that process, never permission to reply.
// observed is first seen and can predate the latest revision of a notice.
const aggregate=`WITH live AS (
  SELECT CASE topic WHEN 'market' THEN 'founder' WHEN 'research' THEN 'investor'
           ELSE 'operator' END segment,
    source, deadline, procurement_id IS NOT NULL AS identified,
    source <> 'ask_hn' AND channel_hint=1 AS reviewable
  FROM demand_signals
  WHERE expires>? AND typeof(expires)='integer'
    AND typeof(observed)='integer' AND observed BETWEEN 1 AND ?
    AND typeof(published)='integer' AND published BETWEEN 1 AND ?
    AND topic IN ('market','research','contracts','coding','refunds')
    AND (
      (source='ask_hn' AND deadline IS NULL AND channel_hint=0 AND published>?)
      OR (source IN ('find_a_tender','contracts_finder') AND published>?
        AND typeof(deadline)='integer' AND deadline>? AND channel_hint IN (0,1))
    )
)
SELECT segment, count(*) signals, count(deadline) tenders, sum(reviewable) eligible,
  sum(CASE WHEN reviewable AND deadline<=? THEN 1 ELSE 0 END) due7d,
  count(DISTINCT CASE WHEN reviewable AND identified THEN source END) providers
FROM live GROUP BY segment`

function rank(segment:Segment,rows:Group[]){
  const {signals,tenders,eligible,due7d,providers}=rows.find(r=>r.segment===segment)??
    {signals:0,tenders:0,eligible:0,due7d:0,providers:0}
  // Prioritize a reviewable tender over any number of questions. Cap the
  // influence of volume. Never treat the collector's keyword score as budget.
  const score=Math.min(10,signals*2)+(tenders?15:0)+(eligible?35:0)+
    Math.min(20,eligible*5)+(due7d?10:0)+(providers>=2?10:0)
  const confidence=!signals?'none':providers>=2?'medium':'low'
  const priority=eligible?'verify_budget':tenders?'check_channel':'validate_need'
  return {segment,score,confidence,signals,tenders,eligible,due7d,priority} as const
}

// eligible counts records eligible for *internal research only*. Neither an
// open notice nor a public question establishes a buyer, budget or customer.
export async function opportunity(db:D1Database,now:number){
  if(!Number.isSafeInteger(now)||now<1||now>253402300799) // UTC seconds through 9999, not milliseconds
    throw Error('Invalid opportunity time')
  let rows:Group[]
  try{
    const response:{results:Group[],success?:boolean}=await db.prepare(aggregate)
      .bind(now,now,now,now-14*day,now-30*day,now,now+7*day).all<Group>()
    if(response.success===false)throw Error()
    rows=response.results
  }catch{throw Error('Opportunity query unavailable')}
  if(!Array.isArray(rows)||rows.length>segments.length||
    new Set(rows.map(r=>r?.segment)).size!==rows.length||
    rows.some(r=>!segments.includes(r?.segment)||
      ![r.signals,r.tenders,r.eligible,r.due7d,r.providers].every(n=>Number.isSafeInteger(n)&&n>=0)||
      r.providers>2||r.providers>r.eligible||r.due7d>r.eligible||r.eligible>r.tenders||r.tenders>r.signals))
    throw Error('Invalid opportunity counts')
  const ranked=segments.map(segment=>rank(segment,rows)).sort((a,b)=>
    b.score-a.score||b.eligible-a.eligible||b.due7d-a.due7d||b.signals-a.signals)
  const sum=(key:'signals'|'tenders'|'eligible')=>ranked.reduce((n,row)=>n+row[key],0)
  const signals=sum('signals'),tenders=sum('tenders'),eligible=sum('eligible')
  return {ranked,signals,eligible,channels:{community:signals-tenders,tenders,withHint:eligible},
    buyerVerified:null,budgetVerified:null,customerVerified:null,outreachAllowed:false as const}
}
