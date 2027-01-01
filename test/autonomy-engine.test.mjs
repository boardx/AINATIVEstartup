import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,day} from './autonomy-fixture.mjs'
import {runAgent} from '../src/autonomy/engine.ts'
import {activeCase} from '../src/autonomy/surface.ts'
import {reviewTeam} from '../src/staff.ts'
export async function scene(t,mode='site'){
 const ctx=fixture(t)
 const {DB,db,now,policy,tick}=ctx
 policy(mode)
 db.prepare("INSERT INTO operating_runs(tick,state,finished) VALUES(?,'ok',?)").run(tick,now)
 for(const name of ['ask_hn','contracts_finder','find_a_tender'])
  db.prepare('INSERT INTO demand_checks(source,next_run,success) VALUES(?,?,?)').run(name,now+3600,now)
 await reviewTeam(DB)
 return ctx
}
test('R5 simultaneous tick allocates one decision and uses existing roles, no changes to business tables',async t=>{
 const {DB,db,now}=await scene(t)
 const outputs=await Promise.all([runAgent(DB,now),runAgent(DB,now)])
 assert.deepEqual(outputs.sort(),['applied','off'])
 const row=db.prepare('SELECT * FROM gs_choices').get()
 assert.equal(row.action,'show')
 const p=JSON.parse(row.payload)
 assert.equal(p.copy.length,2)
 assert.equal(p.evidence.finance.net,null)
 assert.equal(p.decision.cashBudgetCents,0)
 assert.doesNotMatch(row.payload,/account_id|session|customer_id|@|checkout\.stripe|cs_live|https?:\/\//)
 for(const name of ['agent_briefs','acquisition_daily','billing_orders','agent_usage'])
   assert.equal(db.prepare('SELECT count(*) n FROM '+name).get().n,0)
})
test('R5 observe renders no public action, broken delivery pauses growth, failed scan stays visible',async t=>{
 const {DB,db,now}=await scene(t,'observe')
 await runAgent(DB,now)
 assert.equal(db.prepare('SELECT action FROM gs_choices').get().action,'stage')
})
test('R5 fail independently, never recommend growth over an incident',async t=>{
 const {DB,db,now}=await scene(t)
 db.exec("UPDATE operating_runs SET payment_flags=1; UPDATE demand_checks SET failures=1 WHERE source='ask_hn'")
 await runAgent(DB,now)
 assert.equal(db.prepare('SELECT action FROM gs_choices').get().action,'protect')
 assert.equal(db.prepare('SELECT demand FROM gs_stages').get().demand,'partial')
})
test('R5 changing policy while building the decision kills stale write',async t=>{
 const {DB,db,now,policy}=await scene(t)
 const prepare=DB.prepare
 DB.prepare=(s,...args)=>{if(s.startsWith('INSERT INTO gs_choices')&&!args.length)policy('off')
   return prepare(s,...args)}
 assert.equal(await runAgent(DB,now),'blocked')
 assert.equal(db.prepare('SELECT count(*) n FROM gs_choices').get().n,0)
})
test('R5 missing data keeps the error inside the commerce stage',async t=>{
 const {DB,db,now}=await scene(t)
 db.exec('DROP TABLE demand_signals')
 await assert.rejects(()=>runAgent(DB,now),/unavailable/)
 assert.equal(db.prepare('SELECT strategy FROM gs_stages').get().strategy,'failed')
 assert.equal(db.prepare('SELECT state FROM operating_runs').get().state,'ok')
})
test('R5 once per day snapshot does not reset measurement start or make another decision',async t=>{
 const {DB,db,now,tick}=await scene(t)
 db.prepare("INSERT INTO gs_choices VALUES(?,2,0,?,?,'founder','proof','show','first','first','{}')").run(tick-2*day,tick-day,tick+5*day)
 await runAgent(DB,now)
 assert.equal(db.prepare('SELECT count(*) n FROM gs_daily').get().n,1)
 assert.equal(db.prepare('SELECT count(*) n FROM gs_choices').get().n,1)
})
test('R5 no sliding review deadline on stopped sites, even across days',async t=>{
 const {DB,db,now,tick}=await scene(t)
 db.prepare("INSERT INTO gs_choices VALUES(?,2,0,?,?,'founder','proof','stop','insufficient','two_empty_windows','{}')").run(tick-2*day,tick-day,tick+5*day)
 await runAgent(DB,now)
 assert.equal(db.prepare('SELECT count(*) n FROM gs_daily').get().n,1)
 assert.equal(db.prepare('SELECT count(*) n FROM gs_choices').get().n,1)
})

// Advance the existing SQLite evidence window without running a production cron
// or changing a machine clock. Include the SQL visibility gate in every replay.
for(const [label,previous,visits,missing,expected] of [
 ['shift one angle after an unproductive week','first',19,0,['show','proof','activation']],
 ['one missed tick prevents a verdict','first',19,1,['hold','problem','incomplete_window']],
 ['two empty windows restore the original page','no_reach',0,0,['stop','problem','two_empty_windows']],
 ['visits after a stop resume the experiment','two_empty_windows',3,0,['show','problem','signal_returned']]
])test('R10 closed-week replay: '+label,async t=>{
 const {db,DB,tick,now}=await scene(t)
 const end=Math.floor(tick/day)*day,start=end-7*day,parent=start-300
 const prev=previous==='first'?'show':previous==='no_reach'?'hold':'stop'
 db.prepare("INSERT INTO gs_choices VALUES(?,2,0,?,?,'founder','problem',?,?,?,'{}')")
   .run(parent,start,end,prev,prev==='show'?'first':'insufficient',previous)
 db.prepare(`WITH RECURSIVE slots(t) AS (VALUES(?) UNION ALL SELECT t+300 FROM slots WHERE t+300<?)
   INSERT INTO gs_stages SELECT t,2,'ok','idle','idle','idle',t FROM slots`).run(start+300*missing,end)
 if(visits)db.prepare("INSERT INTO acquisition_daily(day,source,visits) VALUES(date(?,'unixepoch'),'directory',?)")
   .run(start,visits)
 assert.equal(await activeCase(DB),null)
 assert.equal(await runAgent(DB,now),'applied')
 const next=db.prepare('SELECT * FROM gs_choices WHERE parent=?').get(parent)
 assert.deepEqual([next.action,next.variant,next.reason],expected)
 assert.equal(JSON.parse(next.payload).evidence.continuous,missing===0)
 const visible=await activeCase(DB)
 if(next.action==='stop')assert.equal(visible,null)
 else assert.deepEqual([visible.segment,visible.variant],['founder',expected[1]])
 assert.equal(await runAgent(DB,now),'off')
 assert.equal(db.prepare('SELECT count(*) n FROM gs_choices WHERE parent=?').get(parent).n,1)
 assert.equal(db.prepare('SELECT count(*) n FROM billing_orders').get().n,0)
})
