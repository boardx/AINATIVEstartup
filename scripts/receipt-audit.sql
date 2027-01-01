-- Private aggregate only. Requires 0020_receipts. Do not serve via HTTP.
SELECT datetime('now') checked_utc,
 (SELECT enabled FROM receipt_controls WHERE singleton=1) enabled,
 (SELECT count(*) FROM billing_orders o LEFT JOIN receipt_contacts c ON c.order_id=o.id
  WHERE o.scope LIKE '%/live' AND o.status='active' AND o.paid_until>unixepoch() AND c.order_id IS NULL) missing_destination,
 (SELECT count(*) FROM receipt_outbox q JOIN billing_orders o ON q.order_id=o.id
  WHERE o.scope LIKE '%/live' AND q.state='accepted' AND q.kind='payment') payment_accepted,
 (SELECT count(*) FROM receipt_outbox q JOIN billing_orders o ON q.order_id=o.id
  WHERE o.scope LIKE '%/live' AND q.state='accepted' AND q.kind='report') report_accepted,
 (SELECT count(*) FROM receipt_outbox q JOIN billing_orders o ON q.order_id=o.id
  WHERE o.scope LIKE '%/live' AND (q.state IN ('uncertain','failed','suppressed')
   OR (q.state IN ('pending','sending') AND q.due<unixepoch()-600))) review,
 (SELECT count(*) FROM receipt_outbox q JOIN billing_orders o ON q.order_id=o.id
  JOIN agent_briefs b ON b.order_id=q.order_id AND b.id=q.resource AND b.account_id=o.account_id AND b.scope=o.scope
  WHERE o.scope LIKE '%/live' AND q.kind='report' AND q.state='accepted' AND b.opened>=b.delivered) reports_opened_in_account,
 (SELECT coalesce(sum(visits),0) FROM acquisition_daily WHERE source='guide-market' AND day>=date('now','-6 days')) pricing_visits,
 (SELECT coalesce(sum(measured),0) FROM acquisition_daily WHERE source='organic-en-guide-market' AND day>=date('now','-6 days')) pricing_previews,
 (SELECT coalesce(sum(intent),0) FROM acquisition_daily WHERE source='organic-en-guide-market' AND day>=date('now','-6 days')) pricing_intent;
