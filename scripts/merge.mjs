import { readdirSync,readFileSync,existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import {domain, nameKey, unique} from '../src/store.ts'
import {sectors} from '../src/types.ts'

const programNames = {yc:'Y Combinator (YC)',speedrun:'a16z speedrun',txo:'a16z Talent x Opportunity','ai-grant':'AI Grant',neo:'Neo Accelerator','a16z-start':'a16z START'}
function region(file,label) {
  if(/Northwestern Medicine/.test(label))return '跨地区'
  if(file.startsWith('europe'))return '欧洲'
  if(file.startsWith('asia'))return '亚洲'
  if(/^(us-|yc|a16z-)/.test(file))return '北美'
  if(/Latin America|Chile|Brazil|Brasil|Mexico|Colombia/.test(label))return '拉丁美洲'
  if(/North America|Canada|United States/.test(label))return '北美'
  if(/Europe|London/.test(label))return '欧洲'
  if(/MENA|Middle East|United Arab Emirates|Saudi|Israel|Qatar|Dubai/.test(label))return '中东与北非'
  if(/Africa|Nigeria|Kenya|Ghana|Rwanda|Tanzania/.test(label))return '非洲'
  if(/Australia|New Zealand/.test(label))return '大洋洲'
  if(/India|Singapore|China|Japan|Korea|Indonesia|Vietnam|Malaysia|Taiwan|Hong Kong|Asia|Thailand/.test(label))return '亚洲'
  return '跨地区'
}
export const load=name=>JSON.parse(readFileSync('data/'+name+'.json','utf8'))
export function validateUrl(s) {
  const u = new URL(s)
  assert(u.protocol==='https:' && !u.username && !u.password && u.hostname.includes('.'),s)
}
export function merge() {
  const curated = [...load('verified'),...load('portfolio'),...(existsSync('data/venture.json')?load('venture'):[])].sort((a,b)=>(b.announced||'').localeCompare(a.announced||''))
  const profiles=new Map(curated.map(c=>[domain(c.website),c]))
  const members=new Map()
  const names=new Map()
  const files=readdirSync('data/cohorts').filter(f=>f.endsWith('.json')).sort()
  for(const f of files) for(const item of load('cohorts/'+f.slice(0,-5))) {
    const {name,website,summary,sector,year,source,proof}=item
    assert(name&&summary&&item.program&&sectors.includes(sector)&&[2024,2025,2026].includes(year),f+' '+name)
    validateUrl(website)
    validateUrl(source)
    if(proof)validateUrl(proof)
    const program=item.program==='neo'&&item.batch?.includes('Residency')?'Neo Residency':programNames[item.program]||item.program
    const host=domain(website)
    const aiBasis=item.aiBasis||'product'
    if(!profiles.has(host)||profiles.get(host)._basis==='cohort'&&aiBasis==='product') {
      const slug='org-'+host.replace(/[^a-z0-9]+/g,'-')
      profiles.set(host,{slug,name,website,summary,sector,source,backer:item.program==='yc'?'YC':null,
        funding:null,round:null,announced:null,fundingUrl:null,_basis:aiBasis,checked:item.checked})
    }
    if (names.has(nameKey(name)) && names.get(nameKey(name))!==host)
      console.warn('Review identical name',name,host,names.get(nameKey(name)))
    names.set(nameKey(name),host)
    // The same YC Spring batch is identified with P or X by different sources.
    const batch=item.program==='yc'?(item.batch||'').replace(/^X(?=\d{2}$)/,'P'):item.batch||''
    const m={domain:host,program,region:item.region||region(f,program),year,batch,source,proof:proof||null,aiBasis,checked:item.checked}
    const key=JSON.stringify([host,program,year,m.batch])
    if(members.has(key))console.warn('Duplicate cohort entry',key)
    members.set(key,m)
  }
  if(existsSync('data/rounds.json'))for(const item of load('rounds')){
    const c=profiles.get(domain(item.website))
    assert(c && !c.funding,'Unmatched or duplicate round '+item.website)
    const {funding,announced,round,fundingUrl}=item
    Object.assign(c,{funding,announced,round,fundingUrl,checked:item.checked||c.checked})
  }
  const curatedRows=[...profiles.values()].map(c=>({...c,origin:'curated'}))
  const found=unique([...curatedRows,...load('discovered').map(c=>({...c,origin:'wikidata'}))])
  const records=[...curatedRows,...found.filter(c=>c.origin==='wikidata'&&!profiles.has(domain(c.website)))]
  assert.equal(new Set(records.map(c=>c.slug)).size,records.length)
  const memberships=[...members.values()]
  return {records,memberships}
}
