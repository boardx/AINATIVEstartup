// Local, read-only customer-success recommendations. Rows never leave D1.
// Keep the grant, report binding and feedback rules in step with
// scripts/retention-audit.sql and scripts/outcome-audit.sql (see parity tests).
// Require a later request under the same active order. Count each account
// once even if more than one billing scope carries a valid grant.
const aggregate=`WITH
settings AS (SELECT CAST(? AS INTEGER) AS n),
markers(name) AS (
  SELECT value FROM json_each('["qa","test","fixture","internal","demo","smoke","checkout","temp",
    "tmp","trial","sandbox","local","mock","staging","probe"]')
),
active AS MATERIALIZED (
  SELECT o.scope,o.id,o.account_id,o.subscription,s.customer,o.price,o.consent_at,o.paid_until,
    i.stamp AS current_stamp,i.until_ts AS current_end
  FROM billing_orders o JOIN accounts a ON a.id=o.account_id
  JOIN billing_customers c ON c.scope=o.scope AND c.account_id=o.account_id
  JOIN link_sessions s ON s.scope=o.scope AND s.order_id=o.id AND s.session=o.session AND s.sub=o.subscription
  JOIN link_subscriptions t ON t.scope=o.scope AND t.sub=s.sub AND t.customer=s.customer AND t.price=o.price
  JOIN link_invoices i ON i.scope=o.scope AND i.invoice=t.invoice AND i.sub=s.sub AND i.customer=s.customer AND i.price=o.price
  CROSS JOIN settings
  WHERE o.scope GLOB 'acct_?*/live' AND substr(o.scope,6,length(o.scope)-10) NOT GLOB '*[^A-Za-z0-9]*'
    AND NOT EXISTS (SELECT 1 FROM markers WHERE lower(substr(o.scope,6,length(o.scope)-10))=name
      OR lower(a.username)=name OR replace(lower(a.username),'_','-') GLOB name||'-*')
    AND o.origin='https://global-startup.org' AND o.consent_at BETWEEN 1 AND n
    AND o.price GLOB 'price_?*' AND substr(o.price,7) NOT GLOB '*[^A-Za-z0-9]*'
    AND s.paid=1 AND s.failed=0 AND s.session GLOB 'cs_live_?*' AND trim(s.customer)<>'' AND trim(s.sub)<>''
    AND (c.customer IS NULL OR c.customer=s.customer) AND t.stamp BETWEEN o.consent_at AND n
    AND typeof(o.consent_at)='integer' AND typeof(i.stamp)='integer' AND typeof(t.stamp)='integer'
    AND o.status='active' AND t.status='active' AND i.status='paid' AND trim(i.invoice)<>''
    AND typeof(t.until_ts)='integer' AND typeof(i.until_ts)='integer'
    AND typeof(o.paid_until)='integer' AND i.stamp BETWEEN o.consent_at AND n
    AND o.paid_until=min(t.until_ts,i.until_ts) AND o.paid_until>n
    AND NOT EXISTS (SELECT 1 FROM link_refs r
      LEFT JOIN link_payments p ON p.scope=r.scope AND p.invoice=r.digest
      JOIN link_holds h ON h.scope=r.scope AND h.reference IN (r.digest,p.intent)
      WHERE r.scope=o.scope AND r.sub=s.sub)
),
periods AS MATERIALIZED (
  SELECT a.id,v.stamp,v.until_ts
  FROM active a JOIN link_invoices v ON v.scope=a.scope AND v.sub=a.subscription
    AND v.customer=a.customer AND v.price=a.price
  WHERE v.status='paid' AND trim(v.invoice)<>'' AND v.stamp BETWEEN a.consent_at AND a.current_stamp
    AND typeof(v.stamp)='integer' AND typeof(v.until_ts)='integer' AND v.until_ts>v.stamp AND v.until_ts<=a.current_end
),
/* A subsequent order cannot retroactively pay for a retained brief. */
bound AS MATERIALIZED (
  SELECT b.id,b.account_id,b.created,b.delivered,b.source,b.order_id,
    b.outcome IS NOT NULL AS submitted,
    CASE WHEN json_valid(b.outcome) AND length(b.outcome)<=320 THEN b.outcome ELSE '{}' END AS payload,
    date(b.delivered,'unixepoch') AS d0,CASE WHEN json_valid(b.report) THEN b.report END AS doc,
    CASE WHEN json_valid(b.selection_snapshot) THEN b.selection_snapshot END AS snap
  FROM agent_briefs b JOIN active a ON a.id=b.order_id AND a.account_id=b.account_id AND a.scope=b.scope
  CROSS JOIN settings
  WHERE b.status='delivered' AND b.attempts BETWEEN 1 AND 3 AND b.expires>n
    AND b.created BETWEEN n-2592000 AND n AND b.delivered BETWEEN b.created AND n
    AND b.campaign IN ('organic','invited')
    AND typeof(b.created)='integer' AND typeof(b.delivered)='integer' AND typeof(b.expires)='integer'
    AND typeof(b.attempts)='integer'
    AND EXISTS (SELECT 1 FROM periods p WHERE p.id=a.id AND b.delivered>=p.stamp AND b.delivered<p.until_ts)
),
delivered AS MATERIALIZED (
  SELECT id,account_id,created,delivered,order_id,d0,snap IS NOT NULL AS pinned,
    submitted,payload,json_array_length(doc,'$.matches')=3 AS can_respond
  FROM bound WHERE json_type(doc,'$.matches')='array' AND json_extract(doc,'$.engine') GLOB '@cf/?*' AND json_array_length(doc,'$.matches')>=3
    AND json_type(doc,'$.strategy')='object'
    AND (SELECT count(DISTINCT k.key) FROM json_each(doc,'$.strategy') k
      WHERE k.key IN ('position','workflow','experiment','pivot') AND k.type='text' AND trim(k.value)<>'')=4
    AND (SELECT count(DISTINCT CASE WHEN m.type='object' THEN json_extract(m.value,'$.source') END)
      FROM json_each(doc,'$.matches') m
      WHERE CASE WHEN m.type='object' THEN json_extract(m.value,'$.source') GLOB 'https://?*' END)>=3
    AND CASE WHEN source IN ('direct','coding','contracts','refunds','guide-coding','market','research',
      'guide-market','launch-coding','launch-refunds','launch-contracts') THEN snap IS NULL
      ELSE (source='shortlist' OR (source IN ('invoice','industrial-quotes','support-tickets','user-simulation','knowledge-retrieval')
        AND source=json_extract(snap,'$.data.panel.key')
        AND json_extract(snap,'$.data.panel.revision')=json_extract(snap,'$.selection.revision')))
      AND json_type(snap,'$.selection.revision')='text' AND length(trim(json_extract(doc,'$.revision')))>0
      AND json_extract(doc,'$.revision')=json_extract(snap,'$.selection.revision')
      AND json_array_length(doc,'$.matches')=3 AND json_array_length(snap,'$.data.matches')=3
      AND json_array_length(snap,'$.selection.ids')=3
      AND (SELECT count(DISTINCT k.value) FROM json_each(snap,'$.selection.ids') k
        JOIN json_each(snap,'$.data.matches') m ON m.key=k.key
        JOIN json_each(doc,'$.matches') r ON r.key=k.key
        WHERE CASE WHEN k.type='text' AND trim(k.value)<>'' AND m.type='object' AND r.type='object' THEN
          k.value=json_extract(m.value,'$.company.slug')
          AND json_extract(r.value,'$.name')=json_extract(m.value,'$.company.name')
          AND json_extract(m.value,'$.company.website') GLOB 'https://?*'
          AND json_extract(r.value,'$.source')=json_extract(m.value,'$.company.source')
          AND json_extract(r.value,'$.summary') IS json_extract(m.value,'$.company.summary')
          AND json_extract(r.value,'$.checked') IS json_extract(m.value,'$.company.checked')
          AND json_extract(r.value,'$.reason') IS json_extract(m.value,'$.reason')
          AND json_extract(r.value,'$.documentation') IS json_extract(m.value,'$.company.documentation') END)=3 END
),
checks AS MATERIALIZED (
  SELECT b.id,b.account_id,r.state,r.day>b.d0 AS later,
    row_number() OVER (PARTITION BY b.id ORDER BY r.checked DESC) AS ordinal
  FROM delivered b JOIN brief_rechecks r ON r.brief_id=b.id CROSS JOIN settings
  WHERE b.pinned AND typeof(r.checked)='integer' AND r.checked BETWEEN b.delivered AND n AND r.day=date(r.checked,'unixepoch')
    AND r.state IN ('same','changed','replaced','unavailable')
    AND EXISTS (SELECT 1 FROM periods p WHERE p.id=b.order_id AND r.checked>=p.stamp AND r.checked<p.until_ts)
),
facts AS (
  SELECT delivered,can_respond,payload,
    json_extract(payload,'$.decision') AS decision,json_extract(payload,'$.choice') AS choice,
    json_extract(payload,'$.reason') AS reason,json_extract(payload,'$.issue') AS issue,
    json_extract(payload,'$.subject') AS subject
  FROM delivered WHERE submitted
),
feedback AS MATERIALIZED (
  SELECT decision,issue,
    CASE WHEN can_respond AND json_type(payload)='object'
      AND (SELECT count(*) FROM json_each(payload))=6
      AND (SELECT count(DISTINCT key) FROM json_each(payload)
           WHERE key IN ('decision','choice','reason','issue','subject','updated'))=6
      AND json_type(payload,'$.updated')='integer' AND json_extract(payload,'$.updated') BETWEEN delivered AND n
      AND (decision IN ('advance','narrow','stop','undecided') OR decision IS NULL)
      AND (reason IN ('quality','time','cost','risk','fit','evidence','other') OR reason IS NULL)
      AND (issue IN ('identity','source','status','capability','other') OR issue IS NULL)
      AND (decision IS NOT NULL OR issue IS NOT NULL)
      AND (choice IS NULL OR (json_type(payload,'$.choice')='integer' AND choice BETWEEN 0 AND 2))
      AND (subject IS NULL OR (json_type(payload,'$.subject')='integer' AND subject BETWEEN 0 AND 2))
      AND (decision IS NULL)=(reason IS NULL)
      AND coalesce(decision IN ('advance','narrow'),0)=(choice IS NOT NULL)
      AND (issue IS NULL)=(subject IS NULL)
      THEN 1 ELSE 0 END AS valid
  FROM facts CROSS JOIN settings
)
SELECT
  (SELECT count(*) FROM active) AS active,
  (SELECT count(*) FROM delivered) AS reports,
  (SELECT count(*) FROM bound)-(SELECT count(*) FROM delivered) AS unverifiedReports,
  (SELECT count(DISTINCT account_id) FROM delivered) AS accounts,
  (SELECT count(*) FROM delivered WHERE pinned) AS pinned,
  (SELECT count(DISTINCT account_id) FROM (SELECT account_id FROM delivered GROUP BY account_id,order_id
    HAVING max(date(created,'unixepoch'))>min(d0))) AS repeatAccounts,
  (SELECT count(DISTINCT account_id) FROM checks WHERE later) AS recheckAccounts,
  (SELECT count(*) FROM checks WHERE ordinal=1 AND state='changed') AS changedReports,
  (SELECT count(*) FROM checks WHERE ordinal=1 AND state IN ('replaced','unavailable')) AS uncertainReports,
  (SELECT count(*) FROM feedback WHERE valid) AS feedback,
  (SELECT count(*) FROM feedback WHERE valid AND decision IS NOT NULL) AS decisions,
  (SELECT count(*) FROM feedback WHERE valid AND decision='stop') AS stops,
  (SELECT count(*) FROM feedback WHERE valid AND issue IS NOT NULL) AS issues,
  (SELECT count(*) FROM feedback WHERE NOT valid) AS malformed`

const keys=['active','reports','unverifiedReports','accounts','pinned','repeatAccounts',
  'recheckAccounts','changedReports','uncertainReports','feedback','decisions','stops','issues','malformed'] as const
type Counts=Record<typeof keys[number],number>

// Only fixed aggregate aliases and integer values pass through. No DB error,
// extra fields, report contents or identities can reach the caller.
function valid(c:Counts|null):c is Counts{
  return !!c&&Object.keys(c).length===keys.length&&
    keys.every(k=>Object.hasOwn(c,k)&&Number.isSafeInteger(c[k])&&c[k]>=0)&&
    c.active>=c.accounts&&!!c.reports===!!c.accounts&&(!c.unverifiedReports||!!c.active)&&
    c.repeatAccounts<=c.accounts&&c.accounts+c.repeatAccounts<=c.reports&&
    c.recheckAccounts<=Math.min(c.accounts,c.pinned)&&
    c.changedReports+c.uncertainReports<=c.pinned&&c.pinned<=c.reports&&
    c.feedback+c.malformed<=c.reports&&c.stops<=c.decisions&&
    Math.max(c.issues,c.decisions)<=c.feedback&&c.feedback<=c.issues+c.decisions
}

// These are checklists for an authenticated review, never dispatch commands.
// An issue or a stop decision takes precedence over other signals.
const routes={
  evidence_unavailable:[2,'restore_aggregate_read','validate_window'],
  verify_delivery:[2,'check_order_coverage','verify_delivered_report'],
  wait_for_delivery:[0,'check_report_access_when_eligible'],
  repair_evidence:[2,'hold_recommendation','validate_original_sources','compare_current_evidence'],
  review_changes:[1,'show_original_and_current','test_affected_assumptions','offer_optional_feedback'],
  review_decisions:[1,'compare_stop_criteria','record_counterexample_locally','respect_stop'],
  check_repeat_use:[1,'compare_first_and_later_tasks','review_outcome_against_threshold'],
  offer_review:[0,'reopen_original_criteria','compare_trial_results_locally','offer_optional_feedback']
} as const

type Action=keyof typeof routes
function next(c:Counts):Action{
  if(c.issues||c.malformed||c.uncertainReports||c.unverifiedReports)return 'repair_evidence'
  if(!c.reports)return c.active?'verify_delivery':'wait_for_delivery'
  if(c.stops)return 'review_decisions'
  if(c.changedReports)return 'review_changes'
  if(c.decisions)return 'review_decisions'
  if(c.repeatAccounts||c.recheckAccounts)return 'check_repeat_use'
  return 'offer_review'
}

// Rolling retained-brief window, not a cohort renewal rate. One voluntary
// recheck per report per UTC day. Only the most recent result guides action.
// No page visit, account GET, repeat report, decision or invoice count
// establishes renewal, customer independence, or realised customer value.
export async function retention(db:D1Database,now:number){
  const clockOK=Number.isSafeInteger(now)&&now>0&&now<=253402300799
  let c:Counts|null=null
  if(clockOK){
    try{
      const row=await db.prepare(aggregate).bind(now).first<Counts>()
      if(valid(row))c=row
    }catch{ /* Missing schema/failed reads stay unknown. Never propagate SQL errors. */ }
  }
  const action:Action=c?next(c):'evidence_unavailable'
  const [priority,...steps]=routes[action]
  const gaps:string[]=[]
  if(!c)gaps.push(clockOK?'aggregate_unavailable':'invalid_clock')
  else {
    if(!c.active)gaps.push('no_verified_active_grant')
    if(!c.reports)gaps.push('no_retained_delivery')
    if(c.unverifiedReports)gaps.push('unverified_report')
    if(c.malformed)gaps.push('invalid_feedback')
    if(c.uncertainReports||c.issues)gaps.push('source_review_required')
    if(c.reports&&!c.feedback)gaps.push('no_voluntary_feedback')
    if(c.reports&&!c.pinned)gaps.push('no_pinned_comparison')
    if(c.reports&&!c.repeatAccounts&&!c.recheckAccounts)gaps.push('no_later_use_observed')
  }
  gaps.push('renewal_unverified')
  return {action,priority,observedAt:c?now:null,windowDays:30 as const,
    counts:Object.fromEntries(keys.map(k=>[k,c?.[k]??null])) as Record<keyof Counts,number|null>,
    plan:{surface:'in_app' as const,steps},gaps,renewals:null}
}
