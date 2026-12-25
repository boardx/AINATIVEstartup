-- Read only. No IDs, URLs, names, emails, questions or report text.
-- Counts are signals to verify. A paid invoice does not establish independence.
WITH
live_orders AS (SELECT * FROM billing_orders WHERE scope LIKE '%/live'),
live_invoices AS (SELECT * FROM link_invoices WHERE scope LIKE '%/live' AND status='paid'),
briefs AS (SELECT * FROM agent_briefs WHERE scope LIKE '%/live' AND expires>unixepoch()),
delivery AS (
  SELECT DISTINCT o.id,o.account_id,b.id AS brief,b.opened,b.qualified
  FROM live_orders o
    JOIN link_sessions s ON o.scope=s.scope AND o.id=s.order_id AND o.subscription=s.sub
    JOIN live_invoices i ON i.scope=o.scope AND i.sub=s.sub AND i.customer=s.customer AND i.price=o.price
    JOIN briefs b ON b.scope=o.scope AND b.account_id=o.account_id AND b.order_id=o.id
  WHERE o.status='active' AND o.paid_until>unixepoch() AND s.paid=1
    AND b.status='delivered' AND b.delivered BETWEEN i.stamp-300 AND i.until_ts
    AND json_extract(b.report,'$.engine') LIKE '@cf/%' AND json_array_length(b.report,'$.matches')>=3
)
SELECT CURRENT_TIMESTAMP AS checked_utc,
  (SELECT count(*) FROM briefs) AS saved_unexpired,
  (SELECT count(DISTINCT account_id) FROM briefs WHERE qualified=1) AS self_reported_only,
  (SELECT count(*) FROM live_orders) AS all_orders,
  (SELECT count(*) FROM live_invoices) AS signed_paid_invoices,
  (SELECT count(*) FROM live_orders WHERE status='active' AND paid_until>unixepoch()) AS current_subscriptions,
  (SELECT count(DISTINCT account_id) FROM delivery) AS paid_ai_accounts_to_verify,
  (SELECT count(DISTINCT account_id) FROM delivery WHERE opened IS NOT NULL) AS inbox_retrieved,
  (SELECT count(*) FROM live_orders WHERE status='review') AS risk_reviews,
  (SELECT count(*) FROM link_exceptions WHERE scope LIKE '%/live') AS exceptions,
  (SELECT count(*) FROM briefs WHERE status='failed') AS failed_briefs,
  (SELECT max(finished) FROM operating_runs WHERE state='ok') AS last_cloud_tick;
SELECT day,source,visits,previews FROM acquisition_daily
  WHERE day>=date('now','-7 days') ORDER BY day DESC,source;
SELECT source,datetime(last_ok,'unixepoch') AS success_utc,last_seen,last_added,failures,
  datetime(next_run,'unixepoch') AS next_attempt_utc FROM source_status ORDER BY source;
SELECT date(tick,'unixepoch') AS day,count(*) AS runs,sum(state='ok') AS passed,sum(updated) AS additions,
  sum(source_state='partial') AS partial,max(stalled) AS max_stalled,max(payment_flags) AS flags
  FROM operating_runs WHERE tick>=unixepoch('now','start of day','-7 days') GROUP BY day ORDER BY day DESC;
SELECT day, source, runs, failures, clean_candidates, first_seen FROM demand_history
  WHERE day>=date('now','-7 days') ORDER BY day DESC,source;
SELECT campaign,locale,source,plan,count(*) AS unexpired,sum(qualified) AS self_reported_only,
  sum(status='delivered') AS delivered,sum(opened IS NOT NULL) AS retrieved
  FROM agent_briefs WHERE scope LIKE '%/live' AND expires>unixepoch()
  GROUP BY campaign,locale,source,plan;
