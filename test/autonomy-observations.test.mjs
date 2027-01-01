import test from 'node:test'
import assert from 'node:assert/strict'
import {day,fixture} from './autonomy-fixture.mjs'
import {observations,stageEvidence} from '../src/autonomy/observations.ts'
test('R3 use closed UTC dates, exclude legacy counters and unknown traffic and never attribute separate requests',async t=>{
 const {DB,db,now}=fixture(t)
 assert.equal((await observations(DB,now)).observedDays,0)
 const put=db.prepare("INSERT INTO acquisition_daily(day,source,visits,previews,measured,insufficient,intent) VALUES(date(?,'unixepoch'),?,?,?,?,?,?)")
 put.run(now,'direct',0,110,110,0,0)
 put.run(now-8*day,'refunds',0,12,12,0,0)
 put.run(now-7*day,'directory',7,0,0,0,0)
 put.run(now-day,'fixture',1,50,50,0,0)
 put.run(now-day,'organic-en-invoice',0,8,1,1,1)
 put.run(now-day,'founder-deep',0,25,25,0,0)
 const r=await observations(DB,now)
 assert.deepEqual([r.observedDays,r.requests,r.quotes,r.intents,r.excluded],[2,7,1,1,7])
 assert.deepEqual([r.attributed,r.uniqueVisitors,r.qualifiedOrganizations],[null,null,null])
 db.exec("UPDATE acquisition_daily SET intent=2 WHERE source='organic-en-invoice'")
 await assert.rejects(()=>observations(DB,now),/Invalid counts/)
})
test('R1 a complete core run can still have failed or partial commerce evidence',async t=>{
 const {DB,db,now,tick}=fixture(t)
 db.prepare("INSERT INTO operating_runs(tick,state,finished) VALUES(?,'ok',?)").run(tick,now)
 assert.deepEqual(await stageEvidence(DB,now),{core:'ok',staff:'failed',demand:'failed'})
 for(const label of ['ask_hn','contracts_finder','find_a_tender'])
   db.prepare("INSERT INTO demand_checks(source,next_run,success) VALUES(?,?,?)").run(label,now+3600,now)
 db.exec("UPDATE demand_checks SET failures=1 WHERE source='ask_hn'")
 assert.equal((await stageEvidence(DB,now)).demand,'partial')
 db.exec("UPDATE demand_checks SET failures=0;UPDATE operating_runs SET stalled=1")
 assert.equal((await stageEvidence(DB,now)).core,'risk')
 assert.equal((await stageEvidence(DB,now)).demand,'ok')
})
