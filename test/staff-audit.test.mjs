import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {reviewTeam} from '../src/staff.ts'
import {readStaff} from '../scripts/read-staff.mjs'

const queries=readFileSync('scripts/staff-audit.sql','utf8').trim().split(';').filter(q=>q.trim())
const scope='acct_sample/live'
const origin='https://global-startup.org'
const report=JSON.stringify({strategy:{position:'private-content',workflow:'example',experiment:'sample',pivot:'alternative'},engine:'@cf/example',
  matches:[1,2,3].map(i=>({source:'https://example.org/'+i}))})
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const file of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+file,'utf8'))
  const run=(sql,...values)=>db.prepare(sql).run(...values)
  const DB={prepare(sql,...values){const st=db.prepare(sql)
    return {bind:(...args)=>DB.prepare(sql,...args),first:async()=>st.get(...values),run:async()=>({meta:st.run(...values)})}}}
  function audit(){
    db.exec('PRAGMA query_only=ON')
    try{
      const data=queries.map(q=>({results:db.prepare(q).all(),success:true}))
      const text=readStaff(data)
      assert.doesNotMatch(JSON.stringify(data)+text,/private-content|https?:|account-|cs_live_|price_|acct_|intent123|_secret|@example/)
      return {data,text,bill:data[2].results[0],metrics:data[1].results[0]}
    }finally{db.exec('PRAGMA query_only=OFF')}
  }
  function chain(id='1',merchant=scope,state='active',account='account-'+id,customer='customer-'+id){
    run('INSERT OR IGNORE INTO accounts(id,username) VALUES(?,?)',account,account)
    run('INSERT OR IGNORE INTO billing_customers(scope,account_id) VALUES(?,?)',merchant,account)
    run(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,session,subscription,status,paid_until,consent_at)
      VALUES(?,?,?,'team','price_A',?,'link',?,?,?,unixepoch()+5000,unixepoch()-3600)`,
      id,merchant,account,origin,'cs_live_'+id,'sub'+id,state)
    run('INSERT INTO link_sessions VALUES(?,?,?,?,?,1,0)',merchant,id,'cs_live_'+id,customer,'sub'+id)
    run(`INSERT INTO link_subscriptions VALUES(?,?,?,'price_A',?,?,unixepoch()+5000,0,unixepoch()-500,1)`,
      merchant,'sub'+id,customer,state,'inv'+id)
    run(`INSERT INTO link_invoices VALUES(?,?,?,?,'price_A','paid',unixepoch()+5000,unixepoch()-500)`,
      merchant,'inv'+id,customer,'sub'+id)
    run(`INSERT INTO agent_briefs(id,scope,order_id,account_id,question,role,buyer,days,volume,source,qualified,plan,usd,
      created,attempts,status,report,delivered,opened) VALUES(?,?,?,?,'private-content','product','owner',30,1,
      'direct',1,'team',199,unixepoch()-600,1,'delivered',?,unixepoch()-100,unixepoch())`,id,merchant,id,account,report)
  }
  return {run,DB,audit,chain}
}
test('pinned delivery requires an intact payment chain, revision, identity, order and evidence URLs',t=>{
  const {run,audit,chain}=setup(t)
  chain()
  const matches=[1,2,3].map(i=>({name:'private-content'+i,source:'https://example.org/'+i}))
  const snapshot={selection:{revision:'v1'},data:{matches:matches.map(company=>({company}))}}
  const saved={...JSON.parse(report),revision:'v1',matches}
  run("UPDATE agent_briefs SET source='shortlist',report=?,selection_snapshot=?",JSON.stringify(saved),JSON.stringify(snapshot))
  assert.equal(audit().bill.pinned_deliveries,1)
  assert.equal(audit().metrics.retained,1)
  for(const altered of [{...saved,revision:'v2'},{...saved,matches:matches.slice().reverse()},
    {...saved,matches:[{name:'changed',source:matches[0].source},...matches.slice(1)]}]){
    run('UPDATE agent_briefs SET report=?',JSON.stringify(altered))
    assert.equal(audit().bill.pinned_deliveries,0)
  }
  run('UPDATE agent_briefs SET report=?',JSON.stringify(saved))
  run("UPDATE link_invoices SET status='unpaid'")
  assert.equal(audit().bill.pinned_deliveries,0)
})
test('read-only summary handles empty and ten-role snapshots, excludes old previews and QA',async t=>{
  const {run,DB,audit}=setup(t)
  assert.match(audit().text,/暂无岗位快照/)
  run(`INSERT INTO acquisition_daily(day,source,previews,measured,insufficient,intent) VALUES
    (CURRENT_DATE,'direct',99,0,0,0),(CURRENT_DATE,'qa',17,17,0,0),
    (date('now','-6 days'),'organic-en-guide-coding',3,3,1,1),(date('now','-7 days'),'direct',9,9,9,9)`)
  await reviewTeam(DB)
  run("UPDATE staff_reviews SET action='private-content', evidence=json_set(evidence,'$.private',42,'$.leak','private-content')")
  run("INSERT INTO staff_reviews SELECT date('now','-1 day'),role,priority,action,evidence,policy,created FROM staff_reviews")
  const {text,metrics,data,bill}=audit()
  assert.match(text,/10\/10/)
  assert.equal(data[0].results.length,10)
  assert.doesNotMatch(JSON.stringify(data),/private/)
  assert.deepEqual([metrics.previews,metrics.insufficient,metrics.intent,metrics.guide_previews],[3,1,1,3])
  assert.equal(bill.signed_paid,0)
  data[0].results[0].role='arbitrary_secret'
  assert.throws(()=>readStaff(data),/无效/)
})
test('distinct paid invoices, same-period payments and cross-order duplicates are separated',t=>{
  const {chain,audit,run}=setup(t)
  chain('old',scope,'canceled','account-1')
  chain()
  chain('2',scope,'active','account-2','customer-1')
  chain('3','acct_sample/test')
  chain('4','acct_fixture/live')
  chain('5',scope,'review')
  run(`INSERT INTO link_invoices SELECT scope,'earlier',customer,sub,price,status,unixepoch()-501,unixepoch()-3200
    FROM link_invoices WHERE invoice='inv1'`)
  run(`INSERT INTO link_invoices SELECT scope,'sameperiod',customer,sub,price,status,until_ts,stamp
    FROM link_invoices WHERE invoice='inv2'`)
  run(`INSERT OR IGNORE INTO link_invoices SELECT * FROM link_invoices`)
  const {bill}=audit()
  assert.deepEqual({...bill},{order_records:4,signed_paid:6,active_chains:2,linked_invoices:4,
    renewal_subscriptions:1,possible_repeat_orders:2,flagged_orders:1,retained_deliveries:2,pinned_deliveries:0,delivered_accounts:2,retrieved_accounts:2})
})
test('risk holds, mismatched identities, expired and invalid payments cannot qualify',t=>{
  const {chain,run,audit}=setup(t)
  for(let i=1;i<=9;i++)chain(String(i))
  run("UPDATE link_sessions SET failed=1 WHERE order_id='1'")
  run("UPDATE link_invoices SET price='wrong' WHERE invoice='inv2'")
  run("UPDATE link_sessions SET customer='wrong' WHERE order_id='3'")
  run("UPDATE billing_orders SET paid_until=unixepoch()-1 WHERE id='4'")
  run("UPDATE billing_orders SET origin='http://localhost' WHERE id='5'")
  run("UPDATE link_invoices SET status='unpaid' WHERE invoice='inv6'")
  run("UPDATE link_subscriptions SET invoice='wrong' WHERE sub='sub7'")
  run("INSERT INTO link_refs VALUES(?,'digest8','sub8'),(?,'digest9','sub9')",scope,scope)
  run("INSERT INTO link_holds(scope,reference) VALUES(?,'digest8'),(?,'intent123')",scope,scope)
  run("INSERT INTO link_payments(scope,invoice,intent) VALUES(?,'digest9','intent123')",scope)
  const {bill}=audit()
  assert.equal(bill.active_chains,0)
  assert.equal(bill.delivered_accounts,0)
})
test('malformed, expired, cross-account, pre-payment and incomplete reports are excluded',t=>{
  const {chain,run,audit}=setup(t)
  for(let i=1;i<=7;i++)chain(String(i))
  run("UPDATE agent_briefs SET expires=unixepoch()-1 WHERE id='1'")
  run("UPDATE agent_briefs SET report='malformed' WHERE id='2'")
  run("UPDATE agent_briefs SET report=json_set(report,'$.matches[0].source','https://example.org/2') WHERE id='3'")
  run("UPDATE agent_briefs SET delivered=(SELECT stamp-1 FROM link_invoices WHERE invoice='inv4') WHERE id='4'")
  run("UPDATE agent_briefs SET account_id='account-6' WHERE id='5'")
  run("UPDATE agent_briefs SET report=json_set(report,'$.engine','rules') WHERE id='6'")
  run("UPDATE agent_briefs SET report=json_remove(report,'$.strategy.pivot') WHERE id='7'")
  const {bill}=audit()
  assert.equal(bill.active_chains,7)
  assert.equal(bill.retained_deliveries,0)
})

test('snapshots from before the pilot release do not claim zero observed decisions or visits',async t=>{
  const {run,DB,audit}=setup(t)
  await reviewTeam(DB)
  assert.match(audit().text,/复核页访问 0/)
  run("UPDATE staff_reviews SET evidence=json_remove(evidence,'$.flags','$.pilotVisits','$.decisionsLogged')")
  assert.doesNotMatch(audit().text,/待核实标记 0|复核页访问 0|自报决定 0/)
})
