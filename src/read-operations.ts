// Aggregate-only. No ids, questions, account data, per-source names or invoice numbers cross the service boundary.
const statusSql=`SELECT unixepoch() as observed,
 (SELECT count(*) FROM source_status) AS sources,
 (SELECT count(*) FROM source_status WHERE failures>0) AS failing,
 (SELECT max(finished) FROM operating_runs WHERE state='ok') AS last_ok,
 (SELECT count(*) FROM operating_runs WHERE tick>=unixepoch('now','start of day') AND state='ok') AS successful,
 (SELECT count(*) FROM operating_runs WHERE tick>=unixepoch('now','start of day') AND state='failed') AS failures,
 (SELECT json_extract(stats,'$.total') FROM directory_meta WHERE id=1) AS profiles`
const dailySql=`SELECT day,sum(visits) AS requests FROM acquisition_daily
 WHERE day BETWEEN date('now','-13 days') AND current_date AND date(day)=day
 GROUP BY day ORDER BY day ASC`
const stats=['active','canceled','shared','delivered','retrieved','signed_notices','self_reported','saved_accounts','orders','retained','previews','intent','failed_jobs','stalled_jobs','retried_jobs','linked_invoices','unmatched','flagged'] as const
export async function readOperations(db:D1Database,funnelSql:string){
 const [f,s,d]=await db.batch<Record<string,unknown>>([db.prepare(funnelSql),db.prepare(statusSql),db.prepare(dailySql)])
 const raw=f.results[0],summary=s.results[0]
 if(!raw||!summary||!f.success||!s.success||!d.success)throw Error('Summary unavailable')
 const only=(r:Record<string,unknown>,keys:readonly string[])=>Object.fromEntries(keys.map(k=>[k,Number.isSafeInteger(r[k])&&(r[k] as number)>=0?r[k]:null]))
 return {project_id:'global-startup',version:1,observed:summary.observed,
    counts:only(raw,stats),health:only(summary,['sources','failing','last_ok','successful','failures','profiles']),
    days:d.results.map(r=>({day:r.day,requests:r.requests}))}
}
