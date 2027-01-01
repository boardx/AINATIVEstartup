// Offline review queue. Neither a shared host nor a normalized name establishes identity.
import {DatabaseSync} from 'node:sqlite'
import {createHash,randomUUID} from 'node:crypto'
import {existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,renameSync,writeFileSync} from 'node:fs'
import {basename,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {isIP} from 'node:net'

const root=fileURLToPath(new URL('../',import.meta.url))
const kinds=['yc','speedrun','portfolio','txo']
const compare=(a,b)=>a===b?0:a<b?-1:1
const distinct=items=>[...new Set(items)].sort(compare)
const controls=/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u
const visible=s=>s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,c=>'\\u{'+c.codePointAt(0).toString(16)+'}')
const nameKey=s=>s.normalize('NFKC').toLowerCase().trim()
  .replace(/[ ,.]+(?:incorporated|inc|ltd|limited|llc|corp|corporation|gmbh|plc|pbc|sarl|co ltd|co|private limited|pvt ltd|pty ltd|bv)\.?$/u,'')
  .replace(/[^\p{L}\p{N}]+/gu,'')

function publicUrl(value){
  if(typeof value!=='string'||controls.test(value)||!/^https?:\/\//i.test(value))return null
  try{
    const url=new URL(value)
    if(url.username||url.password||url.port||!url.hostname.includes('.')||isIP(url.hostname))return null
    url.search=url.hash=''
    return url.href
  }catch{return null}
}
function host(url){
  return url?new URL(url).hostname.replace(/^www\./,'').replace(/\.$/,''):null
}
// Candidate grouping only. Avoid broad matches such as all com.br domains.
function rootHint(site){
  if(!site)return null
  const labels=site.split('.')
  const size=/^(?:ac|agr|co|com|edu|gov|ia|net|org)\.[a-z]{2}$/.test(labels.slice(-2).join('.'))?3:2
  return labels.length<size?null:labels.slice(-size).join('.')
}
const redirectOrForm=new Set(['tally.so','itunes.apple.com','lnkd.in','googleblog.blogspot.com','forms.gle',
  'docs.google.com','apps.apple.com','calendly.com'])
function hosted(site,url){
  if(!site)return false
  if(redirectOrForm.has(site))return true
  if(/(^|\.)(?:forms\.gle|docs\.google\.com|forms\.office\.com|forms\.microsoft\.com|form\.jotform\.com|notion\.site|blogspot\.com|github\.io|sites\.google\.com|webflow\.io|vercel\.app)$/.test(site))return true
  return /(^|\.)(?:tally\.so|typeform\.com|airtable\.com|notion\.so|linktr\.ee|github\.com|linkedin\.com|facebook\.com|calendly\.com|bit\.ly)$/.test(site)
    &&(site.split('.').length>2||url&&new URL(url).pathname!=='/')
}

function snapshot(path,requested){
  const db=new DatabaseSync(path,{readOnly:true})
  try{
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN')
    const meta=db.prepare('SELECT version,stats FROM directory_meta WHERE id=1').get()
    const version=requested??meta?.version
    if(!version)throw Error('Missing directory version')
    // node:sqlite truncates TEXT at embedded NUL. Decode identity fields from bytes.
    const rows=db.prepare(`SELECT CAST(id AS BLOB) AS id,CAST(name AS BLOB) AS name,
      CAST(website AS BLOB) AS website,links FROM directory_profiles WHERE version=? ORDER BY id`).all(version)
    const utf8=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
    for(const row of rows)for(const field of ['id','name','website'])if(row[field]!=null)row[field]=utf8.decode(row[field])
    if(!rows.length)throw Error('No directory profiles for the requested version')
    if(version===meta?.version){
      const stats=JSON.parse(meta.stats)
      if(stats.total!=null&&stats.total!==rows.length||stats.revision!=null&&stats.revision!==version)
        throw Error('Incomplete directory snapshot')
    }
    return {version,rows}
  }finally{db.close()}
}

function readPublic(sources){
  const raw=new Map(),files=[]
  for(const agency of ['yc','a16z']){
    const file=agency+'.ndjson',body=readFileSync(join(sources,file),'utf8')
    const stats={file,sha256:createHash('sha256').update(body).digest('hex'),rows:0,excludedNonprofit:0}
    files.push(stats)
    for(const [index,line] of body.split(/\r?\n/).entries()){
      if(!line.trim())continue
      const record=JSON.parse(line)
      stats.rows++
      if(agency==='yc'&&record.nonprofit){stats.excludedNonprofit++;continue}
      const kind=agency==='yc'?'yc':record.program==='a16z speedrun'?'speedrun':
        record.program==='a16z portfolio'?'portfolio':null
      if(!kind||record.id==null||!String(record.id).trim())throw Error('Unknown program or absent ID at '+file+':'+(index+1))
      const key=kind+':'+record.id
      if(!raw.has(key))raw.set(key,[])
      raw.get(key).push({record,line:index+1,kind})
    }
  }
  const file='identities.json',path=join(sources,file)
  let aliases={}
  if(existsSync(path)){
    const body=readFileSync(path,'utf8')
    files.push({file,sha256:createHash('sha256').update(body).digest('hex')})
    aliases=JSON.parse(body)
  }
  return {raw,files,aliases}
}

function observation(profile,link,input){
  const record=input?.record
  const kind=link?.kind??input.kind
  const externalId=String(link?.externalId??record?.id??'')
  const website=publicUrl((record??profile).website)
  const declared=record?.domain&&/^[\p{L}\p{N}.-]+$/u.test(record.domain)?host(publicUrl('https://'+record.domain)):null
  const site=host(website)??declared
  const name=record?.name??profile?.name??''
  const fields=[]
  for(const [prefix,row,keys] of [
    ['directory',profile,['id','name','website']],
    ['link',link,['externalId','source','listing','identitySource','identityEvidence','batch','label']],
    ['record',record,['id','name','website','domain','batch','source','announcementSource','formerNames','aliasDomains']]
  ]){
    for(const key of keys)if([row?.[key]].flat().some(v=>typeof v==='string'&&controls.test(v)))fields.push(prefix+'.'+key)
  }
  return {
    id:profile?.id??null,agency:kind==='yc'?'yc':'a16z',kind,externalId,
    name,batch:record?.batch??link?.batch??null,host:site,website,
    directoryName:profile?.name??null,directoryHost:host(publicUrl(profile?.website)),directoryBatch:link?.batch??null,
    identitySource:publicUrl(link?.identitySource),directoryUnconfirmed:link?.identityConfirmed===false,
    sourceNameMatchOnly:record?.identityEvidence==='a16z disclosure + speedrun name',
    source:publicUrl(link?.source),listing:publicUrl(link?.listing),recordSource:publicUrl(record?.source),
    recordLine:input?.line??null,controlFields:fields,
    historyOnly:!record&&(kind==='txo'||link?.label?.includes('独立历史证据')===true)
  }
}

function buckets(rows,key){
  const groups=new Map()
  for(const row of rows){
    const k=key(row)
    if(!k)continue
    if(!groups.has(k))groups.set(k,[])
    groups.get(k).push(row)
  }
  return groups
}
const ids=rows=>distinct(rows.map(r=>r.id).filter(Boolean))
const rowKey=r=>JSON.stringify([r.id,r.kind,r.externalId,r.recordLine])

export function auditIdentity({snapshot:dbPath=join(root,'exports/directory.sqlite'),sources=join(root,'data/scale'),version}={}){
  const {version:revision,rows}=snapshot(dbPath,version)
  const {raw,files,aliases}=readPublic(sources)
  const records=[],linked=new Set()
  let links=0
  for(const profile of rows){
    for(const link of JSON.parse(profile.links)){
      if(!kinds.includes(link.kind))continue
      const key=link.kind+':'+link.externalId
      links++
      linked.add(key)
      for(const input of raw.get(key)??[null])records.push(observation(profile,link,input))
    }
  }
  for(const [key,inputs] of raw)if(!linked.has(key))
    for(const item of inputs)records.push(observation(null,null,item))
  for(const r of records){
    if(r.host&&r.directoryHost&&r.host!==r.directoryHost)
      r.recordedAlias=aliases[r.agency]?.[r.externalId]===r.directoryHost
  }

  const findings=[],summary={}
  function check(rule,group,flag){
    const matches=[]
    for(const [key,members] of buckets(records,group)){
      if(!flag(members))continue
      members.sort((a,b)=>compare(rowKey(a),rowKey(b)))
      const profileIds=ids(members)
      findings.push({rule,key,profiles:profileIds.length,profileIds,members})
      matches.push(members)
    }
    summary[rule]={groups:matches.length,profiles:ids(matches.flat()).length}
  }

  // IDs are scoped to their institution and batch labels to their program.
  check('reused-institution-id',r=>r.externalId&&r.agency+':'+r.externalId,m=>m.length>1)
  check('multiple-ids-one-program',r=>r.id&&r.id+':'+r.kind,m=>distinct(m.map(r=>r.externalId)).length>1)
  check('same-host-separate-profiles',r=>r.directoryHost,m=>ids(m).length>1)
  check('source-host-separate-profiles',r=>r.host,m=>ids(m).length>1)
  check('same-host-different-names',r=>r.host,m=>distinct(m.map(r=>nameKey(r.name)).filter(Boolean)).length>1)
  check('cross-agency-name-different-hosts',r=>r.host&&nameKey(r.name),
    m=>distinct(m.map(r=>r.agency)).length>1&&distinct(m.map(r=>r.host)).length>1)
  check('same-name-batch',r=>r.batch&&nameKey(r.name)&&r.kind+':'+r.batch+':'+nameKey(r.name),
    m=>distinct(m.map(r=>r.externalId)).length>1)
  check('shared-root',r=>rootHint(r.host),m=>distinct(m.map(r=>r.host)).length>1)
  check('shared-service',r=>hosted(r.host,r.website)&&r.host,()=>true)
  check('directory-redirect-or-form',r=>redirectOrForm.has(r.directoryHost)&&r.directoryHost,()=>true)
  // Include both sides so a reviewer can check the disclosure against the named cohort.
  check('name-only-program-association',r=>r.id,m=>m.some(r=>r.sourceNameMatchOnly||r.directoryUnconfirmed))
  check('unmarked-name-only-association',r=>r.id,m=>m.some(r=>r.sourceNameMatchOnly&&!r.directoryUnconfirmed))
  check('control-characters',r=>r.controlFields.length&&rowKey(r),()=>true)
  check('different-directory-host',r=>r.host&&r.directoryHost&&r.host!==r.directoryHost&&rowKey(r),()=>true)
  check('different-batch',r=>r.directoryBatch&&r.batch!==r.directoryBatch&&rowKey(r),()=>true)
  check('missing-public-record',r=>r.id&&!r.recordLine&&!r.historyOnly&&rowKey(r),()=>true)
  check('missing-directory-link',r=>!r.id&&rowKey(r),()=>true)
  check('missing-id-or-source',r=>(!r.externalId||r.id&&!r.source||r.recordLine&&!r.recordSource)&&rowKey(r),()=>true)

  findings.sort((a,b)=>compare(a.rule,b.rule)||compare(a.key,b.key))
  const report={
    snapshot:basename(dbPath),version:revision,files,
    scope:{directoryRows:rows.length,profiles:ids(records).length,links,historyOnly:records.filter(r=>r.historyOnly).length,
      byAgency:Object.fromEntries(['yc','a16z'].map(a=>[a,ids(records.filter(r=>r.agency===a)).length])),
      sourceHostsAcrossPrograms:[...buckets(records,r=>r.host).values()].filter(m=>distinct(m.map(r=>r.kind)).length>1).length,
      recordedHostAliases:records.filter(r=>r.recordedAlias).length,
      identitySources:records.filter(r=>r.identitySource).length,
      explicitlyUnconfirmed:records.filter(r=>r.directoryUnconfirmed).length,
      flaggedProfiles:ids(findings.flatMap(f=>f.members)).length},
    summary,findings
  }
  // Keep control code points visible even after parsing JSON in a terminal.
  return JSON.parse(JSON.stringify(report,(_,v)=>typeof v==='string'?visible(v):v))
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:{snapshot:{type:'string'},sources:{type:'string'},version:{type:'string'},label:{type:'string'}}})
  if(values.label!==undefined&&!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(values.label))throw Error('Invalid audit label')
  const report=auditIdentity(values)
  const dir=join(root,'.local','iterations')
  for(const path of [join(root,'.local'),dir]){
    mkdirSync(path,{recursive:true})
    if(!lstatSync(path).isDirectory())throw Error('Audit output must be a local directory')
  }
  const file='identity-audit'+(values.label?'-'+values.label:'')+'.json'
  if(values.snapshot&&realpathSync(values.snapshot)===join(realpathSync(dir),file))throw Error('Output would replace the snapshot')
  const temp=join(dir,'.'+randomUUID()+'.tmp')
  const json=JSON.stringify(report,null,2).replace(/[<>&]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
  writeFileSync(temp,json+'\n',{flag:'wx',mode:0o600})
  renameSync(temp,join(dir,file))
  console.log(JSON.stringify({file:'.local/iterations/'+file,version:report.version,scope:report.scope,summary:report.summary},null,2))
}
