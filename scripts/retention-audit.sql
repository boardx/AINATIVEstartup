/* A single aggregate snapshot. First full UTC launch day is an assumption. */
WITH
settings AS (SELECT '2026-12-27' AS first_day,unixepoch() AS n),
markers(name) AS (
  SELECT value FROM json_each('["qa","test","fixture","internal","demo","smoke","checkout","temp",
    "tmp","trial","sandbox","local","mock","staging","probe"]')
),
active AS MATERIALIZED (
  SELECT o.scope,o.id,o.account_id,o.subscription,s.customer,o.price,o.consent_at,o.paid_until,
    i.stamp AS current_stamp,i.until_ts AS current_end,max(o.cancel_at_end,t.ending) AS ending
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
    AND o.status='active' AND t.status='active' AND i.status='paid' AND trim(i.invoice)<>''
    AND typeof(t.until_ts)='integer' AND typeof(i.until_ts)='integer'
    AND i.stamp BETWEEN o.consent_at AND n AND o.paid_until=min(t.until_ts,i.until_ts) AND o.paid_until>n
    AND NOT EXISTS (SELECT 1 FROM link_refs r
      LEFT JOIN link_payments p ON p.scope=r.scope AND p.invoice=r.digest
      JOIN link_holds h ON h.scope=r.scope AND h.reference IN (r.digest,p.intent)
      WHERE r.scope=o.scope AND r.sub=s.sub)
),
periods AS MATERIALIZED (
  SELECT a.id,v.stamp,v.until_ts,a.current_stamp,a.ending
  FROM active a JOIN link_invoices v ON v.scope=a.scope AND v.sub=a.subscription
    AND v.customer=a.customer AND v.price=a.price
  WHERE v.status='paid' AND trim(v.invoice)<>'' AND v.stamp BETWEEN a.consent_at AND a.current_stamp
    AND typeof(v.until_ts)='integer' AND v.until_ts>v.stamp AND v.until_ts<=a.current_end
),
billing AS (
  SELECT id,ending,count(*) AS receipts,count(DISTINCT until_ts) AS ends,
    max(until_ts<=current_stamp) AS crossed FROM periods GROUP BY id
),
/* A subsequent order cannot retroactively pay for a retained brief. */
bound AS MATERIALIZED (
  SELECT b.id,b.account_id,b.created,b.delivered,b.opened,b.source,b.order_id,
    date(b.delivered,'unixepoch') AS d0,CASE WHEN json_valid(b.report) THEN b.report END AS doc,
    CASE WHEN json_valid(b.selection_snapshot) THEN b.selection_snapshot END AS snap
  FROM agent_briefs b JOIN active a ON a.id=b.order_id AND a.account_id=b.account_id AND a.scope=b.scope
  CROSS JOIN settings
  WHERE b.status='delivered' AND b.attempts BETWEEN 1 AND 3 AND b.expires>n
    AND b.created BETWEEN n-2592000 AND n AND b.delivered BETWEEN b.created AND n
    AND b.campaign IN ('organic','invited')
    AND EXISTS (SELECT 1 FROM periods p WHERE p.id=a.id AND b.delivered>=p.stamp AND b.delivered<p.until_ts)
),
delivered AS MATERIALIZED (
  SELECT id,account_id,created,delivered,opened,order_id,d0,snap IS NOT NULL AS pinned
  FROM bound WHERE json_extract(doc,'$.engine') GLOB '@cf/?*' AND json_array_length(doc,'$.matches')>=3
    AND json_type(doc,'$.strategy')='object'
    AND (SELECT count(DISTINCT k.key) FROM json_each(doc,'$.strategy') k
      WHERE k.key IN ('position','workflow','experiment','pivot') AND k.type='text' AND trim(k.value)<>'')=4
    AND (SELECT count(DISTINCT CASE WHEN m.type='object' THEN json_extract(m.value,'$.source') END)
      FROM json_each(doc,'$.matches') m
      WHERE CASE WHEN m.type='object' THEN json_extract(m.value,'$.source') GLOB 'https://?*' END)>=3
    AND CASE WHEN source IN ('direct','coding','contracts','refunds','guide-coding','market','research') THEN snap IS NULL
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
  SELECT b.id,b.account_id,r.state,CAST(julianday(r.day)-julianday(b.d0) AS INTEGER) AS age
  FROM delivered b JOIN brief_rechecks r ON r.brief_id=b.id CROSS JOIN settings
  WHERE b.pinned AND r.checked BETWEEN b.delivered AND n AND r.day=date(r.checked,'unixepoch')
    AND r.state IN ('same','changed','replaced','unavailable')
    AND EXISTS (SELECT 1 FROM periods p WHERE p.id=b.order_id AND r.checked>=p.stamp AND r.checked<p.until_ts)
),
/* Count a return only on that exact, fully observed UTC day. */
cohorts AS MATERIALIZED (
  SELECT b.id,w.value AS age,c.id IS NOT NULL AS returned
  FROM delivered b CROSS JOIN settings CROSS JOIN json_each('[7,14]') w
    LEFT JOIN checks c ON c.id=b.id AND c.age=w.value
  WHERE b.pinned AND b.d0>=first_day AND date(b.d0,'+'||w.value||' days')<date(n,'unixepoch')
    AND EXISTS (SELECT 1 FROM periods p WHERE p.id=b.order_id
      AND p.stamp<=unixepoch(b.d0)+w.value*86400 AND p.until_ts>=unixepoch(b.d0)+(w.value+1)*86400)
)
SELECT datetime(n,'unixepoch') AS checked_utc,first_day,
  (SELECT count(*) FROM billing) AS active,
  (SELECT count(*) FROM billing WHERE ending=1) AS ending,
  (SELECT count(*) FROM billing WHERE receipts>ends) AS same_period,
  (SELECT count(*) FROM billing WHERE ends>1) AS different_ends,
  (SELECT count(*) FROM billing WHERE crossed) AS crossed,
  (SELECT count(*) FROM delivered) AS reports,
  (SELECT count(*) FROM delivered WHERE opened BETWEEN delivered AND n) AS loaded,
  (SELECT count(DISTINCT account_id) FROM delivered) AS accounts,
  (SELECT count(*) FROM (SELECT account_id FROM delivered GROUP BY account_id
    HAVING max(date(created,'unixepoch'))>min(d0))) AS repeat_accounts,
  (SELECT count(*) FROM delivered WHERE pinned) AS pinned,
  (SELECT count(*) FROM checks WHERE age=0) AS same_day,
  (SELECT count(*) FROM checks WHERE age>0) AS later_days,
  (SELECT count(DISTINCT id) FROM checks WHERE age>0) AS later_reports,
  (SELECT count(DISTINCT account_id) FROM checks WHERE age>0) AS later_accounts,
  (SELECT count(*) FROM checks WHERE state='same') AS unchanged,
  (SELECT count(*) FROM checks WHERE state='changed') AS changed,
  (SELECT count(*) FROM checks WHERE state='replaced') AS replaced,
  (SELECT count(*) FROM checks WHERE state='unavailable') AS unavailable,
  (SELECT count(*) FROM cohorts WHERE age=7) AS d7_eligible,
  (SELECT count(*) FROM cohorts WHERE age=7 AND returned) AS d7,
  (SELECT count(*) FROM cohorts WHERE age=14) AS d14_eligible,
  (SELECT count(*) FROM cohorts WHERE age=14 AND returned) AS d14
FROM settings;
