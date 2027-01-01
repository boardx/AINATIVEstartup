import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {fixtureThreads,LifecycleFixture} from '../mail/lifecycle.ts'

const t=10000, day=86400000
const event=(kind='report',n=1)=>({project:'global-startup',recipient:'fixture-buyer',event:'fixture-evt-'+n,kind,locale:'zh'})
const verified={owner:'fixture-buyer',requested:true,verifiedAccount:true,registered:true,signedPaidInvoice:true,
  subscriptionActive:true,ready:true,originalSender:true,authenticated:true,risk:'safe'}
const opted={...verified,doubleOptIn:true,confirmedAt:t-1}
function start(){
  const f=new LifecycleFixture()
  f.enabled=true
  return f
}
test('E1 remains offline, disabled by default, synthetic only and disconnected from production',()=>{
  const f=new LifecycleFixture()
  const k=f.queue(event(),verified,t)
  assert.equal(f.attempt(k,verified,t,'accepted'),'pending')
  assert.equal(f.aggregate().attempts,0)
  assert.throws(()=>f.queue({...event(),recipient:'buyer@example.test'},verified,t))
  assert.throws(()=>f.queue({...event(),project:'other'},verified,t))
  assert.throws(()=>f.queue({...event(),body:'private'},verified,t))
  assert.throws(()=>f.queue(event(),{...verified,owner:'fixture-b'},t))
  for(const file of ['worker','answers','research','consultation'])
    assert.doesNotMatch(readFileSync(new URL('../mail/'+file+'.ts',import.meta.url),'utf8'),/lifecycle/)
  assert.doesNotMatch(readFileSync(new URL('../mail/lifecycle.ts',import.meta.url),'utf8'),/fetch\(|\.send\(|\.reply\(/)
})
test('the same event has one recipient and one attempt regardless of redelivery',()=>{
  const f=start(),k=f.queue(event(),verified,t)
  assert.equal(f.queue(event(),verified,t+1),k)
  assert.throws(()=>f.queue({...event(),recipient:'fixture-b'},{...verified,owner:'fixture-b'},t))
  assert.throws(()=>f.queue(event('membership'),verified,t))
  assert.equal(f.attempt(k,verified,t,'accepted'),'accepted')
  f.attempt(k,verified,t+10000,'accepted')
  assert.equal(f.aggregate().attempts,1)
})
test('verified events and ownership are checked at enqueue and before every attempt',()=>{
  for(const [kind,missing] of [['welcome','registered'],['membership','signedPaidInvoice'],['report','requested'],
    ['report','ready'],['report','subscriptionActive'],['report','verifiedAccount']]){
    const f=start(),proof={...verified,[missing]:false}
    assert.equal(f.inspect(f.queue(event(kind),proof,t)).state,'blocked')
    const k=f.queue(event(kind,2),verified,t)
    assert.equal(f.attempt(k,proof,t,'accepted'),'blocked')
    assert.equal(f.inspect(k).attempts,0)
  }
  const f=start(),k=f.queue(event(),verified,t)
  assert.equal(f.attempt(k,{...verified,alreadyCompleted:true},t,'accepted'),'blocked')
})
test('untrusted groups, alternate senders, automated loops and risky requests never trigger sending',()=>{
  for(const patch of [{group:true},{originalSender:false},{authenticated:false},{automated:true},
    {risk:'injection'},{risk:'refund'},{risk:'fraud'},{risk:'unknown'},{risk:'privacy'},{noContact:true}]){
    const f=start(),k=f.queue(event('support'),{...verified,...patch},t)
    f.attempt(k,verified,t,'accepted')
    assert.equal(f.aggregate().attempts,0)
    if(patch.risk)assert.equal(f.inspect(k).ticket,'escalated')
  }
})
test('a complaint cancels marketing, leaves an escalated ticket and accepts only a safe confirmation',()=>{
  const f=start()
  f.mockMarketing=true
  const a=f.queue(event('marketing'),opted,t)
  const b=f.queue(event('complaint',2),verified,t)
  assert.equal(f.inspect(a).state,'blocked')
  assert.equal(f.inspect(b).ticket,'escalated')
  assert.equal(f.attempt(b,verified,t,'accepted'),'accepted')
  assert.equal(f.ticket(b,'close',false),false)
  assert(f.ticket(b,'close',true))
  assert(f.ticket(b,'reopen',true))
  assert.equal(f.inspect(b).ticket,'reopened')
  assert.equal(f.inspect(b).state,'accepted')
})
test('marketing requires a separate mock adapter, opt-in, weekly spacing and a monthly cap',()=>{
  const f=start()
  assert.equal(f.inspect(f.queue(event('marketing'),opted,t)).state,'blocked')
  f.mockMarketing=true
  assert.equal(f.inspect(f.queue(event('marketing',2),verified,t)).state,'blocked')
  for(const d of [0,1,7,14,21,28]){
    const now=t+d*day,k=f.queue(event('marketing',10+d),opted,now)
    assert.equal(f.attempt(k,opted,now,'accepted'),[1,28].includes(d)?'blocked':'accepted')
  }
  const k=f.queue(event('marketing',50),opted,t+50*day)
  assert.equal(f.attempt(k,verified,t+50*day,'accepted'),'blocked')
})
test('unsubscribe cancels a queued retry but preserves the requested report',()=>{
  const f=start()
  f.mockMarketing=true
  const a=f.queue(event('marketing'),opted,t),b=f.queue(event('report',2),verified,t)
  f.attempt(a,opted,t,'rate_limited',0)
  f.unsubscribe(opted.owner)
  assert.equal(f.attempt(a,opted,t+10000,'accepted'),'blocked')
  assert.equal(f.attempt(b,verified,t,'accepted'),'accepted')
  assert.equal(f.inspect(a).attempts,1)
})
test('only explicit temporary rejections retry. Total attempts are bounded and ambiguous results stop',()=>{
  const f=start(),k=f.queue(event(),verified,t)
  assert.equal(f.attempt(k,verified,t,'transient',0.5),'retry')
  assert.equal(f.inspect(k).due,t+1250)
  f.attempt(k,verified,t+100,'accepted')
  assert.equal(f.inspect(k).attempts,1)
  assert.equal(f.attempt(k,verified,t+1250,'rate_limited',0),'retry')
  assert.equal(f.inspect(k).due,t+3250)
  assert.equal(f.attempt(k,verified,t+3250,'transient'),'failed')
  assert.equal(f.attempt(k,verified,t+9000,'accepted'),'failed')
  for(const reason of ['uncertain','failed','rejected']){
    const g=start(),b=g.queue(event(),verified,t)
    g.attempt(b,verified,t,reason)
    assert.equal(g.attempt(b,verified,t+40000,'accepted'),reason)
    assert.equal(g.inspect(b).attempts,1)
  }
})
test('authenticated bounce, complaint or provider rejection suppresses outstanding and future messages',()=>{
  for(const status of ['bounced','complained','rejected']){
    const f=start(),k=f.queue(event(),verified,t),pending=f.queue(event('support',2),verified,t)
    f.attempt(k,verified,t,'accepted')
    assert(!f.provider(k,status,false,t+1))
    assert(f.provider(k,status,true,t+2))
    assert.equal(f.inspect(pending).state,'blocked')
    assert.equal(f.inspect(f.queue(event('welcome',3),verified,t+3)).state,'blocked')
    assert(!f.provider(k,'delivered',true,t+4))
  }
})
test('delivery is separate from readback or sale. The local trace excludes identities and content',()=>{
  const f=start(),k=f.queue(event(),verified,t)
  f.attempt(k,verified,t+100,'accepted')
  assert.equal(f.aggregate().delivered,0)
  assert(f.provider(k,'queued',true,t+101))
  assert(f.provider(k,'delivered',true,t+102))
  assert(!f.provider(k,'read',true,t+103))
  assert(!f.provider(k,'queued',true,t+104))
  const a=f.aggregate()
  assert.equal(a.delivered,1)
  assert.equal(a.p95ms,100)
  assert.equal(a.verifiedRead,null)
  assert.equal(a.realRevenue,null)
  assert.doesNotMatch(JSON.stringify(a),/fixture-buyer|fixture-evt|@|https?:/)
})
test('ticket capabilities bind project, ticket and recipient, expire and can only be claimed once',async()=>{
  const signer=await fixtureThreads(),e=event('support'),token=await signer.issue(e,t)
  for(const change of [{project:'other'},{event:'fixture-2'},{recipient:'fixture-2'},{kind:'complaint'}])
    assert.equal(await signer.claim({...e,...change},token,t+1),false)
  assert.equal(await signer.claim(e,token,t+day),false)
  assert.equal(await signer.claim(e,{...token,expires:t+2*day},t+1),false)
  const raced=await Promise.all([signer.claim(e,token,t+1),signer.claim(e,token,t+1)])
  assert.deepEqual(raced.sort(),[false,true])
})
