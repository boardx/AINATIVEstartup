import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readdirSync, readFileSync } from 'node:fs'
import { classify, publicSources, scanDemand } from '../src/demand.ts'
import { notices } from '../src/procurement.ts'

const day=86400,now=Math.floor(Date.now()/1000),step=21600
const link=n=>'https://www.find-tender.service.gov.uk/Notice/'+String(n).padStart(6,'0')+'-2026'
const offer={url:link(1),date:now-7200,deadline:now+6*day,procurementId:'ocds-h6vhtk-0abcde',
  title:'Private markets data subscription',excerpt:'Submit proposals to confidential-demo@example.test'}
const revised={...offer,url:link(2),date:now-3600,deadline:now+9*day,title:'Reissued AI tools comparison'}
const retired={...offer,url:link(3),date:now-30,title:'',excerpt:'',closed:true,deadline:undefined}

function setup(t,beforeUpgrade){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const file of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort()){
    if(file==='0015_demand_identity.sql')beforeUpgrade?.(db)
    db.exec(readFileSync('migrations/'+file,'utf8'))
  }
  const DB={prepare(sql,...args){
    const stmt=db.prepare(sql)
    return {bind:(...values)=>DB.prepare(sql,...values),first:async()=>stmt.get(...args)??null,
      all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:stmt.run(...args)})}
  },async batch(statements){
    db.exec('BEGIN')
    try{
      const results=[]
      for(const stmt of statements)results.push(await stmt.run())
      db.exec('COMMIT')
      return results
    }catch(error){db.exec('ROLLBACK');throw error}
  }}
  let tick=0
  const scan=async rows=>{
    const result=await scanDemand(DB,now+step*tick++,{find_a_tender:async()=>rows})
    assert.equal(result.failed,undefined)
    return result.relevant
  }
  const live=async()=>(await publicSources(DB)).items
  const first=()=>db.prepare('SELECT total(first_seen) AS n FROM demand_history').get().n
  const stored=()=>db.prepare('SELECT * FROM demand_signals').all()
  return {db,DB,scan,first,live,stored}
}

test('amendment, new URL, deadline extension and reissue count one process across scans',async t=>{
  const {DB,scan,first,live,stored}=setup(t)
  assert.equal(await scan([offer,offer]),1)
  assert.equal(await scan([revised,offer]),1)
  assert.equal(await scan([offer]),0)
  assert.equal(stored().length,1)
  assert.equal(stored()[0].observed,now)
  assert.equal(first(),1)
  assert.deepEqual({...((await live())[0])},{source:'find_a_tender',topic:'market',url:revised.url,
    deadline:revised.deadline,published:revised.date})
  assert.doesNotMatch(JSON.stringify(await publicSources(DB)),/ocds|procurement|channel_hint|@|confidential-demo|subscription|title|excerpt/)
  assert.doesNotMatch(JSON.stringify(stored()),/confidential-demo|@|Submit proposals|Private markets|Reissued/)
  const other={...offer,url:link(4),procurementId:'ocds-h6vhtk-0abcdf'}
  assert.equal(await scan([revised,other]),2)
  assert.equal(first(),2)
})

test('older pages cannot revive an award. A later real reopening is not a second discovery',async t=>{
  const {db,DB,scan,first,live,stored}=setup(t)
  await scan([offer])
  assert.equal(await scan([retired,revised]),0)
  assert.equal(await scan([offer]),0)
  assert.equal((await live()).length,0)
  assert.equal(first(),1)
  assert.equal(db.prepare('SELECT total(clean_candidates) AS n FROM demand_history').get().n,1)
  assert.equal(db.prepare('SELECT candidates FROM demand_checks').get().candidates,0)
  const reopened={...revised,date:now+step,url:link(5)}
  assert.equal(await scan([reopened]),1)
  assert.equal((await live())[0].url,reopened.url)
  assert.equal(first(),1)
  await scan([{...retired,date:now+2*step}])
  assert.equal(stored().length,1)
  assert.equal(stored()[0].expires,0)
  await scanDemand(DB,now+31*day,{find_a_tender:async()=>[]})
  assert.equal(stored().length,0)
  for(const table of ['accounts','billing_orders','agent_briefs','acquisition_daily','agent_usage'])
    assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,0)
})

test('award first and same-second withdrawal win in either order without recording a discovery',async t=>{
  for(const rows of [[retired],[{...offer,date:retired.date},retired],[retired,{...offer,date:retired.date}]]){
    const {scan,first,live}=setup(t)
    assert.equal(await scan(rows),0)
    assert.equal(await scan([revised]),0)
    assert.equal(first(),0)
    assert.equal((await live()).length,0)
    assert.equal(await scan([{...revised,date:now}]),1)
    assert.equal(first(),1)
  }
})

test('earlier closing time wins ties, expired revisions and overdue database rows stay private',async t=>{
  const {scan,first,live,db}=setup(t)
  const shortened={...revised,deadline:now+day,url:link(8)}
  await scan([shortened,revised])
  await scan([revised])
  assert.equal((await live())[0].deadline,shortened.deadline)
  await scan([{...shortened,date:now,deadline:now+step}])
  assert.equal((await live()).length,0)
  await scan([revised])
  assert.equal((await live()).length,0)
  db.exec('UPDATE demand_signals SET expires=unixepoch()+3600,deadline=unixepoch()-1')
  assert.equal((await live()).length,0)
  assert.equal(first(),1)
})

test('migrating an existing URL preserves the original observation when a newer URL arrives',async t=>{
  const {scan,first,stored}=setup(t,db=>{
    db.prepare(`INSERT INTO demand_signals(url,source,topic,published,observed,expires,score,channel_hint,deadline)
      VALUES(?,'find_a_tender','research',?,?,?,50,0,?)`).run(offer.url,offer.date,now-7000,offer.deadline,offer.deadline)
    db.exec("INSERT INTO demand_history(source,runs,first_seen) VALUES('find_a_tender',1,1)")
  })
  await scan([offer,revised])
  assert.equal(first(),1)
  assert.equal(stored().length,1)
  assert.equal(stored()[0].observed,now-7000)
  assert.equal(stored()[0].url,revised.url)
  assert.equal(stored()[0].procurement_id,offer.procurementId)
})

test('without an OCID only the same URL is merged. Invalid or unrelated updates cannot retire it',async t=>{
  const {scan,first,live}=setup(t)
  const fallback={...offer,procurementId:undefined}
  await scan([fallback,{...fallback,url:link(2)}])
  assert.equal(first(),2)
  await scan([{...retired,url:link(1),procurementId:'not-an-ocid'},
    {...retired,url:link(1)+'?email=sensitive'},{...retired,date:now+3*day}])
  assert.equal((await live()).length,2)
  await scan([{...fallback,date:now,title:'Notice withdrawn'}])
  assert.deepEqual((await live()).map(r=>r.url),[link(2)])
  assert.equal(first(),2)
})

test('a closure is processed even when the 40-new-item budget is full',async t=>{
  const {scan,stored,first}=setup(t)
  await scan([offer])
  const many=Array.from({length:60},(_,n)=>({...offer,url:link(n+10),
    procurementId:'ocds-h6vhtk-'+String(n).padStart(6,'0')}))
  assert.equal(await scan([...many,retired]),40)
  assert.equal(first(),41)
  assert.equal(stored().filter(r=>r.expires>now).length,40)
  assert.equal(stored().find(r=>r.procurement_id===offer.procurementId).expires,0)
})

test('out-of-scope amendments suppress the old listing. Unrelated procurements are not retained',async t=>{
  const {scan,stored,first,live}=setup(t)
  await scan([offer])
  await scan([{...revised,excerpt:'Mandatory in-person training'},
    {...revised,procurementId:'ocds-h6vhtk-000bbb',url:link(6),title:'Road maintenance'}])
  assert.equal(stored().length,1)
  assert.equal((await live()).length,0)
  assert.equal(await scan([offer]),0)
  assert.equal(first(),1)
  assert.equal((await live()).length,0)
})

test('a failed write rolls back an amendment and can retry without double-counting',async t=>{
  const {db,DB,scan,first,live}=setup(t)
  await scan([offer])
  db.exec(`CREATE TRIGGER fail_once BEFORE UPDATE ON demand_signals WHEN new.url<>old.url
    BEGIN SELECT RAISE(ABORT,'private synthetic error'); END`)
  const log=t.mock.method(console,'warn',()=>{})
  const get={find_a_tender:async()=>[revised]}
  assert.equal((await scanDemand(DB,now+step,get)).failed,true)
  assert.equal((await live())[0].url,offer.url)
  assert.doesNotMatch(JSON.stringify(log.mock.calls.map(c=>c.arguments)),/private|ocds|@/)
  db.exec('DROP TRIGGER fail_once')
  assert.equal((await scanDemand(DB,now+step+900,get)).relevant,1)
  assert.equal((await live())[0].url,revised.url)
  assert.equal(first(),1)
})

test('screening distinguishes a future award from a closed or clearly unsuitable procurement',()=>{
  for(const excerpt of ['The contract has been awarded','Notice of award','Tender is closed','Tender canceled',
    'Deadline has passed','No longer accepting bids','Training services only','Implementation only',
    'Mandatory on-site training','In person meetings are required','No SaaS','Shopify store development']){
    assert.equal(classify({...offer,excerpt},now),null,excerpt)
  }
  for(const patch of [{closed:true},{title:'Contract award for AI tools comparison'},
    {deadline:undefined,excerpt:'Looking for a subscription'},
    {url:'https://news.ycombinator.com/item?id=10'},{url:offer.url+'?'},{procurementId:'buyer@example.test'}])
    assert.equal(classify({...offer,...patch},now),null,JSON.stringify(patch))
  for(const excerpt of ['Deadline extended','Contract award date is provisional',
    'The contract will be awarded after review','Award criteria will include accuracy'])
    assert.equal(classify({...offer,excerpt},now)?.topic,'research',excerpt)
})

test('OCDS award without a title supersedes an active matching procurement in SQLite',async t=>{
  const {first,live,scan}=setup(t)
  const iso=n=>new Date(n*1000).toISOString()
  const release={ocid:offer.procurementId,id:'000001-2026',date:iso(offer.date),tag:['tender'],
    tender:{status:'active',title:offer.title,tenderPeriod:{endDate:iso(offer.deadline)}}}
  const award={ocid:release.ocid,id:'000003-2026',date:iso(retired.date),tag:['award']}
  const pages=[[release],[award],[release]]
  const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({releases:pages.shift()}))
  for(const expected of [1,0,0])assert.equal(await scan(await notices(now,'tender')),expected)
  assert.equal(fetch.mock.callCount(),3)
  assert.equal(first(),1)
  assert.equal((await live()).length,0)
})
