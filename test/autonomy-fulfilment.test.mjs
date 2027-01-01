import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {fulfilment} from '../src/autonomy/fulfilment.ts'

// Synthetic records exercise the production-shaped branches without any
// credentials or provider calls. No external customer is represented.
const now=1_800_000_000, scope='acct_Merchant4/live', origin='https://global-startup.org'
const migrations=readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort()
  .map(f=>readFileSync('migrations/'+f,'utf8'))
const report={engine:'@cf/model',strategy:{position:'private-example',workflow:'steps',experiment:'compare',pivot:'stop'},
  matches:[1,2,3].map(i=>({name:'private-example'+i,source:'https://example.invalid/'+i}))}
function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const migration of migrations)db.exec(migration)
  const run=(sql,...params)=>db.prepare(sql).run(...params)
  function order(id='A',options={}){
    const {merchant=scope,site=origin,account='owner'+id,handle='person'+id,status='active',
      customer='cus_'+id,session='cs_live_'+id}=options
    run('INSERT OR IGNORE INTO accounts(id,username,created) VALUES(?,?,?)',account,handle,now-100000)
    run('INSERT OR IGNORE INTO billing_customers(scope,account_id) VALUES(?,?)',merchant,account)
    run(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,session,subscription,status,paid_until,consent_at,updated)
      VALUES(?,?,?,'team','price_A1',?,'plink_fixture',?,?,?,?,?,?)`,
      id,merchant,account,site,session,'sub_'+id,status,now+3600,now-8400,now-1800)
    run('INSERT INTO link_sessions VALUES(?,?,?,?,?,1,0)',merchant,id,session,customer,'sub_'+id)
    run("INSERT INTO link_subscriptions VALUES(?,?,?,'price_A1',?,?,?,0,?,1)",
      merchant,'sub_'+id,customer,status,'in_'+id,now+3600,now-1800)
    run("INSERT INTO link_invoices VALUES(?,?,?,?,'price_A1','paid',?,?)",
      merchant,'in_'+id,customer,'sub_'+id,now+3600,now-1800)
  }
  function brief(id='a',order='A',options={}){
    const {merchant=scope,owner='owner'+order,doc=JSON.stringify(report),time=now-400,
      opened=now-20,source='direct',snapshot=null}=options
    run(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,source,qualified,plan,usd,
      status,created,expires,attempts,report,delivered,opened,selection_snapshot)
      VALUES(?,?,?,?,'private-question','founder','owner',30,5,?,1,'team',199,'delivered',?,?,1,?,?,?,?)`,
      id,merchant,owner,order,source,now-9000,now+2592000-9000,doc,time,opened,snapshot)
  }
  const scalar=sql=>db.prepare(sql).get().n
  const changes=()=>scalar('SELECT total_changes() AS n')
  async function read(epoch=now){
    let calls=0
    const before=changes()
    db.exec('PRAGMA query_only=ON')
    try{
      const r=await fulfilment({prepare(sql){
        calls++
        return {bind(...args){return {first(){
          assert.deepEqual(args,[epoch])
          const results=db.prepare(sql).all(...args)
          assert.equal(results.length,1)
          assert(Object.values(results[0]).every(Number.isSafeInteger))
          return {...results[0],debug:'private-blocked'}
        }}}}
      }},epoch)
      assert.equal(changes(),before)
      assert.equal(calls,1)
      assert.equal(r.independent,null)
      assert.equal(r.reconciled,null)
      assert.equal(r.netRevenue,null)
      assert.doesNotMatch(JSON.stringify(r),/private-|https?:|acct_|cs_live_|cus_|in_[A-Z]|sub_|price_|@cf|person[A-Z]|owner[A-Z]|debug/)
      return r
    }finally{db.exec('PRAGMA query_only=OFF')}
  }
  // Replay the established read-only audits against the identical synthetic
  // epoch. Only their SQLite wall clock is replaced.
  function reference(name){
    const sql=readFileSync('scripts/'+name+'-audit.sql','utf8').replaceAll('unixepoch()',String(now))
    db.exec('PRAGMA query_only=ON')
    try{return db.prepare(sql).get()}finally{db.exec('PRAGMA query_only=OFF')}
  }
  return {read,run,order,brief,reference}
}
const stages=r=>[r.orders,r.paid,r.delivered,r.retrieved,r.renewed,r.stalled,r.flags]

test('R7: read-only snapshot distinguishes awaiting evidence and unknown revenue',async t=>{
  const {read,order,brief,run}=fixture(t)
  const blank=await read()
  assert.deepEqual(stages(blank),[0,0,0,0,0,0,0])
  assert(blank.reasons.includes('no_verified_payment'))
  order()
  const subscription=await read()
  assert.deepEqual(stages(subscription),[1,1,0,0,0,0,0])
  assert(subscription.reasons.includes('delivery_unproven'))
  brief('a','A',{opened:null})
  const delivered=await read()
  assert.deepEqual(stages(delivered),[1,1,1,0,0,0,0])
  assert(delivered.reasons.includes('retrieval_unproven'))
  brief('b')
  run('UPDATE agent_briefs SET attempts=3')
  assert.deepEqual(stages(await read()),[1,1,1,1,0,0,0])
  assert.deepEqual(await read(),await read())
})

test('R7: foreign host, merchant sandbox, marked handles and test sessions cannot be paid',async t=>{
  const {read,order,brief}=fixture(t)
  const omitted=[{merchant:'acct_Merchant4/test'},{merchant:'acct_fixture/live'},{merchant:'acct_bad_1/live'},
    {site:'https://other.invalid'},{site:'http://localhost:8797'}]
  const excluded=[{session:'cs_test_123'},...['internal','QA_9','Demo.test','test-person','smoke-9',
    'fixture','probe-case','synthetic-run','tmp-22'].map(handle=>({handle}))]
  for(const [i,opts] of [...omitted,...excluded].entries()){
    order('O'+i,opts)
    brief('b'+i,'O'+i,opts)
  }
  const result=await read()
  assert.deepEqual(stages(result),[0,0,0,0,0,0,0])
  assert.equal(result.excluded,excluded.length)
})

test('R7: a nominal active order is insufficient without every signed snapshot and scope binding',async t=>{
  const {read,order,brief,run}=fixture(t)
  order();brief()
  const cases=[
    "DELETE FROM link_invoices","DELETE FROM link_sessions","DELETE FROM link_subscriptions",
    "UPDATE link_sessions SET paid=0","UPDATE link_sessions SET failed=1",
    "UPDATE link_sessions SET session='cs_live_other'","UPDATE billing_orders SET price='price_B1'",
    "UPDATE billing_customers SET customer='cus_other'","UPDATE link_invoices SET price='price_other'",
    "UPDATE link_invoices SET status='unpaid'","UPDATE link_subscriptions SET status='canceled'",
    "UPDATE link_invoices SET customer='cus_other'","UPDATE link_subscriptions SET invoice='in_other'",
    "UPDATE link_sessions SET scope='acct_Another/live'","UPDATE link_invoices SET scope='acct_Another/live'",
    "UPDATE billing_orders SET paid_until=paid_until+1","UPDATE link_invoices SET stamp=1",
    "UPDATE link_invoices SET until_ts='invalid'","UPDATE link_subscriptions SET stamp="+(now+1)
  ]
  run('SAVEPOINT initial')
  for(const sql of cases){
    run(sql)
    const result=await read()
    assert.deepEqual([result.paid,result.delivered,result.retrieved,result.unverified,result.flaggedOrders],[0,0,0,1,1],sql)
    run('ROLLBACK TO initial')
  }
  assert.equal((await read(now+3600)).paid,0)
})

test('R7: scope, account and order all bind the brief; re-subscribing cannot claim an old report',async t=>{
  const {read,order,brief}=fixture(t)
  order('A',{status:'canceled'})
  order('B',{account:'ownerA'})
  order('C')
  brief()
  brief('wrongOwner','B',{owner:'ownerC'})
  brief('wrongScope','B',{merchant:'acct_Another/live',owner:'ownerA'})
  brief('unassigned',null,{owner:'ownerA'})
  assert.deepEqual(stages(await read()),[3,2,0,0,0,0,0])
  brief('correct','B',{owner:'ownerA'})
  assert.deepEqual(stages(await read()),[3,2,1,1,0,0,0])
})

test('R7: inconsistent customer mapping and direct or indirect risk holds block claims',async t=>{
  const {read,order,brief,run}=fixture(t)
  order();brief()
  run("INSERT INTO link_refs VALUES(?,'invref','sub_A')",scope)
  run("INSERT INTO link_payments(scope,invoice,intent) VALUES(?,'invref','intentref')",scope)
  for(const ref of ['invref','intentref']){
    run('INSERT INTO link_holds(scope,reference) VALUES(?,?)',scope,ref)
    assert.deepEqual(stages(await read()),[1,0,0,0,0,0,1])
    run('DELETE FROM link_holds')
  }
  run("INSERT INTO link_holds(scope,reference) VALUES('acct_Another/live','intentref')")
  assert.equal((await read()).paid,1)
  order('B',{customer:'cus_A'})
  assert.deepEqual(stages(await read()),[2,0,0,0,0,0,2])
})

test('R7: subsequent paid periods require a crossed boundary and delivery within an evidenced period',async t=>{
  const {read,order,brief,run,reference}=fixture(t)
  order();brief('a','A',{time:now-3200})
  run("INSERT INTO link_invoices SELECT scope,'in_duplicate',customer,sub,price,status,until_ts,stamp FROM link_invoices")
  assert.deepEqual(stages(await read()),[1,1,0,0,0,0,1])
  run(`INSERT INTO link_invoices VALUES(?,'in_prior','cus_A','sub_A','price_A1','paid',?,?)`,
    scope,now-1800,now-6000)
  const r=await read()
  assert.deepEqual(stages(r),[1,1,1,1,1,0,0])
  const f=reference('funnel')
  assert.deepEqual([r.paid,r.delivered,r.retrieved,r.renewed],
    [f.active,f.fulfilled_orders,f.retrieved_accounts,reference('retention').crossed])
  run("UPDATE link_invoices SET until_ts=? WHERE invoice='in_prior'",now-1799)
  assert.equal((await read()).renewed,0)
  run("UPDATE link_invoices SET customer='cus_B' WHERE invoice='in_prior'")
  assert.equal((await read()).delivered,0)
})

test('R7: malformed, non-model, duplicate evidence and invalid report times cannot qualify',async t=>{
  const {read,order,brief,run}=fixture(t)
  order();brief()
  for(const doc of ['{',null,{}, {...report,engine:'rules'}, {...report,strategy:{...report.strategy,pivot:''}},
      {...report,matches:['malformed',true,null]}, {...report,matches:[...Array(3).fill(report.matches[0])]}]){
    run('UPDATE agent_briefs SET report=?',typeof doc==='string'?doc:JSON.stringify(doc))
    const r=await read()
    assert.deepEqual([r.delivered,r.retrieved,r.invalidReports,r.flags],[0,0,1,1])
  }
  run('UPDATE agent_briefs SET report=?',JSON.stringify(report))
  for(const changes of ['attempts=0','attempts=4','attempts=1.5','delivered=created-1','delivered='+(now+1),
      'expires='+now,"source='fixture'","campaign='internal'"]){
    run('SAVEPOINT valid')
    run('UPDATE agent_briefs SET '+changes)
    assert.equal((await read()).delivered,0)
    run('ROLLBACK TO valid')
  }
  for(const value of [now+1,now-401]){
    run('UPDATE agent_briefs SET opened=?',value)
    assert.deepEqual(stages(await read()).slice(1,4),[1,1,0])
  }
})

test('R7: pinned shortlist verifies all three original rows and revision',async t=>{
  const {read,order,brief,run}=fixture(t)
  order()
  const ids=['a','b','c'],revision='private-rev'
  const snapshot={selection:{ids,revision},data:{matches:report.matches.map((m,i)=>({company:{...m,slug:ids[i]}}))}}
  brief('a','A',{doc:JSON.stringify({...report,revision}),source:'shortlist',snapshot:JSON.stringify(snapshot)})
  assert.equal((await read()).delivered,1)
  // D1 rejects syntactically invalid snapshot JSON on write. A valid JSON
  // value with missing or contradictory provenance must also fail on read.
  assert.throws(()=>run("UPDATE agent_briefs SET selection_snapshot='{'"),/CHECK constraint/)
  for(const bad of [null,'{}',JSON.stringify({...snapshot,selection:{ids,revision:'old'}}),
      JSON.stringify({...snapshot,selection:{ids:['c','a','b'],revision}})]){
    run('UPDATE agent_briefs SET selection_snapshot=?',bad)
    assert.equal((await read()).delivered,0)
  }
})

test('R7: processing, deferred jobs, stale jobs, failed delivery, unmatched and held counts stay separate',async t=>{
  const {read,order,brief,run}=fixture(t)
  order('A',{status:'processing'});order('B',{status:'review'});order('C')
  brief('c','C')
  run("UPDATE agent_briefs SET status='queued',report=null,delivered=null,opened=null,next_attempt=?",now+500)
  assert.deepEqual(stages(await read()),[3,1,0,0,0,1,2])
  run("UPDATE billing_orders SET updated=? WHERE status='processing'",now-900)
  assert.equal((await read()).stalled,0)
  run("UPDATE agent_briefs SET next_attempt=?",now-1801)
  assert.equal((await read()).stalled,1)
  run("UPDATE agent_briefs SET status='running',lease_until=?",now-1800)
  assert.equal((await read()).stalled,0)
  run("UPDATE agent_briefs SET status='failed'")
  run("INSERT INTO link_invoices VALUES(?,'in_unknown','cus_E','sub_E','price_A1','paid',?,?)",scope,now+100,now-100)
  run("INSERT INTO link_exceptions VALUES(?,'private-event','private-reason',?)",scope,now-1)
  run("INSERT INTO link_exceptions VALUES('acct_Merchant4/test','private-event','private-reason',?)",now-1)
  const r=await read()
  assert.deepEqual([r.stalled,r.flaggedOrders,r.unmatched,r.exceptions,r.flags],[1,2,1,1,4])
})

test('R7: unmatched live evidence before the first order raises an alert, never a sale',async t=>{
  const {read,run}=fixture(t)
  for(const merchant of [scope,'acct_Merchant4/test','acct_fixture/live','not_a_merchant/live']){
    run("INSERT INTO link_invoices VALUES(?,'in_private','cus_Q','sub_Q','price_A1','paid',?,?)",merchant,now+100,now-100)
    run("INSERT INTO link_exceptions VALUES(?,'private-event','private-reason',?)",merchant,now-1)
  }
  const r=await read()
  assert.deepEqual(stages(r),[0,0,0,0,0,0,2])
  assert.deepEqual([r.unmatched,r.exceptions,r.flaggedOrders],[1,1,0])
  assert(r.reasons.includes('unmatched_notice'))
})

test('R7: invalid snapshot and SQL failures have a fixed error, never zero or raw provider details',async()=>{
  const error=/^Error: Fulfilment evidence unavailable$/
  for(const value of [null,{},new Error('private-detail')]){
    const db={prepare(){return {bind(){return {first(){if(value instanceof Error)throw value;return value}}}}}}
    await assert.rejects(fulfilment(db,now),error)
  }
  for(const value of [NaN,0,now+0.5,now*1000])await assert.rejects(fulfilment(null,value),/Invalid UTC seconds/)
})

test('R7+: unpaid pending Payment Link order surfaces pending count and pending_checkout hint without inflating paid',async t=>{
  const {read,run}=fixture(t)
  run('INSERT INTO accounts(id,username,created) VALUES(?,?,?)','ownerP','buyerhandle',now-120)
  run('INSERT INTO billing_customers(scope,account_id) VALUES(?,?)',scope,'ownerP')
  run(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,status,consent_at,updated)
    VALUES('ordP',?,'ownerP','team','price_A1',?,'plink_live','pending',?,?)`,scope,origin,now-60,now-60)
  const r=await read()
  assert.equal(r.orders,1)
  assert.equal(r.pending,1)
  assert.equal(r.paid,0)
  assert(r.reasons.includes('pending_checkout'))
  assert(r.reasons.includes('no_verified_payment'))
})
