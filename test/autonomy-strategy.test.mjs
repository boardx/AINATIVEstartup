import test from 'node:test'
import assert from 'node:assert/strict'
import {day} from './autonomy-fixture.mjs'
import {decide} from '../src/autonomy/strategy.ts'
const now=18000*day
const base={market:{ranked:['founder','operator','investor'].map(segment=>({segment,score:0,confidence:'none'}))},
  orders:{paid:0,delivered:0},success:{action:'wait_for_delivery'},stages:{core:'ok',staff:'idle',demand:'ok'},
  funnel:{start:now-7*day,end:now,quotes:0,requests:0,intents:0,insufficient:0},continuous:true}
function run(opts={},history=[],mode='site'){
 const input=structuredClone(base)
 for(const key of Object.keys(opts))input[key]=typeof opts[key]==='object'?{...input[key],...opts[key]}:opts[key]
 const past=history.map((h,i)=>({...h,start_day:now-(i+1)*7*day,review_at:now-i*7*day}))
 return decide(now,mode,input,past)
}
const first=run()
test('R4 experiment has three options, explicit no-change, expiry and non-spending scope',()=>{
 assert.equal(first.segment,'founder')
 assert.equal(first.reason,'founder_hypothesis')
 assert.equal(first.strategy.ranked.length,3)
 assert.equal(first.review_at,now+8*day)
 assert.equal(first.strategy.cashBudgetCents,0)
 assert.equal(first.strategy.distribution.outbound,false)
 assert.equal(run({},[],'observe').action,'stage')
})
test('R4 no reach for two windows suspends experiment until a signal returns',()=>{
 const a=run({},[first]),b=run({},[a,first])
 assert.equal(a.action,'hold')
 assert.equal(b.action,'stop')
 assert.equal(run({},[b,a,first]).action,'stop')
 assert.equal(run({funnel:{requests:2}},[b,a,first]).outcome,'resumed')
})
test('R4 no expansion when evidence is missing, signals are tiny, or checkout needs attention',()=>{
 for(const [opt,reason] of [[{continuous:false},'incomplete_window'],[{funnel:{requests:4}},'low_traffic'],
  [{funnel:{requests:20,quotes:6,intents:1}},'check_purchase_path']]){
   const r=run(opt,[first]);assert.equal(r.action,'hold');assert.equal(r.reason,reason)
 }
})
test('R4 negative feedback tests one variable, then rolls back instead of looping',()=>{
 const input={funnel:{requests:14,quotes:3}},a=run(input,[first]),b=run(input,[a,first]),c=run(input,[b,a,first])
 assert.equal(a.variant,'value')
 assert.equal(b.variant,'proof')
 assert.equal(c.action,'stop')
 assert.equal(c.reason,'exhausted')
 assert.ok(c.strategy.ranked.find(x=>x.segment==='founder').priorMisses>=2)
})
test('R4 market evidence can change audience, not variant and audience simultaneously',()=>{
 const ranked=structuredClone(base.market.ranked)
 ranked[1].score=81
 const r=run({market:{ranked},funnel:{requests:2}},[first])
 assert.equal(r.segment,'operator')
 assert.equal(r.variant,first.variant)
 assert.equal(r.reason,'market_shift')
})
test('R4 incidents override acquisition, recovery is eligible only when safe',()=>{
 for(const input of [{stages:{core:'risk'}},{stages:{staff:'failed'}},{orders:{flags:1}},{orders:{unverified:1}},
   {orders:{stalled:1}},{success:{action:'repair_evidence'}},{success:{action:'evidence_unavailable'}}]){
   const r=run(input,[first]);assert.equal(r.action,'protect')
   assert.equal(r.strategy.distribution.site,false)
   assert.equal(run({},[r,first]).outcome,'resumed')
 }
 assert.equal(run({stages:{demand:'partial'}}).action,'stop')
})
test('R4 zero directory requests cannot override purchase evidence on a different path',()=>{
 assert.equal(run({orders:{paid:1}},[first]).reason,'prioritise_retention')
 assert.equal(run({funnel:{quotes:1,intents:1}},[first]).reason,'check_purchase_path')
})
test('R4 no automatic restart on unchanged external opportunity after empty windows',()=>{
 const ranked=structuredClone(base.market.ranked)
 ranked[0].score=60
 const prior=run({},[run({},[first]),first])
 assert.equal(run({market:{ranked}},[prior]).action,'stop')
})

test('R4+ unpaid pending checkout abandonment switches problem variant to value proof and holds once on value',()=>{
 const pivot=run({orders:{orders:1,pending:1,paid:0,delivered:0},funnel:{requests:5,quotes:0,intents:0}},[first])
 assert.equal(pivot.strategy.bottleneck,'checkout')
 assert.equal(pivot.action,'show')
 assert.equal(pivot.variant,'value')
 assert.equal(pivot.reason,'pending_checkout_value')
 const steady=run({orders:{orders:1,pending:1,paid:0,delivered:0},funnel:{requests:5,quotes:0,intents:0}},[pivot,first])
 assert.equal(steady.action,'hold')
 assert.equal(steady.variant,'value')
 assert.equal(steady.reason,'check_purchase_path')
})
