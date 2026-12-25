import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {health,operate,rss} from '../src/operations.ts'

function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const m of readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+m,'utf8'))
  for(const source of ['wikidata','browser-use.com','langchain.com','mem0.ai','llamaindex.ai','n8n.io'])
    db.prepare("INSERT INTO source_status(source,next_run,last_ok) VALUES(?,unixepoch()+86400,unixepoch())").run(source)
  for(const name of ['Gorgias','Minimal AI','Yuma AI']){
    const domain=name.replaceAll(' ','')+'.example'
    db.prepare(`INSERT INTO companies(slug,name,domain,website,summary,sector,source,origin,checked)
      VALUES(?,?,?,?,'Shopify 电商客服自动化，核验退货与订单退款申请','support',?,'curated',CURRENT_DATE)`)
      .run(domain,name,domain,'https://'+domain,'https://'+domain)
  }
  const DB={prepare(sql,...args){
    const s=db.prepare(sql)
    return {bind:(...params)=>DB.prepare(sql,...params),first:async()=>s.get(...args)??null,
      all:async()=>({results:s.all(...args)}),run:async()=>({meta:s.run(...args)})}
  },batch:arr=>Promise.all(arr.map(q=>q.run()))}
  const net=t.mock.method(globalThis,'fetch',()=>{throw Error('No external requests')})
  t.after(()=>assert.equal(net.mock.callCount(),0))
  return {db,DB}
}
test('scheduler de-duplicates a tick, reclaims a lapsed probe, never creates orders or usage',async t=>{
  const {db,DB}=fixture(t)
  const trigger={scheduledTime:Math.floor(Date.now()/300000)*300000,cron:'schedule'}
  await Promise.all([operate({DB},trigger),operate({DB},trigger)])
  const first=await health(DB)
  assert.equal(first.days[0].ticks,1)
  assert.equal(first.ok,true)
  assert.equal(first.recoveryDrill,null)
  assert.equal(first.completeDays,0)
  db.exec('UPDATE recovery_probes SET lease_until=unixepoch()-1,started=unixepoch()-301')
  await operate({DB},{...trigger,scheduledTime:trigger.scheduledTime+300000})
  const second=await health(DB)
  assert(second.recoveryDrill.matches>=3)
  assert(second.recoveryDrill.recovered>second.recoveryDrill.started)
  assert.equal(second.days.reduce((n,d)=>n+d.successful,0),2)
  for(const table of ['accounts','agent_briefs','billing_orders','agent_usage','acquisition_daily'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0)
  assert.doesNotMatch(JSON.stringify(second),/payment_flags|stalled|delivered|retried|question|account_id/)
})
test('seven days require all 2016 successful five-minute slots on complete UTC dates',async t=>{
  const {db,DB}=fixture(t)
  db.exec(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<2016)
    INSERT INTO operating_runs(tick,state,finished)
    SELECT unixepoch('now','start of day')-n*300,'ok',unixepoch('now','start of day')-n*300+10 FROM seq`)
  assert.equal((await health(DB)).completeDays,7)
  db.exec("UPDATE operating_runs SET state='running',finished=NULL WHERE tick=(SELECT min(tick) FROM operating_runs)")
  assert.equal((await health(DB)).completeDays,6)
  db.exec('UPDATE source_status SET failures=2')
  assert.equal((await health(DB)).ok,false)
})
test('RSS escapes text and includes only permitted release links', async()=>{
  const sample={name:'A & B',title:'<script>',date:'2026-12-25',url:'https://github.com/example/r/releases/v1'}
  const response=rss([sample,{...sample,url:'https://github.com.example.org/a'},{...sample,url:'javascript:alert(1)'}])
  assert.match(response.headers.get('content-type'),/rss/)
  const text=await response.text()
  assert.match(text,/A &amp; B · &lt;script&gt;/)
  assert.equal(text.match(/<item>/g).length,1)
  assert.doesNotMatch(text,/example\.org|javascript:|<script>/)
})
