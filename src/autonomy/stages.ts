export type Policy={mode:'observe'|'site',revision:number,expires:number}
export type Stages={
  core:'ok'|'failed'|'risk', demand:'idle'|'ok'|'partial'|'failed', staff:'idle'|'ok'|'failed'
}
export const day=86400
export const policyWhere="singleton=1 AND mode IN ('observe','site') AND spend_cents=0 AND revision>0 AND typeof(revision)='integer' AND typeof(expires)='integer' AND expires<=253402300799"
export async function currentPolicy(db:D1Database,now:number){
  return db.prepare('SELECT revision,mode,expires FROM gs_policy WHERE '+policyWhere+' AND expires>?')
    .bind(now).first<Policy>()
}
export async function recordStages(db:D1Database,now:number,s:Stages){
  const policy=await currentPolicy(db,now)
  if(!policy)return
  const tick=Math.floor(now/300)*300
  const row=await db.prepare(`INSERT OR IGNORE INTO gs_stages(tick,revision,core,demand,staff,strategy,recorded)
    SELECT ?,revision,?,?,?,'due',unixepoch() FROM gs_policy
    WHERE ${policyWhere} AND revision=? AND expires>unixepoch() AND ?>=unixepoch()-900
    AND ?<=unixepoch()+60 RETURNING tick`)
    .bind(tick,s.core,s.demand,s.staff,policy.revision,now,now).first()
  if(!row)return
  if(tick%day<300)await db.prepare('DELETE FROM gs_stages WHERE tick<?').bind(tick-45*day).run()
  return {tick,policy}
}
export async function closeStages(db:D1Database,tick:number,outcome:'idle'|'applied'|'blocked'|'failed'){
  await db.prepare("UPDATE gs_stages SET strategy=? WHERE tick=? AND strategy='due'").bind(outcome,tick).run()
}
