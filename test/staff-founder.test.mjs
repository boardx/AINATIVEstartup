import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {reviewTeam} from '../src/staff.ts'
import {readStaff} from '../scripts/read-staff.mjs'

const queries=readFileSync('scripts/staff-audit.sql','utf8').split(';').filter(q=>q.trim())
const roles=['architecture','brand','marketing','reliability','research','revenue','sales','strategy','success','ux']
function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const name of readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort()){
    db.exec(readFileSync('migrations/'+name,'utf8'))
  }
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected network request')})
  t.after(()=>assert.equal(fetch.mock.callCount(),0))
  const DB={prepare(sql,...args){
    const stmt=db.prepare(sql)
    return {bind:(...values)=>DB.prepare(sql,...values),first:async()=>stmt.get(...args),run:async()=>({meta:stmt.run(...args)})}
  }}
  function snapshot(){
    const rows=db.prepare('SELECT role,action,priority,evidence FROM staff_reviews WHERE day=CURRENT_DATE ORDER BY role').all()
    assert.deepEqual(rows.map(r=>r.role),roles)
    return Object.fromEntries(rows.map(row=>[row.role,{...row,evidence:JSON.parse(row.evidence)}]))
  }
  function audit(){
    db.exec('PRAGMA query_only=ON')
    try{
      const data=queries.map(sql=>({success:true,results:db.prepare(sql).all()}))
      return {data,text:readStaff(data),metrics:data[1].results[0]}
    }finally{db.exec('PRAGMA query_only=OFF')}
  }
  return {db,audit,snapshot,run:()=>reviewTeam(DB)}
}

const withoutFounder=o=>Object.fromEntries(Object.entries(o).filter(([k])=>!k.startsWith('founder')&&k!=='checked_utc'))

test('seven UTC dates isolate guides, usable reports, clarifications, rechecks and supplements from buyer counts',async t=>{
  const {db,run,snapshot,audit}=fixture(t)
  db.exec("INSERT INTO acquisition_daily(source,visits,previews,measured,insufficient,intent,exact_rows) VALUES "+
    "('guide-coding',11,0,0,0,0,0),('organic-en-guide-coding',0,3,3,1,2,0),"+
    "('direct',0,5,5,4,1,0),('pilot',2,0,0,0,0,0),('match-runs',1,0,0,0,0,4)")
  db.exec("UPDATE acquisition_daily SET ambiguous_rows=3,missing_rows=2,invalid_rows=1,duplicate_rows=5 WHERE source='match-runs'")
  assert.equal(await run(),10)
  const before=snapshot(),baseline=audit()
  assert.equal(before.brand.priority,0)
  // Sentinels in buyer-only columns catch accidental total(*) aggregation.
  db.exec("INSERT INTO acquisition_daily(day,source,visits,previews,measured,insufficient,intent,exact_rows) VALUES "+
    "(date('now','-6 days'),'founder-refunds',8,3,71,2,71,71),"+
    "(CURRENT_DATE,'founder-refunds',2,1,72,3,72,72),"+
    "(CURRENT_DATE,'founder-code-review',7,0,73,4,73,73),"+
    "(CURRENT_DATE,'founder-direct',83,5,74,1,74,74),"+
    "(CURRENT_DATE,'founder-recheck',84,6,75,75,75,75),"+
    "(CURRENT_DATE,'founder-deep',85,4,76,76,76,76),"+
    "(date('now','-7 days'),'founder-direct',90,90,90,90,90,90),"+
    "(date('now','+1 day'),'founder-code-review',91,91,91,91,91,91)")
  db.exec("UPDATE acquisition_daily SET ambiguous_rows=81,missing_rows=82,invalid_rows=83,duplicate_rows=84 WHERE source LIKE 'founder-%'")
  assert.equal(await run(),0)
  assert.deepEqual(snapshot(),before)
  db.exec('DELETE FROM staff_reviews')
  assert.equal(await run(),10)
  const current=snapshot()
  for(const role of roles){
    assert.deepEqual(withoutFounder(current[role].evidence),before[role].evidence,role)
  }
  const {metrics,text}=audit()
  assert.deepEqual(withoutFounder(metrics),withoutFounder(baseline.metrics))
  assert.deepEqual([metrics.hits,metrics.ambiguous,metrics.missing,metrics.invalid,metrics.duplicates],[4,3,2,1,5])
  assert.deepEqual(current.brand.evidence,{zh:5,en:3,founderRefundVisits:10,founderCodeVisits:7,
    founderRefundReports:4,founderCodeReports:0})
  assert.deepEqual(current.ux.evidence,{measured:8,intent:3,saved:0,founderReports:9,founderClarifications:10})
  assert.deepEqual(current.architecture.evidence,{measured:8,insufficient:5,founderReports:9,founderDeep:4})
  assert.equal(current.success.evidence.founderRechecks,6)
  assert.equal(current.sales.evidence.founderReports,9)
  assert.equal(current.brand.priority,1)
  assert.match(current.brand.action,/代码审查/)
  assert.doesNotMatch(current.brand.action,/退款/)
  assert.match(current.ux.action,/澄清/)
  assert.match(current.sales.action,/试单范围.*不外联/)
  assert.match(current.success.action,/免费复查.*不代表复购/)
  for(const role of ['marketing','strategy','revenue'])assert.deepEqual(current[role],before[role])
  assert.equal(metrics.founder_reports,9)
  assert.equal(metrics.founder_clarifications,10)
  assert.equal(metrics.founder_rechecks,6)
  assert.equal(metrics.founder_deep,4)
  assert.equal(metrics.days_with_attempts,1)
  assert.match(text,/退款创业指南访问 10，代码审查创业指南访问 7，退款指南来源报告 4，代码审查指南来源报告 0/)
  assert.match(text,/可用免费创业者报告 9，创业题目需澄清 10，免费复查请求 6，含模型补充的创业者报告 4/)
  assert.match(text,/匿名事件.*不能据此推断人数、购买意向或收入/)
  assert.match(text,/10\/10/)
})

test('QA, fixtures, future buyer rows and unknown founder sources never become activity or payment',async t=>{
  const {db,run,snapshot,audit}=fixture(t)
  for(const source of ['qa','test','fixture','founder-qa','founder-future-private','founder-en-extra']){
    db.prepare('INSERT INTO acquisition_daily(source,visits,previews,measured,insufficient,intent) VALUES(?,99,99,99,99,99)').run(source)
  }
  db.exec("INSERT INTO acquisition_daily(day,source,measured,insufficient,intent) VALUES(date('now','+1 day'),'direct',99,99,99)")
  await run()
  const jobs=snapshot()
  assert.deepEqual(jobs.brand.evidence,{zh:0,en:0})
  assert.deepEqual(jobs.ux.evidence,{measured:0,intent:0,saved:0})
  assert.deepEqual(jobs.architecture.evidence,{measured:0,insufficient:0})
  const {metrics,text}=audit()
  for(const [k,n] of Object.entries(metrics))if(k.startsWith('founder_'))assert.equal(n,0,k)
  assert.equal(metrics.days_with_attempts,0)
  assert.doesNotMatch(JSON.stringify(jobs)+text,/private|99|founder-qa/)
  for(const table of ['accounts','agent_briefs','link_invoices','billing_orders']){
    assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,0)
  }
})

test('founder-only events trigger separate actions and do not create saved demand or a sales lead',async t=>{
  const {db,run,snapshot,audit}=fixture(t)
  db.exec("INSERT INTO acquisition_daily(source,visits,previews,insufficient) VALUES "+
    "('founder-refunds',5,0,1),('founder-code-review',1,1,0),('founder-direct',0,2,3),"+
    "('founder-recheck',0,4,20),('founder-deep',0,2,30)")
  await run()
  const jobs=snapshot()
  assert.match(jobs.brand.action,/电商退款/)
  assert.match(jobs.architecture.action,/模型补充/)
  assert.match(jobs.ux.action,/澄清/)
  assert.deepEqual(jobs.ux.evidence,{measured:0,intent:0,saved:0,founderReports:3,founderClarifications:4})
  assert.deepEqual(jobs.strategy.evidence,{qualified:0,orders:0,paid:0})
  assert.equal(jobs.sales.evidence.liveSignals,0)
  assert.equal(jobs.sales.priority,1)
  assert.equal(jobs.success.priority,1)
  assert.equal(jobs.revenue.priority,0)
  const {metrics}=audit()
  assert.deepEqual([metrics.days_with_attempts,metrics.previews,metrics.insufficient,metrics.intent],[0,0,0,0])
  db.exec("DELETE FROM staff_reviews;UPDATE acquisition_daily SET previews=1 WHERE source='founder-refunds';"+
    "DELETE FROM acquisition_daily WHERE source='founder-deep'")
  await run()
  const later=snapshot()
  assert.match(later.brand.action,/对照创业指南/)
  assert.match(later.architecture.action,/不调用模型/)
})

test('failed demand feeds and a stalled delivery stay ahead of free founder activity',async t=>{
  const {db,run,snapshot,audit}=fixture(t)
  db.exec("INSERT INTO acquisition_daily(source,previews) VALUES('founder-direct',3),('founder-recheck',8);"+
    "INSERT INTO demand_checks(source,next_run,failures) VALUES('ask_hn',unixepoch(),1);"+
    "INSERT INTO accounts(id,username) VALUES('hidden','private-name');"+
    "INSERT INTO agent_briefs(id,scope,account_id,question,role,buyer,days,volume,source,qualified,plan,usd,status,expires) "+
    "VALUES('b','acct/live','hidden','private-workflow','founder','owner',30,5,'direct',0,'team',199,'failed',unixepoch()+600)")
  await run()
  const jobs=snapshot()
  assert.equal(jobs.sales.priority,2)
  assert.match(jobs.sales.action,/恢复到期的需求来源/)
  assert.equal(jobs.success.priority,2)
  assert.match(jobs.success.action,/停滞/)
  assert.doesNotMatch(JSON.stringify(jobs)+audit().text,/private|acct\/|hidden/)
})

test('legacy summaries omit missing measurements and the reader uses only validated numeric evidence',async t=>{
  const {db,run,audit}=fixture(t)
  await run()
  db.exec("UPDATE staff_reviews SET action='private-message',evidence=json_set(json_remove(evidence,"+
    "'$.flags','$.pilotVisits','$.decisionsLogged','$.expectedSources'),'$.private',32)")
  const {data}=audit()
  const p=data[1].results[0]
  for(const key of Object.keys(p))if(key.startsWith('founder_'))delete p[key]
  const legacy=readStaff(data)
  assert.match(legacy,/10\/10/)
  assert.doesNotMatch(legacy,/创业者|创业指南|待核实标记 0|复核页访问 0|自报决定 0|private/)
  p.founder_reports=2
  assert.match(readStaff(data),/可用免费创业者报告 2/)
  assert.doesNotMatch(readStaff(data),/含模型补充的创业者报告 0/)
  p.founder_reports='private-count'
  assert.throws(()=>readStaff(data),/无效/)
  delete p.founder_reports
  const brand=data[0].results.find(r=>r.role==='brand')
  brand.evidence={zh:0,en:0,founderCodeVisits:1}
  assert.match(readStaff(data),/代码审查创业指南访问 1/)
  assert.doesNotMatch(readStaff(data),/代码审查指南来源报告 0|未记录同来源/)
  brand.evidence={zh:0,en:0,founderCodeVisits:-1,founderCodeReports:0}
  assert.throws(()=>readStaff(data),/无效/)
})
