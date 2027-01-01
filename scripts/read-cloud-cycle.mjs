import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const get=async (suffix='')=>{
 const r=await fetch('https://global-startup.org/venturescope/api/daily-research'+suffix,{redirect:'manual',headers:{'X-GS-Verification':'public-check'},signal:AbortSignal.timeout(30000)})
 assert.equal(r.status,200)
 return r.json()
}
const state=await get()
const at=new Date().toISOString()
console.log(at,state.sources.map(f=>[f.feed,f.fresh,f.issue,f.stats?.matched]))
writeFileSync('planning/daily/run-'+at.slice(0,16).replace(/:/g,'-')+'.json',JSON.stringify({at,...state},null,2))
if(process.argv.includes('--full')){
 const index=await get('?index=1')
 const ids=new Set(index.rows.filter(r=>!r[6]).map(r=>r[0]))
 const samples=[]
 for(const id of ['org-furtherai-com','cursor','elevenlabs','hedra','gojiberry-ai']){
  const {sources}=await get('?id='+id)
  assert(sources.every(s=>s.card.id===id&&s.checked>0&&s.card.url.startsWith('https://')))
  samples.push([id,sources.map(s=>s.feed),sources.reduce((n,s)=>n+s.card.fields.length,0)])
 }
 const coverage={at,distinctMatched:ids.size,records:index.rows.length,samples,revision:index.revision}
 console.log(coverage)
 writeFileSync('planning/daily/edge.json',JSON.stringify(coverage,null,2))
}
