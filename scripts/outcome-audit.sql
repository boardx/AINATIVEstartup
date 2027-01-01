/* Fixed totals only. Do not select text, position indices or identifiers in the result. */
WITH
markers(name) AS (
  SELECT value FROM json_each('["qa","test","fixture","internal","demo","smoke","checkout","temp",
    "tmp","trial","sandbox","local","mock","staging","probe"]')
),
retained AS (
  SELECT b.scope,b.account_id,b.order_id,b.delivered,b.outcome IS NULL AS missing,
    CASE WHEN json_valid(b.report) THEN json_array_length(b.report,'$.matches')=3 ELSE 0 END AS can_respond,
    CASE WHEN length(b.outcome)<=320 AND json_valid(b.outcome) THEN b.outcome ELSE '{}' END AS payload
  FROM agent_briefs b JOIN accounts a ON a.id=b.account_id
  WHERE b.status='delivered' AND b.expires>unixepoch() AND b.created BETWEEN unixepoch()-2592000 AND unixepoch()
    AND b.delivered BETWEEN b.created AND unixepoch()
    AND b.scope GLOB 'acct_?*/live' AND substr(b.scope,6,length(b.scope)-10) NOT GLOB '*[^A-Za-z0-9]*'
    AND b.campaign IN ('organic','invited')
    AND b.source IN (SELECT value FROM json_each('["direct","coding","contracts","refunds","guide-coding",
      "market","research","shortlist","invoice","industrial-quotes","support-tickets","user-simulation","knowledge-retrieval"]'))
    AND NOT EXISTS (SELECT 1 FROM markers WHERE lower(substr(b.scope,6,length(b.scope)-10))=name
      OR lower(a.username)=name OR replace(lower(a.username),'_','-') GLOB name||'-*')
),
/* Same signed-session, subscription, current grant and hold checks as funnel-audit.sql.
   EXISTS prevents multiple paid periods from counting a single response twice. */
facts AS (
  SELECT b.*,
    json_extract(payload,'$.decision') AS decision,json_extract(payload,'$.choice') AS choice,
    json_extract(payload,'$.reason') AS reason,json_extract(payload,'$.issue') AS issue,
    json_extract(payload,'$.subject') AS subject,
    EXISTS (
      SELECT 1 FROM billing_orders o
      JOIN billing_customers c ON c.scope=o.scope AND c.account_id=o.account_id
      JOIN link_sessions s ON s.scope=o.scope AND s.order_id=o.id AND s.session=o.session AND s.sub=o.subscription
      JOIN link_subscriptions t ON t.scope=o.scope AND t.sub=s.sub AND t.customer=s.customer AND t.price=o.price
      JOIN link_invoices i ON i.scope=o.scope AND i.invoice=t.invoice AND i.sub=s.sub AND i.customer=s.customer AND i.price=o.price
      JOIN link_invoices v ON v.scope=i.scope AND v.sub=i.sub AND v.customer=i.customer AND v.price=i.price
      WHERE o.scope=b.scope AND o.id=b.order_id AND o.account_id=b.account_id AND o.origin='https://global-startup.org'
        AND o.status='active' AND t.status='active' AND o.consent_at BETWEEN 1 AND unixepoch()
        AND o.price GLOB 'price_?*' AND substr(o.price,7) NOT GLOB '*[^A-Za-z0-9]*'
        AND s.paid=1 AND s.failed=0 AND s.session GLOB 'cs_live_?*' AND trim(s.customer)<>'' AND trim(s.sub)<>''
        AND (c.customer IS NULL OR c.customer=s.customer) AND t.stamp BETWEEN o.consent_at AND unixepoch()
        AND i.status='paid' AND trim(i.invoice)<>'' AND i.stamp BETWEEN o.consent_at AND unixepoch()
        AND o.paid_until=min(t.until_ts,i.until_ts) AND o.paid_until>unixepoch()
        AND v.status='paid' AND trim(v.invoice)<>'' AND v.stamp BETWEEN o.consent_at AND i.stamp
        AND v.until_ts<=i.until_ts AND b.delivered>=v.stamp AND b.delivered<min(v.until_ts,o.paid_until)
        AND NOT EXISTS (SELECT 1 FROM link_refs r
          LEFT JOIN link_payments p ON p.scope=r.scope AND p.invoice=r.digest
          JOIN link_holds h ON h.scope=r.scope AND h.reference IN (r.digest,p.intent)
          WHERE r.scope=o.scope AND r.sub=s.sub)
    ) AS paid
  FROM retained b
),
/* Evaluate the two field-count checks once per retained row. Inlining
   them in every aggregate filter exceeds the D1 aggregate limit. */
checked AS MATERIALIZED (
  SELECT account_id,paid,missing,decision,choice,reason,issue,subject,
    CASE WHEN can_respond AND json_type(payload)='object'
      AND (SELECT count(*) FROM json_each(payload))=6
      AND (SELECT count(DISTINCT key) FROM json_each(payload)
           WHERE key IN ('decision','choice','reason','issue','subject','updated'))=6
      AND json_type(payload,'$.updated')='integer' AND json_extract(payload,'$.updated') BETWEEN delivered AND unixepoch()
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
  FROM facts
)
SELECT CURRENT_TIMESTAMP AS checked_utc,groups.value AS category,
  count(account_id) AS reports,count(DISTINCT account_id) AS accounts,
  count(*) FILTER (WHERE missing) AS unanswered,
  count(*) FILTER (WHERE NOT missing AND NOT valid) AS malformed,
  count(*) FILTER (WHERE valid) AS responses,count(DISTINCT CASE WHEN valid THEN account_id END) AS respondents,
  count(*) FILTER (WHERE valid AND decision='advance') AS advance,
  count(*) FILTER (WHERE valid AND decision='narrow') AS narrow,
  count(*) FILTER (WHERE valid AND decision='stop') AS stop,
  count(*) FILTER (WHERE valid AND decision='undecided') AS undecided,
  count(*) FILTER (WHERE valid AND choice IS NOT NULL) AS with_choice,
  count(*) FILTER (WHERE valid AND reason='quality') AS reason_quality,
  count(*) FILTER (WHERE valid AND reason='time') AS reason_time,
  count(*) FILTER (WHERE valid AND reason='cost') AS reason_cost,
  count(*) FILTER (WHERE valid AND reason='risk') AS reason_risk,
  count(*) FILTER (WHERE valid AND reason='fit') AS reason_fit,
  count(*) FILTER (WHERE valid AND reason='evidence') AS reason_evidence,
  count(*) FILTER (WHERE valid AND reason='other') AS reason_other,
  count(*) FILTER (WHERE valid AND issue='identity') AS issue_identity,
  count(*) FILTER (WHERE valid AND issue='source') AS issue_source,
  count(*) FILTER (WHERE valid AND issue='status') AS issue_status,
  count(*) FILTER (WHERE valid AND issue='capability') AS issue_capability,
  count(*) FILTER (WHERE valid AND issue='other') AS issue_other,
  count(*) FILTER (WHERE valid AND subject IS NOT NULL) AS with_subject
FROM json_each('["live","paid"]') groups LEFT JOIN checked ON groups.value='live' OR checked.paid
GROUP BY groups.value ORDER BY groups.value;
