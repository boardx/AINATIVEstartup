import test from 'node:test'
import assert from 'node:assert/strict'
import * as ui from '../public/handoff.js'
import {prices,allowances} from '../src/plans.ts'
import worker from '../src/index.ts'
import {readFileSync} from 'node:fs'

test('customer modules load via the mounted Worker asset paths without a session or a data write',async()=>{
  const seen=new Set()
  const env={ASSETS:{fetch(req){
    const path=new URL(req.url).pathname
    seen.add(path)
    return new Response(readFileSync(new URL('../public'+path,import.meta.url)),{headers:{'Content-Type':'text/javascript'}})
  }}}
  for(const path of ['/brief-provenance.js','/trial-prompts.js','/handoff.js','/trial-import.js','/launch-brief.js']){
    for(const method of ['GET','HEAD']){
      seen.clear()
      const res=await worker.fetch(new Request('https://global-startup.org/venturescope'+path,{method}),env,{})
      assert.equal(res.status,200,path)
      assert.deepEqual([...seen],[path])
      assert.equal(res.headers.get('Content-Type'),'text/javascript')
      if(method==='GET')assert.match(await res.text(),/export /)
    }
  }
})

const account={user:{id:'demo'},plan:'team',active:true,quota:24,used:24,billing:'test'}
test('the quote stays a volume estimate after sign-in, and the active allowance is separate',()=>{
 for(const [plan,n] of [['team',1],['team',24],['studio',25],['studio',240]]){
  const quote={plan,usd:prices[plan]/100,quota:allowances[plan]}
  assert(ui.consistentOffer(quote,n))
  for(const bad of [{usd:1},{quota:0},{plan:'other'},{usd:String(quote.usd)}])assert(!ui.consistentOffer({...quote,...bad},n))
  assert(!ui.consistentOffer(quote,plan==='team'?25:24))
 }
 for(const lang of [true,false]){
  assert.equal(ui.activePlan(null,lang),null)
  assert.equal(ui.activePlan({...account,active:false},lang),null)
  const full=ui.activePlan(account,lang)
  assert.equal(full.remaining,0)
  assert.match(full.text,/Team.*0.*24/)
  assert.doesNotMatch(full.text,/Studio|1,490/)
  assert.match(full.text,lang?/save to queue/i:/保存排队/)
  const next=ui.activePlan({...account,plan:'studio',quota:240,used:3,cancelAtEnd:true},lang)
  assert.equal(next.remaining,237)
  assert.match(next.text,/Studio.*237.*240/)
  assert.match(next.text,lang?/renewal is off/i:/已取消自动续费/)
 }
})
test('missing or conflicting quota cannot imply available attempts, a charge or an upgrade',()=>{
 for(const bad of [{used:'1'},{quota:240},{plan:'unverified'},{used:-1},{used:0.3}]){
  const info=ui.activePlan({...account,...bad})
  assert.equal(info.remaining,null)
  assert.match(info.text,/刷新账户/)
 }
 assert.equal(ui.activePlan({...account,used:47}).remaining,0)
})

const now=Date.parse('2026-12-27T18:00:00Z')
const midnight=Date.parse('2026-12-28T00:00:00Z')/1000
const queued={status:'queued',wait:{kind:'allowance',until:midnight}}
test('only backed and future wait states suppress aggressive polling, never another job',()=>{
 const retry={status:'queued',wait:{kind:'retry',until:now/1000+56}}
 for(const en of [false,true]){
   assert.match(ui.waitText(queued,en,now),/2026-12-28 00:00:00 UTC/)
   assert.match(ui.waitText(retry,en,now),/18:00:56 UTC/)
   assert.doesNotMatch(ui.waitText(retry,en,now),/quota|allowance|额度/)
   assert.doesNotMatch(ui.waitText({...queued,expires:midnight},en,now),/2026-12-28/)
 }
 assert.equal(ui.pollDelay([queued],8000,now),6*3600000)
 assert.equal(ui.pollDelay([queued,retry],8000,now),56000)
 assert.equal(ui.pollDelay([queued,{status:'running'}],8000,now),8000)
 for(const item of [{...queued,status:'delivered'},{...queued,status:'failed'}, {status:'queued'},
  {status:'queued',wait:{kind:'secret',until:midnight}},{status:'queued',wait:{kind:'allowance',until:midnight+86400}}]){
   assert.equal(ui.waitText(item,true,now),'')
   assert.equal(ui.pollDelay([item],8000,now),8000)
 }
 assert.equal(ui.waitText(queued,true,midnight*1000),'')
 assert.equal(ui.pollDelay([queued],20000,midnight*1000),20000)
})
