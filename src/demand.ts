// A question or a tender is a discovery signal only. No message is sent by this Worker.
// No scraped content is placed in prompts, customer records or the public feed.
import { demandSources } from './requests.ts'
import { procurementSources } from './procurement.ts'

export type Signal={url:string,title:string,excerpt:string,date:number,deadline?:number}
type Sources=Record<string,(now:number)=>Promise<Signal[]>>
const sources:Sources={...demandSources,...procurementSources}
const day=86400
const topics=[
  ['contracts',/\b(legaltech|contract (?:review|intelligence|analysis|lifecycle)|legal ai|ai (?:contract|legal)|legalon|luminance)\b/i],
  ['coding',/\b(code reviews?|pull request review|review bot|coderabbit|greptile|codeant)\b/i],
  ['refunds',/\b(shopify|gorgias|returns automation|refund automation|e-?commerce (?:support|returns)|customer service automation|ai customer support)\b/i],
  ['research',/\b(start-?up (?:databases?|scouting|intelligence|data|discovery)|private (?:company|market) data|venture (?:capital )?(?:data|sourcing)|technology (?:scouting|landscape|horizon scanning)|innovation scouting|deal sourcing|ai (?:startup|vendor)s?)\b/i],
  ['market',/\b(competit(?:ive|or) (?:landscape|intelligence|analys[ie]s|research|mapping|monitoring)|competitor(?:s)? (?:data|tracking)|market (?:map(?:ping)?|landscape|intelligence platform)|vendor (?:evaluation|shortlist|selection)|build (?:or|v[.]?s[.]?) buy)\b/i]
] as const

export function classify(row:Signal,now:number){
  if(!Number.isSafeInteger(row.date)||row.date>now||row.date<=now-30*day||
    row.deadline!==undefined&&(!Number.isSafeInteger(row.deadline)||row.deadline<=now))return null
  let link:URL
  try{link=new URL(row.url)}catch{return null}
  if(link.protocol!=='https:'||link.username||link.password||link.port||link.hash||link.href.length>280||
    !(
      link.hostname==='news.ycombinator.com'&&/^\/item\?id=\d{1,12}$/.test(link.pathname+link.search)||
      link.hostname==='www.find-tender.service.gov.uk'&&!link.search&&/^\/Notice\/\d{6}-20\d{2}$/.test(link.pathname)||
      link.hostname==='www.contractsfinder.service.gov.uk'&&!link.search&&/^\/Notice\/[a-f0-9-]{36}$/i.test(link.pathname)
    ))return null
  const text=(row.title.slice(0,200)+' '+row.excerpt.slice(0,400)).replace(/\s+/g,' ')
  const topic=topics.find(([,re])=>re.test(text))?.[0]
  if(!topic||/\b(show hn|launch hn|hiring|job opening|my startup|i (?:built|made|launched)|we (?:built|launched|sell)|no (?:vendors?|sales|pitches|marketing)|contract award(?:ed)?|award notice|closed tender|deadline passed|withdrawn|cancelled)\b/i.test(text))return null
  const procurement=row.deadline!==undefined
  const request=procurement||/\b(seeking|looking (?:for|to)|in search of|need (?:help|a|an|to)|any(?:one)? (?:recommend|tried|using)|how (?:are|do|can) you|what (?:do you|are you|is the best)|evaluating|shortlisting|recommendations?|request for (?:proposal|information|quotation)|rfi|rfp|invites? (?:bids?|tenders?|vendors?))\b/i.test(text)
  if(!request)return null
  const channel=Number(procurement&&/\b((?:email|send|submit) (?:me|us|your|an?|proposals?|responses?|bids?|at|to)|vendors? (?:can|may|please)|reach out (?:to|at)|invite (?:vendors?|proposals?))\b/i.test(text))
  const urgency=Number(/\b(?:by next|this month|this quarter|budget|paying|purchase|paid|procure|procurement|deadline|tender)\b/i.test(text))
  const score=20+channel*25+urgency*15+Number(procurement)*10+Number(now-row.date<7*day)*10+
    Number(['research','market'].includes(topic))*10
  return {url:link.href,topic,score,channel,date:row.date,deadline:row.deadline??null,
    expires:Math.min(row.deadline??Infinity,row.date+(procurement?30:14)*day)}
}

// Never compete with billing jobs for an unbounded number of requests. Schedule
// at most one call per provider per cycle. Failures back off independently.
export async function scanDemand(db:D1Database,now:number,providers:Sources=sources){
  const configured=Object.keys(providers)
  if(!configured.length)return
  const checks=(await db.prepare('SELECT source,next_run,lease_until,failures FROM demand_checks').all<
    {source:string,next_run:number,lease_until:number,failures:number}>()).results
  const source=configured.find(name=>{
    const row=checks.find(r=>r.source===name)
    return !row||row.next_run<=now&&row.lease_until<=now
  })
  if(!source)return
  const token=crypto.randomUUID()
  const held=await db.prepare(`INSERT INTO demand_checks(source,next_run,lease_until,lease,attempted)
    VALUES(?,0,?,?,?) ON CONFLICT(source) DO UPDATE SET lease_until=excluded.lease_until,lease=excluded.lease,attempted=excluded.attempted
    WHERE next_run<=? AND lease_until<=? RETURNING failures`).bind(source,now+180,token,now,now,now).first<{failures:number}>()
  if(!held)return
  try{
    const raw=await providers[source](now)
    const seen=new Map()
    for(const row of raw.slice(0,200)){
      const result=classify(row,now)
      if(result&&result.expires>now)seen.set(result.url,result)
    }
    const kept=[...seen.values()].sort((a,b)=>b.score-a.score).slice(0,40)
    await db.batch([
      db.prepare(`DELETE FROM demand_signals WHERE expires<=?`).bind(now),
      db.prepare(`DELETE FROM demand_history WHERE day<date('now','-90 days')`),
      db.prepare(`INSERT INTO demand_signals(url,source,topic,published,observed,expires,score,channel_hint,deadline)
        SELECT json_extract(value,'$.url'),?,json_extract(value,'$.topic'),json_extract(value,'$.date'),?,
          json_extract(value,'$.expires'),json_extract(value,'$.score'),json_extract(value,'$.channel'),json_extract(value,'$.deadline')
        FROM json_each(?) WHERE EXISTS (SELECT 1 FROM demand_checks WHERE source=? AND lease=?)
        ON CONFLICT(url) DO UPDATE SET expires=excluded.expires,score=excluded.score,channel_hint=excluded.channel_hint,deadline=excluded.deadline`)
        .bind(source,now,JSON.stringify(kept),source,token),
      db.prepare(`INSERT INTO demand_history(source,runs,clean_candidates,first_seen)
        SELECT source,1,?,(SELECT count(*) FROM demand_signals WHERE source=? AND observed=?) FROM demand_checks WHERE source=? AND lease=?
        ON CONFLICT(day,source) DO UPDATE SET runs=runs+1,clean_candidates=clean_candidates+excluded.clean_candidates,
          first_seen=first_seen+excluded.first_seen`).bind(raw.length,source,now,source,token),
      db.prepare(`UPDATE demand_checks SET success=?,next_run=?,lease=NULL,lease_until=0,failures=0,candidates=?,relevant=?
        WHERE source=? AND lease=?`).bind(now,now+21600,raw.length,kept.length,source,token)
    ])
    return {source,candidates:raw.length,relevant:kept.length}
  }catch{
    await db.batch([
      db.prepare(`INSERT INTO demand_history(source,runs,failures) SELECT source,1,1 FROM demand_checks WHERE source=? AND lease=?
        ON CONFLICT(day,source) DO UPDATE SET runs=runs+1,failures=failures+1`).bind(source,token),
      db.prepare(`UPDATE demand_checks SET failures=failures+1,lease=NULL,lease_until=0,next_run=? WHERE source=? AND lease=?`)
        .bind(now+Math.min(21600,900*2**Math.min(held.failures,5)),source,token)
    ])
    console.warn({event:'public_demand_retry',source})
    return {source,failed:true}
  }
}

export async function publicSources(db:D1Database){
  const checks=(await db.prepare('SELECT source,attempted,success,next_run,failures FROM demand_checks ORDER BY source').all()).results
  const items=(await db.prepare(`SELECT source,topic,url,published,deadline FROM demand_signals WHERE expires>unixepoch()
    ORDER BY score DESC,published DESC LIMIT 16`).all()).results
  return {description:'Public research references only. No buyer identity, commercial intent or permission to contact is verified.',checks,items}
}

export async function scanAllDemand(db:D1Database,now:number,providers:Sources=sources){
  // A cap of three providers, four HTTP requests, no fan-out on results.
  const results=await Promise.allSettled(Object.entries(providers).slice(0,3)
    .map(([source,get])=>scanDemand(db,now,{[source]:get})))
  if(results.some(r=>r.status==='rejected'))console.warn({event:'demand_scan_failed'})
}
