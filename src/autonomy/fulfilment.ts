// One project-local snapshot. Only aggregate integers cross the SQL boundary.
// Like scripts/funnel-audit.sql, this uses Payment Link records written by the
// webhook handler. A checkout-only order lacks the required invoice evidence.
const query = `
WITH
clock(n) AS (SELECT CAST(? AS INTEGER)),
markers(value) AS (
  SELECT value FROM json_each('["qa","test","fixture","internal","demo","smoke","checkout","temp",
    "tmp","trial","sandbox","local","mock","staging","probe","synthetic","staff","admin","testing"]')
),
-- A notice can precede the first order in D1. Keep the live scope
-- allow-list common to unmatched notices and project orders.
scopes AS (
  SELECT scope FROM billing_orders
  UNION SELECT scope FROM link_invoices
  UNION SELECT scope FROM link_exceptions
),
live AS (
  SELECT scope FROM scopes
  WHERE scope GLOB 'acct_?*/live' AND substr(scope,6,length(scope)-10) NOT GLOB '*[^A-Za-z0-9]*'
    AND lower(substr(scope,6,length(scope)-10)) NOT IN (SELECT value FROM markers)
),
project AS (
  SELECT o.scope,o.id,o.account_id,o.price,o.consent_at,o.status,o.session,o.subscription,
    o.paid_until,o.updated,c.customer AS bound_customer,n,
    trim(a.username)<>'' AND typeof(o.consent_at)='integer' AND o.consent_at BETWEEN 1 AND n
    AND coalesce(o.session,'') NOT GLOB 'cs_test_*'
    AND NOT EXISTS (SELECT 1 FROM markers WHERE
      replace(replace(lower(trim(a.username)),'_','-'),'.','-')||'-' GLOB value||'-*') AS eligible
  FROM billing_orders o JOIN live ON live.scope=o.scope JOIN accounts a ON a.id=o.account_id
  JOIN billing_customers c ON c.account_id=o.account_id AND c.scope=o.scope
  CROSS JOIN clock
  WHERE o.origin='https://global-startup.org'
),
orders AS (SELECT * FROM project WHERE eligible),
shared AS (
  SELECT s.scope,s.customer FROM link_sessions s
  JOIN billing_orders o ON o.id=s.order_id AND o.scope=s.scope
  GROUP BY s.scope,s.customer HAVING count(DISTINCT o.account_id)>1
),
held AS (
  SELECT o.id FROM orders o JOIN link_refs r ON r.scope=o.scope AND r.sub=o.subscription
  LEFT JOIN link_payments p ON p.scope=r.scope AND p.invoice=r.digest
  JOIN link_holds h ON h.scope=r.scope AND h.reference IN (r.digest,p.intent)
),
paid AS (
  SELECT o.*,s.customer,i.invoice,i.stamp,i.until_ts
  FROM orders o
  JOIN link_sessions s ON s.scope=o.scope AND s.order_id=o.id AND s.session=o.session AND s.sub=o.subscription
  JOIN link_subscriptions t ON t.scope=s.scope AND t.sub=s.sub AND t.customer=s.customer AND t.price=o.price
  JOIN link_invoices i ON i.scope=s.scope AND i.sub=s.sub AND i.invoice=t.invoice
    AND i.customer=s.customer AND i.price=o.price
  WHERE o.status='active' AND t.status='active' AND i.status='paid'
    AND s.paid=1 AND s.failed=0 AND s.session GLOB 'cs_live_?*'
    AND trim(s.customer)<>'' AND trim(s.sub)<>'' AND trim(i.invoice)<>''
    AND o.price GLOB 'price_?*' AND substr(o.price,7) NOT GLOB '*[^a-zA-Z0-9]*'
    -- Payment Links may not populate the optional customer until later.
    AND (o.bound_customer IS NULL OR o.bound_customer=s.customer)
    AND NOT EXISTS (SELECT 1 FROM billing_customers x
      WHERE x.scope=o.scope AND x.customer=s.customer AND x.account_id<>o.account_id)
    AND NOT EXISTS (SELECT 1 FROM shared x WHERE x.scope=o.scope AND x.customer=s.customer)
    AND typeof(i.stamp)='integer' AND typeof(t.stamp)='integer'
    AND i.stamp BETWEEN o.consent_at AND n AND t.stamp BETWEEN o.consent_at AND n
    AND typeof(t.until_ts)='integer' AND typeof(i.until_ts)='integer'
    AND typeof(o.paid_until)='integer' AND o.paid_until=min(i.until_ts,t.until_ts) AND o.paid_until>n
    AND NOT EXISTS (SELECT 1 FROM held WHERE held.id=o.id)
),
periods AS (
  SELECT o.id,i.stamp,i.until_ts
  FROM paid o JOIN link_invoices i ON i.scope=o.scope AND i.sub=o.subscription
    AND i.price=o.price AND i.customer=o.customer AND i.status='paid'
  WHERE trim(i.invoice)<>'' AND typeof(i.stamp)='integer' AND typeof(i.until_ts)='integer'
    AND i.stamp BETWEEN o.consent_at AND o.stamp AND i.until_ts>i.stamp AND i.until_ts<=o.until_ts
),
renewals AS (
  -- A second notice for one service period is not a renewal.
  SELECT o.id FROM paid o WHERE EXISTS (
    SELECT 1 FROM periods prev WHERE prev.id=o.id AND prev.until_ts<=o.stamp)
),
panels(value) AS (
  SELECT value FROM json_each('["invoice","industrial-quotes","support-tickets","user-simulation","knowledge-retrieval"]')
),
briefs AS (
  SELECT b.id,b.order_id,b.status,b.created,b.attempts,b.delivered,b.opened,b.source,b.next_attempt,b.lease_until,
    o.n,CASE WHEN json_valid(b.report) THEN b.report END AS doc,
    CASE WHEN json_valid(b.selection_snapshot) THEN b.selection_snapshot END AS snap,
    b.selection_snapshot IS NOT NULL AS pinned
  FROM agent_briefs b JOIN paid o ON b.scope=o.scope AND b.order_id=o.id AND b.account_id=o.account_id
  WHERE typeof(b.created)='integer' AND typeof(b.expires)='integer'
    AND b.created BETWEEN o.n-2592000 AND o.n AND b.expires>o.n AND b.campaign IN ('organic','invited')
    AND (b.source IN ('direct','coding','contracts','refunds','guide-coding','market','research','shortlist')
      OR b.source IN (SELECT value FROM panels)
      OR (b.locale='zh' AND b.source IN ('launch-coding','launch-refunds','launch-contracts'))
      OR (b.locale='en' AND b.source='guide-market'))
),
delivered AS (
  SELECT id,order_id,opened,delivered,n FROM briefs b
  WHERE b.status='delivered' AND typeof(b.attempts)='integer' AND b.attempts BETWEEN 1 AND 3
    AND typeof(b.delivered)='integer' AND b.delivered BETWEEN b.created AND b.n
    AND EXISTS (SELECT 1 FROM periods p WHERE p.id=b.order_id AND b.delivered>=p.stamp AND b.delivered<p.until_ts)
    AND json_extract(doc,'$.engine') GLOB '@cf/?*'
    AND json_type(doc,'$.strategy')='object'
    AND (SELECT count(DISTINCT key) FROM json_each(doc,'$.strategy')
      WHERE key IN ('position','workflow','experiment','pivot') AND type='text' AND trim(value)<>'')=4
    AND json_type(doc,'$.matches')='array'
    AND (SELECT count(DISTINCT CASE WHEN m.type='object' THEN json_extract(m.value,'$.source') END)
      FROM json_each(doc,'$.matches') m
      WHERE CASE WHEN m.type='object' THEN json_extract(m.value,'$.source') GLOB 'https://?*' END)>=3
    AND CASE WHEN b.source='shortlist' OR b.source IN (SELECT value FROM panels) OR b.pinned THEN
      (b.source='shortlist' OR (b.source=json_extract(snap,'$.data.panel.key')
        AND json_extract(snap,'$.data.panel.revision')=json_extract(snap,'$.selection.revision')))
      AND json_type(snap,'$.selection.revision')='text' AND trim(json_extract(doc,'$.revision'))<>''
      AND json_extract(doc,'$.revision')=json_extract(snap,'$.selection.revision')
      AND json_array_length(doc,'$.matches')=3 AND json_array_length(snap,'$.data.matches')=3
      AND json_array_length(snap,'$.selection.ids')=3
      AND (SELECT count(DISTINCT value) FROM json_each(snap,'$.selection.ids') WHERE type='text' AND trim(value)<>'')=3
      AND (SELECT count(*) FROM json_each(doc,'$.matches') r
        JOIN json_each(snap,'$.data.matches') m ON m.key=r.key
        JOIN json_each(snap,'$.selection.ids') k ON k.key=r.key
        WHERE CASE WHEN r.type='object' AND m.type='object' THEN
          k.value=json_extract(m.value,'$.company.slug')
          AND json_extract(r.value,'$.name')=json_extract(m.value,'$.company.name')
          AND json_extract(r.value,'$.source')=json_extract(m.value,'$.company.source')
          AND json_extract(r.value,'$.documentation') IS json_extract(m.value,'$.company.documentation')
        END)=3
    ELSE 1 END
),
stalled AS (
  SELECT id FROM orders WHERE status='processing' AND updated<n-900
  UNION SELECT order_id FROM briefs WHERE status='failed'
    OR (status='running' AND lease_until<n-1800)
    OR (status='queued' AND next_attempt<n-1800 AND created<n-1800)
),
unverified AS (SELECT id FROM orders WHERE status='active' EXCEPT SELECT id FROM paid),
invalid_reports AS (
  SELECT order_id FROM briefs WHERE status='delivered' AND id NOT IN (SELECT id FROM delivered)
),
flagged AS (
  SELECT id FROM orders WHERE status='review'
  UNION SELECT id FROM unverified UNION SELECT id FROM held
  UNION SELECT order_id FROM invalid_reports UNION SELECT id FROM stalled
),
-- Untied notices cannot establish an order or customer. An unknown live
-- scope is a reconciliation signal only. Skip known foreign/test-only scopes.
alert_scopes AS (
  SELECT scope FROM orders
  UNION SELECT l.scope FROM live l WHERE NOT EXISTS (
    SELECT 1 FROM billing_orders o WHERE o.scope=l.scope)
),
unmatched AS (
  SELECT count(*) AS amount FROM link_invoices i CROSS JOIN clock
  WHERE i.scope IN (SELECT scope FROM alert_scopes) AND i.status='paid' AND i.stamp BETWEEN n-2592000 AND n
    AND NOT EXISTS (SELECT 1 FROM link_sessions s WHERE s.scope=i.scope AND s.sub=i.sub)
),
exceptions AS (
  SELECT count(*) AS amount FROM link_exceptions e CROSS JOIN clock
  WHERE e.scope IN (SELECT scope FROM alert_scopes) AND e.created BETWEEN n-2592000 AND n
)
SELECT (SELECT count(*) FROM orders) AS orders,
  (SELECT count(*) FROM orders WHERE status IN ('pending','processing')) AS pending,
  (SELECT count(*) FROM project WHERE NOT eligible) AS excluded,
  (SELECT count(*) FROM paid) AS paid, (SELECT count(*) FROM renewals) AS renewed,
  (SELECT count(DISTINCT order_id) FROM delivered) AS delivered,
  (SELECT count(DISTINCT order_id) FROM delivered WHERE typeof(opened)='integer' AND opened BETWEEN delivered AND n) AS retrieved,
  (SELECT count(*) FROM stalled) AS stalled, (SELECT count(*) FROM unverified) AS unverified,
  (SELECT count(DISTINCT order_id) FROM invalid_reports) AS invalidReports,
  (SELECT count(*) FROM flagged) AS flaggedOrders,
  (SELECT amount FROM unmatched) AS unmatched, (SELECT amount FROM exceptions) AS exceptions
`

const counters=['orders','pending','excluded','paid','renewed','delivered','retrieved','stalled','unverified',
  'invalidReports','flaggedOrders','unmatched','exceptions'] as const
type Counts=Record<(typeof counters)[number],number>

// "paid" means a currently active, signed-evidence subscription, not cash
// receipts. "retrieved" is an account API read, never a human-read receipt.
// These tables do not prove independence, net revenue or provider settlement.
export async function fulfilment(db:D1Database,now:number){
  if(!Number.isSafeInteger(now)||now<=0||now>253402300799)throw Error('Invalid UTC seconds')
  const unavailable='Fulfilment evidence unavailable'
  let row:Counts|null
  try{row=await db.prepare(query).bind(now).first<Counts>()}catch{throw Error(unavailable)}
  if(!row)throw Error(unavailable)
  const counts={} as Counts
  for(const key of counters){
    if(!Number.isSafeInteger(row[key])||row[key]<0)throw Error(unavailable)
    counts[key]=row[key]
  }
  const flags=counts.flaggedOrders+counts.unmatched+counts.exceptions
  if(!Number.isSafeInteger(flags)||counts.retrieved>counts.delivered||counts.delivered>counts.paid||
    counts.renewed>counts.paid||counts.paid>counts.orders||counts.pending>counts.orders||counts.flaggedOrders>counts.orders)throw Error(unavailable)
  const reasons:string[]=[],recommendations:string[]=[]
  function note(code:string,hint:string){reasons.push(code);recommendations.push(hint)}
  if(counts.unmatched||counts.exceptions)note('unmatched_notice','核对未匹配发票与回调异常，保留待核状态。')
  if(counts.unverified)note('unverified_payment','核对有效期、订阅、发票及风险挂起证据。')
  if(counts.stalled)note('stalled','检查超时订单和交付队列，勿重复扣款。')
  if(counts.invalidReports)note('invalid_report','复核报告来源、选中版本和交付时有效的付款周期。')
  if(counts.flaggedOrders)note('order_review','先核查异常订单。')
  if(!counts.paid){
    if(counts.pending)note('pending_checkout','存在待确认付款的结账请求，优先展示交付样例并核查首份简报需求保存。')
    note('no_verified_payment','等待同一订单的有效订阅与已付发票。')
  }
  else {
    if(counts.paid>counts.delivered)note('delivery_unproven','核查是否保存需求及关联交付。单独订阅无需生成报告。')
    if(counts.delivered>counts.retrieved)note('retrieval_unproven','检查登录后同一账户的报告取回入口。')
    if(!counts.renewed)note('renewal_unproven','等待已跨服务周期的后续已付发票。')
    note('independence_unknown','独立性、人工介入及支付商对账另行核验。')
  }
  return {...counts,flags,reasons,recommendations,independent:null,reconciled:null,netRevenue:null}
}
