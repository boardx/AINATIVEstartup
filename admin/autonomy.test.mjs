import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPair,SignJWT,exportJWK} from '../.local/gs-admin-v1/access-jwt/node_modules/jose/dist/webapi/index.js'
import {modules} from '../.local/gs-admin-v2/views.mjs'
import {autonomySnapshot,readAutonomy} from './autonomy.mjs'
import {root,project} from './v2-adapter.mjs'
import worker,{page} from './v2-worker.mjs'
import {fixture} from '../test/autonomy-fixture.mjs'
import {status} from '../src/autonomy/adapter.ts'

const sec=Math.floor(Date.now()/1000)
const record={v:1,project_id:project,observed:sec,decisionAt:sec-3600,reviewAt:sec+86400,mode:'site',
 action:'show',segment:'operator',variant:'proof',outcome:'first',core:'ok',staff:'ok',demand:'idle',strategy:'applied'}
const nonce='d'.repeat(32)
const now=sec*1000
test('typed decision and scheduler evidence have independent clocks',()=>{
 assert.deepEqual(autonomySnapshot(record,now),record)
 assert.ok(autonomySnapshot({...record,observed:sec-300,decisionAt:sec-7*86400},now))
 for(const bad of [
  {observed:sec-301},{observed:sec+1},{decisionAt:sec+1},{decisionAt:sec-8*86400},
  {reviewAt:sec},{reviewAt:sec-1},{reviewAt:sec+8*86400},{observed:sec-1,decisionAt:sec},
  {reviewAt:0},{observed:String(sec)},{decisionAt:sec-0.5},{reviewAt:Number.MAX_SAFE_INTEGER},
  {project_id:'another'},{v:'1'},{mode:'observe'},{extra:'drop'}, {[Symbol('hidden')]:2}
 ])assert.equal(autonomySnapshot({...record,...bad},now),null)
 for(const key of Object.keys(record)){
  const missing={...record}
  delete missing[key]
  assert.equal(autonomySnapshot(missing,now),null)
  for(const v of ['constructor','__proto__',true,null,{},['ok'],'<script>private</script>'])
   assert.equal(autonomySnapshot({...record,[key]:v},now),null)
 }
 let calls=0
 const getter=Object.defineProperty({...record},'mode',{get(){calls++;return 'site'}})
 for(const raw of [null,[],getter,Object.create(record),Object.defineProperty({...record},'extra',{value:0})])
  assert.equal(autonomySnapshot(raw,now),null)
 assert.equal(calls,0)
})
test('only view 14 displays the bilingual record, no stale or extra fields',()=>{
 for(const patch of [
  {mode:'observe',action:'stage',segment:'investor',variant:'problem',outcome:'insufficient',strategy:'due'},
  {action:'protect',segment:'founder',variant:'value',outcome:'incident',core:'risk',staff:'failed',strategy:'blocked'},
  {action:'stop',core:'failed',staff:'idle',demand:'failed',outcome:'negative',strategy:'failed'},
  {action:'hold',outcome:'directional',demand:'ok',strategy:'idle'},
  {action:'stop',outcome:'changed',demand:'partial'},{outcome:'resumed'},{}
 ]){
  const html=page(nonce,null,null,{...record,...patch})
  const choice=html.match(/<section data-round="14"[^>]*>[\s\S]*?<\/section>/)?.[0]
  assert.equal(html.match(/data-autonomy=/g).length,1)
  assert.equal(html.match(/data-round="/g).length,20)
  assert.equal(html.match(/class="api"/g).length,9)
  for(const text of ['data-autonomy="verified"','Site strategy','站内策略','Decision time','下次复核','归因',
    new Date(sec*1000).toISOString().slice(0,19).replace('T',' ')+' UTC'])assert(choice.includes(text),text)
  assert.doesNotMatch(choice,/https?:|<form|<script|onclick|<iframe|<button/)
 }
 const unknown=page(nonce)
 assert.match(unknown,/data-autonomy="unknown"/)
 for(const raw of [{...record,observed:sec-1000},{...record,secret:'private'},{...record,variant:'<script>'},null])
  assert.equal(page(nonce,null,null,raw),unknown)
})
test('optional RPC reads once, fails closed on missing, malformed, thrown and timed-out status',async()=>{
 let calls=0
 const bound={autonomy(...args){assert.equal(args.length,0);calls++;return record}}
 assert.deepEqual(await readAutonomy({OPERATIONS:bound}),record)
 assert.equal(calls,1)
 for(const OPERATIONS of [undefined,{}, {autonomy:()=>null},{autonomy:()=>({})},
  {get autonomy(){throw Error('unavailable')}},{autonomy:async()=>{throw Error('unavailable')}},
  {autonomy:()=>new Promise(()=>{})}])assert.equal(await readAutonomy({OPERATIONS}),null)
})
test('only the RPC transport removes the exact runtime disposal marker without reading accessors',async()=>{
 let calls=0
 const fn=()=>{calls++}
 const read=raw=>readAutonomy({OPERATIONS:{autonomy:()=>raw}})
 const marked=(patch={})=>Object.defineProperty({...record},Symbol.dispose,
  {value:fn,enumerable:false,configurable:true,writable:true,...patch})
 const raw=marked()
 assert.equal(autonomySnapshot(raw),null)
 assert.deepEqual(await read(raw),record)
 for(const bad of [
  marked({value:1}),marked({enumerable:true}),marked({writable:false}),marked({configurable:false}),
  Object.defineProperty({...record},Symbol.dispose,{get:fn}),
  Object.defineProperty(marked(),'mode',{get:fn}),Object.assign(marked(),{project_id:'other'}),
  Object.assign(marked(),{observed:sec-310}),Object.defineProperty(marked(),Symbol('extra'),{value:1}),
  Object.defineProperty(marked(),'hidden',{value:'private'}),Object.create(marked())
 ])assert.equal(await read(bad),null)
 assert.equal(calls,0)
})
test('real project summary query projects a synthetic decision under SQLite query_only',async t=>{
 const {db,DB,policy,tick,now}=fixture(t)
 const env={OPERATIONS:{autonomy:()=>status(DB)}}
 assert.equal(await readAutonomy(env),null)
 policy()
 db.prepare("INSERT INTO gs_stages(tick,revision,core,demand,staff,strategy,recorded) VALUES(?,2,'ok','ok','idle','applied',?)").run(tick,now)
 db.prepare(`INSERT INTO gs_choices(tick,revision,parent,start_day,review_at,segment,variant,action,outcome,reason,payload)
   VALUES(?,2,0,?,?,'operator','proof','show','first','private-tag','{"internal":"do-not-share"}')`).run(tick,tick,tick+86400)
 db.exec('PRAGMA query_only=ON')
 const result=await readAutonomy(env)
 assert.deepEqual(result,{...record,observed:now,decisionAt:tick,reviewAt:tick+86400,demand:'ok',staff:'idle'})
 const html=page(nonce,null,null,result)
 assert.match(html,/计划展示/)
 assert.doesNotMatch(html,/private-tag|do-not-share/)
})
test('only signed local owner HTML uses the optional binding, never the nine project APIs',async t=>{
 const {privateKey,publicKey}=await generateKeyPair('RS256')
 const key={...await exportJWK(publicKey),alg:'RS256',kid:'isolated'}
 const issuer='https://autonomy-fixture.cloudflareaccess.com',owner='owner@example.invalid',aud='b'.repeat(64)
 const token=patch=>new SignJWT({email:owner,type:'app',sub:'fixture',iat:sec-5,nbf:sec-5,exp:sec+300,
   iss:issuer,aud:[aud],...patch}).setProtectedHeader({alg:'RS256',kid:key.kid}).sign(privateKey)
 // Intercept the offline fixture issuer. All other outbound traffic is rejected.
 let unexpected=0,reads=0,summary=0,broken=false
 t.mock.method(globalThis,'fetch',async url=>{
  if(String(url)===issuer+'/cdn-cgi/access/certs')return Response.json({keys:[key]})
  unexpected++
  throw Error('Unexpected outbound call')
 })
 const env={GS_ADMIN_ENABLED:'identity-only',GS_ADMIN_UNTIL_MS:now+600000,
  GS_ADMIN_OWNER:owner,GS_ADMIN_ISSUER:issuer,GS_ADMIN_AUD:aud,OPERATIONS:{
   summary(){summary++;return null},
   autonomy(...args){reads++;assert.equal(args.length,0);if(broken)throw Error('Fixture failure');return record}
  }}
 const jwt=await token({})
 const access=(suffix,proof=jwt,method='GET')=>worker.fetch(new Request('https://global-startup.org'+root+suffix,
   {method,headers:{'Cf-Access-Authenticated-User-Email':owner,...(proof?{'Cf-Access-Jwt-Assertion':proof}:{})}}),env)
 for(const req of [await access('',null),await access('',await token({email:'another@example.invalid'})),
  await access('',await token({aud:['a'.repeat(64)]})),await access('',await token({exp:sec-1})),
  await access('/api/autonomy'),await access('/autonomy'),await access('?project=other'),await access('',jwt,'POST')])
  assert.equal(req.status,403)
 assert.deepEqual([summary,reads],[0,0])
 for(const area of modules){
  const r=await access('/api/'+area)
  assert.equal(r.status,200)
  assert.deepEqual(await r.json(),{v:1,project_id:project,area,count:null,state:'unknown'})
 }
 assert.deepEqual([summary,reads],[9,0])
 for(const path of ['','/','']){
  const r=await access(path)
  assert.equal(r.status,200)
  assert.match(r.headers.get('cache-control'),/no-store/)
  assert.match(r.headers.get('content-security-policy'),/connect-src 'none'/)
  const body=await r.text()
  assert(body.includes('data-autonomy="'+(broken?'unknown':'verified')+'"'))
  assert.doesNotMatch(body,/Fixture failure|@example.invalid|autonomy-fixture/)
  assert(!body.includes(jwt))
  if(path==='/')broken=true
 }
 assert.deepEqual([summary,reads,unexpected],[12,3,0])
})
