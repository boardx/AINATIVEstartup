import test from 'node:test'
import assert from 'node:assert/strict'
import {cloudReview,journeyFixture} from '../scripts/admin-evidence.mjs'
const now=Date.parse('2026-12-27T05:35:00Z')
const closed={ticks:288,successful:288,failures:0}
function evidence(){
 const days=Array.from({length:8},(_,i)=>({...closed,day:new Date(now-i*86400000).toISOString().slice(0,10)}))
 return {utc:new Date(now).toISOString(),ops:{ok:true,fresh:true,intervalMinutes:5,lastFinished:now/1000-60,
  days,feeds:{sources:9,healthy:9,failed:0}}}
}
test('B05 seven UTC days exclude today, partial days and gaps break the streak',()=>{
 const r=evidence()
 assert.equal(cloudReview(r,now).days,7)
 r.ops.days[2].ticks=r.ops.days[2].successful=203
 const v=cloudReview(r,now)
 assert.equal(v.days,1)
 assert.equal(v.next_possible_utc,'2027-01-02T00:00:00.000Z')
 r.ops.days.splice(1,1)
 assert.equal(cloudReview(r,now).days,0)
})
test('B05 stale, future and invalid counters produce unknowns',()=>{
 const r=evidence()
 for(const time of [now-1,now+300001])assert.equal(cloudReview(r,time).days,null)
 r.ops.days[1].failures=1
 assert.equal(cloudReview(r,now).state,'unknown')
 const x=evidence()
 x.ops.days.push(x.ops.days[0])
 assert.equal(cloudReview(x,now).state,'unknown')
})
test('B05 schedule and feed counts never imply model executions or p95',()=>{
 const r=evidence()
 r.ops.days[0].successful--
 r.ops.days[0].failures++
 r.ops.days[3].successful--
 const v=cloudReview(r,now)
 assert.equal(v.state,'attention')
 assert.equal(v.next_possible_utc,'2027-01-04T00:00:00.000Z')
 assert.equal(v.agent_runs,null)
 assert.equal(v.latency_p95_ms,null)
})
const sample=(events,patch={})=>({basis:'synthetic',origin:'demo',project_id:'global-startup',events,...patch})
test('B06 consent only counts forward and deduplicates stage reach within each fixture',()=>{
 const a=sample(['visit','grant','signup','signup','checkout'])
 const b=sample(['grant','visit','activation'])
 const c=journeyFixture([a,b])
 assert.deepEqual(c.reached,{visit:1,signup:1,activation:1,qualified_lead:0,checkout:1,paid:0,delivered:0,repeat:0})
 assert.deepEqual(journeyFixture([b,a]),c)
 assert.equal(c.basis,'synthetic')
 assert.doesNotMatch(JSON.stringify(c),/session|email|customer|order_id/)
})
test('B06 withdrawal removes earlier events, fresh grant never restores them',()=>{
 const x=sample(['grant','visit','withdraw','checkout','grant','signup'])
 const y=sample(['grant','paid','withdraw','delivered'])
 assert.deepEqual(journeyFixture([x,y]),journeyFixture([sample(['grant','signup'])]))
})
test('B06 excludes internal and QA even when marked paid and consented',()=>{
 const fake=origin=>sample(['grant','paid','delivered'],{origin})
 assert.deepEqual(journeyFixture([fake('qa'),fake('internal')]),journeyFixture([]))
})
test('B06 refuses live, personal, unrecognised, mixed-project and unknown inputs',()=>{
 for(const p of [{basis:'live'},{origin:'buyer'},{email:'x'},{url:'x'},{project_id:'other'},{events:['grant','open']}])
  assert.equal(journeyFixture([sample(['grant','visit']),sample([],p)]),null)
})

