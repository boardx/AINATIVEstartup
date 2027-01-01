import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import worker from '../src/index.ts'
import {reviewTeam} from '../src/staff.ts'
import {sourceHealth,monitored} from '../src/refresh.ts'

const roles=['architecture','brand','marketing','reliability','research','revenue','sales','strategy','success','ux']
const cron=JSON.parse(readFileSync('wrangler.jsonc','utf8')).triggers.crons[0]
const publicCheck={'X-GS-Verification':'public-check'}
const guide='/research/code-review-evaluation/'
const query={question:'How do we test AI code review tools on GitLab for missed rules?',locale:'en',
  role:'product',buyer:'owner',days:30,volume:4,source:'guide-coding'}

function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const migrations=readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort()
  for(const m of migrations)db.exec(readFileSync('migrations/'+m,'utf8'))
  for(const source of monitored)
    db.prepare("INSERT INTO source_status(source,next_run,last_ok) VALUES(?,unixepoch()+86400,unixepoch())").run(source)
  for(const id of ['ask_hn','contracts_finder','find_a_tender'])
    db.prepare("INSERT INTO demand_checks(source,next_run,success) VALUES(?,unixepoch()+21600,unixepoch())").run(id)
  // Fixtures only. No billing binding, user credentials, remote database or live AI.
  for(const name of ['CodeAnt AI','CodeRabbit','Greptile']){
    const domain=name.toLowerCase().replaceAll(' ','')+'.example'
    db.prepare(`INSERT INTO companies(slug,name,domain,website,summary,sector,source,origin,checked)
      VALUES(?,?,?,?,'AI code review','dev',?,'curated',CURRENT_DATE)`).run(domain,name,domain,'https://'+domain,'https://'+domain)
  }
  const net=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected external call')})
  t.after(()=>assert.equal(net.mock.callCount(),0))
  const DB={prepare(sql,...args){
    const st=db.prepare(sql)
    return {bind:(...values)=>DB.prepare(sql,...values),first:async()=>st.get(...args)??null,
      all:async()=>({results:st.all(...args)}),run:async()=>({success:true,meta:st.run(...args)})}
  },async batch(statements){
    db.exec('BEGIN')
    try{
      const result=[]
      for(const st of statements)result.push(await st.run())
      db.exec('COMMIT')
      return result
    }catch(error){db.exec('ROLLBACK');throw error}
  }}
  const limits={limit:async()=>({success:true})}
  const env={DB,WRITE_LIMIT:limits,READ_LIMIT:limits}
  const scheduledTime=Math.floor((Date.now()-120000)/300000)*300000+120000
  const tick=(i=0)=>worker.scheduled({cron,scheduledTime:scheduledTime+i*300000},env)
  const fetchRoute=async(path,body,extra={})=>{
    const waits=[]
    const origin='https://global-startup.org'
    const r=await worker.fetch(new Request(origin+'/venturescope'+path,{
      method:body?'POST':'GET',headers:{origin,'Content-Type':'application/json',...extra},
      body:body?JSON.stringify(body):undefined
    }),env,{waitUntil:p=>waits.push(p)})
    await Promise.all(waits)
    return r
  }
  const reviews=()=>db.prepare('SELECT * FROM staff_reviews WHERE day=CURRENT_DATE ORDER BY role').all()
  const job=role=>reviews().find(x=>x.role===role)
  const evidence=role=>JSON.parse(job(role).evidence)
  const count=table=>db.prepare('SELECT count(*) n FROM '+table).get().n
  return {db,DB,tick,fetchRoute,reviews,job,evidence,count}
}

test('scheduled Worker creates one private review per role and UTC day without customer activity',async t=>{
  const {db,tick,reviews,count,fetchRoute}=setup(t)
  await Promise.all([tick(),tick()])
  const rows=reviews()
  assert.deepEqual(rows.map(x=>x.role),roles)
  assert.equal(count('operating_runs'),1)
  assert(rows.every(x=>x.action.length>5&&Object.values(JSON.parse(x.evidence)).every(Number.isSafeInteger)))
  await tick(1)
  assert.deepEqual(reviews(),rows)
  db.exec("UPDATE staff_reviews SET day=date('now','-1 day')")
  await tick(2)
  assert.equal(count('staff_reviews'),20)
  for(const table of ['accounts','billing_orders','acquisition_daily','agent_briefs','agent_usage','link_invoices'])
    assert.equal(count(table),0,table)
  const health=await fetchRoute('/api/operations')
  assert.equal(health.status,200)
  assert.doesNotMatch(await health.text(),/evidence|priority|staff_reviews|paid|revenue|intent|qualified/)
  assert.equal((await fetchRoute('/api/staff')).status,404)
})

test('concurrent daily reviews repair only the missing rows, even after signals change',async t=>{
  const {db,DB,reviews,evidence}=setup(t)
  const inserted=await Promise.all([reviewTeam(DB),reviewTeam(DB)])
  assert.equal(inserted[0]+inserted[1],10)
  db.exec("DELETE FROM staff_reviews WHERE role IN ('architecture','ux')")
  const retained=reviews()
  db.exec("INSERT INTO acquisition_daily(source,measured,insufficient) VALUES('direct',9,4)")
  assert.equal(await reviewTeam(DB),2)
  assert.deepEqual(reviews().filter(row=>retained.some(r=>r.role===row.role)),retained)
  assert.equal(evidence('architecture').insufficient,4)
  assert.equal(evidence('ux').measured,9)
  assert.equal(await reviewTeam(DB),0)
})

test('a partially attempted insert rolls back and a later trigger recovers without leaking the error',async t=>{
  const {db,tick,count}=setup(t)
  db.exec(`CREATE TRIGGER interrupt BEFORE INSERT ON staff_reviews WHEN new.role='research'
    BEGIN SELECT RAISE(ABORT,'synthetic-private-error'); END`)
  const log=t.mock.method(console,'warn',()=>{})
  await tick()
  assert.equal(count('staff_reviews'),0)
  assert.equal(db.prepare('SELECT state FROM operating_runs').get().state,'ok')
  assert(log.mock.calls.some(x=>x.arguments[0].event==='staff_review_failed'))
  assert.doesNotMatch(JSON.stringify(log.mock.calls.map(x=>x.arguments)),/synthetic-private-error/)
  db.exec('DROP TRIGGER interrupt')
  await tick()
  assert.equal(count('staff_reviews'),0)
  await tick(1)
  assert.equal(count('staff_reviews'),10)
})

test('QA bypasses measurement only, rejected previews do not count as intent, and no question is retained',async t=>{
  const {fetchRoute,count,DB,evidence,db,reviews}=setup(t)
  const unsupported={...query,question:'synthetic-private-question porcelain table lamps'}
  const preview=(body,headers)=>fetchRoute('/api/briefs/preview',body,headers)
  assert.equal((await fetchRoute(guide,null,publicCheck)).status,200)
  assert.equal((await preview(query,publicCheck)).status,200)
  assert.equal((await preview(unsupported,publicCheck)).status,422)
  assert.equal((await fetchRoute('/api/briefs',query,publicCheck)).status,401)
  assert.equal(count('acquisition_daily'),0)
  assert.equal((await fetchRoute(guide)).status,200)
  assert.equal((await preview(query)).status,200)
  assert.equal((await preview({...query,buyer:'exploring',source:'unexpected-private-value'})).status,200)
  assert.equal((await preview(unsupported)).status,422)
  assert.equal((await preview({...query,volume:0})).status,400)
  assert.equal(count('agent_briefs'),0)
  db.exec(`INSERT INTO acquisition_daily(day,source,previews,measured,intent) VALUES
    (date('now','-7 days'),'direct',31,31,31),(date('now','-6 days'),'direct',2,2,0),
    (CURRENT_DATE,'qa',18,18,18),(CURRENT_DATE,'legacy',50,0,0)`)
  await reviewTeam(DB)
  assert.deepEqual(evidence('architecture'),{measured:4,insufficient:1})
  assert.deepEqual(evidence('ux'),{measured:4,intent:1,saved:0})
  assert.deepEqual(evidence('marketing'),{guideVisits:1,guidePreviews:1})
  assert.deepEqual(evidence('brand'),{zh:2,en:2})
  assert.doesNotMatch(JSON.stringify([reviews(),db.prepare('SELECT * FROM acquisition_daily').all()]),/private|GitLab|porcelain/)
})

test('test mode, expired data and expired tenders cannot become live billing or active leads',async t=>{
  const {db,DB,evidence,job,reviews}=setup(t)
  db.exec(`INSERT INTO accounts(id,username) VALUES ('private-id','private-name');
    INSERT INTO agent_briefs(id,scope,account_id,question,role,buyer,days,volume,source,qualified,plan,usd,status,expires)
      VALUES ('b','acct/live','private-id','private expired','founder','owner',30,5,'direct',1,'team',199,'failed',unixepoch()-1),
        ('c','acct/test','private-id','private test mode','founder','owner',30,5,'direct',1,'team',199,'failed',unixepoch()+600);
    INSERT INTO link_invoices VALUES
      ('acct/test','test1','private-customer','private-sub','private-price','paid',unixepoch()+3600,unixepoch()),
      ('acct/live','failed','private-customer','private-sub','private-price','failed',unixepoch()+3600,unixepoch());
    INSERT INTO demand_signals(url,source,topic,published,observed,expires,score,channel_hint,deadline) VALUES
      ('https://private.example','ask_hn','coding',unixepoch(),unixepoch(),unixepoch()+600,10,1,unixepoch()-1),
      ('https://private2.example','ask_hn','coding',unixepoch(),unixepoch(),unixepoch()-1,10,1,NULL)`)
  await reviewTeam(DB)
  assert.equal(evidence('sales').liveSignals,0)
  assert.deepEqual(evidence('strategy'),{qualified:0,orders:0,paid:0})
  assert.equal(evidence('ux').saved,0)
  assert.equal(evidence('success').stalled,0)
  assert.equal(job('revenue').priority,0)
  db.exec(`DELETE FROM staff_reviews;
    UPDATE demand_checks SET failures=1 WHERE source='ask_hn';
    UPDATE agent_briefs SET expires=unixepoch()+900 WHERE scope='acct/live';
    INSERT INTO link_invoices VALUES
      ('acct/live','paid1','private-customer','private-sub','private-price','paid',unixepoch()+3600,unixepoch()),
      ('acct/live','paid2','private-customer','private-sub','private-price','paid',unixepoch()+7200,unixepoch())`)
  await reviewTeam(DB)
  assert.equal(job('sales').priority,2)
  assert.equal(job('revenue').priority,1)
  assert.equal(evidence('revenue').renewing,1)
  assert.equal(job('success').priority,2)
  assert.equal(evidence('strategy').qualified,1)
  assert.doesNotMatch(JSON.stringify(reviews()),/private|example|acct\/|invoice|https:/)
})

test('unresolved processing orders are reviewed after the same thirty minutes as the scheduler',async t=>{
  const {db,DB,evidence,job}=setup(t)
  db.exec(`INSERT INTO accounts(id,username) VALUES ('u','fake');
    INSERT INTO billing_customers(scope,account_id) VALUES ('acct/live','u');
    INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,status,updated)
      VALUES ('o','acct/live','u','team','fake','fake','fake','processing',unixepoch()-1200)`)
  await reviewTeam(DB)
  assert.equal(evidence('revenue').review,0)
  db.exec("DELETE FROM staff_reviews;UPDATE billing_orders SET updated=unixepoch()-2000")
  await reviewTeam(DB)
  assert.equal(evidence('revenue').review,1)
  assert.equal(job('revenue').priority,2)
})

test('source freshness is consistent with public health at 40 hours and 49 hours',async t=>{
  const {db,DB,evidence,job}=setup(t)
  for(const age of [40,49]){
    db.exec("DELETE FROM staff_reviews")
    db.prepare("UPDATE source_status SET last_ok=unixepoch()-? WHERE source='wikidata'").run(age*3600)
    await reviewTeam(DB)
    const {healthy}=await sourceHealth(DB)
    assert.equal(evidence('reliability').healthySources,healthy)
    assert.equal(job('reliability').priority,healthy===monitored.length?0:2)
  }
})

test('directory with an invalid verification date is flagged, while fresh coverage is accepted',async t=>{
  const {db,DB,job}=setup(t)
  db.exec(`INSERT INTO directory_meta(id,version,stats) VALUES(1,'sample','{"total":10,"ai":4,"namesOnly":2}')`)
  await reviewTeam(DB)
  assert.ok(job('research').priority>0)
  db.exec("DELETE FROM staff_reviews;UPDATE directory_meta SET stats=json_set(stats,'$.checked',CURRENT_DATE)")
  await reviewTeam(DB)
  assert.equal(job('research').priority,0)
  db.exec("DELETE FROM staff_reviews;UPDATE directory_meta SET stats=json_set(stats,'$.checked',date('now','-9 days'))")
  await reviewTeam(DB)
  assert.equal(job('research').priority,1)
})

test('operating roles respond to aggregate voluntary decisions and flags without putting free text or a company on the dashboard',async t=>{
  const {db,DB,evidence,job,reviews}=setup(t)
  db.exec(`INSERT INTO accounts(id,username) VALUES ('u','owner-name');
    INSERT INTO acquisition_daily(source,visits) VALUES('pilot',3);
    INSERT INTO agent_briefs(id,scope,account_id,question,role,buyer,days,volume,source,qualified,plan,usd,status,delivered,outcome)
      VALUES ('b','acct/live','u','private question','founder','owner',30,5,'direct',1,'team',199,'delivered',unixepoch(),
      '{"decision":"narrow","reason":"time","choice":2,"issue":"identity","subject":0,"updated":1798257306}')`)
  await reviewTeam(DB)
  assert.equal(evidence('success').decisionsLogged,1)
  assert.equal(evidence('success').pilotVisits,3)
  assert.equal(evidence('research').flags,1)
  assert.match(job('success').action,/自报/)
  assert.doesNotMatch(JSON.stringify(reviews()),/identity|subject|owner-name|private question|narrow|time|choice/)
  db.exec('DELETE FROM staff_reviews; UPDATE agent_briefs SET outcome=NULL')
  await reviewTeam(DB)
  assert.equal(evidence('research').flags,0)
  assert.equal(evidence('success').decisionsLogged,0)
  assert.match(job('success').action,/不催促/)
})
