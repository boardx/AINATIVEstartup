import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const site='https://global-startup.org/venturescope/'
const result=[]
async function read(path,expected=200){
 const r=await fetch(site+path,{redirect:'manual',headers:{'X-GS-Verification':'public-check'},signal:AbortSignal.timeout(20000)})
 assert.equal(r.status,expected,path)
 return Buffer.from(await r.arrayBuffer())
}
for(const path of ['catalog.js','catalog.css','catalog-notice.txt','depth/index.json']){
 const b=await read(path)
 assert.deepEqual(createHash('sha256').update(b).digest('hex'),createHash('sha256').update(readFileSync('public/'+path)).digest('hex'))
}
for(const [query,field] of [['q=FurtherAI','YC 阶段'],['q=Cursor','历史估值'],['group=sec&limit=2','发行工具'],['group=speedrun&limit=3','项目页团队'],['q=Gojiberry','报道参与方']]){
 const {revision,items}=JSON.parse(await read('api/directory?'+query))
 const row=items.find(r=>r.name.toLowerCase().startsWith((new URLSearchParams(query).get('q')||'').toLowerCase()))
 assert(row)
 let n=0
 for(const c of row.id)n=(n*31+c.codePointAt(0))%128
 const key=n.toString(16).padStart(2,'0')
 const p='depth/'+key+'.json'
 const b=await read(p)
 const payload=JSON.parse(b)
 assert.equal(revision,payload.revision)
 const [facts,peers]=payload.profiles[row.id]
 assert.deepEqual(facts,JSON.parse(readFileSync('public/'+p)).profiles[row.id][0])
 result.push({name:row.name,field,expected:facts.some(([k])=>k.includes(field)),facts:facts.length,peers:peers.length})
}
await read('depth/ff.json',404)
assert(result.every(x=>x.expected))
console.log(result)
writeFileSync('planning/admin/v2/evidence-edge.json',JSON.stringify({at:new Date().toISOString(),result},null,2))
