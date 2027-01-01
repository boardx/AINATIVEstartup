import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {readOutcomes} from '../scripts/read-outcomes.mjs'
import {readOutcome,updateOutcome} from '../src/outcomes.ts'
import {productGroups} from '../src/reviewed-products.ts'

const sql=readFileSync('scripts/outcome-audit.sql','utf8').trim()
const funnel=readFileSync('scripts/funnel-audit.sql','utf8')
const scope='acct_F42Ab3/live',account='private-account'
const decision={decision:'advance',reason:'time',choice:0,issue:null,subject:null}
const correction={decision:null,reason:null,choice:null,issue:'source',subject:2}
const report=JSON.stringify({engine:'@cf/model',strategy:{position:'private',workflow:'a',experiment:'b',pivot:'c'},
  matches:[0,1,2].map(i=>({name:'private-name'+i,source:'https://example.org/'+i}))})
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const file of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+file,'utf8'))
  const run=(s,...args)=>db.prepare(s).run(...args)
  const DB={prepare:s=>({bind:(...args)=>({run:async()=>({meta:run(s,...args)})})})}
  const now=db.prepare('SELECT unixepoch() AS n').get().n
  function add(id,value=null,owner=account){
    run('INSERT OR IGNORE INTO accounts(id,username) VALUES(?,?)',owner,owner)
    run(`INSERT INTO agent_briefs(id,scope,account_id,question,role,buyer,days,volume,source,qualified,plan,usd,
      status,created,attempts,report,delivered,outcome) VALUES(?,?,?,'private-question','product','owner',30,5,'direct',1,
      'team',199,'delivered',unixepoch()-4200,1,?,unixepoch()-300,?)`,
      id,scope,owner,report,value===null?null:JSON.stringify({updated:now,...value}))
  }
  function pay(){
    run('INSERT INTO billing_customers(scope,account_id) VALUES(?,?)',scope,account)
    run(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,session,subscription,status,paid_until,consent_at)
      VALUES('order',?,?,'team','price_A1','https://global-startup.org','plink_private','cs_live_1','sub_1',
      'active',unixepoch()+3600,unixepoch()-4000)`,scope,account)
    run("INSERT INTO link_sessions VALUES(?,'order','cs_live_1','cus_1','sub_1',1,0)",scope)
    run("INSERT INTO link_subscriptions VALUES(?,'sub_1','cus_1','price_A1','active','in_1',unixepoch()+3600,0,unixepoch()-60,1)",scope)
    run(`INSERT INTO link_invoices VALUES
      (?,'in_1','cus_1','sub_1','price_A1','paid',unixepoch()+3600,unixepoch()-60),
      (?,'in_old','cus_1','sub_1','price_A1','paid',unixepoch()-120,unixepoch()-3500)`,scope,scope)
    run("UPDATE agent_briefs SET order_id='order'")
  }
  function audit(){
    db.exec('PRAGMA query_only=ON')
    try{
      const rows=db.prepare(sql).all()
      const raw=[{success:true,results:rows,meta:{message:'private-detail'}}]
      const text=readOutcomes(raw)
      assert.deepEqual(rows.map(r=>r.category),['live','paid'])
      assert.doesNotMatch(text+JSON.stringify(rows),/private|acct_|https?:|cs_live_|price_|cus_|sub_|@cf|@example/)
      return {live:rows[0],paid:rows[1],text,raw}
    }finally{db.exec('PRAGMA query_only=OFF')}
  }
  return {add,pay,audit,run,db,DB,now}
}
test('empty query is read-only, fixed in size and has no fabricated adoption',t=>{
  assert.equal(sql.split(';').filter(s=>s.trim()).length,1)
  assert.doesNotMatch(sql,/^--|\bVALUES\s*\(/i)
  const {audit}=setup(t)
  const {live,paid,text}=audit()
  assert.equal(live.reports+paid.reports,0)
  assert.match(text,/没有可统计/)
  assert.match(text,/实际采纳、复购和收入均未核实/)
})
test('a response can contain a decision and an issue, with zero-based positions never returned',t=>{
  const {add,audit,now}=setup(t)
  const reasons=['quality','time','cost','risk','fit','evidence','other']
  const issues=['identity','source','status','capability','other']
  for(const [i,reason] of reasons.entries()){
    const v={decision:['advance','narrow','stop','undecided'][i%4],choice:i%4<2?i%3:null,reason,
      issue:issues[i]??null,subject:i<issues.length?i%3:null,updated:now}
    assert.deepEqual(readOutcome(JSON.stringify(v)),v)
    add('d'+i,v)
  }
  add('issue',correction,'another-account')
  add('none')
  const {live:r,paid}=audit()
  assert.deepEqual([r.reports,r.accounts,r.responses,r.respondents,r.unanswered,r.malformed],[9,2,8,2,1,0])
  assert.deepEqual([r.advance,r.narrow,r.stop,r.undecided,r.with_choice,r.with_subject],[2,2,2,1,4,6])
  for(const key of reasons)assert.equal(r['reason_'+key],1)
  for(const key of issues)assert.equal(r['issue_'+key],key==='source'?2:1)
  assert.equal(paid.responses,0)
  assert(!('subject' in r||'choice' in r||'outcome' in r))
})
test('owner edits replace prior categories and clearing removes the stored response',async t=>{
  const {DB,add,audit}=setup(t)
  add('edit')
  const submit=(value,previous=null)=>updateOutcome(DB,scope,account,{id:'edit',previous,consent:true,value},false)
  const first=await submit(decision)
  assert.equal(audit().live.advance,1)
  const second=await submit(correction,first.body.outcome)
  const {live}=audit()
  assert.deepEqual([live.advance,live.responses,live.issue_source],[0,1,1])
  assert.equal((await updateOutcome(DB,scope,account,{id:'edit',previous:second.body.outcome},true)).status,200)
  assert.equal(audit().live.unanswered,1)
})
test('malformed JSON, partial pairs, extra fields, invalid dates or positions never contribute partial votes',t=>{
  const {add,run,audit,now}=setup(t)
  const cases=[{}, {...decision,private:'private-extra'},{...decision,decision:'x'},
    {...decision,reason:null},{...decision,reason:'x'},{...decision,choice:null},{...decision,choice:-1},
    {...decision,choice:3},{...decision,choice:true},{...decision,choice:'1'},{...decision,choice:1.5},
    {...decision,issue:'status'},{...decision,decision:'stop'},{...decision,updated:now-1000},
    {...decision,updated:now+7200},{...decision,updated:'1'},{...correction,issue:null,subject:null},
    {...correction,reason:'fit'},{...correction,issue:'bad'},{...correction,subject:false},
    {...correction,subject:3},{...correction,subject:undefined}]
  cases.forEach((v,i)=>add('invalid'+i,v))
  add('report',decision)
  run("UPDATE agent_briefs SET report='bad' WHERE id='report'")
  const encoded=JSON.stringify({...decision,updated:now})
  const raw=['not json',encoded+' '.repeat(320),encoded.replace('{','{"choice":0,'),
    encoded.replace('"subject":null','"issue":null')]
  run('PRAGMA ignore_check_constraints=ON')
  raw.forEach((s,i)=>{
    add('json'+i)
    run('UPDATE agent_briefs SET outcome=? WHERE id=?',s,'json'+i)
  })
  run('PRAGMA ignore_check_constraints=OFF')
  const {live:r}=audit()
  assert.deepEqual([r.malformed,r.responses,r.unanswered,r.advance,r.with_subject],[cases.length+1+raw.length,0,0,0,0])
})
test('test, internal, expired and undelivered records are excluded while all reviewed panels remain visible',t=>{
  const {run,add,audit}=setup(t)
  for(const label of ['qa-one','smoke-1','checkout-12345','test_a','demo','internal-user','temp-test'])add(label,decision,label)
  for(const [i,sql] of ["source='fixture'","campaign='qa'","scope='acct_fixture/live'","scope='acct_X/test'",
    "scope='acct_bad_1/live'","expires=unixepoch()","delivered=NULL","delivered=unixepoch()+500",
    "delivered=created-1","status='failed'","status='running'"].entries()){
    add('bad'+i,decision)
    run('UPDATE agent_briefs SET '+sql+' WHERE id=?','bad'+i)
  }
  for(const {key} of productGroups){add(key,decision);run('UPDATE agent_briefs SET source=? WHERE id=?',key,key)}
  assert.equal(audit().live.reports,productGroups.length)
})
test('paid subset follows the current grant and historical delivery window without duplicating renewals',t=>{
  const {add,pay,audit,run,db}=setup(t)
  add('a',decision)
  add('b',correction)
  pay()
  add('c',decision,'another-account')
  run("UPDATE agent_briefs SET order_id='order' WHERE id='c'")
  run(`INSERT INTO link_invoices SELECT scope,'in_copy',customer,sub,price,status,until_ts,stamp
    FROM link_invoices WHERE invoice='in_old'`)
  const {live,paid}=audit()
  assert.deepEqual([live.responses,paid.responses,paid.respondents],[3,2,1])
  assert.equal(db.prepare(funnel).get().delivered,paid.reports)
  for(const change of [
    "UPDATE billing_orders SET status='canceled'","UPDATE billing_orders SET status='review'",
    "UPDATE billing_orders SET paid_until=unixepoch()-1","UPDATE billing_orders SET origin='http://localhost'",
    "UPDATE link_sessions SET session='cs_test_1'","UPDATE link_sessions SET failed=1",
    "UPDATE link_subscriptions SET invoice='missing'","UPDATE link_invoices SET price='price_B'",
    "UPDATE link_invoices SET customer='wrong'","UPDATE link_invoices SET status='unpaid' WHERE invoice='in_1'",
    "UPDATE link_invoices SET until_ts=unixepoch()-400 WHERE invoice<>'in_1'",
    "UPDATE agent_briefs SET delivered=unixepoch()-4100"
  ]){
    db.exec('SAVEPOINT defect')
    run(change)
    assert.equal(audit().paid.reports,0,change)
    db.exec('ROLLBACK TO defect; RELEASE defect')
  }
  run("INSERT INTO link_refs VALUES(?,'private-hash','sub_1')",scope)
  run("INSERT INTO link_holds(scope,reference) VALUES(?,'private-hash')",scope)
  assert.equal(audit().paid.responses,0)
  run("UPDATE link_holds SET reference='private-intent'")
  run("INSERT INTO link_payments(scope,invoice,intent) VALUES(?,'private-hash','private-intent')",scope)
  assert.equal(audit().paid.responses,0)
  assert.equal(audit().live.responses,3)
})
test('reader rejects injected fields, bad dates and contradictory totals with generic errors',t=>{
  const {add,audit}=setup(t)
  add('a',decision)
  const {raw,live,paid}=audit()
  for(const changes of [{category:'private-name'},{reports:0},{responses:3},{extra:'private-detail'},
    {reason_time:0},{advance:'1'},{checked_utc:'2026-02-30 00:00:00'},{with_subject:-1},{respondents:0}]){
    assert.throws(()=>readOutcomes([{success:true,results:[{...live,...changes},paid]}]),/^Error: 无效的交付反馈汇总$/)
  }
  for(const bad of [[],[...raw,...raw],[{success:false,results:[live,paid]}],
    [{success:true,results:[paid,live]}],[{success:true,results:[{...paid,category:'live'},{...live,category:'paid'}]}]])
    assert.throws(()=>readOutcomes(bad),/无效/)
})
