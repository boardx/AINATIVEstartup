import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {cycle,cloudRead} from '../src/cloud-cycle.ts'
import {parseFeed} from '../src/cloud-research.ts'
import assert from 'node:assert/strict'
const db=new DatabaseSync(':memory:')
db.exec("attach database 'file:exports/directory.sqlite?mode=ro' as base;create table directory_meta as select * from base.directory_meta;create table directory_profiles as select * from base.directory_profiles")
db.exec(readFileSync('migrations/0021_enrichment.sql','utf8'))
db.exec(readFileSync('migrations/0022_primary_sources.sql','utf8'))
let writes=0
const api={
 prepare(sql){
  const q=db.prepare(sql)
  return {bind(...args){return {all:async()=>({results:q.all(...args)}),first:async()=>q.get(...args),run:async()=>{writes++;return q.run(...args)}}},first:async()=>q.get()}
 },
 async batch(stmts){
  db.exec('begin')
  try{for(const s of stmts)await s.run();db.exec('commit')}catch(e){db.exec('rollback');throw e}
 }}
const files={yc:'depth/yc.json',portfolio:'depth/portfolio.html',market:'depth/marketwatch.csv',proof:'depth/wnp.json',india:'depth/india.json',funding:'depth/presspool.jsonl',investment:'scale/a16z/investments.html'}
const calls=[]
const read=async(f,d)=>{
 calls.push(f)
 const p=files[f]
 return (p?[p]:Array.from({length:7},(_,n)=>'scale/a16z/SR00'+(n+1)+'.html')).flatMap(file=>parseFeed(f,readFileSync('.local/'+file,'utf8'),d))
}
const get=async(s='')=>(await cloudRead(api,new URL('https://global-startup.org/venturescope/api/daily-research'+s))).json()
const now=Math.floor(Date.now()/1000)
assert.equal((await get()).sources.filter(x=>x.checked).length,0)
for(let i=0;i<3;i++)await cycle(api,now+i*300,read)
const status=await get()
assert(status.sources.every(r=>r.checked&&!r.issue))
const records=(await get('?index=1')).rows
assert.equal(records.length,status.sources.reduce((sum,r)=>sum+r.stats.matched+r.stats.pending,0))
const company=await get('?id=org-furtherai-com')
assert(company.sources.some(r=>r.feed==='yc'&&r.card.fields.some(t=>t[0]==='团队')))
assert.equal((await get('?id=__proto__')).sources.length,0)
const old=writes
await cycle(api,now+3500,read)
assert.equal(old,writes)
assert.equal(calls.length,new Set(calls).size)
await cycle(api,now+86401,async()=>[])
const retained=await get('?id=org-furtherai-com')
const payloads=record=>record.sources.map(({feed,checked,card})=>({feed,checked,card}))
assert.deepEqual(payloads(company),payloads(retained))
assert.equal(retained.sources.find(r=>r.feed==='yc').status,'failed')
assert.equal((await get()).sources.filter(r=>r.issue==='volume').length,3)
console.log({records:records.length,checks:calls.length,writes,retained:true,history:db.prepare('select count(*) n from enrich_history').get().n})
// Replay a complete second day in memory only, including recovery of failed sources.
assert.equal((await get()).sources.some(s=>s.dailyVerified),false)
for(let i=0;i<4;i++)await cycle(api,now+86400+2100+i*300,read)
const clock=Date.now
try{
 Date.now=()=>1000*(now+86400+3300)
 const second=await get()
 assert.equal(second.sources.filter(s=>s.dailyVerified).length,8)
 assert(second.sources.every(s=>s.previousChecked===status.sources.find(f=>f.feed===s.feed).checked))
 db.exec("UPDATE enrich_state SET issue='format' WHERE feed='yc'")
 assert.equal((await get()).sources.filter(s=>s.dailyVerified).length,7)
 Date.now=()=>1000*(now+3*86400)
 assert.equal((await get()).sources.some(s=>s.dailyVerified),false)
 console.log('Simulated UTC rollover, prior timestamps, retry, issue and stale checks passed.')
}finally{Date.now=clock}
