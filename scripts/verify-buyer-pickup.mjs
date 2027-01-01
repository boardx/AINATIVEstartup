// Offline only. The site, inbox, passkey and all responses are in memory.
// --before is a reproduction using the archived public buyer.js only.
import {chromium} from 'playwright'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const before=process.argv.length===3&&process.argv[2]==='--before'
assert(before||process.argv.length===2,'No live mode')
const source=before?'.local/pickup-1228/buyer.before.js':'public/buyer.js'
const hash=createHash('sha256').update(readFileSync(source)).digest('hex')
if(before)assert.equal(hash,'9569ef74b3adf3679db7d87f8bcd77df933f7759da07a02cd3f11e45b2ca1e5c')
const origin='http://127.0.0.1:8943',base='/venturescope/',api=base+'api/'
const out='.local/pickup-1228/'
mkdirSync(out,{recursive:true})
const proof={before,hash,synthetic:true,external:0,unexpected:0,checkout:0,passed:false,runs:[]}
const owner={user:{id:'local-A',username:'Demo'},active:true,billing:'test',plan:'team',quota:24,used:1,status:'active'}
const guest={user:null,billing:'test',active:false,status:'none'}
const item={id:'local-brief',status:'delivered',question:'Example support project',created:1798300000,expires:1799800000,plan:'team',
  report:{engine:'fixture',time:'2026-12-27T08:00:00.000Z',matches:[],strategy:{position:'Check the decision maker.',workflow:'Review one task.',experiment:'Run the pilot.',pivot:'Verify the budget.'}}}
const mime={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml'}
async function exercise(browser,width,scenario){
 const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',locale:'en-US'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(5000)
 const r={width,scenario,loginRequests:0,accountReads:0,briefReads:0,errors:0,passed:false}
 proof.runs.push(r)
 const login=scenario==='login-503',expired=['session-expired','denied-html'].includes(scenario),stale=scenario==='stale'
 const unavailable=scenario==='account-503'
 let signedIn=!login,failure=!stale,other=false
 await page.addInitScript(()=>{
   class Credential {
     static parseRequestOptionsFromJSON(){return {}}
     static parseCreationOptionsFromJSON(){return {}}
   }
   Object.defineProperty(window,'PublicKeyCredential',{value:Credential})
   Object.defineProperty(navigator,'credentials',{value:{get:async()=>({toJSON:()=>({fixture:true})})}})
 })
 await ctx.routeWebSocket('**/*',s=>{proof.unexpected++;s.close()})
 page.on('pageerror',()=>r.errors++)
 await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname
   const json=(data,status=200)=>route.fulfill({json:data,status})
   if(url.origin!==origin)proof.external++
   if(p.includes('/billing/')||url.hostname.includes('stripe'))proof.checkout++
   if(url.origin===origin&&!url.search&&p.startsWith(base)){
     if(login&&req.method()==='POST'&&[api+'auth/login/options',api+'auth/login/verify'].includes(p)){
       r.loginRequests++
       if(p.endsWith('/verify'))signedIn=true
       return json({})
     }
     if(req.method()==='GET'){
       if(p===api+'account'){
         r.accountReads++
         if(failure&&unavailable)return json({},503)
         return json(!signedIn?guest:other?{...owner,user:{id:'local-B',username:'Second'}}:owner)
       }
       if(p===api+'briefs'&&signedIn){
         r.briefReads++
         if(failure&&scenario==='denied-html')return route.fulfill({status:403,contentType:'text/html',body:'Access denied'})
         if(failure)return json({error:expired?'Session expired.':'Inbox unavailable.'},expired?401:503)
         return json({items:other?[]:[item]})
       }
       const file=p===base+'buyer'?'buyer.html':p.slice(base.length)
       if(/^[a-z0-9-]+\.(?:css|js|html|svg)$/i.test(file)){
         return route.fulfill({body:readFileSync(file==='buyer.js'?source:'public/'+file),contentType:mime[file.split('.').pop()]+'; charset=utf-8'})
       }
     }
   }
   proof.unexpected++
   return route.abort()
 })
 try{
   const anchor=scenario==='checkout-return'?'#return':'#account'
   const entry=origin+base+'buyer'+anchor
   await page.goto(entry)
   if(login)await page.click('[data-act=login]')
   if(stale){
     await page.waitForSelector('[data-download]')
     failure=true
     await page.click('#refresh')
   }
   await page.waitForFunction(()=>!!document.querySelector('[data-inbox-retry]')||!!document.querySelector('#status')?.textContent)
   assert.equal(r.briefReads,stale?2:unavailable?0:1)
   assert.equal(r.loginRequests,login?2:0)
   r.showingLogin=await page.locator('[data-act=login]').isVisible()
   r.retry=await page.locator('[data-inbox-retry]').isVisible()
   r.staleReports=await page.locator('[data-download]').count()
   if(before){
     assert(r.showingLogin&&!r.retry)
     assert.equal(r.staleReports,0)
   }else if(expired){
     assert(r.showingLogin&&!r.retry)
     assert.equal(page.url(),entry)
     assert.equal(r.staleReports,0)
     assert.equal(await page.locator('#save,#checkout').count(),0)
   }else{
     assert(!r.showingLogin&&r.retry)
     assert.equal(r.staleReports,0)
     assert.equal(await page.locator('#register,#save,#checkout,[data-act=portal],[data-remove]').count(),0)
     assert.match(await page.innerText('#account'),unavailable?/couldn’t verify[\s\S]*do not pay again/i:/signed in[\s\S]*do not pay again/i)
     if(unavailable)assert.doesNotMatch(await page.innerText('#account'),/signed in/i)
     assert.equal(await page.locator('#reports').isVisible(),false)
     assert.equal(page.url(),entry)
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
     if(login)await page.locator('#account').screenshot({path:out+'retry-'+width+'.png'})
     const reads=r.briefReads,accounts=r.accountReads
     failure=false
     other=scenario==='changed-owner'
     await page.click('[data-inbox-retry]')
     await page.waitForSelector('#reports:not([hidden])')
     assert.equal(r.briefReads,reads+1)
     assert.equal(r.accountReads,accounts+1)
     assert.equal(r.loginRequests,login?2:0)
     assert.equal(await page.locator('#checkout,#save,[data-inbox-retry]').count(),0)
     assert.equal(await page.locator('[data-download]').count(),other?0:1)
     assert.equal((await page.innerText('#list')).includes(item.question),!other)
     assert(await page.evaluate(()=>{const box=document.querySelector('#reports h2').getBoundingClientRect();return box.top>=0&&box.bottom<innerHeight}))
     assert.equal(page.url(),entry)
     r.recovered=true
   }
   assert.equal(r.errors,0)
   r.passed=true
 }finally{await ctx.close()}
}
let browser
try{
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND']})
 for(const width of [375,1440])for(const scenario of (before?['login-503']:['login-503','checkout-return','stale','session-expired','denied-html','changed-owner','account-503']))await exercise(browser,width,scenario)
 assert.deepEqual([proof.external,proof.unexpected,proof.checkout],[0,0,0])
 proof.passed=true
}finally{
 await browser?.close()
 proof.checkedUTC=new Date().toISOString()
 writeFileSync(out+(before?'reproduced':'recovered')+'.json',JSON.stringify(proof,null,2)+'\n')
 console.log(proof.runs.filter(r=>r.passed).length, before?'reproductions':'offline recovery checks')
}
