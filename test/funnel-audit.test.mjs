import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {readFunnel} from '../scripts/read-funnel.mjs'
import {productGroups} from '../src/reviewed-products.ts'

const query=readFileSync('scripts/funnel-audit.sql','utf8').trim()
const scope='acct_F42Ab3/live'
const origin='https://global-startup.org'
const matches=[1,2,3].map(n=>({name:'private-name'+n,source:'https://example.org/doc/'+n}))
const report={engine:'@cf/model',strategy:{position:'private-strategy',workflow:'step',experiment:'test',pivot:'adjust'},matches}
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const f of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+f,'utf8'))
  const run=(sql,...args)=>db.prepare(sql).run(...args)
  function audit(){
    const changes=()=>db.prepare('SELECT total_changes() AS n').get().n
    const before=changes()
    db.exec('PRAGMA query_only=ON')
    try{
      const results=db.prepare(query).all()
      assert.equal(changes(),before)
      assert.equal(results.length,1)
      const raw=[{results,success:true,meta:{private:'private-secret'}}]
      const text=readFunnel(raw)
      assert.doesNotMatch(JSON.stringify(results)+text,/private-|https?:|acct_|cs_live_|cus_|in_secret|sub_secret|price_|@example|@cf|user-|owner-/)
      return {r:results[0],text,raw}
    }finally{db.exec('PRAGMA query_only=OFF')}
  }
  function chain(id,{merchant=scope,account='owner-'+id,username='user-'+id,customer='cus_'+id,status='active',site=origin}={}){
    run('INSERT OR IGNORE INTO accounts(id,username) VALUES(?,?)',account,username)
    run('INSERT OR IGNORE INTO billing_customers(scope,account_id) VALUES(?,?)',merchant,account)
    run(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,session,subscription,status,paid_until,consent_at)
      VALUES(?,?,?,'team','price_A1',?,'plink_private',?,?,?,unixepoch()+3600,unixepoch()-4200)`,
      id,merchant,account,site,'cs_live_'+id,'sub_secret'+id,status)
    run('INSERT INTO link_sessions VALUES(?,?,?,?,?,1,0)',merchant,id,'cs_live_'+id,customer,'sub_secret'+id)
    run(`INSERT INTO link_subscriptions VALUES(?,?,?,'price_A1',?,?,unixepoch()+3600,0,unixepoch()-1800,1)`,
      merchant,'sub_secret'+id,customer,status,'in_secret'+id)
    run(`INSERT INTO link_invoices VALUES(?,?,?,?,'price_A1','paid',unixepoch()+3600,unixepoch()-1800)`,
      merchant,'in_secret'+id,customer,'sub_secret'+id)
    run(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,source,qualified,plan,usd,
      status,created,attempts,report,delivered,opened) VALUES(?,?,?,?,'private-question','product','owner',30,5,'direct',1,
      'team',199,'delivered',unixepoch()-4500,1,?,unixepoch()-300,unixepoch())`,id,merchant,account,id,JSON.stringify(report))
  }
  return {run,chain,audit}
}
test('one read-only aggregate, no customers inferred from missing or anonymous data',t=>{
  assert.equal(query.split(';').filter(v=>v.trim()).length,1)
  assert.doesNotMatch(query,/^--|\bVALUES\s*\(/i,'Keep the Wrangler argument and D1 compound query bounded')
  const {run,audit}=setup(t)
  const empty=audit()
  assert.equal(empty.r.active,0)
  assert.match(empty.text,/尚未观察到可核实的首单路径/)
  assert.match(empty.text,/逐单人工介入情况均未知/)
  run(`INSERT INTO acquisition_daily(day,source,previews,measured,insufficient,intent) VALUES
    (CURRENT_DATE,'direct',7,0,0,0),(CURRENT_DATE,'qa',88,88,2,2),(CURRENT_DATE,'test',6,6,1,1),
    (CURRENT_DATE,'private-source',9,9,1,1),(date('now','-30 days'),'direct',12,12,1,1),
    (date('now','+1 day'),'direct',3,3,1,1),(date('now','-29 days'),'en-shortlist',3,3,1,1),
    (CURRENT_DATE,'organic-en-invoice',2,2,1,0)`)
  const {r,text}=audit()
  assert.deepEqual([r.previews,r.intent,r.insufficient,r.legacy],[5,1,2,7])
  assert.equal(r.saved_accounts,0)
  assert.match(text,/登录和同意保存/)
  assert.doesNotMatch(text,/%|预测|概率/)
})

test('excluded modes, known internal handles and test sessions never qualify for a real payment',t=>{
  const {run,chain,audit}=setup(t)
  for(const [i,merchant] of ['acct_F42Ab3/test','acct_fixture/live','acct_test/live','acct_QA/live','acct_bad_1/live','acct_demo/live'].entries())
    chain('m'+i,{merchant})
  for(const username of ['checkout-123456789012','smoke-123','QA_test','fixture','temp-user','internal-aaa'])chain(username,{username})
  chain('local',{site:'http://localhost:8797'})
  chain('wrong')
  run("UPDATE link_sessions SET session='cs_test_secret' WHERE order_id='wrong'")
  run("UPDATE billing_orders SET session='cs_test_secret' WHERE id='wrong'")
  run("UPDATE agent_briefs SET campaign='test' WHERE id='wrong'")
  run("UPDATE agent_briefs SET source='qa' WHERE id='local'")
  const {r}=audit()
  assert.deepEqual([r.orders,r.retained,r.active,r.delivered,r.signed_notices,r.unverifiable],[1,0,0,0,0,1])
})

test('unpaid requests and temporary order states do not become delivery or income',t=>{
  const {run,chain,audit}=setup(t)
  for(const state of ['pending','processing','failed','expired','unpaid','paused','trialing','canceled'])chain(state,{status:state})
  run("UPDATE billing_orders SET updated=unixepoch()-2000 WHERE id='processing'")
  run("UPDATE agent_briefs SET status='waiting',order_id=NULL,report=NULL,opened=NULL,delivered=NULL,attempts=0")
  run("UPDATE agent_briefs SET status='expired' WHERE id='expired'")
  run("UPDATE agent_briefs SET expires=unixepoch() WHERE id='failed'")
  const {r}=audit()
  assert.deepEqual([r.retained,r.waiting,r.attached,r.active,r.retrieved,r.pending,r.inactive,r.canceled,r.stalled_orders],[6,6,0,0,0,2,5,1,1])
  assert.equal(r.signed_notices,8)
})

test('one active chain can have multiple briefs, retries, historical invoices and separate retrieval',t=>{
  const {run,chain,audit}=setup(t)
  chain('a')
  run("UPDATE agent_briefs SET attempts=2,opened=NULL")
  run("UPDATE billing_orders SET cancel_at_end=1")
  run("UPDATE link_subscriptions SET ending=1")
  run(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,source,qualified,plan,usd,status,
    created,attempts,report,delivered,opened) SELECT 'b',scope,account_id,order_id,question,role,buyer,days,volume,source,
    qualified,plan,usd,status,created,1,report,unixepoch()-2300,unixepoch()-2000 FROM agent_briefs WHERE id='a'`)
  run(`INSERT INTO link_invoices SELECT scope,'earlier',customer,sub,price,status,unixepoch()-1801,unixepoch()-3900
    FROM link_invoices WHERE invoice='in_secreta'`)
  run(`INSERT INTO link_invoices SELECT scope,'same',customer,sub,price,status,until_ts,stamp
    FROM link_invoices WHERE invoice='in_secreta'`)
  run('INSERT OR IGNORE INTO link_invoices SELECT * FROM link_invoices')
  const {r}=audit()
  assert.deepEqual([r.active,r.ending,r.signed_notices,r.linked_invoices,r.multiple_periods,r.same_period],[1,1,3,3,1,1])
  assert.deepEqual([r.retained,r.saved_accounts,r.delivered,r.fulfilled_orders,r.delivered_accounts],[2,1,2,1,1])
  assert.deepEqual([r.retried_jobs,r.retried_deliveries,r.retrieved,r.retrieved_accounts],[1,1,1,1])
})

test('prior cancellation and shared customer or account only flag possible repeats',t=>{
  const {chain,audit}=setup(t)
  chain('old',{account:'owner-a',status:'canceled'})
  chain('a')
  chain('b',{customer:'cus_a'})
  const {r,text}=audit()
  assert.deepEqual([r.orders,r.signed_notices,r.active,r.shared,r.linked_invoices,r.delivered],[3,3,2,2,2,2])
  assert.match(text,/跨订单复用/)
})

test('subscription holds, payment intent holds, exceptions and review flags are not proof of manual intervention',t=>{
  const {run,chain,audit}=setup(t)
  chain('a')
  chain('b')
  chain('c',{status:'review'})
  run("INSERT INTO link_refs VALUES(?,'customer-hash','sub_secreta'),(?,'invoice-hash','sub_secretb')",scope,scope)
  run("INSERT INTO link_holds(scope,reference) VALUES(?,'customer-hash'),(?,'intent-hash')",scope,scope)
  run("INSERT INTO link_payments(scope,invoice,intent) VALUES(?,'invoice-hash','intent-hash')",scope)
  run(`INSERT INTO link_exceptions VALUES(?,'private-event','private-reason',unixepoch()),
    (?,'private-old','private-reason',unixepoch()-2592001),('acct_fixture/live','test','private-reason',unixepoch())`,scope,scope)
  const {r,text}=audit()
  assert.deepEqual([r.held_orders,r.exceptions,r.flagged,r.active,r.delivered],[2,1,1,0,0])
  assert.match(text,/冻结、退款、争议/)
})

test('an orphan notice, mismatched identities, stale grants or payment outside consent do not prove linkage',t=>{
  const {run,chain,audit}=setup(t)
  for(let i=1;i<=10;i++)chain(String(i))
  run("UPDATE link_sessions SET failed=1 WHERE order_id='1'")
  run("UPDATE link_sessions SET paid=0 WHERE order_id='2'")
  run("UPDATE link_subscriptions SET invoice='other' WHERE sub='sub_secret3'")
  run("UPDATE link_invoices SET customer='other' WHERE invoice='in_secret4'")
  run("UPDATE link_invoices SET price='price_other' WHERE invoice='in_secret5'")
  run("UPDATE billing_orders SET paid_until=unixepoch()-1 WHERE id='6'")
  run("UPDATE link_invoices SET stamp=unixepoch()-7200 WHERE invoice='in_secret7'")
  run("UPDATE link_invoices SET stamp=unixepoch()+120 WHERE invoice='in_secret8'")
  run("UPDATE link_invoices SET status='review' WHERE invoice='in_secret9'")
  run("UPDATE billing_customers SET customer='other' WHERE account_id='owner-10'")
  run("INSERT INTO link_invoices VALUES(?,'orphan','cus_none','sub_none','price_A1','paid',unixepoch()+10,unixepoch()-300)",scope)
  const {r}=audit()
  assert.deepEqual([r.signed_notices,r.unmatched,r.unverifiable,r.active,r.delivered],[9,1,10,0,0])
})

test('bad report content, invalid timing, wrong ownership and invalid opens do not count',t=>{
  const {run,chain,audit}=setup(t)
  for(let i=1;i<=10;i++)chain(String(i))
  run("UPDATE agent_briefs SET report='bad json' WHERE id='1'")
  run("UPDATE agent_briefs SET report=json_remove(report,'$.strategy.workflow') WHERE id='2'")
  run("UPDATE agent_briefs SET report=json_set(report,'$.matches[2]','private-value') WHERE id='3'")
  run("UPDATE agent_briefs SET report=json_set(report,'$.matches[2].source','https://example.org/doc/1') WHERE id='4'")
  run("UPDATE agent_briefs SET report=json_set(report,'$.engine','rules') WHERE id='5'")
  run("UPDATE agent_briefs SET account_id='owner-1' WHERE id='6'")
  run("UPDATE agent_briefs SET delivered=unixepoch()-2000 WHERE id='7'")
  run("UPDATE agent_briefs SET delivered=unixepoch()+500 WHERE id='8'")
  run("UPDATE agent_briefs SET opened=unixepoch()-400 WHERE id='9'")
  run("UPDATE agent_briefs SET opened=unixepoch()+500 WHERE id='10'")
  const {r}=audit()
  assert.deepEqual([r.active,r.attached,r.linked_briefs,r.invalid_reports,r.delivered,r.retrieved],[10,9,9,7,2,0])
})

test('new bilingual product panels are included in anonymous preview counts',t=>{
  const {run,audit}=setup(t)
  const names=productGroups.flatMap(g=>[g.key,'organic-en-'+g.key,'invited-en-'+g.key])
  for(const name of names)run('INSERT INTO acquisition_daily(source,measured,previews) VALUES(?,1,1)',name)
  assert.equal(audit().r.previews,names.length)
})

test('a pinned selection must match all three saved IDs, sources, order and supporting documentation',t=>{
  const {run,chain,audit}=setup(t)
  chain('a')
  const selection={revision:'v-1',ids:['a','b','c']}
  const snapshot={selection,data:{matches:matches.map((m,i)=>({company:{slug:selection.ids[i],...m}}))}}
  const saved={...report,revision:selection.revision}
  for(const source of ['shortlist',...productGroups.map(g=>g.key)]){
    if(source!=='shortlist')snapshot.data.panel={key:source,revision:selection.revision}
    run("UPDATE agent_briefs SET source=?,selection_snapshot=?,report=?",source,JSON.stringify(snapshot),JSON.stringify(saved))
    assert.equal(audit().r.delivered,1)
    for(const altered of [{...saved,revision:'v-2'},{...saved,matches:[...matches].reverse()},
      {...saved,matches:[{...matches[0],documentation:'https://example.org/private-doc'},...matches.slice(1)]}]){
      run('UPDATE agent_briefs SET report=?',JSON.stringify(altered))
      assert.equal(audit().r.delivered,0)
    }
    run("UPDATE agent_briefs SET report=?,selection_snapshot=json_set(selection_snapshot,'$.selection.ids[0]','other')",JSON.stringify(saved))
    assert.equal(audit().r.delivered,0)
    if(source!=='shortlist'){
      run("UPDATE agent_briefs SET selection_snapshot=json_set(?,'$.data.panel.key','other')",JSON.stringify(snapshot))
      assert.equal(audit().r.delivered,0)
    }
  }
})

test('stalled jobs, failed jobs and reruns are counted by request rather than by attempt',t=>{
  const {run,chain,audit}=setup(t)
  for(const state of ['running','queued','failed'])chain(state)
  run(`UPDATE agent_briefs SET status=id,attempts=2,report=NULL,opened=NULL,delivered=NULL,
      next_attempt=unixepoch()-2000,lease_until=unixepoch()-2000`)
  const {r,text}=audit()
  assert.deepEqual([r.in_progress,r.stalled_jobs,r.failed_jobs,r.retried_jobs,r.delivered],[2,2,1,3,0])
  assert.match(text,/生成失败/)
})

test('a pending checkout by the same account does not silently bind a prior request',t=>{
  const {run,audit}=setup(t)
  run("INSERT INTO accounts(id,username) VALUES('owner-1','user-1')")
  run(`INSERT INTO agent_briefs(id,scope,account_id,question,role,buyer,days,volume,source,qualified,plan,usd)
    VALUES('request',?,'owner-1','private-question','product','owner',30,4,'direct',1,'team',199)`,scope)
  assert.match(audit().text,/尚未观察到正式订单/)
  run("INSERT INTO billing_customers(scope,account_id) VALUES(?,'owner-1')",scope)
  run(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag)
    VALUES('order',?,'owner-1','team','price_A1',?,'plink_private')`,scope,origin)
  const {r,text}=audit()
  assert.deepEqual([r.retained,r.self_reported,r.orders,r.pending,r.attached,r.linked_briefs],[1,1,1,1,0,0])
  assert.match(text,/付款页跳转不能证明付款/)
})

test('reader drops Wrangler details and rejects extra, malformed or inconsistent values without echoing them',t=>{
  const {chain,audit}=setup(t)
  chain('a')
  const {r,raw,text}=audit()
  assert.match(text,/独立核对付款主体/)
  for(const change of [{extra:'private-text'},{active:7},{delivered:100},{attempts:null},
    {unmatched:1},{previews:'private-user'},{since_utc:'2026-02-30'},{checked_utc:'private-timestamp'},
    {stalled_jobs:-1},{saved_accounts:0.5},{retrieved:Number.MAX_SAFE_INTEGER+1}]){
    assert.throws(()=>readFunnel([{success:true,results:[{...r,...change}]}]),/^Error: 无效的销售流程汇总$/)
  }
  for(const input of [null,[],[...raw,...raw],[{success:false,results:[r]}],[{success:true,results:[r,r]}]])
    assert.throws(()=>readFunnel(input),/无效/)
})

test('launch and market quotes remain attributable without counting free founder reports or invalid locale combinations',t=>{
  const {run,chain,audit}=setup(t)
  const supported=['launch-coding','launch-refunds','launch-contracts','organic-en-guide-market','invited-en-guide-market']
  for(const name of [...supported,'founder-direct','founder-first-users','guide-market','organic-en-launch-coding','launch-private'])
    run('INSERT INTO acquisition_daily(source,measured,previews,insufficient,intent) VALUES(?,1,1,1,1)',name)
  chain('one')
  chain('two')
  chain('three')
  run("UPDATE agent_briefs SET source='launch-contracts' WHERE id='one'")
  run("UPDATE agent_briefs SET locale='en',source='guide-market' WHERE id='two'")
  run("UPDATE agent_briefs SET locale='zh',source='guide-market' WHERE id='three'")
  const {r}=audit()
  assert.deepEqual([r.previews,r.insufficient,r.intent],[5,5,5])
  assert.deepEqual([r.retained,r.delivered,r.fulfilled_orders],[2,2,2])
})
