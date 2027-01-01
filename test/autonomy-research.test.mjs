import test from 'node:test'
import assert from 'node:assert/strict'
import {day,fixture} from './autonomy-fixture.mjs'
import {research} from '../src/autonomy/research.ts'
import {runAgent} from '../src/autonomy/engine.ts'
import {reviewTeam} from '../src/staff.ts'
import {activeCase} from '../src/autonomy/surface.ts'

function sample(t,override={}){
  const data=fixture(t)
  const {db,tick}=data
  const url='https://www.ycombinator.com/companies/demo'
  const change={id:'demo',name:'Synthetic title',source:url,previousSource:url,
    field:'工作场景',provenance:'文本线索',category:'业务',before:'招聘筛选',after:'用户研究',...override}
  db.exec("INSERT INTO directory_meta VALUES(1,'r','{}')")
  db.prepare("INSERT INTO enrich_state(revision,feed,checked) VALUES('r','yc',?)").run(tick)
  db.prepare("INSERT INTO market_digest VALUES('r','yc',?,?,1,1,?)").run(tick,tick-day,JSON.stringify([change]))
  return data
}

test('only fresh public references survive partial coverage, without text, links or watchers',async t=>{
  const {db,DB,tick}=sample(t)
  db.exec('DROP TABLE market_agents')
  assert.deepEqual(await research(DB,tick),{coverage:'partial',current:1,topics:{founder:{
    id:'demo',feed:'yc',field:'工作场景',provenance:'文本线索',checked:tick,previousChecked:tick-day}}})
  assert.equal(await research(DB,tick-1),null)
  assert.equal(await research(DB,tick+25*3600),null)
  db.exec("UPDATE enrich_state SET issue='network'")
  assert.equal(await research(DB,tick),null)
  db.exec("UPDATE enrich_state SET issue=NULL; UPDATE market_digest SET changes='[{}]'")
  assert.equal(await research(DB,tick),null)
})

test('ignore unrelated fields, same-task renames, and changed public source identity',async t=>{
  for(const override of [{before:'用户研究、销售拓客'},{after:'售后支持'},
    {category:'客户',field:'目标用户'},{previousSource:'https://www.ycombinator.com/companies/other'}]){
    const {DB,tick}=sample(t,override)
    assert.deepEqual((await research(DB,tick)).topics,{})
  }
})

async function week(t,{visits=19,delay=0,paidRisk=0,missing=false,prior='problem'}={}){
  const {db,DB,tick,policy,now}=sample(t)
  policy()
  if(missing)db.exec('DROP TABLE market_digest')
  db.prepare("INSERT INTO operating_runs(tick,state,finished,payment_flags) VALUES(?,'ok',?,?)").run(tick,now,paidRisk)
  for(const key of ['ask_hn','contracts_finder','find_a_tender'])
    db.prepare('INSERT INTO demand_checks(source,next_run,success) VALUES(?,?,?)').run(key,now+3600,now)
  await reviewTeam(DB)
  const end=Math.floor(tick/day)*day,start=end-7*day
  db.prepare("INSERT INTO gs_choices VALUES(?,2,0,?,?,'founder',?,'show','first','first','{}')")
    .run(start-300,start,end+delay,prior)
  db.prepare(`WITH RECURSIVE slots(t) AS (VALUES(?) UNION ALL SELECT t+300 FROM slots WHERE t+300<?)
    INSERT INTO gs_stages SELECT t,2,'ok','idle','idle','idle',t FROM slots`).run(start,end)
  db.prepare("INSERT INTO acquisition_daily(day,source,visits) VALUES(date(?,'unixepoch'),'directory',?)").run(start,visits)
  db.prepare("INSERT INTO acquisition_daily(day,source,previews,measured) VALUES(date(?,'unixepoch'),'direct',1,1)").run(start)
  assert.equal(await runAgent(DB,now),'applied')
  const row=db.prepare('SELECT * FROM gs_choices ORDER BY tick DESC LIMIT 1').get()
  return {row,db,visible:await activeCase(DB)}
}

test('at the review boundary public overlap only changes an eligible approved angle',async t=>{
  const {row,visible}=await week(t)
  assert.equal(row.reason,'public_task_overlap')
  assert.equal(visible.variant,'proof')
  assert.equal(visible.segment,'founder')
  assert.equal(JSON.parse(row.payload).evidence.publicResearch.topics.founder.id,'demo')
  assert.doesNotMatch(row.payload,/Synthetic title|https?:\/\//)
  assert.deepEqual(JSON.parse(row.payload).decision.distribution,{site:true,outbound:false,paid:false})
})

test('daily refresh saves the rationale without changing the open window',async t=>{
  const {db,row}=await week(t,{delay:2*day})
  assert.equal(row.variant,'problem')
  assert.equal(db.prepare('SELECT count(*) n FROM gs_choices').get().n,1)
  const daily=JSON.parse(db.prepare('SELECT summary FROM gs_daily').get().summary)
  assert.equal(daily.publicResearch.topics.founder.feed,'yc')
})
for(const [opts,action,variant] of [[{missing:true},'show','value'],[{visits:2},'hold','problem'],
  [{paidRisk:1},'protect','problem'],[{prior:'proof'},'show','value']]){
  test('public evidence falls back safely '+JSON.stringify(opts),async t=>{
    const {row}=await week(t,opts)
    assert.deepEqual([row.action,row.variant],[action,variant])
  })
}
