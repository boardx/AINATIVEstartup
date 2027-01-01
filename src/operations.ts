import { scanAllDemand } from './demand.ts'
import { reviewTeam } from './staff.ts'
import { cleanupAccounts } from './accounts.ts'
import { pump, research } from './briefs.ts'
import { cases } from './acquisition.ts'
import { monitored, sourceHealth, syncSources } from './refresh.ts'

// Leave a synthetic, unbilled catalog check unfinished once per UTC day. Only
// a later scheduled invocation can reclaim it. This never touches customer jobs.
async function drill(db:D1Database) {
  const pending=await db.prepare(`SELECT day FROM recovery_probes WHERE recovered IS NULL AND lease_until<=unixepoch()
    ORDER BY day LIMIT 1`).first<{day:string}>()
  if(pending){
    const brief=await research(db,cases.refunds.question)
    if(brief.matches.length<3)throw Error('Catalog check')
    await db.prepare(`UPDATE recovery_probes SET recovered=unixepoch(),matches=? WHERE day=? AND recovered IS NULL
      AND lease_until<=unixepoch()`).bind(brief.matches.length,pending.day).run()
  }
  await db.prepare(`INSERT INTO recovery_probes(day) SELECT CURRENT_DATE WHERE NOT EXISTS
    (SELECT 1 FROM recovery_probes WHERE day=CURRENT_DATE)`).run()
}
export async function operate(env:Env,controller:ScheduledController){
  if(controller.cron==='m3-offline'){await pump(env);return}
  const db=env.DB,now=Math.floor(controller.scheduledTime/1000)
  const tick=Math.floor(now/300)*300
  const start=await db.prepare('INSERT OR IGNORE INTO operating_runs(tick) VALUES(?) RETURNING tick').bind(tick).first()
  if(!start)return
  let state='ok',source='idle',updated=0,delivered=0,retried=0,stalled=0,flags=0
  try {
    await db.prepare('DELETE FROM agent_briefs WHERE expires<=unixepoch()').run()
    const jobs=await pump(env)
    delivered=jobs.delivered
    retried=jobs.retried
    stalled=jobs.failed
    // An expired order must never be silently handed over to a different subscription.
    await db.prepare(`UPDATE agent_briefs SET status='failed',error='ended',lease=NULL
      WHERE status IN ('queued','running') AND order_id IN
      (SELECT id FROM billing_orders WHERE status IN ('failed','canceled','expired'))`).run()
    const problems=await db.prepare(`SELECT
      (SELECT count(*) FROM billing_orders WHERE status='review' OR (status='processing' AND updated<unixepoch()-1800))
      +(SELECT count(*) FROM link_exceptions WHERE created>unixepoch()-86400) AS flags,
      (SELECT count(*) FROM agent_briefs WHERE status='failed' OR
        (status='running' AND lease_until<unixepoch()-300)) AS stalled`).first<{flags:number,stalled:number}>()
    flags=problems?.flags??0
    stalled=Math.max(stalled,problems?.stalled??0)
    if(stalled||flags)console.warn({event:'operations_review'})
  }catch{state='failed';console.error({event:'operations_queue_failed'})}
  try {
    // Every tick checks due times so outages do not lose a day's refresh.
    // Fetches only run on initialisation, a source's deadline or a bounded retry.
    const stats=await syncSources(env,now)
    updated=stats.added
    if(stats.attempted)source=stats.failed?'partial':'ok'
    if(stats.failed)console.warn({event:'source_retry',count:stats.failed})
  }catch{state='failed';source='failed';console.error({event:'source_unavailable'})}
  try {
    await drill(db)
    if(new Date(controller.scheduledTime).getUTCMinutes()===17){
      await cleanupAccounts(env)
      await db.batch([
        db.prepare("DELETE FROM agent_usage WHERE day<date('now','-90 days')"),
        db.prepare("DELETE FROM interests WHERE created<datetime('now','-90 days')"),
        db.prepare("DELETE FROM operating_runs WHERE tick<unixepoch()-7776000"),
        db.prepare("DELETE FROM recovery_probes WHERE day<date('now','-90 days')")
      ])
    }
  } catch{state='failed';console.error({event:'operations_diagnostics_failed'})}
  await db.prepare(`UPDATE operating_runs SET finished=unixepoch(),state=?,source_state=?,delivered=?,retried=?,
    stalled=?,payment_flags=?,updated=? WHERE tick=?`).bind(state,source,delivered,retried,stalled,flags,updated,tick).run()
  if(state==='failed')throw Error('Operations cycle incomplete')
  // A discovery provider outage cannot hold up paid deliveries or the core health check.
  if(controller.cron.includes('*') || controller.cron==='test-demand'){
    try{await scanAllDemand(db,now)}catch{console.warn({event:'demand_scan_failed'})}
    // Independent, retryable daily review. No access to outbound or payment APIs.
    try{await reviewTeam(db)}catch{console.warn({event:'staff_review_failed'})}
  }
}

// Only non-commercial infrastructure metrics are public. Use the last seven
// complete UTC days, not a count of distinct dates including today.
export async function health(db:D1Database){
  const runs=await db.prepare(`SELECT date(tick,'unixepoch') AS day,count(*) AS ticks,
    sum(state='ok') AS successful,sum(state='failed') AS failures,
    sum(source_state='ok') AS syncs,sum(updated) AS additions,max(finished) AS finished
    FROM operating_runs WHERE tick>=unixepoch('now','start of day','-7 days')
    GROUP BY day ORDER BY day DESC`).all<{day:string,ticks:number,successful:number,failures:number,syncs:number,additions:number,finished:number|null}>()
  const probe=await db.prepare(`SELECT started,recovered,matches FROM recovery_probes WHERE recovered IS NOT NULL
    AND recovered>=unixepoch('now','start of day','-7 days') ORDER BY recovered DESC LIMIT 1`).first()
  const feeds=await sourceHealth(db)
  const today=new Date().toISOString().slice(0,10)
  const last=Math.max(...runs.results.map(r=>r.finished||0),0)
  const completeDays=runs.results.filter(r=>r.day<today && r.successful===288).length
  const fresh=last>0 && last>Date.now()/1000-900
  const ok=fresh && feeds.sources===monitored.length && feeds.healthy===feeds.sources
  return {ok,fresh,intervalMinutes:5,lastFinished:last||null,completeDays,feeds,recoveryDrill:probe,days:runs.results}
}

const xml=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;')
export function rss(items:{name:string,title:string,date:string,url:string}[]){
  const rows=items.filter(i=>/^https:\/\/(?:github\.com|pypi\.org)\//.test(i.url)&&/^\d{4}-\d{2}-\d{2}$/.test(i.date)).map(i=>
    `<item><title>${xml(i.name)} · ${xml(i.title)}</title><link>${xml(i.url)}</link><guid>${xml(i.url)}</guid><pubDate>${new Date(i.date+'T00:00:00Z').toUTCString()}</pubDate></item>`)
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Global Startup · 产品发布动态</title>
<link>https://global-startup.org/venturescope/updates</link><description>追踪 AI 工具的公开版本发布</description>
${rows.join('\n')}</channel></rss>`,{headers:{'Content-Type':'application/rss+xml; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=300'}})
}
