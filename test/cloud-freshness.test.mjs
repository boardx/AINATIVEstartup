import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {cloudRead} from '../src/cloud-cycle.ts'
import {issuers,primary} from '../src/cloud-primary.ts'

const day=86400,start=Date.parse('2026-12-27T09:42:55Z')/1000
function fixture(t){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec(`CREATE TABLE directory_meta(id INTEGER,version TEXT);
   INSERT INTO directory_meta VALUES (1,'v');
   CREATE TABLE directory_profiles(version TEXT,id TEXT,name TEXT,kinds INTEGER,ai INTEGER,website TEXT,links TEXT);
   INSERT INTO directory_profiles VALUES ('v','cursor','Cursor',0,1,NULL,'[]'),
    ('v','x','Example',1,1,NULL,'[{"kind":"yc","externalId":"55","source":"https://www.ycombinator.com/companies/example"}]');`)
 for(const name of ['0021_enrichment','0022_primary_sources'])
   db.exec(readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8'))
 const api={prepare(sql){
   const stmt=db.prepare(sql)
   const bind=(...args)=>({first:async()=>stmt.get(...args),run:async()=>stmt.run(...args),all:async()=>({results:stmt.all(...args)})})
   return {bind,...bind()}
 }}
 let now=start
 t.mock.method(Date,'now',()=>now*1000)
 const read=async(id='')=>(await cloudRead(api,new URL('https://example.invalid/'+(id?'?id='+id:'')))).json()
 return {db,api,read,at:s=>{now=s},yc:async()=>(await read()).sources.find(s=>s.feed==='yc')}
}

for(const [feed,id,run,period,body] of [
 ['announcements','cursor',issuers,day,'Cursor Series D of $2.3B'],
 ['profile','x',primary,21*day,'data-page="'+JSON.stringify({props:{company:{id:55,name:'Example',slug:'example',year_founded:2023}}}).replaceAll('"','&quot;')+'"']
])test(feed+' shows retained evidence separately during failure, retry and recovery',async t=>{
 const {api,read,at}=fixture(t)
 const totals=async()=>(await read()).primary.find(s=>s.feed===feed)
 const card=async()=>(await read(id)).sources[0]
 if(feed==='profile')assert.equal((await totals()).pending,1)
 await run(api,start,async()=>body)
 const original=await card()
 assert.equal(original.status,'current')
 assert.equal((await totals()).current,1)
 at(start+period)
 assert.equal((await totals()).stale,1)
 assert.equal((await card()).status,'stale')
 await run(api,start+period,async()=>{throw Error('unavailable')})
 const failed=await totals()
 assert.deepEqual([failed.confirmed,failed.lastCheck,failed.current,failed.failed],[1,start,0,1])
 assert.deepEqual(await card(),{...original,status:'failed'})
 const retry=start+period+day
 at(retry)
 let during,checking,timeout,interrupted
 await run(api,retry,async()=>{
   during=await card()
   checking=await totals()
   at(retry+900)
   timeout=await card()
   interrupted=await totals()
   return body
 })
 assert.deepEqual(during,{...original,status:'checking'})
 assert.deepEqual([checking.checking,checking.failed,checking.current],[1,0,0])
 assert.deepEqual(timeout,{...original,status:'interrupted'})
 assert.equal(interrupted.interrupted,1)
 assert.deepEqual(await card(),{...original,checked:retry,status:'current'})
 const recovered=await totals()
 assert.deepEqual([recovered.current,recovered.issues,recovered.lastCheck],[1,0,retry])
})

test('UTC checks exclude partial attempts, mismatched revisions, stale reads and late recoveries',async t=>{
 const {db,at,yc}=fixture(t)
 assert.equal((await yc()).status,'pending')
 const checked=start+day
 at(checked)
 db.prepare("INSERT INTO enrich_state(revision,feed,checked) VALUES ('v','yc',?)").run(checked)
 db.prepare("INSERT INTO enrich_history VALUES ('old','yc','2026-12-27',?,'{}')").run(start)
 assert.equal((await yc()).previousChecked,null)
 for(const [gap,daily,late] of [[86399,false,false],[90000,false,true],[89999,true,false],[86400,true,false]]){
   db.prepare("INSERT OR REPLACE INTO enrich_history VALUES ('v','yc','2026-12-27',?,'{}')").run(checked-gap)
   const r=await yc()
   assert.deepEqual([r.dailyVerified,r.lateRecovery],[daily,late])
 }
 db.prepare("UPDATE enrich_state SET lease=?").run(checked+day+900)
 at(checked+day)
 assert.equal((await yc()).status,'checking')
 assert.equal((await yc()).dailyVerified,false)
 at(checked+day+900)
 assert.equal((await yc()).status,'interrupted')
 assert.equal((await yc()).dailyVerified,false)
 db.exec("UPDATE enrich_state SET lease=0,issue='format'")
 assert.equal((await yc()).status,'failed')
 db.exec('UPDATE enrich_state SET issue=NULL')
 at(checked+90000)
 assert.equal((await yc()).status,'stale')
 assert.equal((await yc()).dailyVerified,false)
})
