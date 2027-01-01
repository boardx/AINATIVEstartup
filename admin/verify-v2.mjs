// Run the exact dry-run bundle with workerd, synthetic Access and a fully intercepted browser.
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare'
import {generateKeyPair,SignJWT,exportJWK} from '../.local/gs-admin-v1/access-jwt/node_modules/jose/dist/webapi/index.js'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {modules,version} from '../.local/gs-admin-v2/views.mjs'
const scriptPath='.local/gs-admin-v2/bundle/v2-worker.js'
const output='planning/admin/v2/'
const digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const {privateKey,publicKey}=await generateKeyPair('RS256')
const key={...await exportJWK(publicKey),alg:'RS256',kid:'local-v2'}
const issuer='https://simulation-only.cloudflareaccess.com',owner='owner@example.invalid',audience='d'.repeat(64)
const base='https://global-startup.org/venturescope/admin',now=Math.floor(Date.now()/1000)
const bindings={GS_ADMIN_ENABLED:'identity-only',GS_ADMIN_UNTIL_MS:String(Date.now()+900000),GS_ADMIN_OWNER:owner,GS_ADMIN_ISSUER:issuer,GS_ADMIN_AUD:audience}
const issue=(patch={})=>new SignJWT({email:owner,type:'app',sub:'local',iat:now-10,nbf:now-10,exp:now+900,iss:issuer,aud:[audience],...patch})
 .setProtectedHeader({alg:'RS256',kid:key.kid}).sign(privateKey)
const jwt=await issue()
let intercepted=0,rejected=0
const runtime=new Miniflare(convertV4MiniflareOptions({modules:true,scriptPath,compatibilityDate:'2026-12-24',bindings,host:'127.0.0.1',
 outboundService:async req=>{
  if(req.method!=='GET'||req.url!==issuer+'/cdn-cgi/access/certs'){rejected++;return new Response(null,{status:403})}
  intercepted++
  return Response.json({keys:[key]})
 }}))
const checks=[],screens=[],nonces=new Set()
async function dispatch(url,token,method='GET'){
 const res=await runtime.dispatchFetch(url,{method,headers:{'Cf-Access-Authenticated-User-Email':owner,...(token?{'Cf-Access-Jwt-Assertion':token}:{})}})
 const body=await res.text()
 assert.match(res.headers.get('cache-control'),/no-store/)
 assert(!body.includes(owner)&&!body.includes(issuer)&&!body.includes(jwt))
 if(res.status===403)assert.equal(body,method==='HEAD'?'':'Forbidden')
 return {status:res.status,body,headers:Object.fromEntries(res.headers)}
}
async function probe(name,path,status,token=jwt,method='GET',host=base){
 const r=await dispatch(host+path,token,method)
 assert.equal(r.status,status,name)
 if(status===200&&path.startsWith('/api/'))assert.deepEqual(JSON.parse(r.body),{v:1,project_id:'global-startup',area:path.slice(5),state:'unknown',count:null})
 else if(status===200){
  const nonce=r.body.match(/<script nonce="(\w+)"/)?.[1]
  assert(nonce&&!nonces.has(nonce));nonces.add(nonce)
  assert.equal(r.body.match(/<section data-round=/g)?.length,20)
  assert(!r.body.includes('SYNTHETIC'))
  for(const directive of ['connect-src \'none\'','frame-ancestors \'none\'','form-action \'none\'','script-src \'nonce-'+nonce+'\'','style-src \'nonce-'+nonce+'\''])
   assert(r.headers['content-security-policy'].includes(directive))
  assert.equal(r.headers['x-content-type-options'],'nosniff')
  assert.equal(r.headers['referrer-policy'],'no-referrer')
 }
 checks.push(name)
}
let browser
try{
 await probe('anonymous + email header','/',403,null)
 await probe('anonymous API','/api/overview',403,null)
 for(const verb of ['HEAD','POST','PUT','DELETE','PATCH','OPTIONS'])await probe(verb,'/api/finance',403,jwt,verb)
 await probe('unknown path','/action',403)
 await probe('other project','/api/gtm?project=other',403)
 await probe('alias','/',403,jwt,'GET',base.replace('global-startup.org','example.workers.dev'))
 assert.equal(intercepted,0)
 await probe('fake','/',403,'fake')
 for(const [name,patch] of Object.entries({aud:{aud:['b'.repeat(64)]},mixed:{aud:[audience,'b'.repeat(64)]},owner:{email:'other@example.invalid'},expired:{exp:now-2},issuer:{iss:'https://other.cloudflareaccess.com'},service:{service_token_id:'test'}})){
   await probe(name,'/',403,await issue(patch))
 }
 await probe('root','',200)
 await probe('home','/',200)
 for(const area of modules)await probe(area,'/api/'+area,200)
 browser=await chromium.launch({channel:'chrome',headless:true})
 for(const width of [1440,1090,768,375,320]){
  const context=await browser.newContext({viewport:{width,height:920},serviceWorkers:'block'})
  const p=await context.newPage()
  p.setDefaultTimeout(25000)
  let authenticated=false
  const errors=[]
  p.on('pageerror',e=>errors.push(e.name))
  p.on('console',m=>{if(/Content Security Policy|Refused to/i.test(m.text()))errors.push('CSP')})
  await p.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url())
   if(r.method()!=='GET'||!([base,base+'/'].includes(u.origin+u.pathname)||modules.some(m=>u.origin+u.pathname===base+'/api/'+m))||u.search){errors.push('unapproved');return route.abort()}
   const reply=await dispatch(u.origin+u.pathname,authenticated?jwt:null)
   delete reply.headers['content-encoding']
   delete reply.headers['content-length']
   return route.fulfill(reply)
  })
  assert.equal((await p.goto(base)).status(),403)
  assert.equal(await p.locator('section').count(),0)
  authenticated=true
  assert.equal((await p.goto(base+'/#finance')).status(),200)
  await p.locator('article#finance:visible').waitFor()
  assert.equal(await p.locator('section').count(),20)
  for(const lang of ['en','zh']){
   if(lang==='zh')await p.click('#lang')
   assert.equal(await p.locator('html').getAttribute('lang'),lang)
   let views=0
   for(const area of modules){
    await p.click('nav a[href="#'+area+'"]')
    await p.locator('article#'+area+':visible').waitFor()
    assert.equal(await p.locator('article:visible').count(),1)
    assert.equal(await p.locator('nav a[aria-current]').getAttribute('href'),'#'+area)
    assert.equal(await p.locator('article:visible a.api').getAttribute('href'),'/venturescope/admin/api/'+area)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,lang+width+area)
    const n=await p.locator('article:visible section').count()
    assert.equal(await p.locator('article:visible section h2 span[lang="'+lang+'"]:visible').count(),n)
    views+=n
    if(area==='finance'){
     const [a,b]=await p.locator('.planner input').all()
     const income=async(x,y,expected)=>{
       await a.fill(x);await b.fill(y)
       assert.equal(await p.locator('#run').innerText(),expected)
     }
     await income('1','1','USD 20,268.00')
     await income('-1','0','—')
     await income('1.5','0','—')
     await income('100001','0','—')
     await income('','0','—')
     await income('269','20','USD 999,972.00')
     assert.equal(await p.locator('#fraction').textContent(),'<100%')
     await income('209','29','USD 1,017,612.00')
     assert.equal(await p.locator('#fraction').textContent(),'101.8%')
     if([1440,375].includes(width)){
       const scenario=p.locator('#finance details')
       if(!(await scenario.evaluate(e=>e.open)))await scenario.locator('summary').click()
       await p.evaluate(()=>{document.activeElement.blur();scrollTo(0,0)})
       assert.equal(await p.locator('aside').evaluate(e=>e.getBoundingClientRect().top),0)
       await p.screenshot({path:output+'local-'+width+'-'+lang+'.png',fullPage:true})
     }
    }
   }
   assert.equal(views,20)
   screens.push({width,lang,views})
  }
  await p.reload()
  assert.equal(await p.locator('html').getAttribute('lang'),'zh')
  assert.equal(await p.locator('#run').textContent(),'USD 0.00')
  await p.click('article:visible a.api')
  await p.waitForURL(base+'/api/audit')
  assert.equal(JSON.parse(await p.locator('body').innerText()).area,'audit')
  assert.deepEqual(errors,[])
  await context.close()
  console.log('Verified in English and Chinese',width)
 }
 assert(intercepted>=1)
 assert.equal(rejected,0)
 const proof={time:new Date().toISOString(),project_id:'global-startup',basis:'local workerd + synthetic Access, no network',version,
  manifest:digest('admin/foundation-v2.sha256'),bundle:digest(scriptPath),checks,screens,externalCalls:0,production:false}
 writeFileSync(output+'browser-'+version+'.json',JSON.stringify(proof,null,2))
 console.log({passed:checks.length,layouts:screens.length,views:screens.reduce((s,x)=>s+x.views,0)})
}finally{await browser?.close();await runtime.dispose()}

