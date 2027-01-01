import assert from 'node:assert/strict'
import {writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {generateKeyPair,SignJWT,exportJWK,createLocalJWKSet} from '../.local/gs-admin-v1/access-jwt/node_modules/jose/dist/webapi/index.js'
import {createPanel} from './panel.mjs'
import prod from './worker.mjs'
import {projectSnapshot,order} from '../scripts/admin-reader.mjs'
import {modules} from '../.local/gs-admin-v1/sdk.mjs'
assert.deepEqual(order,modules)
const now=Math.floor(Date.now()/1000), at=s=>new Date(s*1000).toISOString().replace('T',' ').slice(0,19)
const cfg={host:'global-startup.org',project:'global-startup',role:'owner',active:true,validUntil:Date.now()+60000,
 owner:'owner@example.invalid',issuer:'https://synthetic-only.cloudflareaccess.com',audience:'a'.repeat(64)}
const base='https://global-startup.org/venturescope/admin'
const snapshot=(t=now)=>projectSnapshot({at_utc:at(t),delivered:2,saved_intent:8,signed_paid:1,failing_sources:0},
 {funnel:{active:4,checked_utc:at(t)},'mail-summary':{observed_utc:at(t),needs_review:3}})
const {publicKey,privateKey}=await generateKeyPair('RS256')
const other=await generateKeyPair('RS256')
const jwks=createLocalJWKSet({keys:[{...await exportJWK(publicKey),alg:'RS256',kid:'local'}]})
const sign=(change={},key=privateKey,kid='local')=>new SignJWT({type:'app',sub:'test',email:cfg.owner,iss:cfg.issuer,aud:[cfg.audience],nbf:now-30,iat:now-30,exp:now+240,...change}).setProtectedHeader({alg:'RS256',kid}).sign(key)
const valid=await sign()
const request=(path='/',token=valid,method='GET',url=base)=>new Request(url+path,{method,headers:{'Cf-Access-Authenticated-User-Email':cfg.owner,'Cookie':'customer=fake',...(token?{'Cf-Access-Jwt-Assertion':token}:{})}})
const panel=(config={},rows=snapshot())=>createPanel({...cfg,...config},rows,()=>jwks)
const app=panel()
const passed=[]
async function check(name,req,code,handler=app){
 const res=await handler.fetch(req)
 assert.equal(res.status,code,name)
 assert.match(res.headers.get('Cache-Control'),/no-store/)
 const body=await res.text()
 assert(!body.includes(cfg.owner)&&!body.includes(valid)&&!body.includes(cfg.issuer))
 if(code===403)assert.equal(body,'Forbidden')
 passed.push(name)
 return body
}
for(const [name,patch] of Object.entries({issuer:{iss:'https://another.cloudflareaccess.com'},aud:{aud:['b'.repeat(64)]},
 mixedAud:{aud:[cfg.audience,'b'.repeat(64)]},missingAud:{aud:undefined},service:{service_token_id:'test'},cn:{common_name:'test'},
 type:{type:'org'},email:{email:'customer@example.invalid'},sub:{sub:''},expired:{exp:now-2},early:{nbf:now+80},
 future:{iat:now+80},missingExp:{exp:undefined},missingNbf:{nbf:undefined}}))
 await check(name,request('/',await sign(patch)),403)
await check('different signing key',request('/',await sign({},other.privateKey)),403)
await check('unknown kid',request('/',await sign({},privateKey,'other')),403)
await check('customer + forged email',request('/',null),403)
await check('unverified api',request('/api/overview',null),403)
await check('fake token',request('/','fake'),403)
for(const method of ['HEAD','POST','DELETE','PATCH','OPTIONS','PUT'])await check(method,request('/api/overview',valid,method),403)
for(const path of ['/api/unknown','/api/gtm/','/api/overview?project=other','/index.html','/api/support/close','/api/%61gents','/api/audit?write=1'])await check(path,request(path),403)
for(const url of [base.replace('https:','http:'),base.replace(cfg.host,'alt.workers.dev'),base.replace('/venturescope','')])await check(url,request('/',valid,'GET',url),403)
for(const [key,value] of Object.entries({validUntil:Date.now()-1,project:'sharex',owner:'',active:false,role:'agent',host:'alt.workers.dev'}))
 await check('config '+key,request(),403,panel({[key]:value}))
await check('production unconfigured',request(),403,{fetch:req=>prod.fetch(req,{})})
await check('cross-project data',request(),403,panel({},[{...snapshot()[0],project_id:'other'}]))
await check('wrong metric',request(),403,panel({},[{...snapshot()[0],metric:'other'}]))
await check('duplicate row',request(),403,panel({},[...snapshot(),snapshot()[0]]))
for(const [i,area] of modules.entries()){
 const row=snapshot()[i]
 const data=JSON.parse(await check('module '+area,request('/api/'+area),200))
 assert.deepEqual(data,{v:1,project_id:cfg.project,area,state:row.state,count:row.count})
}
for(const [name,rows] of Object.entries({stale:snapshot(now-301),ahead:snapshot(now+90),absent:[],negative:[{...snapshot()[0],count:-1}]})){
 const d=JSON.parse(await check(name,request('/api/overview'),200,panel({},rows)))
 assert.equal(d.state,'unknown');assert.equal(d.count,null)
}
for(const path of ['','/']){
 const body=await check('home '+path,request(path),200)
 assert.equal(body.match(/<section>/g).length,9)
 assert.match(body,/模拟数据/);assert.doesNotMatch(body,/<script|<form|<iframe|<a |<img|http:|https:/)
}
const screens=[]
if(process.argv.includes('--browser')){
 const {chromium}=await import('playwright')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  for(const width of [1440,375]){
   const page=await browser.newPage({viewport:{width,height:950},serviceWorkers:'block'})
   let signed=false
   const blocked=[]
   await page.route('**/*',async route=>{
    const u=route.request().url()
    if(u!==base+'/'){blocked.push('unexpected');return route.abort()}
    const res=await app.fetch(request('/',signed?valid:null))
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})
   })
   assert.equal((await page.goto(base+'/')).status(),403)
   assert.equal(await page.locator('section').count(),0)
   signed=true
   assert.equal((await page.reload()).status(),200)
   assert.equal(await page.locator('section').count(),9)
   assert.equal(await page.locator('strong.fresh').count(),6)
   assert.equal(await page.locator('button,input,form,a,script').count(),0)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
   assert.equal(await page.locator('article').evaluate(e=>getComputedStyle(e).display),'grid')
   await page.screenshot({path:'planning/admin/local-'+width+'.png',fullPage:true})
   assert.deepEqual(blocked,[])
   screens.push(width)
   await page.close()
  }
 }finally{await browser.close()}
}
const hashes=Object.fromEntries(['admin/worker.mjs','admin/panel.mjs','admin/verify.mjs','scripts/admin-reader.mjs','.local/gs-admin-v1/sdk.mjs','.local/gs-admin-v1/access-jwt/adapter.mjs','.local/gs-admin-v1/access-jwt/package-lock.json'].map(f=>[f,createHash('sha256').update(readFileSync(f)).digest('hex')]))
const result={time:new Date().toISOString(),project:cfg.project,mode:'local synthetic only',foundation:'1.0.0',access:'1.0.1',tests:passed.length,passed,screens,realIdentity:false,liveCollection:false,hashes}
writeFileSync('planning/admin/'+(screens.length?'browser':'signed')+'.json',JSON.stringify(result,null,2))
console.log(result.mode,passed.length,screens)

