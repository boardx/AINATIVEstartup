import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {readRetention} from '../scripts/read-retention.mjs'
import {productGroups} from '../src/reviewed-products.ts'

const sql=readFileSync('scripts/retention-audit.sql','utf8').trim()
const scope='acct_ab123/live',day=86400
const pinned={selection:{ids:['private-a','private-b','private-c'],revision:'private-version'},
  data:{matches:[0,1,2].map(i=>({company:{slug:'private-'+'abc'[i],name:'private-'+i,
    source:'https://example.org/'+i,website:'https://'+i+'.example.org',summary:'private-summary'},reason:'private'}))}}
const doc={engine:'@cf/test',strategy:{position:'a',workflow:'b',experiment:'c',pivot:'d'},
  revision:pinned.selection.revision,matches:pinned.data.matches.map(({company:{source,name,summary},reason})=>({name,source,summary,reason}))}
function setup(t,at='2027-01-18T12:00:00Z'){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec('PRAGMA foreign_keys=ON')
  for(const file of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+file,'utf8'))
  const now=Date.parse(at)/1000
  db.function('unixepoch',()=>now)
  const run=(s,...args)=>db.prepare(s).run(...args)
  function pay(){
    run("INSERT INTO accounts(id,username) VALUES('private-owner','private-name'),('other','other')")
    run("INSERT INTO billing_customers(scope,account_id) VALUES(?,'private-owner')",scope)
    run(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,session,subscription,status,paid_until,consent_at)
      VALUES('order',?,'private-owner','team','price_A','https://global-startup.org','plink_a','cs_live_a','sub_a',
      'active',?,?)`,scope,now+day*3,now-day*70)
    run("INSERT INTO link_sessions VALUES(?,'order','cs_live_a','cus_a','sub_a',1,0)",scope)
    run("INSERT INTO link_subscriptions VALUES(?,'sub_a','cus_a','price_A','active','in_a',?,0,?,1)",scope,now+3*day,now-27*day)
    invoice('in_a',-27,3)
  }
  function invoice(id,stamp,end){
    run("INSERT INTO link_invoices VALUES(?,?,'cus_a','sub_a','price_A','paid',?,?)",scope,id,now+end*day,now+stamp*day)
  }
  function add(id,age,source='shortlist'){
    const delivered=now-age*day-600
    const panel={key:source,revision:pinned.selection.revision}
    const snap=source==='direct'?null:source==='shortlist'?pinned:{...pinned,data:{...pinned.data,panel}}
    run(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,source,qualified,plan,usd,
      status,created,expires,attempts,report,delivered,selection_snapshot)
      VALUES(?,?,'private-owner','order','private-question','product','owner',30,5,?,1,'team',199,
      'delivered',?,?,1,?,?,?)`,id,scope,source,delivered-600,delivered-600+30*day,JSON.stringify(doc),delivered,snap&&JSON.stringify(snap))
  }
  function click(id,age,state='same'){
    run(`INSERT INTO brief_rechecks SELECT id,date(delivered+?,'unixepoch'),delivered+?,? FROM agent_briefs WHERE id=?
      ON CONFLICT(brief_id,day) DO UPDATE SET checked=excluded.checked,state=excluded.state`,age*day+30,age*day+30,state,id)
  }
  function audit(){
    db.exec('PRAGMA query_only=ON')
    try{
      const rows=db.prepare(sql).all()
      const raw=[{success:true,results:rows,meta:{extra:'private'}}]
      const text=readRetention(raw)
      assert.doesNotMatch(JSON.stringify(rows)+text,/private|https?:|@cf|acct_|price_|sub_|cus_|cs_live_|example\.org/)
      return {r:rows[0],text}
    }finally{db.exec('PRAGMA query_only=OFF')}
  }
  return {db,run,add,click,invoice,pay,audit,now}
}
test('single read-only aggregate fits D1 limits and returns no fabricated rates',t=>{
  const {db,audit}=setup(t)
  assert.equal(sql.split(';').filter(s=>s.trim()).length,1)
  assert.doesNotMatch(sql,/^--|\b(UNION|INTERSECT|EXCEPT|VALUES)\b/i)
  assert.ok(db.prepare('EXPLAIN '+sql).all().filter(op=>op.opcode==='AggStep').length<=100)
  const {r,text}=audit()
  assert.equal(r.active+r.reports+r.later_days,0)
  assert.match(text,/D7 暂无完整观察样本/)
  assert.match(text,/真实续费均未确认/)
})
test('delivery and inbox load are separate from deliberate daily checks and later-day requests',t=>{
  const {run,add,pay,click,audit}=setup(t)
  pay()
  add('a',16)
  add('b',16)
  run('UPDATE agent_briefs SET opened=delivered+86400')
  assert.equal(audit().r.loaded,2)
  assert.equal(audit().r.repeat_accounts+audit().r.later_days,0)
  click('a',0)
  click('a',0,'changed')
  click('a',1,'replaced')
  click('a',2,'unavailable')
  click('b',1)
  add('c',3,'direct')
  click('c',1)
  const {r}=audit()
  assert.deepEqual([r.accounts,r.repeat_accounts,r.reports,r.pinned,r.same_day,r.later_days,r.later_reports,r.later_accounts],[1,1,3,2,1,3,2,1])
  assert.deepEqual([r.unchanged,r.changed,r.unavailable,r.replaced],[1,1,1,1])
  run("DELETE FROM agent_briefs WHERE id='a'")
  assert.equal(audit().r.later_days,1)
  run('DELETE FROM brief_rechecks')
  assert.equal(audit().r.later_days,0)
})
test('only fully completed UTC days and eligible post-launch deliveries contribute D7 and D14',t=>{
  const {pay,add,click,audit}=setup(t)
  pay()
  // Jan 18 UTC. Dec 27 is the assumed first complete observation day.
  for(const age of [7,8,14,15,22,23])add(String(age),age)
  add('plain',15,'direct')
  for(const age of [7,8,14,22,23])click(String(age),7)
  for(const age of [14,15,23])click(String(age),14)
  click('22',13)
  const {r}=audit()
  assert.deepEqual([r.d7,r.d7_eligible,r.d14,r.d14_eligible,r.later_days],[3,4,1,2,9])
})
test('manual and automatic snapshots must match what was delivered',t=>{
  const {pay,add,run,audit}=setup(t)
  pay()
  for(const {key} of productGroups)add(key,18,key)
  add('manual',18)
  for(const [i,change] of ["report='bad'","report=json_set(report,'$.revision','x')",
    "report=json_set(report,'$.matches[0].reason','x')","selection_snapshot=NULL",
    "selection_snapshot=json_set(selection_snapshot,'$.selection.ids[1]','private-a')",
    "source='unknown'","campaign='test'","source='direct'","source='invoice'"].entries()){
    add('bad'+i,18)
    run('UPDATE agent_briefs SET '+change+' WHERE id=?','bad'+i)
  }
  assert.equal(audit().r.d14_eligible,productGroups.length+1)
})
test('a partial billing day is not a full D7 observation even if D14 has complete coverage',t=>{
  const {pay,invoice,add,click,run,audit}=setup(t)
  pay()
  run('UPDATE link_invoices SET stamp=unixepoch()-9*86400')
  invoice('prior',-38,-10)
  add('a',16)
  click('a',14)
  const {r}=audit()
  assert.deepEqual([r.d7_eligible,r.d14_eligible,r.d14],[0,1,1])
})
test('same end, overlapping ends and a later paid period are distinguishable even without retained briefs',t=>{
  const {pay,invoice,audit,run}=setup(t)
  pay()
  invoice('same',-29,3)
  invoice('overlap',-29,1)
  let r=audit().r
  assert.deepEqual([r.active,r.same_period,r.different_ends,r.crossed],[1,1,1,0])
  invoice('prior',-57,-27)
  run('UPDATE billing_orders SET cancel_at_end=1')
  r=audit().r
  assert.deepEqual([r.crossed,r.ending,r.reports],[1,1,0])
  run("UPDATE link_invoices SET stamp=until_ts WHERE invoice='prior'")
  assert.equal(audit().r.crossed,0)
})
test('unrelated, pre-consent, future, unpaid and superseded records cannot establish a later period',t=>{
  const {pay,invoice,run,audit}=setup(t)
  pay()
  invoice('prior',-57,-27)
  for(const change of ["price='price_B'","customer='cus_b'","sub='sub_b'","scope='acct_wrong/live'",
    "status='unpaid'","stamp=1","stamp=unixepoch()+1","until_ts=unixepoch()+500000"]){
    run('SAVEPOINT defect')
    run("UPDATE link_invoices SET "+change+" WHERE invoice='prior'")
    assert.equal(audit().r.different_ends,0,change)
    run('ROLLBACK TO defect; RELEASE defect')
  }
})
test('old brief and invalid checks cannot attach to a new purchase, a gap, or another account',t=>{
  const {pay,invoice,add,run,click,audit}=setup(t)
  pay()
  add('old',29)
  assert.equal(audit().r.reports,0)
  invoice('prior',-57,-28.5)
  click('old',1)
  click('old',3)
  click('old',30)
  click('old',-1)
  assert.equal(audit().r.later_days,1)
  for(const change of ["order_id=NULL","account_id='other'","scope='acct_wrong/live'","expires=unixepoch()",
    "status='expired'","attempts=0","delivered=created-1","delivered=unixepoch()+1"]){
    run('SAVEPOINT defect')
    run('UPDATE agent_briefs SET '+change)
    assert.equal(audit().r.reports,0,change)
    run('ROLLBACK TO defect; RELEASE defect')
  }
})
test('known test tags, inactive orders and holds cannot grant eligibility',t=>{
  const {pay,run,add,click,audit}=setup(t)
  pay()
  add('a',16)
  click('a',7)
  for(const change of ["accounts SET username='qa-one' WHERE id='private-owner'",
    "billing_orders SET status='canceled'","billing_orders SET origin='http://localhost'",
    "billing_orders SET paid_until=unixepoch()-1","billing_customers SET customer='other'",
    "link_subscriptions SET status='paused'","link_subscriptions SET invoice='missing'",
    "link_sessions SET failed=1","link_sessions SET paid=0","link_invoices SET status='unpaid'",
    "billing_orders SET session='cs_test_a'; UPDATE link_sessions SET session='cs_test_a'"]){
    run('SAVEPOINT defect')
    for(const s of change.split('; UPDATE '))run('UPDATE '+s)
    const {r}=audit()
    assert.equal(r.active+r.reports+r.d7,0,change)
    run('ROLLBACK TO defect; RELEASE defect')
  }
  run("INSERT INTO link_refs VALUES(?,'digest','sub_a')",scope)
  run("INSERT INTO link_holds(scope,reference) VALUES(?,'digest')",scope)
  assert.equal(audit().r.active,0)
  run("UPDATE link_holds SET reference='intent'")
  run("INSERT INTO link_payments(scope,invoice,intent) VALUES(?,'digest','intent')",scope)
  assert.equal(audit().r.active,0)
})
test('reader rejects extra fields, unsafe dates and inconsistent totals without reflecting input',t=>{
  const {r}=setup(t).audit()
  for(const changes of [{name:'private'},{checked_utc:'private'},{first_day:'2027-02-30'},{crossed:1},
    {reports:-1},{accounts:'1'},{later_days:1},{d7:1},{d14_eligible:1},{repeat_accounts:1}]){
    assert.throws(()=>readRetention([{success:true,results:[{...r,...changes}]}]),/^Error: 无效的复用汇总$/)
  }
  for(const data of [[],[{success:false,results:[r]}],[{success:true,results:[r,r]}]])assert.throws(()=>readRetention(data),/无效/)
})
