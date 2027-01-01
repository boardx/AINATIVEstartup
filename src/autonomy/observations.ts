import {day,type Stages} from './stages.ts'

// Reuse the same closed set as funnel-audit. Legacy previews, newsletter
// opens and article requests cannot be counted as a confirmed quote.
const panels=['invoice','industrial-quotes','support-tickets','user-simulation','knowledge-retrieval']
const topics=['direct','coding','contracts','refunds','guide-coding','market','research','shortlist',...panels]
const channels=[...topics.flatMap(t=>[t,t==='shortlist'?'en-shortlist':'organic-en-'+t,
  t==='shortlist'?'en-shortlist':'invited-en-'+t]),'organic-en-guide-market','invited-en-guide-market',
  'launch-coding','launch-refunds','launch-contracts']
const totals=`WITH allowed AS (SELECT value AS source FROM json_each(?)),
a AS (SELECT *,source IN (SELECT source FROM allowed) AS commercial FROM acquisition_daily
 WHERE day>=date(?,'unixepoch') AND day<date(?,'unixepoch') AND day=date(day)
 AND (source IN (SELECT source FROM allowed) OR source='directory'))
SELECT count(DISTINCT day) AS observedDays,
 total(CASE WHEN source='directory' THEN visits END) AS requests,
 total(CASE WHEN commercial THEN measured END) AS quotes,
 total(CASE WHEN commercial THEN insufficient END) AS insufficient,
 total(CASE WHEN commercial THEN intent END) AS intents,
 total(CASE WHEN commercial THEN previews-measured END) AS excluded,
 total(CASE WHEN visits<0 OR measured<0 OR insufficient<0 OR intent<0 OR measured<intent
  OR previews<measured THEN 1 ELSE 0 END) AS malformed
FROM a`
type Counts={observedDays:number,requests:number,quotes:number,insufficient:number,intents:number,excluded:number,malformed:number}
export async function observations(db:D1Database,now:number){
  const end=Math.floor(now/day)*day,start=end-day*7
  const row=await db.prepare(totals).bind(JSON.stringify(channels),start,end).first<Counts>()
  if(!row||row.malformed!==0||row.observedDays>7||!['observedDays','requests','quotes','intents','insufficient','excluded']
    .every(k=>Number.isSafeInteger(row[k as keyof Counts])&&row[k as keyof Counts]>=0))throw Error('Invalid counts')
  // Requests and quotes can be from unrelated visitors. No conversion ratios.
  return {...row,start,end,attributed:null,uniqueVisitors:null,qualifiedOrganizations:null}
}

// Observe the existing schedule after it runs, including older pinned builds.
// A scan inside Promise.allSettled can fail without rejecting the whole cron.
export async function stageEvidence(db:D1Database,now:number):Promise<Stages>{
  const tick=Math.floor(now/300)*300
  const row=await db.prepare(`SELECT
   (SELECT CASE WHEN state!='ok' OR finished IS NULL THEN 'failed'
    WHEN stalled>0 OR payment_flags>0 OR source_state IN ('partial','failed') THEN 'risk' ELSE 'ok' END FROM operating_runs WHERE tick=?) AS core,
   (SELECT count(*) FROM staff_reviews WHERE day=date(?,'unixepoch')) AS roles,
   (SELECT max(created) FROM staff_reviews WHERE day=date(?,'unixepoch')) AS reviewed,
   count(*) AS providers, max(success) AS scanned,
   total(CASE WHEN failures>0 OR success IS NULL OR success<? OR success>unixepoch() OR
    (next_run<=? AND lease_until<=?) THEN 1 ELSE 0 END) AS bad
   FROM demand_checks WHERE source IN ('ask_hn','contracts_finder','find_a_tender')`)
   .bind(tick,now,now,now-7*3600,now,now)
   .first<{core:Stages['core']|null,roles:number,reviewed:number|null,providers:number,scanned:number|null,bad:number}>()
  if(!row)throw Error('Missing scheduler evidence')
  return {core:row.core??'failed',
    staff:row.roles!==10||!row.reviewed?'failed':row.reviewed>=tick?'ok':'idle',
    demand:row.providers<1||row.bad===row.providers?'failed':row.bad||row.providers<3?'partial':
      row.scanned&&row.scanned>=tick?'ok':'idle'}
}
