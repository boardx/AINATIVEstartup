import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readdirSync,readFileSync} from 'node:fs'
import {opportunity} from '../src/autonomy/opportunity.ts'
import {scanDemand} from '../src/demand.ts'

const day=86400, now=Date.parse('2026-12-28T12:00:00Z')/1000
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const file of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())
    db.exec(readFileSync('migrations/'+file,'utf8'))
  const insert=db.prepare(`INSERT INTO demand_signals
    (url,source,topic,published,observed,expires,score,channel_hint,deadline,procurement_id)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
  let id=0
  function add(overrides={}){
    const row={source:'find_a_tender',topic:'research',published:now-day,observed:now-600,
      expires:now+day,score:80,channel:1,deadline:now+day,process:null,...overrides}
    insert.run('https://example.invalid/synthetic/'+(++id),row.source,row.topic,row.published,
      row.observed,row.expires,row.score,row.channel,row.deadline,row.process)
  }
  const DB={
    prepare(sql,...args){
      const stmt=db.prepare(sql)
      return {bind:(...values)=>DB.prepare(sql,...values),first:async()=>stmt.get(...args)??null,
        all:async()=>({success:true,results:stmt.all(...args)}),run:async()=>({meta:stmt.run(...args)})}
    },
    batch:statements=>Promise.all(statements.map(s=>s.run()))
  }
  async function read(at=now){
    let reads=0
    const readonly={prepare(sql){
      reads++
      assert.doesNotMatch(sql,/\b(?:url|question|account_id|email|agent_briefs|billing_orders|accounts)\b/i)
      return DB.prepare(sql)
    }}
    db.exec('PRAGMA query_only=ON')
    try{
      const result=await opportunity(readonly,at)
      assert.equal(reads,1)
      assert.equal(result.ranked.length,3)
      assert.equal(result.outreachAllowed,false)
      for(const key of ['customerVerified','buyerVerified','budgetVerified'])assert.equal(result[key],null)
      assert.doesNotMatch(JSON.stringify(result),/https?:|@|ocds|synthetic|example\.invalid|procurement_id|\d{10}/i)
      for(const r of result.ranked)assert(Number.isInteger(r.score)&&r.score>=0&&r.score<=100)
      return result
    }finally{db.exec('PRAGMA query_only=OFF')}
  }
  return {add,read,DB}
}

const community={source:'ask_hn',topic:'market',channel:0,deadline:null}
test('no signals give three zero-score hypotheses and no verified intent',async t=>{
  const {read}=setup(t)
  const result=await read()
  assert.deepEqual(result.ranked.map(r=>r.segment),['founder','operator','investor'])
  assert(result.ranked.every(r=>r.score===0&&r.priority==='validate_need'&&r.confidence==='none'))
  assert.equal(result.eligible,0)
  assert.deepEqual(result.channels,{community:0,tenders:0,withHint:0})
})

test('one reviewable tender outranks community volume and notices with no channel',async t=>{
  const {add,read}=setup(t)
  for(let i=0;i<80;i++)add({...community,score:99})
  for(const topic of ['coding','contracts','refunds'])add({channel:0,topic})
  add({score:0})
  const result=await read()
  assert.deepEqual(result.channels,{community:80,tenders:4,withHint:1})
  assert.equal(result.signals,84)
  assert.equal(result.eligible,1)
  assert.deepEqual(result.ranked.map(r=>[r.segment,r.priority,r.confidence,r.due7d]),[
    ['investor','verify_budget','low',1],['operator','check_channel','low',0],
    ['founder','validate_need','low',0]])
})

test('unidentified notices do not raise confidence and distinct keyed providers only reach medium',async t=>{
  const {add,read}=setup(t)
  add({process:'ocds-h6vhtk-syntheticone'})
  add({source:'contracts_finder'})
  assert.equal((await read()).ranked[0].confidence,'low')
  add({source:'contracts_finder',process:'ocds-h6vhtk-synthetictwo'})
  const {ranked:[first]}=await read()
  assert.equal(first.confidence,'medium')
  assert.equal(first.eligible,3)
  assert.equal(first.priority,'verify_budget')
})

test('expiry, deadline, observed and publication windows are independent of cleanup jobs',async t=>{
  const {add,read}=setup(t)
  for(const patch of [{deadline:now},{deadline:now-1},{deadline:null},{deadline:'unknown'},
    {expires:now},{published:now-30*day},{published:now+2},{observed:0},{observed:now+2},
    {topic:'synthetic@example.invalid'},{source:'https://example.invalid'},{channel:2},
    {...community,published:now-14*day},{...community,channel:1},{...community,deadline:now+day}])
    add(patch)
  assert.equal((await read()).signals,0)
  add({...community,published:now-14*day+1})
  add({published:now-30*day+1,deadline:now+7*day})
  add({published:now-10,observed:now-day,deadline:now+7*day+1})
  const first=await read()
  assert.deepEqual([first.signals,first.eligible,first.ranked[0].due7d],[3,2,1])
  const next=await read(now+1)
  assert.deepEqual([next.signals,next.eligible,next.ranked[0].due7d],[1,1,1])
  assert.equal((await read(now+2)).signals,3)
})

test('equal evidence is deterministic across insertion order',async t=>{
  const orders=[['research','refunds','market'],['market','refunds','research']]
  const results=[]
  for(const topics of orders){
    const {add,read}=setup(t)
    for(const topic of topics)add({topic})
    results.push(await read())
  }
  assert.deepEqual(results[0],results[1])
})

test('local collector amendments count once and withdrawal removes eligibility without contacting anyone',async t=>{
  let calls=0
  t.mock.method(globalThis,'fetch',()=>{calls++;throw Error('network forbidden')})
  const {DB,read}=setup(t)
  const notice={title:'AI tools comparison',excerpt:'Submit proposals to synthetic@example.invalid',
    date:now-300,deadline:now+10*day,procurementId:'ocds-h6vhtk-synthetic',
    url:'https://www.find-tender.service.gov.uk/Notice/000001-2026'}
  const amend={...notice,date:now-100,deadline:now+6*day,
    url:'https://www.find-tender.service.gov.uk/Notice/000002-2026'}
  const inject=async(at,items)=>{
    const result=await scanDemand(DB,at,{find_a_tender:async()=>items})
    assert.equal(result.failed,undefined)
  }
  await inject(now,[notice,amend,notice])
  const result=await read()
  assert.equal(result.eligible,1)
  assert.equal(result.ranked[0].segment,'founder')
  assert.equal(result.ranked[0].due7d,1)
  await inject(now+21600,[{...amend,closed:true,date:now+50}])
  assert.equal((await read(now+21600)).signals,0)
  assert.equal(calls,0)
})

test('invalid clocks, broken counts and read failures are not converted to an empty market',async()=>{
  for(const at of [0,-1,NaN,Infinity,now+0.25,now*1000])await assert.rejects(opportunity(null,at),/Invalid opportunity time/)
  const result=(results,success=true)=>({prepare(){return {bind(){return {all:async()=>({results,success})}}}}})
  const row={segment:'investor',signals:1,tenders:1,eligible:1,due7d:1,providers:1}
  for(const rows of [[row,row],[{...row,eligible:2}],[{...row,segment:'untrusted'}],[{...row,signals:'1'}],null])
    await assert.rejects(opportunity(result(rows),now),/Invalid opportunity counts/)
  await assert.rejects(opportunity(result([],false),now),/Opportunity query unavailable/)
  await assert.rejects(opportunity({prepare(){throw Error('synthetic@example.invalid')}},now),/Opportunity query unavailable/)
})
