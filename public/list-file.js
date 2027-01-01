// Portable, unsigned comparison notes. The checksum catches accidental edits only.
// File data must never supply live candidates, selections, links or permissions.
export const maxListBytes=128*1024
const format='global-startup/list-1'
const encode=s=>new TextEncoder().encode(s)
const json=JSON.stringify
const same=(a,b)=>json(a)===json(b)
const lower=s=>s.replace(/[A-Z]/g,ch=>ch.toLowerCase())
function requireValid(ok){if(!ok)throw new Error('Invalid list file')}
function text(s,max){
  return typeof s==='string'&&s.length>0&&s.length<=max&&s===s.trim()&&
    !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff<]/u.test(s)
}
function date(s){
  return typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&new Date(s).toISOString().slice(0,10)===s
}
function host(s){
  requireValid(text(s,768)&&/^https:\/\/[^/]/.test(s)&&!/[\\\s>]/.test(s))
  const u=new URL(s)
  requireValid(!u.username&&!u.password&&!u.port&&u.hostname.includes('.'))
  return u.hostname.replace(/^www\./,'')
}
// Use the same two lookup choices as the matcher for bare dotted names.
// The portable subset excludes raw URLs with paths, email addresses and formulas.
function lookup(s){
  requireValid(text(s,160)&&/[\p{L}\p{N}]/u.test(s)&&!/[>@\\#?%]/.test(s)&&!/^[=+\-＝＋－＠]/u.test(s))
  const bare=s.replace(/^https?:\/\//i,'').replace(/\/$/,'')
  if(/^https?:\/\//i.test(s)||(!/\s/.test(s)&&bare.includes('.'))){
    requireValid(!/[/: \s]/.test(bare))
    const domain=host('https://'+bare)
    requireValid(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]*[a-z0-9])$/.test(domain))
    return {domain,name:/^(https?:\/\/|www\.)/i.test(s)||s.endsWith('/')?null:lower(s)}
  }
  requireValid(!/[/:]/.test(s))
  return {domain:null,name:lower(s)}
}
function matches(key,c){
  return key.name===lower(c.name)||!!(key.domain&&c.website&&key.domain===host(c.website))
}
// Files cannot designate arbitrary redirects. These historical observations are
// only for verifying a saved row against its candidate, never for live lookup.
const archivedAliases=new Map([
  ['toma.so',{id:'org-toma-com',name:'Toma',target:'toma.com',source:'https://www.ycombinator.com/companies/toma',batch:'W24'}],
  ['realroots.com',{id:'org-therealroots-com',name:'RealRoots',target:'therealroots.com',source:'https://www.ycombinator.com/companies/realroots',batch:'S25'}]
])
function matchesAlias(r,key,c){
  if(r.alias===undefined)return matches(key,c)
  const a=r.alias,rule=archivedAliases.get(key.domain)
  const input=r.input.toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/$/,'')
  return rule&&input===a.host&&key.domain===a.host&&a.checked==='2026-12-26'&&
    a.id===rule.id&&a.id===c.id&&c.name===rule.name&&a.website===c.website&&
    (a.website==='https://www.'+rule.target+'/'||a.website==='https://'+rule.target+'/')&&
    a.source===rule.source&&c.links.some(l=>l.kind==='yc'&&l.source===a.source&&l.batch===rule.batch)
}
function checkCandidate(c){
  requireValid(text(c.id,100)&&/^[a-zA-Z0-9][\w:-]*$/.test(c.id)&&text(c.name,160))
  if(c.website!==null)host(c.website)
  requireValid(c.status===null||text(c.status,80))
  requireValid(c.teamSize===null||Number.isSafeInteger(c.teamSize)&&c.teamSize>=0&&c.teamSize<=1e8)
  requireValid(c.summary===null||text(c.summary,1024))
  requireValid(date(c.checked)&&typeof c.ai==='boolean'&&Array.isArray(c.links)&&c.links.length<=12)
  for(const link of c.links){
    host(link.source)
    requireValid(text(link.kind,30)&&/^[\w-]+$/.test(link.kind))
    requireValid(link.batch===null||text(link.batch,160))
    requireValid(link.label===null||text(link.label,160))
    requireValid(link.provider===null||text(link.provider,100))
    requireValid(link.date===null||date(link.date))
    requireValid(link.year===null||Number.isInteger(link.year)&&link.year>=1800&&link.year<=2200)
  }
}
function validate(list){
  const {revision,checked,items,rows}=list
  requireValid(text(revision,80)&&/^[\w.-]+$/.test(revision)&&date(checked))
  requireValid(Array.isArray(items)&&items.length>=1&&items.length<=50&&Array.isArray(rows)&&rows.length===items.length)
  const seen=new Map(),identities=new Map(),unique=new Set()
  function validateRow(r,i){
    const key=lookup(items[i]),label=json(key),prior=seen.get(label)
    requireValid(r.line===i+1&&r.input===items[i]&&Array.isArray(r.candidates))
    if(r.alias!==undefined)requireValid(r.status==='matched'||r.status==='duplicate')
    const n=r.candidates.length
    if(r.status==='duplicate'){
      const first=r.duplicateOf
      requireValid(!n&&Number.isInteger(first)&&first>=1&&first<=i)
      const original=rows[first-1]
      requireValid(original.status!=='duplicate'&&(!prior||first===prior))
      if(original.status==='matched')requireValid(matchesAlias(r,key,original.candidates[0]))
      else requireValid(prior===first&&r.alias===undefined)
      seen.set(label,first)
      return
    }
    requireValid(!prior&&r.duplicateOf===null&&(r.status==='matched'?n===1:
      r.status==='ambiguous'?n>=2&&n<=5:r.status==='missing'&&n===0))
    seen.set(label,i+1)
    const ids=new Set()
    for(const c of r.candidates){
      checkCandidate(c)
      requireValid(matchesAlias(r,key,c)&&!ids.has(c.id))
      ids.add(c.id)
      if(identities.has(c.id))requireValid(same(identities.get(c.id),c))
      identities.set(c.id,c)
      if(n===1){
        requireValid(!unique.has(c.id))
        unique.add(c.id)
      }
    }
  }
  rows.forEach((r,i)=>{
    try{validateRow(r,i)}
    catch{throw Object.assign(new Error('Unsupported list row'),{line:i+1})}
  })
}
// Project only fields shown in the public matcher. Do not spread the API response.
function project(c){
  return {id:c.id,name:c.name,website:c.website??null,status:c.status??null,teamSize:c.teamSize??null,
    summary:c.summary??null,ai:c.ai,checked:c.checked,
    links:c.links.map(l=>({kind:l.kind,label:l.label??null,batch:l.batch??null,source:l.source,
      provider:l.provider??null,year:l.year??null,date:l.date??null}))}
}
function snapshot({items,revision,checked,rows}){
  return {format,revision,checked,items,rows:rows.map((r,i)=>({
    line:i+1,input:items[i],status:r.status,duplicateOf:r.duplicateOf??null,candidates:r.candidates.map(project),
    ...(r.alias?{alias:{host:r.alias.host,website:r.alias.website,id:r.alias.id,source:r.alias.source,checked:r.alias.checked}}:{})
  }))}
}
async function serialize(list){
  const bytes=encode(json(list))
  requireValid(bytes.length+100<=maxListBytes)
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  const checksum=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
  return json({...list,checksum})
}
export async function writeList(report){
  const list=snapshot(report)
  validate(list)
  return serialize(list)
}
export async function readList(raw){
  requireValid(typeof raw==='string'&&raw.length<=maxListBytes&&encode(raw).length<=maxListBytes)
  const list=JSON.parse(raw)
  requireValid(list.format===format)
  validate(list)
  // Exact re-encoding rejects duplicate or surplus keys, noncanonical fields and reordering.
  const clean=snapshot(list)
  requireValid(raw===await serialize(clean))
  return clean
}
const fields={
  name:c=>c.name,site:c=>c.website,status:c=>c.status,team:c=>c.teamSize,
  business:c=>c.summary,aiField:c=>c.ai,checked:c=>c.checked,
  batch:c=>c.links.filter(l=>l.batch).map(l=>json([l.kind,l.batch])).sort(),
  refs:c=>c.links.map(l=>json([l.kind,l.label,l.source,l.provider,l.year,l.date])).sort()
}
const changedFields=(a,b)=>Object.keys(fields).filter(k=>!same(fields[k](a),fields[k](b)))
function compareRow(old,row){
  if(row.status==='matched'){
    if(old.status!=='matched')return {kind:old.status==='ambiguous'?'resolved':'newMatch'}
    const a=old.candidates[0],b=project(row.candidates[0])
    if(a.id!==b.id)return {kind:'idChange'}
    const changes=changedFields(a,b)
    return changes.length?{kind:'changed',changes}:{kind:'unchanged'}
  }
  if(row.status==='ambiguous'){
    if(old.status!=='ambiguous')return {kind:'newAmbiguity'}
    const byId=new Map(row.candidates.map(c=>[c.id,project(c)]))
    if(byId.size!==old.candidates.length||old.candidates.some(c=>!byId.has(c.id)))return {kind:'differentCandidates'}
    return {kind:old.candidates.some(c=>changedFields(c,byId.get(c.id)).length)?'ambiguousChange':'stillAmbiguous'}
  }
  if(row.status==='missing')return {kind:old.status==='missing'?'stillMissing':'nowMissing'}
  if(row.status==='duplicate'&&old.duplicateOf===row.duplicateOf)return {kind:'unchanged'}
  return {kind:'statusChange'}
}
export function diffList(old,current){
  requireValid(same(old.items,current.items)&&old.rows.length===current.rows.length)
  if(old.revision===current.revision&&!same(old,snapshot(current)))return null
  return current.rows.map((row,i)=>compareRow(old.rows[i],row))
}
