-- Read-only operations query. No addresses, ticket numbers, message bodies or provider diagnostics.
SELECT datetime('now') AS observed_utc, service_replies, daily_limit,
  (SELECT count(*) FROM inbox WHERE source='customer' AND attempted>=unixepoch('now','start of day')) AS attempts_today
  FROM controls WHERE id=1;

SELECT day,recipient,topic,state,SUM(messages) AS total
  FROM mail_daily WHERE source='customer' AND day>=date('now','-29 days')
  GROUP BY day,recipient,topic,state ORDER BY day DESC;

-- Counts are messages, not independent buyers, transactions, or proof of delivery.
SELECT count(*) AS customer_requests,
  count(CASE WHEN i.state='accepted' THEN 1 END) AS accepted,
  count(CASE WHEN i.state='accepted' AND a.matched>=2 THEN 1 END) AS researched,
  count(CASE WHEN i.state='accepted' AND a.model=1 THEN 1 END) AS ai_ranked,
  count(CASE WHEN i.state='accepted' AND a.plan IS NOT NULL THEN 1 END) AS plan_recommended,
  count(CASE WHEN i.state IN ('draft','failed','uncertain') THEN 1 END) AS needs_review
  FROM inbox i LEFT JOIN agent_consultations a ON i.ticket=a.ticket
  WHERE i.source='customer' AND i.created>=unixepoch('now','start of day','-29 days');

SELECT i.recipient,i.topic,i.state,
  datetime(p.inbound,'unixepoch') AS inbound_utc,
  datetime(i.replied,'unixepoch') AS submitted_utc,
  datetime(p.returned,'unixepoch') AS returned_utc,p.threaded
  FROM probes p LEFT JOIN inbox i ON p.ticket=i.ticket ORDER BY p.started DESC LIMIT 10;
