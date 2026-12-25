import {writeFileSync} from 'node:fs'
import {domain} from '../src/store.ts'
import {merge} from './merge.mjs'
const {records}=merge()
const byHost=new Map(records.map(c=>[domain(c.website),c]))
// Only include a named founder connected to a company and a person item.
// An additional matching domain and either exact entity ID or name are required.
const query=`SELECT DISTINCT ?item ?name ?web ?person ?label WHERE {
 VALUES ?industry { wd:Q11660 wd:Q2539 }
 ?item wdt:P452 ?industry; wdt:P856 ?web; wdt:P112 ?person; rdfs:label ?name .
 ?person wdt:P31 wd:Q5; rdfs:label ?label .
 FILTER (lang(?label)="en" && lang(?name)="en")
} LIMIT 8000`
const endpoint=new URL('https://query.wikidata.org/sparql')
endpoint.searchParams.set('query',query)
endpoint.searchParams.set('format','json')
const res=await fetch(endpoint,{headers:{'Accept':'application/sparql-results+json','User-Agent':'GlobalStartupBot/1.0 (https://global-startup.org/)'},signal:AbortSignal.timeout(60000)})
if(!res.ok)throw Error('Wikidata '+res.status)
const data=await res.json()
const results=new Map()
const key=s=>s.normalize('NFKC').toLowerCase().replace(/(,? (inc|ltd|limited|ag|gmbh)\.?)$/i,'').replace(/[^a-z0-9]/g,'')
for(const row of data.results.bindings){
  const {web,item,label,name}=Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v.value]))
  if(!/^https?:\/\//.test(web))continue
  const c=byHost.get(domain(web)),id=item.split('/').at(-1)
  if(!c||!/^Q\d+$/.test(id)||!(/^[\p{L}\p{M} .'’\-]{3,68}$/u.test(label)))continue
  if(c.origin==='wikidata'?c.slug!=='wd-'+id.toLowerCase():!key(c.name)||key(c.name)!==key(name))continue
  if(!results.has(id))results.set(id,{website:c.website,kind:'team',names:new Set(),date:null,source:'https://www.wikidata.org/wiki/'+id,detail:'Wikidata 创办人条目，待复核'})
  results.get(id).names.add(label)
}
console.log(data.results.bindings.length,'claims',results.size,'matching companies')
if(!results.size)throw Error('Empty result')
const claims=[...results.values()].map(({names,...f})=>({...f,value:'创办人记录包括 '+[...names].sort().join('、')}))
writeFileSync('.local/wikidata-teams.json',JSON.stringify(claims,null,2)+'\n')
