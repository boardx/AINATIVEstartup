import {manifest} from './directory.ts'
import {companyWebsite,hostAliases,verifiedAlias} from './match-hosts.ts'

type Company={id:string,name:string,website:string|null,ai:number,status:string|null,teamSize:number|null,summary:string|null,checked:string,links:string,website_host:string|null}
type Key={kind:'host'|'name',value:string}
const lower=(s:string)=>s.replace(/[A-Z]/g,c=>c.toLowerCase())
// A URL is syntactically normalized only. Never request it or forward any input to a model.
function key(text:string):Key|null{
  const s=text.trim()
  if(!s||s.length>160||/[\x00-\x1f\x7f<>@\\]/u.test(s)||/^[=+\-]/.test(s))return null
  const isURL=/^https?:\/\//i.test(s)
  const bare=s.replace(/^https?:\/\//i,'').replace(/\/$/,'')
  if(isURL||(!/\s/.test(s)&&bare.includes('.'))){
    if(!bare||/[/:?#%\s]/.test(bare))return null
    try{
      const u=new URL('https://'+bare)
      const host=u.hostname.replace(/^www\./,'')
      if(!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]*[a-z0-9])$/.test(host))return null
      return {kind:'host',value:host}
    }catch{return null}
  }
  if(/[/?#]/.test(s)||!/[\p{L}\p{N}]/u.test(s))return null
  return {kind:'name',value:lower(s)}
}
const reply=(value:unknown,code=200)=>Response.json(value,{status:code,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}})
export async function recordOutcomes(db:D1Database,values:number[]){
  await db.prepare(`INSERT INTO acquisition_daily(source,visits,exact_rows,ambiguous_rows,missing_rows,invalid_rows,duplicate_rows)
    VALUES('match-runs',1,?,?,?,?,?) ON CONFLICT(day,source) DO UPDATE SET visits=visits+1,
    exact_rows=exact_rows+excluded.exact_rows,ambiguous_rows=ambiguous_rows+excluded.ambiguous_rows,
    missing_rows=missing_rows+excluded.missing_rows,invalid_rows=invalid_rows+excluded.invalid_rows,
    duplicate_rows=duplicate_rows+excluded.duplicate_rows`).bind(...values).run()
}
export async function matchList(db:D1Database,body:Record<string,unknown>|null,observe?:(values:number[])=>void) {
  const input=body?.items
  if(!Array.isArray(input)||!input.length||input.length>50||input.some(s=>typeof s!=='string'||s.length>160))
    return reply({error:'Use 1–50 names or domains, each up to 160 characters.'},400)
  const meta=await manifest(db)
  if(!meta)return reply({error:'Directory unavailable.'},503)
  // Dotted brand names can belong to a different company from the domain.
  // Only an explicit URL or www. prefix requests domain matching alone.
  const keys=input.map(text=>{
    const first=key(text)
    if(!first){
      // Literal catalog names can contain slashes, # or a trailing period.
      // A miss on this fallback is still an invalid input, never a URL lookup.
      const raw=text.trim()
      if(!/^[=+\-]/.test(raw)&&!/[\x00-\x1f\x7f<>?%]|:(?!\s)/.test(raw)&&
        !/\S+@\S+\.\S+/.test(raw)&&/[\p{L}]/u.test(raw)&&/[.@#\\/]/.test(raw))
        return [{kind:'name',value:lower(raw)} as Key]
      return []
    }
    if(first.kind==='name'||/^(?:https?:\/\/|www\.)/i.test(text.trim())||text.trim().endsWith('/'))return [first]
    return [first,{kind:'name',value:lower(text.trim())} as Key]
  })
  const fields='id,name,website,ai,status,teamSize,summary,checked,links,website_host'
  const matches=new Map<string,Company[]>()
  // Read the old host, its possible dotted brand and the current host in the
  // same two indexed lookups. All ownership checks use the pinned revision.
  const requested=hostAliases.filter(rule=>keys.some(group=>group[0]?.kind==='host'&&group[0].value===rule.host))
  for(const kind of ['host','name'] as const){
    const values=new Set(keys.flat().filter(k=>k.kind===kind).map(k=>k.value))
    for(const rule of requested)values.add(kind==='host'?rule.target:rule.host)
    if(!values.size)continue
    // Keep the composite index usable even for a mixed list. No fuzzy inference.
    const column=kind==='host'?'website_host':'lower(name)'
    const {results}=await db.prepare(`SELECT ${fields} FROM directory_profiles
       WHERE version=? AND ${column} IN (SELECT value FROM json_each(?)) ORDER BY ${column},id`)
      .bind(meta.revision,JSON.stringify([...values])).all<Company>()
    for(const row of results){
      if(row.website&&!companyWebsite(row.website)){
        if(kind==='host')continue
        row.website=null
      }
      const label=kind+':'+(kind==='host'?row.website_host:lower(row.name))
      const bucket=matches.get(label)??[]
      if(bucket.length<5)bucket.push(row)
      matches.set(label,bucket)
    }
  }
  const aliases=new Map<string,{alias:NonNullable<ReturnType<typeof verifiedAlias>>,targets:Company[]}>()
  for(const rule of requested){
    if(matches.has('host:'+rule.host)||matches.has('name:'+rule.host))continue
    const targets=matches.get('host:'+rule.target)
    if(targets?.length!==1)continue
    const alias=verifiedAlias(rule,targets[0])
    if(alias)aliases.set(rule.host,{alias,targets})
  }
  const seen=new Map<string,number>()
  const rows=keys.map((choices,index)=>{
    if(!choices.length)return {status:'invalid',candidates:[]}
    const labels=choices.map(k=>k.kind+':'+k.value)
    const label=labels.join('|')
    const normalized=input[index].trim().toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/$/,'')
    const resolved=choices[0].kind==='host'&&choices[0].value===normalized?aliases.get(normalized):undefined
    const alias=resolved?.alias
    const found=resolved?.targets??
      [...new Map(labels.flatMap(key=>matches.get(key)??[]).map(c=>[c.id,c])).values()].slice(0,5)
    if(!found.length&&!key(input[index]))return {status:'invalid',candidates:[]}
    const identity=found.length===1?'id:'+found[0].id:label
    if(seen.has(identity))return {status:'duplicate',duplicateOf:seen.get(identity),candidates:[],alias}
    seen.set(identity,index+1)
    const candidates=found.map(({website_host,ai,links,...c})=>({...c,ai:!!ai,links:JSON.parse(links)}))
    return {status:found.length===1?'matched':found.length?'ambiguous':'missing',candidates,alias}
  })
  observe?.(['matched','ambiguous','missing','invalid','duplicate'].map(status=>rows.filter(r=>r.status===status).length))
  return reply({revision:meta.revision,checked:meta.checked,rows})
}
