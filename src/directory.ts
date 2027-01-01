import {reviewFor} from './reviewed-products.ts'
import {TOP16_VCS,TOP16_VC_IDS} from './top-investors.ts'

// Read only, pinned to one verified dataset for the whole query, including its count.
type Batch = {kind:string,batch:string,year:number,n:number}
type DirectoryStats = {total:number,ai:number,revision:string,batches:Batch[],vcs?:Record<string,number>,[key:string]:unknown}
type Profile = {id:string,name:string,slug:string|null,website:string|null,summary:string|null,location:string|null,
  status:string|null,teamSize:number|null,founded:number|null,ai:number,aiBasis:string|null,tags:string,links:string,checked:string}

const filters:Record<string,number>={
  all:0,yc:1,speedrun:2,portfolio:4,txo:8,a16z:14,sec:16,core:32,topvc:128,top18:143,ai:0,
  ...Object.fromEntries(TOP16_VCS.map(v=>[v.id,128]))
}
const fail=(error:string,status=400)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}})
export async function manifest(db:D1Database):Promise<DirectoryStats|null>{
  const row=await db.prepare('SELECT version,stats FROM directory_meta WHERE id=1').first<{version:string,stats:string}>()
  if(!row)return null
  const meta:DirectoryStats=JSON.parse(row.stats)
  if(meta.revision!==row.version||!meta.total)return null
  return meta
}
export async function directory(db:D1Database,u:URL){
  const params=u.searchParams
  const en=params.get('lang')==='en'
  const group=params.get('group')||'all'
  const year=params.get('year')||''
  const ai=params.get('ai')||''
  const batch=(params.get('batch')||'').toUpperCase().replace(/^X(?=\d\d$)/,'P')
  const q=(params.get('q')||'').normalize('NFKC').trim().toLowerCase()
  const limit=Number(params.get('limit')||25),page=Number(params.get('page')||1)
  if(!Object.hasOwn(filters,group)||q.length>100||/[\x00-\x1f]/.test(q)||!['','0','1'].includes(ai)||
     !Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(page)||page<1||page>100000||
     (year&&year!=='recent'&&!/^20\d\d$/.test(year))||(batch&&!/^[\w .-]{1,35}$/.test(batch)))return fail(en?'Invalid filter parameters.':'筛选条件无效。')
  const meta=await manifest(db)
  if(!meta)return fail(en?'Directory is initializing.':'目录正在准备中。',503)
  const conditions=['version=?']
  const values:(string|number)[]=[meta.revision]
  if(filters[group]){conditions.push('(kinds & ?) != 0');values.push(filters[group])}
  const onlyAI=ai==='1'||group==='ai'
  if(onlyAI)conditions.push('ai=1')
  for(const term of [...new Set(q.split(/\s+/).filter(Boolean))]){
    conditions.push('instr(search,?)>0')
    values.push(term)
  }
  if(values.length>10)return fail(en?'Please shorten your search keywords.':'请缩短关键词。')
  const isSpecificVc=TOP16_VC_IDS.has(group)
  const allowed=group==='a16z'?['speedrun','portfolio','txo']
    :group==='top18'?['yc','speedrun','portfolio','txo','vc']
    :(group==='topvc'||isSpecificVc)?['vc']
    :filters[group]?[group]:[]
  // The group, investorId, batch and year must all match a single evidence record.
  if(isSpecificVc||year||batch){
    const edge:string[]=[]
    if(allowed.length){
      edge.push(`json_extract(e.value,'$.kind') IN (${allowed.map(()=>'?').join(',')})`)
      values.push(...allowed)
    }
    if(isSpecificVc){
      edge.push("json_extract(e.value,'$.investorId')=?")
      values.push(group)
    }
    if(year==='recent')edge.push("json_extract(e.value,'$.year') BETWEEN 2024 AND 2026")
    else if(year){edge.push("json_extract(e.value,'$.year')=?");values.push(Number(year))}
    if(batch){edge.push("json_extract(e.value,'$.batch')=? COLLATE NOCASE");values.push(batch)}
    conditions.push(`EXISTS(SELECT 1 FROM json_each(links) e WHERE ${edge.join(' AND ')})`)
  }
  const where=conditions.join(' AND ')
  const fields='id,name,slug,website,summary,location,status,teamSize,founded,ai,aiBasis,tags,links,checked'
  const rows=db.prepare(`SELECT ${fields} FROM directory_profiles WHERE ${where}
    ORDER BY priority,stamp DESC,name COLLATE NOCASE,id LIMIT ? OFFSET ?`).bind(...values,limit,(page-1)*limit)
  const vcs=(meta.vcs&&typeof meta.vcs==='object')?meta.vcs as Record<string,number>:undefined
  const staticCount=(!year&&!q&&!batch&&(!onlyAI||group==='all'||group==='ai'))?
    (onlyAI?meta.ai:group==='all'?meta.total:isSpecificVc?vcs?.[group]:meta[group]):undefined
  const result=await rows.all<Profile>()
  const total=typeof staticCount==='number'?staticCount:
    (await db.prepare(`SELECT COUNT(*) AS n FROM directory_profiles WHERE ${where}`).bind(...values).first<{n:number}>())?.n??0
  const batches=allowed.length?meta.batches.filter(b=>allowed.includes(b.kind)):[]
  // Annotate only the returned page. Editorial checks never change search,
  // ordering, coverage, the original description or its source check date.
  const items=result.results.map(r=>{
    const links=JSON.parse(r.links)
    const reviewed=reviewFor(r,links)
    const row={...r,ai:!!r.ai,tags:JSON.parse(r.tags),links}
    if(!reviewed)return row
    const {key,task,englishTask,product:{summary,check,englishSummary,englishCheck,source,checked,profile}}=reviewed
    return {...row,productReview:en
      ?{key,task:englishTask||task,summary:englishSummary||summary,check:englishCheck||check,source,checked,profile}
      :{key,task,summary,check,source,checked,profile}}
  })
  return Response.json({revision:meta.revision,total,page,limit,batches,items},{
    headers:{'Cache-Control':q?'no-store':'public, max-age=120','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}
  })
}
