/* One read-only snapshot. No account, customer, link, report or cohort values leave SQLite.
   Anonymous counters are separate from retained requests and the live Payment Link ledger. */
WITH
panels(name) AS (
  SELECT value FROM json_each('["invoice","industrial-quotes","support-tickets","user-simulation","knowledge-retrieval"]')
),
topics(name) AS (
  SELECT value FROM json_each('["direct","coding","contracts","refunds","guide-coding","market","research","shortlist"]')
  UNION ALL SELECT name FROM panels
),
launch_topics(name) AS (
  SELECT value FROM json_each('["launch-coding","launch-refunds","launch-contracts"]')
),
channels(name) AS (
  SELECT CASE WHEN t.name='shortlist' AND p.value<>'' THEN 'en-shortlist' ELSE p.value||t.name END
  FROM topics t CROSS JOIN json_each('["","organic-en-","invited-en-"]') p
  UNION ALL SELECT name FROM launch_topics
  UNION ALL SELECT 'organic-en-guide-market'
  UNION ALL SELECT 'invited-en-guide-market'
),
traffic AS (
  SELECT total(measured) AS previews,total(insufficient) AS insufficient,total(intent) AS intent,
    total(max(0,previews-measured)) AS legacy
  FROM acquisition_daily
  WHERE day BETWEEN date('now','-29 days') AND CURRENT_DATE AND date(day)=day
    AND source IN (SELECT name FROM channels)
),
markers(name) AS (
  SELECT value FROM json_each('["qa","test","fixture","internal","demo","smoke","checkout","temp",
    "tmp","trial","sandbox","local","mock","staging","probe"]')
),
order_scopes AS (SELECT scope FROM billing_orders UNION SELECT scope FROM agent_briefs),
payment_scopes AS (SELECT scope FROM link_invoices UNION SELECT scope FROM link_exceptions),
scopes AS (SELECT scope FROM order_scopes UNION SELECT scope FROM payment_scopes),
live AS (
  SELECT scope FROM scopes WHERE scope GLOB 'acct_?*/live'
    AND substr(scope,6,length(scope)-10) NOT GLOB '*[^A-Za-z0-9]*'
    AND lower(substr(scope,6,length(scope)-10)) NOT IN (SELECT name FROM markers)
),
owners AS (
  SELECT id FROM accounts
  WHERE NOT EXISTS (SELECT 1 FROM markers
    WHERE lower(username)=name OR replace(lower(username),'_','-') GLOB name||'-*')
),
orders AS (
  SELECT o.scope,o.id,o.account_id,o.session,o.subscription,o.price,o.status,o.paid_until,
    o.consent_at,o.updated,o.cancel_at_end,c.customer AS bound_customer
  FROM billing_orders o JOIN live USING(scope) JOIN owners u ON u.id=o.account_id
    JOIN billing_customers c ON c.scope=o.scope AND c.account_id=o.account_id
  WHERE o.origin='https://global-startup.org' AND o.consent_at BETWEEN 1 AND unixepoch()
),
briefs AS (
  SELECT b.id,b.scope,b.account_id,b.order_id,b.status,b.created,b.delivered,b.opened,b.attempts,b.source,
    b.qualified,b.next_attempt,b.lease_until,
    CASE WHEN json_valid(b.report) THEN b.report ELSE '{}' END AS doc,
    CASE WHEN json_valid(b.selection_snapshot) THEN b.selection_snapshot ELSE '{}' END AS snapshot,
    b.selection_snapshot IS NOT NULL AS has_snapshot
  FROM agent_briefs b JOIN live USING(scope) JOIN owners u ON u.id=b.account_id
  WHERE b.status<>'expired' AND b.created BETWEEN unixepoch()-2592000 AND unixepoch()
    AND b.expires>unixepoch() AND (b.source IN (SELECT name FROM topics)
      OR (b.locale='zh' AND b.source IN (SELECT name FROM launch_topics))
      OR (b.locale='en' AND b.source='guide-market'))
    AND b.campaign IN ('organic','invited')
),
held AS (
  SELECT r.scope,r.sub FROM link_refs r JOIN link_holds h ON h.scope=r.scope AND h.reference=r.digest
  UNION
  SELECT r.scope,r.sub FROM link_refs r JOIN link_payments p ON p.scope=r.scope AND p.invoice=r.digest
    JOIN link_holds h ON h.scope=p.scope AND h.reference=p.intent
),
/* Keep unmatched live notices visible for reconciliation. Exclude identifiable test
   sessions and notices tied to a known excluded account or a different origin. */
paid AS (
  SELECT i.scope,i.invoice,i.customer,i.sub,i.price,i.stamp,i.until_ts
  FROM link_invoices i JOIN live USING(scope)
    LEFT JOIN link_sessions s ON s.scope=i.scope AND s.sub=i.sub
    LEFT JOIN orders o ON o.scope=s.scope AND o.id=s.order_id
  WHERE i.status='paid' AND trim(i.invoice)<>'' AND i.stamp BETWEEN 1 AND unixepoch()
    AND (s.order_id IS NULL OR (o.id IS NOT NULL AND s.session GLOB 'cs_live_?*'))
),
chain AS (
  SELECT o.scope,o.id,o.account_id,s.customer,s.sub,i.invoice,i.stamp,i.until_ts,o.paid_until,
    o.status,t.status AS sub_status,t.invoice AS current_invoice,t.until_ts AS sub_end,
    max(o.cancel_at_end,t.ending) AS ending
  FROM orders o
    JOIN link_sessions s ON s.scope=o.scope AND s.order_id=o.id AND s.session=o.session AND s.sub=o.subscription
    JOIN link_subscriptions t ON t.scope=s.scope AND t.sub=s.sub AND t.customer=s.customer AND t.price=o.price
    JOIN paid i ON i.scope=s.scope AND i.sub=s.sub AND i.customer=s.customer AND i.price=o.price
  WHERE s.paid=1 AND s.failed=0 AND trim(s.customer)<>'' AND trim(s.sub)<>'' AND s.session GLOB 'cs_live_?*'
    AND (o.bound_customer IS NULL OR o.bound_customer=s.customer)
    AND o.price GLOB 'price_?*' AND substr(o.price,7) NOT GLOB '*[^A-Za-z0-9]*'
    AND i.stamp>=o.consent_at AND i.until_ts>i.stamp AND t.stamp BETWEEN o.consent_at AND unixepoch()
    AND o.status IN ('active','canceled') AND t.status IN ('active','canceled')
    AND NOT EXISTS (SELECT 1 FROM held h WHERE h.scope=o.scope AND h.sub=s.sub)
),
active AS (
  SELECT * FROM chain
  WHERE status='active' AND sub_status='active' AND invoice=current_invoice
    AND paid_until=min(sub_end,until_ts) AND paid_until>unixepoch()
),
valid AS (
  SELECT c.* FROM chain c JOIN active a ON a.scope=c.scope AND a.id=c.id
  WHERE c.stamp<=a.stamp AND c.until_ts<=a.until_ts
),
periods AS (
  SELECT scope,id,count(DISTINCT until_ts) AS ends,count(DISTINCT invoice) AS receipts
  FROM valid GROUP BY scope,id
),
/* Always join the saved order explicitly. A later purchase by this account
   cannot establish which request was paid for until the Worker associates it. */
linked AS (
  SELECT b.*,a.id AS active_id FROM briefs b LEFT JOIN active a
    ON a.scope=b.scope AND a.id=b.order_id AND a.account_id=b.account_id
),
delivered AS (
  SELECT b.id,b.scope,b.account_id,b.order_id,b.attempts,b.opened,b.delivered
  FROM linked b WHERE b.active_id IS NOT NULL AND b.status='delivered' AND b.attempts BETWEEN 1 AND 3
    AND b.delivered BETWEEN b.created AND unixepoch()
    AND EXISTS (SELECT 1 FROM valid v WHERE v.scope=b.scope AND v.id=b.order_id AND v.account_id=b.account_id
      AND b.delivered>=v.stamp AND b.delivered<min(v.until_ts,v.paid_until,v.sub_end))
    AND json_extract(b.doc,'$.engine') GLOB '@cf/?*'
    AND json_type(b.doc,'$.strategy')='object'
    AND (SELECT count(DISTINCT k.key) FROM json_each(b.doc,'$.strategy') k
      WHERE k.key IN ('position','workflow','experiment','pivot') AND k.type='text' AND trim(k.value)<>'')=4
    AND json_array_length(b.doc,'$.matches')>=3
    AND (SELECT count(DISTINCT CASE WHEN m.type='object' THEN json_extract(m.value,'$.source') END)
      FROM json_each(b.doc,'$.matches') m
      WHERE CASE WHEN m.type='object' THEN json_extract(m.value,'$.source') GLOB 'https://?*' ELSE 0 END)>=3
    AND CASE WHEN b.source='shortlist' OR b.source IN (SELECT name FROM panels) OR b.has_snapshot THEN
      (b.source='shortlist' OR (
        b.source=json_extract(b.snapshot,'$.data.panel.key')
        AND json_extract(b.snapshot,'$.data.panel.revision')=json_extract(b.snapshot,'$.selection.revision')))
      AND
      json_type(b.snapshot,'$.selection.revision')='text' AND length(trim(json_extract(b.doc,'$.revision')))>0
      AND json_extract(b.doc,'$.revision')=json_extract(b.snapshot,'$.selection.revision')
      AND json_array_length(b.doc,'$.matches')=3 AND json_array_length(b.snapshot,'$.data.matches')=3
      AND json_array_length(b.snapshot,'$.selection.ids')=3
      AND (SELECT count(DISTINCT value) FROM json_each(b.snapshot,'$.selection.ids')
        WHERE type='text' AND trim(value)<>'')=3
      AND (SELECT count(*) FROM json_each(b.doc,'$.matches') r
        JOIN json_each(b.snapshot,'$.data.matches') m ON m.key=r.key
        JOIN json_each(b.snapshot,'$.selection.ids') k ON k.key=r.key
        WHERE CASE WHEN r.type='object' AND m.type='object' THEN
          k.value=json_extract(m.value,'$.company.slug')
          AND json_extract(r.value,'$.name')=json_extract(m.value,'$.company.name')
          AND json_extract(r.value,'$.source')=json_extract(m.value,'$.company.source')
          AND json_extract(r.value,'$.documentation') IS json_extract(m.value,'$.company.documentation')
          ELSE 0 END)=3
      ELSE 1 END
)
SELECT CURRENT_TIMESTAMP AS checked_utc,date('now','-29 days') AS since_utc,
  traffic.previews,traffic.insufficient,traffic.intent,traffic.legacy,
  (SELECT count(*) FROM linked) AS retained,
  (SELECT count(DISTINCT account_id) FROM linked) AS saved_accounts,
  (SELECT count(*) FROM linked WHERE qualified=1) AS self_reported,
  (SELECT count(*) FROM linked WHERE status='waiting') AS waiting,
  (SELECT count(*) FROM linked WHERE status IN ('queued','running')) AS in_progress,
  (SELECT count(*) FROM linked WHERE status='failed') AS failed_jobs,
  (SELECT count(*) FROM linked WHERE (status='running' AND lease_until<unixepoch()-1800)
    OR (status='queued' AND next_attempt<unixepoch()-1800 AND created<unixepoch()-1800)) AS stalled_jobs,
  (SELECT count(*) FROM linked WHERE attempts>1) AS retried_jobs,
  (SELECT count(*) FROM linked b JOIN orders o ON o.scope=b.scope AND o.id=b.order_id
    AND o.account_id=b.account_id) AS attached,
  (SELECT count(*) FROM orders) AS orders,
  (SELECT count(*) FROM orders WHERE status IN ('pending','processing')) AS pending,
  (SELECT count(*) FROM orders WHERE status='processing' AND updated<unixepoch()-1800) AS stalled_orders,
  (SELECT count(*) FROM orders WHERE status IN ('expired','failed','unpaid','past_due','paused','incomplete','trialing')) AS inactive,
  (SELECT count(*) FROM orders WHERE status='canceled') AS canceled,
  (SELECT count(*) FROM orders WHERE status='review') AS flagged,
  (SELECT count(*) FROM orders o JOIN held h ON h.scope=o.scope AND h.sub=o.subscription) AS held_orders,
  (SELECT count(*) FROM link_exceptions JOIN live USING(scope) WHERE created BETWEEN unixepoch()-2592000 AND unixepoch()) AS exceptions,
  (SELECT count(*) FROM paid) AS signed_notices,
  (SELECT count(*) FROM paid i WHERE NOT EXISTS (
    SELECT 1 FROM link_sessions s WHERE s.scope=i.scope AND s.sub=i.sub)) AS unmatched,
  (SELECT count(*) FROM orders WHERE status='active')-(SELECT count(*) FROM active) AS unverifiable,
  (SELECT count(*) FROM active) AS active,
  (SELECT count(*) FROM active WHERE ending=1) AS ending,
  (SELECT count(*) FROM valid) AS linked_invoices,
  (SELECT count(*) FROM periods WHERE receipts>ends) AS same_period,
  (SELECT count(*) FROM periods WHERE ends>1) AS multiple_periods,
  (SELECT count(*) FROM active a WHERE EXISTS (SELECT 1 FROM chain c WHERE c.scope=a.scope AND c.id<>a.id
    AND (c.customer=a.customer OR c.account_id=a.account_id))) AS shared,
  (SELECT count(*) FROM linked WHERE active_id IS NOT NULL) AS linked_briefs,
  (SELECT count(*) FROM linked WHERE active_id IS NOT NULL AND status='delivered')-(SELECT count(*) FROM delivered) AS invalid_reports,
  (SELECT count(*) FROM delivered) AS delivered,
  (SELECT count(DISTINCT order_id) FROM delivered) AS fulfilled_orders,
  (SELECT count(DISTINCT account_id) FROM delivered) AS delivered_accounts,
  (SELECT count(*) FROM delivered WHERE attempts>1) AS retried_deliveries,
  (SELECT count(*) FROM delivered WHERE opened BETWEEN delivered AND unixepoch()) AS retrieved,
  (SELECT count(DISTINCT account_id) FROM delivered WHERE opened BETWEEN delivered AND unixepoch()) AS retrieved_accounts
FROM traffic;
