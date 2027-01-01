import {additionalSources} from './release-sources.ts'
import { discover } from './discovery.ts'
import { refresh } from './store.ts'

type Source = { domain:string, repo:string, pypi?:string }
type Release = { version:string, title:string, url:string, date:string }
type Result = { seen:number, added:number, feed:string }
const day=86400, hour=3600, wikidata='wikidata'
export const releaseSources:Source[]=[
  {domain:'browser-use.com',repo:'browser-use/browser-use',pypi:'browser-use'},
  {domain:'langchain.com',repo:'langchain-ai/langchain',pypi:'langchain'},
  {domain:'mem0.ai',repo:'mem0ai/mem0',pypi:'mem0ai'},
  {domain:'llamaindex.ai',repo:'run-llama/llama_index',pypi:'llama-index'},
  {domain:'n8n.io',repo:'n8n-io/n8n'},
  ...additionalSources
]

const sources=releaseSources
export const monitored=[wikidata,...sources.map(s=>s.domain)]
const enabled=JSON.stringify(monitored)
// Only the reviewed repository mapping above can determine a request destination.
// Never fetch a URL given in a release, follow redirects, or save authors and bodies.
async function fetchText(url:string,accept:string) {
  const response=await fetch(url,{
    headers:{Accept:accept,'User-Agent':'GlobalStartupBot/1.0 (https://global-startup.org/)'},
    signal:AbortSignal.timeout(9000),redirect:'error'
  })
  if(!response.ok||!response.body) {
    await response.body?.cancel()
    throw Error('Unavailable feed')
  }
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let bytes=0,text=''
  for(;;) {
    const chunk=await reader.read()
    if(chunk.done)break
    bytes+=chunk.value.length
    if(bytes>750000){await reader.cancel();throw Error('Oversized feed')}
    text+=decoder.decode(chunk.value,{stream:true})
  }
  return text+decoder.decode()
}

function dateOf(raw:unknown,now:number,xml=false) {
  if(typeof raw!=='string'||raw.length>40)return null
  const stamp=Date.parse(raw)
  if(!Number.isFinite(stamp)||stamp>now*1000||stamp<Date.UTC(2015,0,1))return null
  const d=new Date(stamp)
  // Reject normalized impossible dates and ambiguous/local time zones.
  if(xml?raw!==d.toUTCString():raw!==d.toISOString().replace('.000Z','Z'))return null
  return d.toISOString().slice(0,10)
}

function versionKey(tag:string,src:Source) {
  // Coalesce identical package and repository tags, retaining distinct SDK namespaces.
  const prefix=src.pypi+'=='
  const lower=tag.toLowerCase()
  return (src.pypi&&lower.startsWith(prefix)?lower.slice(prefix.length):lower).replace(/^v(?=\d)/,'')
}

function github(src:Source,raw:string,now:number):Release[] {
  const data:unknown=JSON.parse(raw)
  if(!Array.isArray(data))return []
  const rows:Release[]=[]
  for(const item of data.slice(0,10)){
    if(item?.prerelease!==false||item?.draft!==false)continue
    const tag=item.tag_name
    if(typeof tag!=='string'||tag.length>70||!/^([a-z0-9._-]{1,42}(@|==|-))?v?\d+(?:\.\d+){1,4}$/i.test(tag))continue
    const date=dateOf(item.published_at,now)
    if(!date||typeof item.html_url!=='string')continue
    const prefix='https://github.com/'+src.repo+'/releases/tag/'
    if(!item.html_url.startsWith(prefix))continue
    try{if(decodeURIComponent(item.html_url.slice(prefix.length))!==tag)continue}catch{continue}
    rows.push({version:versionKey(tag,src),title:'GitHub 版本 '+tag,url:prefix+encodeURIComponent(tag),date})
  }
  return rows
}

function python(src:Source,raw:string,now:number):Release[] {
  const rows:Release[]=[]
  const prefix='https://pypi.org/project/'+src.pypi+'/'
  if(!raw.includes('<link>'+prefix+'</link>')||!raw.includes('</rss>')||/<!DOCTYPE|<!ENTITY/i.test(raw))return []
  for(const block of raw.split('<item>').slice(1,21)){
    const item=block.split('</item>')[0]
    const tag=/<title>(\d+(?:\.\d+){1,4})<\/title>/.exec(item)?.[1]
    const date=dateOf(/<pubDate>([^<]{1,40})<\/pubDate>/.exec(item)?.[1],now,true)
    if(!date||!tag||tag.length>32||!item.includes('<link>'+prefix+tag+'/</link>'))continue
    rows.push({version:tag,title:'PyPI 软件包 '+src.pypi+' '+tag,url:prefix+tag+'/',date})
  }
  return rows
}

// GitHub's Atom feed has an update time, but no stable/prerelease flag. Never
// label this time as a publication date or the tag as a stable release.
function n8nUpdates(raw:string,now:number):Release[] {
  const prefix='https://github.com/n8n-io/n8n/releases'
  if(!raw.includes('href="'+prefix+'.atom"')||!raw.includes('</feed>')||/<!DOCTYPE|<!ENTITY/i.test(raw))return []
  const rows:Release[]=[]
  for(const block of raw.split('<entry>').slice(1,11)){
    const item=block.split(/<content\b|<\/entry>/)[0]
    const tag=/<title>(n8n@\d{1,6}\.\d{1,6}\.\d{1,6})<\/title>/.exec(item)?.[1]
    const date=dateOf(/<updated>([^<]{1,40})<\/updated>/.exec(item)?.[1],now)
    if(!date||!tag)continue
    const url=prefix+'/tag/'+encodeURIComponent(tag)
    if(item.includes('href="'+url+'"'))
      rows.push({version:tag,title:'GitHub 版本记录更新 '+tag+'（可能含预发布）',url,date})
  }
  return rows
}

async function releases(src:Source,now:number) {
  const feed='https://api.github.com/repos/'+src.repo+'/releases?per_page=10'
  try{
    const rows=github(src,await fetchText(feed,'application/vnd.github+json'),now)
    if(!rows.length)throw Error('No stable releases')
    return {feed,rows}
  } catch {
    if(src.domain==='n8n.io'){
      const fallback='https://github.com/n8n-io/n8n/releases.atom'
      const rows=n8nUpdates(await fetchText(fallback,'application/atom+xml'),now)
      if(!rows.length)throw Error('No update records')
      return {feed:fallback,rows}
    }
    if(!src.pypi)throw Error('No release feed')
    const fallback='https://pypi.org/rss/project/'+src.pypi+'/releases.xml'
    const rows=python(src,await fetchText(fallback,'application/rss+xml'),now)
    if(!rows.length)throw Error('No package releases')
    return {feed:fallback,rows}
  }
}

async function importReleases(db:D1Database,src:Source,token:string,now:number):Promise<Result>{
  const result=await releases(src,now)
  const feed=result.feed, rows=[...new Map(result.rows.map(row=>[row.version,row])).values()]
  const written=await db.prepare(`INSERT OR IGNORE INTO source_news(domain,version,title,url,date,feed,observed)
    SELECT c.domain,json_extract(r.value,'$.version'),json_extract(r.value,'$.title'),
      json_extract(r.value,'$.url'),json_extract(r.value,'$.date'),?,?
    FROM json_each(?) r JOIN companies c ON c.domain=? AND c.origin='curated'
    JOIN source_status s ON s.source=c.domain AND s.token=?`).bind(feed,now,JSON.stringify(rows),src.domain,token).run()
  if(!written.meta.changes && !await db.prepare("SELECT 1 FROM companies WHERE domain=? AND origin='curated'").bind(src.domain).first())
    throw Error('No reviewed company mapping')
  return {feed,seen:rows.length,added:written.meta.changes}
}

async function initialize(db:D1Database,now:number) {
  // Preserve the existing 04:17 UTC Wikidata run across rollout. Other feeds run immediately.
  const due=Math.floor(now/day)*day+4*hour+17*60
  const last=await db.prepare("SELECT unixepoch(finished) AS stamp,seen,added FROM syncs WHERE state='ok' ORDER BY id DESC LIMIT 1")
    .first<{stamp:number,seen:number,added:number}>()
  const next=last&&last.stamp>=due?due+day:due
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO source_status(source,next_run,last_ok,last_seen,last_added,feed)
       VALUES('wikidata',?,?,?,?,'https://query.wikidata.org/sparql')`)
      .bind(next,last?.stamp??null,last?.seen??0,last?.added??0),
    ...sources.map(s=>db.prepare('INSERT OR IGNORE INTO source_status(source,next_run) VALUES(?,?)').bind(s.domain,now))
  ])
}

export async function syncSources(env:Env,now:number) {
  const db=env.DB
  const totals={attempted:0,succeeded:0,failed:0,added:0,seen:0}
  if(!Number.isSafeInteger(now)||now<0)throw Error('Expected epoch seconds')
  const status=await db.prepare('SELECT count(*) AS n FROM source_status WHERE source IN (SELECT value FROM json_each(?))').bind(enabled).first<{n:number}>()
  if((status?.n??0)<sources.length+1)await initialize(db,now)
  const queue=(await db.prepare('SELECT source FROM source_status WHERE next_run<=? AND lease_until<=? AND source IN (SELECT value FROM json_each(?)) ORDER BY next_run,source')
    .bind(now,now,enabled).all<{source:string}>()).results
  // The largest job issues a bounded set of network requests. Run feeds sequentially
  // to avoid holding several release documents or open connections in the isolate.
  for(const {source} of queue){
    const src=sources.find(s=>s.domain===source)
    if(!src&&source!==wikidata)continue
    const token=crypto.randomUUID()
    const lease=await db.prepare(`UPDATE source_status SET token=?,lease_until=?,last_attempt=?
      WHERE source=? AND next_run<=? AND lease_until<=? RETURNING failures`)
      .bind(token,now+600,now,source,now,now).first<{failures:number}>()
    if(!lease)continue
    totals.attempted++
    try {
      const result=src?await importReleases(db,src,token,now):
        {...await refresh(db,await discover()),feed:'https://query.wikidata.org/sparql'}
      const due=Math.floor(now/day)*day+4*hour+17*60
      const next=src?now+day:now<due?due:due+day
      const done=await db.prepare(`UPDATE source_status SET next_run=?,last_ok=?,last_seen=?,last_added=?,
        failures=0,feed=?,token=NULL,lease_until=0 WHERE source=? AND token=?`)
        .bind(next,now,result.seen,result.added,result.feed,source,token).run()
      if(!done.meta.changes)continue
      totals.succeeded++
      totals.seen+=result.seen
      totals.added+=result.added
    } catch {
      const delay=Math.min(24,2**Math.min(lease.failures,5))*hour
      const retry=db.prepare(`UPDATE source_status SET next_run=?,failures=failures+1,token=NULL,lease_until=0
        WHERE source=? AND token=?`).bind(now+delay,source,token)
      if(src)await retry.run()
      else await db.batch([retry,db.prepare("INSERT INTO syncs(state,seen,added) VALUES('failed',0,0)")])
      totals.failed++
    }
  }
  return totals
}

export async function sourceNews(db:D1Database) {
  return (await db.prepare(`SELECT c.name,n.title,n.url,n.date FROM source_news n
    JOIN companies c USING(domain) WHERE c.origin='curated'
    ORDER BY n.date DESC,n.observed DESC,n.url LIMIT 30`)
    .all<{name:string,title:string,url:string,date:string}>()).results
}

export async function sourceHealth(db:D1Database) {
  const state=await db.prepare(`SELECT count(*) AS sources,
    count(CASE WHEN failures=0 AND last_ok>=unixepoch()-172800 THEN 1 END) AS healthy,
    count(CASE WHEN failures>0 THEN 1 END) AS failed,
    (SELECT count(*) FROM source_news) AS items,max(last_ok) AS lastSuccess,min(next_run) AS nextRun
    FROM source_status WHERE source IN (SELECT value FROM json_each(?))`).bind(enabled).first<{sources:number,healthy:number,failed:number,items:number,lastSuccess:number|null,nextRun:number|null}>()
  return state??{sources:0,healthy:0,failed:0,items:0,lastSuccess:null,nextRun:null}
}
