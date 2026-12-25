import assert from 'node:assert/strict'
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { domain } from '../src/store.ts'
import { sectors } from '../src/types.ts'
import {merge,load as read,validateUrl} from './merge.mjs'
import {research} from './research.mjs'
import {peerIndex} from './peers.mjs'
const today=new Date().toISOString().slice(0,10)
function checkedAt(item) {
  const d=item.checked||'2026-12-24'
  assert(/^\d{4}-\d{2}-\d{2}$/.test(d) && d<=today && new Date(d).toISOString().startsWith(d))
  return d
}
const sql = value => value==null ? 'NULL' : typeof value==='number' ? String(value) : "'"+String(value).replaceAll("'","''")+"'"
const {records,memberships}=merge()
const {facts,events,reviews}=research(records,memberships)
const commands=[]
for (const c of records) {
  const checked=checkedAt(c)
  assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug) && c.name && c.summary,c.slug)
  assert(sectors.includes(c.sector), c.name)
  validateUrl(c.website)
  validateUrl(c.source)
  if(c.funding!=null) {
    assert(c.funding>0 && Number.isSafeInteger(c.funding) && c.announced<=checked && /^\d{4}-\d{2}-\d{2}$/.test(c.announced),c.name)
    validateUrl(c.fundingUrl)
  } else assert(!c.announced && !c.round && !c.fundingUrl,c.name)
  const cols=['slug','name','website','domain','summary','sector','source','backer','funding','round','announced','fundingUrl','origin','checked']
  const row={...c,domain:domain(c.website),checked}
  const update = cols.filter(k=>k!=='domain').map(k=>k+'=excluded.'+k).join(',')
  commands.push('INSERT INTO companies('+cols.join(',')+') VALUES ('+cols.map(k=>sql(row[k])).join(',')+') ON CONFLICT(domain) DO UPDATE SET '+update+" WHERE excluded.origin='curated' AND (companies.origin='wikidata' OR excluded.checked>=companies.checked) ON CONFLICT(slug) DO NOTHING;")
}
for (const m of memberships) {
  const checked=checkedAt(m)
  assert(m.year<=Number(checked.slice(0,4)))
  const cols=['domain','program','region','year','batch','source','proof','aiBasis']
  commands.push('INSERT INTO memberships('+cols.join(',')+',checked) VALUES ('+cols.map(k=>sql(m[k])).join(',')+','+sql(checked)+') ON CONFLICT(domain,program,year,batch) DO UPDATE SET source=excluded.source,proof=excluded.proof,region=excluded.region,aiBasis=excluded.aiBasis,checked=excluded.checked WHERE excluded.checked>=memberships.checked;')
}
if(existsSync('data/incubators.json'))for(const c of read('incubators')){
  validateUrl(c.source)
  const cols=['id','name','website','source','country','kind']
  commands.push('INSERT INTO incubator_leads('+cols.join(',')+') VALUES ('+cols.map(k=>sql(c[k])).join(',')+') ON CONFLICT(id) DO UPDATE SET name=excluded.name,website=excluded.website,source=excluded.source,country=excluded.country,kind=excluded.kind;')
}
function upsert(table,keys,values,rows){
  const cols=[...keys,...values]
  const update=values.map(k=>k+'=excluded.'+k).join(',')
  for(const row of rows)commands.push('INSERT INTO '+table+'('+cols.join(',')+') VALUES ('+cols.map(k=>sql(row[k])).join(',')+') ON CONFLICT('+keys.join(',')+') DO UPDATE SET '+update+(values.includes('checked')?' WHERE excluded.checked>='+table+'.checked':'')+';')
}
upsert('company_facts',['domain','kind','as_of','source'],['value','detail','checked'],facts)
upsert('incubator_reviews',['id'],['result','note','source','extra','programs','checked'],reviews)
const peers=peerIndex(records,memberships,events)
upsert('suggested_peers',['domain'],['matches','method'],peers)
console.log({facts:facts.length,reviews:reviews.length,withPeers:peers.filter(p=>p.matches!=='[]').length})
let linked=0
for(const e of events) {
  validateUrl(e.url)
  assert(/^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date<=today && new Date(e.date).toISOString().startsWith(e.date) && e.text,e.url)
  assert(records.some(c=>domain(c.website)===domain(e.website)),'Unlinked event '+e.website)
  commands.push('INSERT INTO events(domain,date,text,url) VALUES ('+[domain(e.website),e.date,e.text,e.url].map(sql).join(',')+') ON CONFLICT(domain,date) DO UPDATE SET text=excluded.text,url=excluded.url;')
  linked++
}
mkdirSync('.local',{recursive:true})
assert(commands.every(q=>!/[\r\n\0]/.test(q)),'Multiline SQL requires review')
writeFileSync('.local/seed.sql',commands.join('\n')+'\n')
console.log({companies:records.length,curated:records.filter(c=>c.origin==='curated').length,rounds:records.filter(c=>c.funding).length,events:linked,memberships:memberships.length,programs:new Set(memberships.map(m=>m.program)).size})
