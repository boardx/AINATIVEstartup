SELECT date(r.day) AS day, r.role, r.priority, r.policy,
  (SELECT json_group_object(k.key,k.value) FROM json_each(r.evidence) k
   WHERE k.type IN ('integer','real') AND k.key IN
     ('measured','insufficient','intent','guideVisits','guidePreviews','en','zh','scans','discovered',
      'liveSignals','failedSources','saved','qualified','orders','paid','active','renewing','delivered',
      'stalled','review','failedTicks','healthySources','expectedSources','total','ai','missing','staleDays','flags','pilotVisits','decisionsLogged',
      'founderRefundVisits','founderCodeVisits','founderRefundReports','founderCodeReports','founderReports','founderClarifications','founderRechecks','founderDeep')) AS evidence
FROM staff_reviews r
WHERE r.day=(SELECT max(day) FROM staff_reviews WHERE day=date(day) AND day<=CURRENT_DATE)
ORDER BY r.priority DESC, r.role;

SELECT CURRENT_TIMESTAMP AS checked_utc,date('now','-6 days') AS since_utc,
  count(DISTINCT CASE WHEN source NOT LIKE 'founder-%' AND measured+insufficient>0 THEN day END) AS days_with_attempts,
  total(CASE WHEN source NOT LIKE 'founder-%' THEN measured ELSE 0 END) AS previews,
  total(CASE WHEN source NOT LIKE 'founder-%' THEN insufficient ELSE 0 END) AS insufficient,
  total(CASE WHEN source NOT LIKE 'founder-%' THEN intent ELSE 0 END) AS intent,
  total(CASE WHEN source='founder-refunds' THEN visits ELSE 0 END) AS founder_refund_visits,
  total(CASE WHEN source='founder-code-review' THEN visits ELSE 0 END) AS founder_code_visits,
  total(CASE WHEN source='founder-refunds' THEN previews ELSE 0 END) AS founder_refund_reports,
  total(CASE WHEN source='founder-code-review' THEN previews ELSE 0 END) AS founder_code_reports,
  total(CASE WHEN source IN ('founder-first-users','founder-refunds','founder-code-review','founder-direct') THEN previews ELSE 0 END) AS founder_reports,
  total(CASE WHEN source IN ('founder-first-users','founder-refunds','founder-code-review','founder-direct') THEN insufficient ELSE 0 END) AS founder_clarifications,
  total(CASE WHEN source='founder-recheck' THEN previews ELSE 0 END) AS founder_rechecks,
  total(CASE WHEN source='founder-deep' THEN previews ELSE 0 END) AS founder_deep,
  total(CASE WHEN source='guide-coding' THEN visits ELSE 0 END) AS guide_visits,
  total(CASE WHEN source='organic-en-guide-coding' THEN measured ELSE 0 END) AS guide_previews,
  total(CASE WHEN source='guide-coverage' THEN visits ELSE 0 END) AS scorecard,
  total(CASE WHEN source='coverage-match' THEN visits ELSE 0 END) AS scorecard_match,
  total(CASE WHEN source='match-runs' THEN visits ELSE 0 END) AS lists,
  total(CASE WHEN source NOT LIKE 'founder-%' THEN exact_rows ELSE 0 END) AS hits,total(CASE WHEN source NOT LIKE 'founder-%' THEN ambiguous_rows ELSE 0 END) AS ambiguous,total(CASE WHEN source NOT LIKE 'founder-%' THEN missing_rows ELSE 0 END) AS missing,
  total(CASE WHEN source NOT LIKE 'founder-%' THEN invalid_rows ELSE 0 END) AS invalid,total(CASE WHEN source NOT LIKE 'founder-%' THEN duplicate_rows ELSE 0 END) AS duplicates,
  total(CASE WHEN source IN ('shortlist','en-shortlist') THEN measured ELSE 0 END) AS selected,
  total(CASE WHEN source IN ('shortlist','en-shortlist') THEN insufficient ELSE 0 END) AS rejected,
  (SELECT count(*) FROM agent_briefs WHERE source='shortlist' AND selection_snapshot IS NOT NULL
     AND scope GLOB 'acct_?*/live' AND scope NOT IN ('acct_fixture/live','acct_test/live')
     AND expires>unixepoch()) AS retained
FROM acquisition_daily
WHERE day BETWEEN date('now','-6 days') AND CURRENT_DATE AND source NOT IN ('qa','test','fixture');

WITH
live AS (
  SELECT * FROM billing_orders
  WHERE scope GLOB 'acct_?*/live' AND substr(scope,6,length(scope)-10) NOT GLOB '*[^A-Za-z0-9]*'
    AND scope NOT IN ('acct_fixture/live','acct_test/live')
    AND origin='https://global-startup.org'
),
invoices AS (
  SELECT DISTINCT scope,invoice,sub,customer,price,stamp,until_ts FROM link_invoices
  WHERE scope GLOB 'acct_?*/live' AND substr(scope,6,length(scope)-10) NOT GLOB '*[^A-Za-z0-9]*'
    AND scope NOT IN ('acct_fixture/live','acct_test/live')
    AND status='paid' AND invoice<>'' AND stamp BETWEEN 1 AND unixepoch()
),
holds AS (
  SELECT r.scope,r.sub FROM link_refs r JOIN link_holds h ON h.scope=r.scope AND h.reference=r.digest
  UNION
  SELECT r.scope,r.sub FROM link_refs r JOIN link_payments p ON p.scope=r.scope AND p.invoice=r.digest
    JOIN link_holds h ON h.scope=p.scope AND h.reference=p.intent
),
chain AS (
  SELECT o.scope,o.id,o.account_id,s.customer,o.subscription AS sub,i.invoice,i.stamp,i.until_ts,
    o.status,o.paid_until,b.status AS sub_status,b.invoice AS current_invoice,b.until_ts AS sub_end
  FROM live o
    JOIN link_sessions s ON s.scope=o.scope AND s.order_id=o.id AND s.session=o.session AND s.sub=o.subscription
    JOIN link_subscriptions b ON b.scope=s.scope AND b.sub=s.sub AND b.customer=s.customer AND b.price=o.price
    JOIN invoices i ON i.scope=s.scope AND i.sub=s.sub AND i.customer=s.customer AND i.price=o.price
  WHERE s.paid=1 AND s.failed=0 AND s.customer<>'' AND s.sub<>'' AND s.session GLOB 'cs_live_?*'
    AND o.price<>'' AND i.stamp>=o.consent_at AND i.until_ts>i.stamp
    AND o.status IN ('active','canceled') AND b.status IN ('active','canceled')
    AND NOT EXISTS (SELECT 1 FROM holds h WHERE h.scope=o.scope AND h.sub=o.subscription)
),
active AS (
  SELECT * FROM chain WHERE status='active' AND sub_status='active' AND invoice=current_invoice
    AND min(paid_until,sub_end,until_ts)>unixepoch()
),
valid AS (
  SELECT c.* FROM chain c JOIN active a ON a.scope=c.scope AND a.id=c.id
  WHERE c.stamp<=a.stamp AND c.until_ts<=a.until_ts
),
renewal_review AS (
  SELECT scope,sub FROM valid GROUP BY scope,sub HAVING count(DISTINCT until_ts)>1
),
repeat_review AS (
  SELECT a.scope,a.id FROM active a
  WHERE EXISTS (SELECT 1 FROM chain c WHERE c.scope=a.scope AND c.id<>a.id
    AND (c.customer=a.customer OR c.account_id=a.account_id))
),
delivery AS (
  SELECT DISTINCT b.id,b.account_id,b.opened,
    CASE WHEN b.source='shortlist' AND b.selection_snapshot IS NOT NULL
      AND json_extract(b.report,'$.revision')=json_extract(b.selection_snapshot,'$.selection.revision')
      AND json_array_length(b.report,'$.matches')=3
      AND (SELECT count(*) FROM json_each(b.report,'$.matches') AS r
        JOIN json_each(b.selection_snapshot,'$.data.matches') AS m ON m.key=r.key
        WHERE json_extract(r.value,'$.name')=json_extract(m.value,'$.company.name')
        AND json_extract(r.value,'$.source')=json_extract(m.value,'$.company.source'))=3
      THEN 1 ELSE 0 END AS pinned
  FROM valid v JOIN agent_briefs b ON b.scope=v.scope AND b.order_id=v.id AND b.account_id=v.account_id
  WHERE b.status='delivered' AND b.attempts>=1 AND b.expires>unixepoch()
    AND b.delivered>=max(v.stamp,b.created) AND b.delivered<min(v.until_ts,v.paid_until,v.sub_end)
    AND b.delivered<=unixepoch()
    AND CASE WHEN json_valid(b.report) THEN
       json_extract(b.report,'$.engine') GLOB '@cf/?*'
       AND json_type(b.report,'$.strategy')='object'
       AND (SELECT count(DISTINCT field.key) FROM json_each(b.report,'$.strategy') field
            WHERE field.key IN ('position','workflow','experiment','pivot')
              AND field.type='text' AND length(trim(field.value))>0)=4
       AND json_array_length(b.report,'$.matches')>=3
       AND (SELECT count(DISTINCT json_extract(m.value,'$.source')) FROM json_each(b.report,'$.matches') m
            WHERE CASE WHEN m.type='object' THEN json_extract(m.value,'$.source') GLOB 'https://?*' ELSE 0 END)>=3
       ELSE 0 END
)
SELECT
  (SELECT count(*) FROM live) AS order_records,
  (SELECT count(*) FROM invoices) AS signed_paid,
  (SELECT count(*) FROM active) AS active_chains,
  (SELECT count(*) FROM valid) AS linked_invoices,
  (SELECT count(*) FROM renewal_review) AS renewal_subscriptions,
  (SELECT count(*) FROM repeat_review) AS possible_repeat_orders,
  (SELECT count(*) FROM live WHERE status='review') AS flagged_orders,
  (SELECT count(*) FROM delivery) AS retained_deliveries,
  (SELECT count(*) FROM delivery WHERE pinned=1) AS pinned_deliveries,
  (SELECT count(DISTINCT account_id) FROM delivery) AS delivered_accounts,
  (SELECT count(DISTINCT account_id) FROM delivery WHERE opened IS NOT NULL) AS retrieved_accounts;
