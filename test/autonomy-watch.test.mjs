import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,day} from './autonomy-fixture.mjs'
import {blocks} from '../src/cloud-research.ts'
import {recordProjectWatch} from '../src/autonomy/watch.ts'
import {research} from '../src/autonomy/research.ts'

function prepare(t,{existing=true,slug='conveo',category='业务',missing=false,at=12}={}){
  const {db,DB,policy}=fixture(t)
  const now=Date.UTC(2026,11,30,at,15)/1000,date=Math.floor(now/day)
  policy('site',now+day)
  db.function('unixepoch',()=>now)
  db.exec("INSERT INTO directory_meta VALUES(1,'r','{}'); DROP TABLE market_agents; DROP TABLE market_profiles")
  db.prepare("INSERT INTO gs_stages VALUES(?,2,'ok','idle','idle','idle',?)").run(now,now)
  db.prepare("INSERT INTO gs_choices VALUES(?,2,0,?,?,'founder','problem','show','first','first',?)")
    .run(now-300,now-day,now+day,JSON.stringify({evidence:{original:true}}))
  if(existing)db.prepare("INSERT INTO gs_daily VALUES(?,2,?,?,?)").run(date,now-900,now-1800,JSON.stringify({prior:true}))
  const checked=now-3600
  if(!missing){
    db.prepare("INSERT INTO enrich_state(revision,feed,checked,active,previous) VALUES('r','yc',?,'b','a')").run(checked)
    db.prepare("INSERT INTO market_digest VALUES('r','yc',?,?,1,0,'[]')").run(checked,checked-day)
    const insert=db.prepare("INSERT INTO enrich_blocks(revision,feed,token,bucket,payload) VALUES('r','yc',?,?,?)")
    for(const token of ['a','b']){
      const c={id:'conveo',key:'conveo-key',name:'Synthetic',ai:true,pending:false,site:'',
        url:'https://www.ycombinator.com/companies/'+slug,flags:1,peers:[],
        fields:[[category,category==='业务'?'产品标签':'目录团队规模',token==='a'?'old':'Market Research','目录记录']]}
      blocks([c]).forEach((b,i)=>insert.run(token,i,b))
    }
  }
  const run=(revision=2)=>recordProjectWatch(DB,now,{mode:'site',revision,expires:now+day})
  const read=()=>JSON.parse(db.prepare('SELECT summary FROM gs_daily').get()?.summary||'{}')
  return {db,DB,run,read,now}
}
test('public watch persists exactly once without an account even outside the displayed list',async t=>{
  const {db,DB,read,run,now}=prepare(t)
  await Promise.all([run(),run()])
  assert.equal(read().prior,true)
  const w=read().projectWatch
  assert.deepEqual(w.peers.map(x=>x.state),['unknown','changed','unknown'])
  assert.equal(w.peers[1].next,'retest_overlap')
  assert.equal((await research(DB,now)).topics.founder.id,'conveo')
  assert.doesNotMatch(JSON.stringify(w),/Synthetic|https:|old|new|account_id|profile/)
  db.exec("UPDATE enrich_state SET issue='network'")
  await run()
  assert.deepEqual(read().projectWatch,w)
  assert.equal(db.prepare('SELECT count(*) n FROM gs_choices').get().n,1)
})
test('current decision can seed a daily snapshot and evidence without shifting the window',async t=>{
  const {db,run,read,now}=prepare(t,{existing:false})
  await run()
  assert.equal(read().original,true)
  assert.equal(read().projectWatch.reviewAt,now+day)
  assert.equal(db.prepare('SELECT count(*) n FROM gs_daily').get().n,1)
})
test('different public identity and revoked site policy fail closed',async t=>{
  const {db,run,read}=prepare(t,{slug:'another'})
  await run(3)
  assert.deepEqual(read(),{prior:true})
  await run()
  assert.equal(read().projectWatch.peers[1].state,'unknown')
  db.exec("UPDATE gs_policy SET mode='off',revision=3")
  await run(3)
  assert.equal(db.prepare('SELECT count(*) n FROM gs_daily WHERE revision=3').get().n,0)
})
test('team size alone cannot change the experiment',async t=>{
  const {DB,run,read,now}=prepare(t,{category:'团队'})
  await run()
  assert.equal(read().projectWatch.peers[1].next,'verify_source')
  assert.deepEqual((await research(DB,now)).topics,{})
})
test('late YC update defers daily watch with no misleading all-clear',async t=>{
  const {run,read}=prepare(t,{missing:true})
  await run()
  assert.equal(read().projectWatch,undefined)
})
test('day-end missing evidence remains unknown',async t=>{
  const {run,read}=prepare(t,{missing:true,at:23})
  await run()
  assert.equal(read().projectWatch.peers.every(x=>x.state==='unknown'),true)
})
