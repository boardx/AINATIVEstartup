import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {runSyntheticProbe,syntheticExample} from '../src/nerve.ts'
import {scheduleProbe} from '../src/nerve-staging.ts'

const config=()=>({VO_ENV:'staging',VO_SYNTHETIC_ENABLED:'true',VO_LIVE_ENABLED:'false',
  VO_COLLECTOR_ORIGIN:'https://collector.invalid',VO_PROJECT_TOKEN:randomBytes(32).toString('hex')})
const ok=async()=>true
const ack=(accepted=2)=>Response.json({accepted,submitted:2,project:'global-startup'},{status:202})

test('production handler and wrangler configuration contain no observatory code or credentials',()=>{
  for (const path of ['src/index.ts','wrangler.jsonc']) {
    assert.doesNotMatch(readFileSync(new URL('../'+path,import.meta.url),'utf8'),/nerve|VO_PROJECT_TOKEN|VO_COLLECTOR_ORIGIN/i)
  }
})

test('off, live, mixed, missing secrets, different origins and invalid schedule have no side effects', async()=>{
  let called=0
  const inc=async()=>{called++;throw Error()}
  const options=config()
  for(const edit of [
    {VO_ENV:undefined},{VO_ENV:'production'},{VO_LIVE_ENABLED:'true'},{VO_LIVE_ENABLED:'1'},
    {VO_SYNTHETIC_ENABLED:'false'},{VO_SYNTHETIC_ENABLED:undefined},{VO_SYNTHETIC_ENABLED:true},
    {VO_PROJECT_TOKEN:undefined},{VO_PROJECT_TOKEN:'short'},{VO_PROJECT_TOKEN:'a'.repeat(33)+'\n'},
    {VO_PROJECT_TOKEN:'a'.repeat(161)}, {VO_COLLECTOR_ORIGIN:undefined},
    ...['http://collector.invalid','https://collector.invalid/redirect','https://attacker.invalid',
        'https://collector.invalid?query','https://u@collector.invalid','https://collector.invalid#hash']
        .map(VO_COLLECTOR_ORIGIN=>({VO_COLLECTOR_ORIGIN}))
  ]) {
    assert.equal((await runSyntheticProbe(inc,{...options,...edit},Date.now(),inc)).state,'disabled')
  }
  for(const at of [undefined,NaN,1.5,Date.now()-86401000,Date.now()+125000]) {
    assert.equal((await runSyntheticProbe(inc,options,at,inc)).state,'disabled')
  }
  let task
  scheduleProbe({waitUntil(t){task=t}},{},Date.now(),{},inc)
  assert.equal((await task).state,'disabled')
  assert.equal(called,0)
})

test('allowlist rejects metadata injection and raw values before serialization',()=>{
  const e={type:'heartbeat',status:'ok'}
  const invalid=['id','at','basis','v','project','source','session','token','url','ip','prompt','raw',
    'email','card','customer','status_text','amount_cents','html','dom','payment_id','toJSON']
  for (const key of invalid) assert.equal(syntheticExample([{...e,[key]:'not allowed'}]),null)
  let accessed=false
  for (const other of [null,undefined,false,[],Object.create(e),{type:'constructor'}, {type:'__proto__'},
    {type:'heartbeat'}, {...e,status:'accepted'}, {...e,status:['ok']},
    {type:'heartbeat',get status(){accessed=true;return 'ok'}},
    {type:'request',route:'https://example.invalid',status:'ok',duration_ms:0},
    {type:'journey',stage:'paid',route:'checkout',channel:'direct',session:'arbitrary'},
    {type:'web_vital',metric:'model',route:'other',duration_ms:12},
    {type:'delivery',status:'ok',duration_ms:1},
    {type:'cost',metric:'TTFB',amount_cents:2}]) assert.equal(syntheticExample([e,other]),null)
  assert.equal(accessed,false)
})

test('positive USD cents, bounded time, limited batches and anonymous synthetic sessions',()=>{
  for(const type of ['payment','refund','cost']){
    const obs=amount_cents=>({type,amount_cents,...(type==='cost'?{metric:'model'}:{})})
    for (const cents of [0,-1,1.01,'19900',1e8+1,null,NaN,Infinity]) assert.equal(syntheticExample([obs(cents)]),null)
    for (const cents of [1,1e8]) assert.equal(syntheticExample([obs(cents)]).events[0].amount_cents,cents)
  }
  for (const duration_ms of [-1,0.5,3600001,null]) assert.equal(syntheticExample([{
    type:'agent_run',stage:'activation',status:'blocked',duration_ms}]),null)
  const sample={type:'journey',route:'landing',channel:'organic',stage:'visit'}
  assert.equal(syntheticExample([]),null)
  assert.equal(syntheticExample(Array(21).fill(sample)),null)
  const {events}=syntheticExample(Array(20).fill(sample))
  assert.equal(events.length,20)
  assert.equal(new Set(events.map(e=>e.id)).size,20)
  assert(events.every(e=>e.basis==='synthetic' && e.session===events[0].session))
  assert.notEqual(events[0].session,syntheticExample([sample]).events[0].session)
})

test('health errors use only two synthetic enums. Scheduling never falls into operations',async()=>{
  const seen=[]
  let task
  const ctx={waitUntil(t){task=t}}
  const env={READ_LIMIT:{limit:()=>({success:false})},DB:{prepare:()=>{throw Error('no writes')}}}
  const sent=async req=>{seen.push(await req.json());return ack()}
  scheduleProbe(ctx,env,Date.now(),config(),sent)
  assert.equal((await task).state,'acknowledged')
  await runSyntheticProbe(sent,config(),Date.now(),async()=>{throw Error('private')})
  assert.equal(seen.length,2)
  for (const {events} of seen) {
    assert.deepEqual(events.map(e=>e.type),['heartbeat','request'])
    assert(events.every(e=>e.basis==='synthetic'&&e.status==='error'))
    assert.deepEqual(Object.keys(events[0]).sort(),['at','basis','id','status','type','v'])
    assert.deepEqual(Object.keys(events[1]).sort(),['at','basis','duration_ms','id','route','status','type','v'])
    assert.equal(events[1].route,'other')
  }
})

test('finite transport retries preserve bytes and stable IDs across scheduled replays',async()=>{
  const sent=[]
  const at=Date.now()
  const transport=async req=>{
    assert.equal(req.redirect,'error')
    sent.push(await req.text())
    if (sent.length===1) throw Error('transport error')
    return sent.length===2 ? new Response(null,{status:503}) : ack(0)
  }
  const result=await runSyntheticProbe(transport,config(),at,ok)
  assert.deepEqual(result,{state:'acknowledged',attempts:3,accepted:0,dropped:0})
  assert.equal(new Set(sent).size,1)
  const ids=i=>JSON.parse(sent[i]).events.map(e=>e.id)
  await runSyntheticProbe(transport,config(),at,ok)
  await runSyntheticProbe(transport,config(),at+1,ok)
  assert.deepEqual(ids(0),ids(3))
  assert.notDeepEqual(ids(0),ids(4))
})

test('no retry on quota, malformed receipt, redirect or credential rejection',async()=>{
  for(const response of [new Response(null,{status:429}),new Response(null,{status:401}),
    Response.redirect('https://example.invalid'),ack(3),ack(-1),ack('2'),
    Response.json({accepted:2,submitted:2,project:'other'},{status:202}),
    Response.json({accepted:2,submitted:2,project:'global-startup',junk:'a'.repeat(1024)},{status:202}),
    new Response('invalid',{status:202,headers:{'Content-Type':'application/json'}})]) {
    const result=await runSyntheticProbe(async()=>response,config(),Date.now(),ok)
    assert.deepEqual(result,{state:'dropped',attempts:1,accepted:0,dropped:2})
  }
})

test('collector outage has a finite loss counter without propagating errors',async()=>{
  const result=await runSyntheticProbe(async()=>{throw Error('private')},config(),Date.now(),ok)
  assert.deepEqual(result,{state:'dropped',attempts:3,accepted:0,dropped:2})
})

test('bounded deadlines cover a stuck health dependency and a non-cooperating transport',async()=>{
  let requestSignal,healthSignal,statuses
  const stalled=()=>new Promise(()=>{})
  const read=runSyntheticProbe(async req=>{
    statuses=(await req.json()).events.map(e=>e.status)
    return ack()
  },config(),Date.now(),signal=>{healthSignal=signal; return stalled()})
  const send=runSyntheticProbe(async req=>{requestSignal=req.signal; return stalled()},config(),Date.now(),ok)
  const [healthResult,sendResult]=await Promise.all([read,send])
  assert.equal(healthResult.state,'acknowledged')
  assert.deepEqual(statuses,['error','timeout'])
  assert.equal(healthSignal.aborted,true)
  assert.deepEqual(sendResult,{state:'dropped',attempts:1,accepted:0,dropped:2})
  assert.equal(requestSignal.aborted,true)
})
