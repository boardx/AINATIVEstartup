import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {retention} from '../src/autonomy/retention.ts'

const day=86400,now=Date.parse('2027-01-27T12:00:00Z')/1000,scope='acct_demo42/live'
const stamp=now-25*day,until=now+5*day
const matches=[0,1,2].map(i=>({company:{slug:'secret-'+i,name:'secret-name-'+i,
  website:'https://secret-'+i+'.example.invalid',source:'https://example.invalid/review/'+i},reason:'secret-rationale'}))
const pin={selection:{revision:'secret-rev',ids:matches.map(m=>m.company.slug)},data:{matches}}
const doc={engine:'@cf/synthetic',revision:pin.selection.revision,
  matches:matches.map(({company,reason})=>({name:company.name,source:company.source,reason})),
  strategy:{position:'secret',workflow:'step',experiment:'a',pivot:'b'}}
const advance={decision:'advance',reason:'cost',choice:2,issue:null,subject:null,updated:now}
const stop={...advance,decision:'stop',choice:null}
const issue={...advance,decision:null,reason:null,choice:null,issue:'identity',subject:0}
const baseline=readFileSync('scripts/retention-audit.sql','utf8')
const outcomes=readFileSync('scripts/outcome-audit.sql','utf8')
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec('PRAGMA foreign_keys=ON')
  for(const m of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())
    db.exec(readFileSync('migrations/'+m,'utf8'))
  db.function('unixepoch',()=>now)
  const run=(sql,...params)=>db.prepare(sql).run(...params)
  let reads=0
  const D1={prepare:sql=>({bind:(...params)=>({first:async()=>{
    reads++
    assert.match(sql,/^WITH\b/)
    assert.doesNotMatch(sql,/\b(?:INSERT|UPDATE|DELETE|REPLACE INTO|ALTER|DROP|CREATE|PRAGMA|opened|question|visits|agent_usage)\b/i)
    assert.deepEqual(params,[now])
    return db.prepare(sql).get(...params)
  }})})}
  const read=async()=>{
    const before=reads
    db.exec('PRAGMA query_only=ON')
    let r
    try{r=await retention(D1,now)}finally{db.exec('PRAGMA query_only=OFF')}
    assert.equal(reads,before+1)
    assert.equal(r.observedAt,now)
    assert.equal(r.windowDays,30)
    assert.equal(r.renewals,null)
    assert(r.gaps.includes('renewal_unverified'))
    assert.equal(r.plan.surface,'in_app')
    assert.doesNotMatch(JSON.stringify(r),/secret|acct_|https:|cus_|in_secret|sub_|cs_live|@cf|\.invalid|email|username/iu)
    return r
  }
  function pay(name='independent'){
    run("INSERT INTO accounts(id,username) VALUES('secret-account',?),('other','other')",name)
    run("INSERT INTO billing_customers VALUES(?,'secret-account','cus_secret')",scope)
    run(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,consent_at,session,subscription,status,paid_until)
         VALUES('secret-order',?,'secret-account','team','price_A','https://global-startup.org','tag',?,'cs_live_secret','sub_secret','active',?)`,scope,now-70*day,until)
    run("INSERT INTO link_sessions VALUES(?,'secret-order','cs_live_secret','cus_secret','sub_secret',1,0)",scope)
    run("INSERT INTO link_subscriptions VALUES(?,'sub_secret','cus_secret','price_A','active','in_secret',?,0,?,1)",scope,until,stamp)
    run("INSERT INTO link_invoices VALUES(?,'in_secret','cus_secret','sub_secret','price_A','paid',?,?)",scope,until,stamp)
  }
  function add(key='first',{age=10,pinned=false,feedback=null,source=pinned?'shortlist':'direct',report=doc}={}){
    const delivered=now-age*day
    run(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,source,qualified,plan,usd,
      status,created,expires,attempts,report,delivered,selection_snapshot,outcome,opened)
      VALUES(?,?,'secret-account','secret-order','secret-question','product','owner',30,5,?,1,'team',199,
        'delivered',?,?,1,?,?,?,?,?)`,key,scope,source,delivered-120,delivered-120+30*day,
      JSON.stringify(report),delivered,pinned?JSON.stringify(pin):null,feedback===null?null:JSON.stringify(feedback),now)
  }
  const check=(age,state='same',key='first')=>run(
    "INSERT INTO brief_rechecks VALUES(?,date(?,'unixepoch'),?,?)",key,now-age*day,now-age*day,state)
  return {db,run,read,pay,add,check}
}

test('missing paid delivery and account GETs never establish use or renewals',async t=>{
  const {run,pay,add,read}=setup(t)
  run("INSERT INTO acquisition_daily(day,source,visits,previews) VALUES('2027-01-25','direct',900,100)")
  assert.equal((await read()).action,'wait_for_delivery')
  pay()
  assert.equal((await read()).action,'verify_delivery')
  add()
  const r=await read()
  assert.equal(r.action,'offer_review')
  assert.equal(r.counts.repeatAccounts+r.counts.recheckAccounts+r.counts.feedback,0)
  assert(r.gaps.includes('no_pinned_comparison')&&r.gaps.includes('no_voluntary_feedback'))
  run('UPDATE agent_briefs SET opened=NULL')
  assert.deepEqual(await read(),r)
})

test('new requests on later UTC days and voluntary comparisons agree with the existing audits',async t=>{
  const {db,pay,add,check,read}=setup(t)
  pay()
  add('first',{pinned:true})
  check(10)
  add('sameDay',{age:10})
  const same=await read()
  assert.equal(same.counts.recheckAccounts+same.counts.repeatAccounts,0)
  check(9)
  check(7)
  const later=await read()
  assert.equal(later.action,'check_repeat_use')
  assert.equal(later.counts.recheckAccounts,1)
  add('later',{age:2,feedback:advance})
  const {action,counts}=await read()
  assert.equal(action,'review_decisions')
  const base=db.prepare(baseline).get()
  const paid=db.prepare(outcomes).all().find(row=>row.category==='paid')
  assert.deepEqual([counts.active,counts.reports,counts.accounts,counts.pinned,counts.repeatAccounts,
    counts.recheckAccounts,counts.feedback,counts.decisions],
    [base.active,base.reports,base.accounts,base.pinned,base.repeat_accounts,base.later_accounts,paid.responses,paid.advance])
  assert.deepEqual([counts.reports,counts.repeatAccounts,counts.feedback],[3,1,1])
})

test('two billing scopes neither duplicate an account nor fabricate a later request on the same order',async t=>{
  const {pay,add,check,read,run}=setup(t)
  pay()
  add('first',{pinned:true})
  add('other-scope',{pinned:true,age:5})
  run("INSERT INTO billing_customers VALUES('acct_Q33/live','secret-account','cus_other')")
  run(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,consent_at,session,subscription,status,paid_until)
       SELECT 'order2','acct_Q33/live',account_id,plan,price,origin,tag,consent_at,'cs_live_other','sub_other',status,paid_until
       FROM billing_orders WHERE id='secret-order'`)
  run("INSERT INTO link_sessions VALUES('acct_Q33/live','order2','cs_live_other','cus_other','sub_other',1,0)")
  run("INSERT INTO link_subscriptions VALUES('acct_Q33/live','sub_other','cus_other','price_A','active','in_other',?,0,?,1)",until,stamp)
  run("INSERT INTO link_invoices VALUES('acct_Q33/live','in_other','cus_other','sub_other','price_A','paid',?,?)",until,stamp)
  run("UPDATE agent_briefs SET scope='acct_Q33/live',order_id='order2' WHERE id='other-scope'")
  check(2)
  check(2,'same','other-scope')
  const {counts:c}=await read()
  assert.deepEqual([c.active,c.accounts,c.reports,c.recheckAccounts,c.repeatAccounts],[2,1,2,1,0])
})

test('only the latest eligible recheck can request a comparison, with no inference of benefit',async t=>{
  const {pay,add,check,read}=setup(t)
  pay();add('first',{pinned:true})
  check(11,'replaced');check(-1,'changed')
  assert.equal((await read()).action,'offer_review')
  check(9,'unavailable')
  assert.equal((await read()).action,'repair_evidence')
  check(7,'changed')
  const r=await read()
  assert.equal(r.action,'review_changes')
  assert.equal(r.counts.changedReports,1)
  assert.equal(r.counts.uncertainReports,0)
  assert(r.plan.steps.includes('test_affected_assumptions'))
  check(2)
  assert.equal((await read()).action,'check_repeat_use')
  check(1,'replaced')
  assert.equal((await read()).counts.uncertainReports,1)
})

test('explicit stops and corrections override change signals and clear on deletion',async t=>{
  const {pay,add,check,read,run}=setup(t)
  pay();add('first',{pinned:true,feedback:stop});check(3,'changed')
  const stopped=await read()
  assert.equal(stopped.action,'review_decisions')
  assert.equal(stopped.counts.stops,1)
  assert(stopped.plan.steps.includes('respect_stop'))
  add('second',{feedback:issue})
  const problem=await read()
  assert.equal(problem.priority,2)
  assert.equal(problem.action,'repair_evidence')
  assert.deepEqual([problem.counts.issues,problem.counts.decisions,problem.counts.feedback],[1,1,2])
  run('UPDATE agent_briefs SET outcome=NULL')
  assert.equal((await read()).action,'review_changes')
  run('DELETE FROM agent_briefs')
  assert.equal((await read()).counts.recheckAccounts,0)
})

test('malformed, unsupported and time-inconsistent observations are not feedback',async t=>{
  const {pay,add,read}=setup(t)
  pay()
  const invalid=[{...advance,updated:now+1},{...advance,updated:stamp},{...advance,choice:3},
    {...advance,decision:'secret'},{...advance,extra:'secret-note'},{...stop,choice:0},
    {...issue,subject:1.5},{...issue,issue:null,subject:null}]
  invalid.forEach((feedback,i)=>add('bad'+i,{feedback}))
  const r=await read()
  assert.equal(r.counts.malformed,invalid.length)
  assert.equal(r.counts.feedback,0)
  assert.equal(r.action,'repair_evidence')
})

test('wrong owners, stale briefs, test campaigns and unsigned periods do not enter retained evidence',async t=>{
  const {pay,add,read,run}=setup(t)
  pay()
  const invalid=["account_id='other'","scope='acct_other/live'","campaign='synthetic'","status='failed'",
    "order_id=NULL","attempts=0",'expires='+now,'delivered='+(now+1)]
  invalid.forEach((mutation,i)=>{
    add('bad'+i,{feedback:advance})
    run('UPDATE agent_briefs SET '+mutation+' WHERE id=?','bad'+i)
  })
  add('old',{age:26,feedback:advance})
  add('expired',{age:31,feedback:advance})
  const before=await read()
  assert.equal(before.action,'verify_delivery')
  assert.equal(before.counts.reports,0)
  run("INSERT INTO link_invoices VALUES(?,'in_prior','cus_secret','sub_secret','price_A','paid',?,?)",scope,stamp,stamp-30*day)
  run("INSERT INTO link_invoices VALUES(?,'in_duplicate','cus_secret','sub_secret','price_A','paid',?,?)",scope,stamp,stamp-30*day)
  const after=await read()
  assert.equal(after.counts.reports,1)
  assert.equal(after.counts.feedback,1)
  assert.equal(after.renewals,null)
})

test('bad bindings and source drift cannot become evidence of value',async t=>{
  const {pay,add,check,read}=setup(t)
  pay()
  add('first',{pinned:true,report:{...doc,revision:'drift'}})
  add('unsupported',{source:'secret-channel'})
  add('sources',{report:{...doc,matches:Array(3).fill(doc.matches[0])}})
  check(8,'changed')
  const r=await read()
  assert.equal(r.action,'repair_evidence')
  assert.equal(r.counts.reports+r.counts.changedReports+r.counts.recheckAccounts,0)
  assert.equal(r.counts.unverifiedReports,3)
})

test('payment holds, merchant mismatches and failed sessions block use attribution',async t=>{
  const {pay,add,read,run,db}=setup(t)
  pay();add('first',{feedback:advance})
  for(const q of [
    "UPDATE billing_orders SET origin='https://example.invalid'",
    "UPDATE billing_orders SET status='pending'",
    "UPDATE billing_orders SET price='price_X'",
    "UPDATE link_sessions SET failed=1",
    "UPDATE link_sessions SET session='cs_test_fake'",
    "UPDATE link_invoices SET status='void'",
    "UPDATE link_subscriptions SET customer='cus_wrong'",
    "UPDATE accounts SET username='test_qa' WHERE id='secret-account'",
    "INSERT INTO link_refs VALUES('acct_demo42/live','ref','sub_secret')",
  ]){
    db.exec('SAVEPOINT isolate')
    run(q)
    if(q.startsWith('INSERT'))run("INSERT INTO link_holds VALUES(?,'ref',?)",scope,now)
    const r=await read()
    assert.equal(r.counts.active+r.counts.feedback+r.counts.reports,0)
    db.exec('ROLLBACK TO isolate')
    db.exec('RELEASE isolate')
  }
})

test('unknown stays unknown on invalid time, database failure, extra columns or inconsistent aggregates',async()=>{
  let access=0
  const offline={prepare(){access++;throw Error('secret-content')}}
  for(const n of [NaN,0,-1,1.2,now*1000])assert.equal((await retention(offline,n)).action,'evidence_unavailable')
  assert.equal(access,0)
  const r=await retention(offline,now)
  assert.equal(r.observedAt,null)
  assert.equal(Object.values(r.counts).every(x=>x===null),true)
  assert.doesNotMatch(JSON.stringify(r),/secret-content/)
  const counts=Object.fromEntries(Object.keys(r.counts).map(key=>[key,0]))
  for(const row of [null,{}, {...counts,issues:1},{...counts,accounts:1},{...counts,feedback:-1},
    {...counts,secret:'private'},{...counts,reports:0.5}]){
    const rejected=await retention({prepare:()=>({bind:()=>({first:async()=>row})})},now)
    assert.deepEqual(rejected,r)
  }
})
