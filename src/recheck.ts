import {domain} from './store.ts'
import {releaseSources} from './refresh.ts'
import {selectedResearch} from './selection.ts'
import {pickLocale,type Locale} from './locale.ts'

type Advice=NonNullable<Awaited<ReturnType<typeof selectedResearch>>>
type Selection={ids:string[],revision:string}
type Pinned={data:Advice,selection:Selection}
type Job={question:string,locale:string,delivered:number,report:string,selection_snapshot:string,source:string}
type Row={id:string,name:string,website:string|null}
type Release={domain:string,version:string,date:string,url:string,feed:string}
type Finding='same'|'changed'|'unavailable'|'replaced'

const compact=({company:c,reason}:Advice['matches'][number])=>({
  name:c.name,source:c.source,documentation:c.documentation,summary:c.summary,reason,checked:c.checked
})
const fields=['source','documentation','summary','reason'] as const
const web=(s:string)=>{
  try{
    const url=new URL(s)
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.port?domain(s):null
  }catch{return null}
}
function boundToReport(job:Job,old:Pinned){
  const report=JSON.parse(job.report)
  return report?.revision===old.selection.revision&&Array.isArray(report.matches)&&report.matches.length===3&&
    old.data.matches.every((entry,i)=>{
      const prior=report.matches[i],target=compact(entry)
      return prior&&web(entry.company.website)&&web(target.source)&&Object.keys(target).every(key=>
        prior[key]===target[key as keyof typeof target])
    })
}

// Trust only URLs from the reviewed software feed for this exact domain.
// Feed records have day precision. An observation on the report day could
// predate delivery, even if the collector first saw it later.
function releaseType(record:Release){
  const src=releaseSources.find(s=>s.domain===record.domain)
  if(!src||!/^20\d\d-\d\d-\d\d$/.test(record.date))return
  if(!/^[\w.@=-]{1,70}$/.test(record.version))return
  const base='https://github.com/'+src.repo+'/releases/tag/'
  if(record.url.startsWith(base)){
    try{
      const tag=decodeURIComponent(record.url.slice(base.length))
      if(!/^([a-z0-9._-]{1,42}(@|==|-))?v?\d+(?:\.\d+){1,4}$/i.test(tag))return
      if(record.url!==base+encodeURIComponent(tag))return
      const normalized=tag.toLowerCase().replace(/^v(?=\d)/,'')
      if(record.version!==normalized&&(!src.pypi||normalized!==src.pypi+'=='+record.version))return
      return record.feed.endsWith('.atom')?'GitHub Atom':'GitHub'
    }catch{return}
  }
  if(src.pypi&&/^\d+(?:\.\d+){1,4}$/.test(record.version)&&
    record.url==='https://pypi.org/project/'+src.pypi+'/'+record.version+'/')return 'PyPI'
}

async function inspect(db:D1Database,job:Job,old:Pinned,revision:string,applicable:(current:Advice,question:string)=>boolean){
  const {ids}=old.selection
  const {results}=await db.prepare(`SELECT id,name,website FROM directory_profiles WHERE version=? AND id IN (?,?,?)`)
    .bind(revision,...ids).all<Row>()
  if(results.length!==3)return {state:'unavailable' as const}
  for(const {company} of old.data.matches){
    const current=results.find(r=>r.id===company.slug)
    if(!current?.website||!web(current.website))return {state:'unavailable' as const}
    if(current.name!==company.name||web(current.website)!==web(company.website))return {state:'replaced' as const}
  }
  const selection={ids,revision}
  const current=await selectedResearch(db,job.question,job.locale==='en',selection,job.source==='shortlist')
  if(!current||!applicable(current,job.question))return {state:'unavailable' as const}
  const hosts=current.matches.map(m=>domain(m.company.website))
  const news=await db.prepare(`SELECT domain,version,date,url,feed FROM (SELECT n.domain,n.version,n.date,n.url,n.feed,
    row_number() OVER (PARTITION BY n.domain ORDER BY n.date DESC,n.observed DESC,n.version DESC) ordinal
    FROM source_news n JOIN companies c USING(domain)
    WHERE c.origin='curated' AND n.domain IN (?,?,?) AND n.date>date(?,'unixepoch')
      AND n.date<=CURRENT_DATE AND n.observed<=unixepoch()
     ) WHERE ordinal<=30 ORDER BY domain,ordinal`).bind(...hosts,job.delivered).all<Release>()
  let state:Finding='same'
  const rows=current.matches.map((entry,i)=>{
    const before=compact(old.data.matches[i]),after=compact(entry)
    const changes=fields.filter(k=>before[k]!==after[k])
    const host=hosts[i]
    const tracking=releaseSources.some(src=>src.domain===host)
    const releases=news.results.flatMap(item=>{
      if(item.domain!==host)return []
      const type=releaseType(item)
      return type?[{type,date:item.date,version:item.version,url:item.url}]:[]
    }).slice(0,3)
    if(changes.length||releases.length)state='changed'
    return {after,changes,tracking,releases}
  })
  return {state,rows,selection}
}

// No network, model calls, renewal or edits to the original report. A retry
// within one UTC date has the same observation unit as the first request.
export async function recheck(db:D1Database,scope:string,account:string,body:Record<string,unknown>,erase:boolean,
  pin:(job:Job)=>Pinned|undefined,applicable:(current:Advice,question:string)=>boolean,locale:Locale='zh'){
  const error=(status:number)=>({status,body:{error:status===400?pickLocale(locale,'请确认复查选项。','Please confirm the recheck option.'):pickLocale(locale,'无法核对该简报，请刷新收件箱。','Unable to verify this brief. Refresh your inbox.')}})
  if(typeof body.id!=='string'||!/^[-a-zA-Z0-9_]{1,64}$/.test(body.id)||
     Object.keys(body).length!==(erase?1:2)||(!erase&&body.consent!==true))return error(400)
  const where=`id=? AND scope=? AND account_id=? AND expires>unixepoch() AND status='delivered'
    AND delivered BETWEEN created AND unixepoch() AND selection_snapshot IS NOT NULL AND report IS NOT NULL`
  const keys=[body.id,scope,account]
  if(erase){
    await db.prepare(`DELETE FROM brief_rechecks WHERE brief_id IN (SELECT id FROM agent_briefs WHERE ${where})`)
      .bind(...keys).run()
    return {status:200,body:{cleared:true}}
  }
  const job=await db.prepare(`SELECT question,locale,delivered,report,source,selection_snapshot FROM agent_briefs WHERE ${where}`)
    .bind(...keys).first<Job>()
  if(!job)return error(409)
  let old
  try{
    old=pin(job)
    if(!old||!boundToReport(job,old))return error(409)
  }catch{return error(409)}
  const active=await db.prepare("SELECT version FROM directory_meta WHERE id=1 AND version=json_extract(stats,'$.revision')")
    .first<{version:string}>()
  if(!active||!/^[-\w.:]{1,80}$/.test(active.version))return error(409)
  const finding=await inspect(db,job,old,active.version,applicable)
  // Do not associate a result with an expired/deleted brief or a superseded manifest.
  const saved=await db.prepare(`INSERT INTO brief_rechecks(brief_id,day,checked,state)
    SELECT id,CURRENT_DATE,unixepoch(),? FROM agent_briefs
    WHERE ${where} AND delivered=? AND report=? AND selection_snapshot=?
      AND EXISTS(SELECT 1 FROM directory_meta WHERE id=1 AND version=? AND version=json_extract(stats,'$.revision'))
    ON CONFLICT(brief_id,day) DO UPDATE SET checked=excluded.checked,state=excluded.state
    RETURNING checked`).bind(finding.state,...keys,job.delivered,job.report,job.selection_snapshot,active.version)
    .first<{checked:number}>()
  if(!saved)return error(409)
  return {status:200,body:{...finding,checked:saved.checked,revision:active.version,original:old.selection.revision}}
}
