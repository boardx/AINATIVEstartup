// Local only. Judge the visible area before any post-submit click or scrolling.
// Renders the Worker and customer-facing assets against public SQLite snapshots.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {chromium} from 'playwright'
import {firstUsersExample} from '../public/trial-prompts.js'

const before=process.argv[2]==='--before'
assert(process.argv.length===(before?3:2),'No live mode')
const stage=before?'before':'after'
const dir='.local/sample-1228/'+stage+'/'
mkdirSync(dir,{recursive:true})
const origin='http://127.0.0.1:8851',prefix='/venturescope',api=prefix+'/api/'
const verification={'X-GS-Verification':'public-check'}
const css=readFileSync(before?'planning/reach/sample-1228/briefs.before.css':'public/briefs.css')
const proof={stage,localOnly:true,guest:true,synthetic:true,external:0,blocked:0,posts:0,runs:[],
 css:createHash('sha256').update(css).digest('hex'),passed:false}
if(before)assert.equal(proof.css,'e6a9d45e9ace9b6e29e901e832078818d65df5d5c535b47cc3ac3b0dcdd127f5')
globalThis.fetch=async()=>{proof.external++;throw Error('No network')}
globalThis.caches={default:{match:async()=>null,put:async()=>{}}}
const {default:worker}=await import('../src/index.ts')
const db=new DatabaseSync('exports/venturescope.sqlite',{readOnly:true})
db.exec("CREATE TEMP TABLE syncs(id INTEGER,finished TEXT,state TEXT,seen INTEGER,added INTEGER); ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS snap; PRAGMA query_only=ON")
const DB={prepare(sql,...args){return {bind:(...params)=>DB.prepare(sql,...params),
 first:()=>db.prepare(sql).get(...args),all:()=>({results:db.prepare(sql).all(...args)})}}}
const limit={limit:async()=>({success:true})}
const mime={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml'}
const ASSETS={async fetch(req){
 const path=new URL(req.url).pathname
 const file=path==='/'?'/index.html':path
 assert.match(file,/^\/[\w-]+\.(?:css|js|svg|html)$/)
 return new Response(file==='/briefs.css'?css:readFileSync('public'+file),{headers:{'Content-Type':mime[file.split('.').pop()]+'; charset=utf-8'}})
}}
const env={DB,ASSETS,READ_LIMIT:limit,WRITE_LIMIT:limit}
async function visible(page,selectors){
 return page.evaluate(async selectors=>{
   await document.fonts.ready
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
   return Object.fromEntries(Object.entries(selectors).map(([key,s])=>{
     const node=document.querySelector(s),rect=node.getBoundingClientRect()
     const covered=[.1,.5,.9].some(k=>{
       const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height*k)
       return !node.contains(hit)
     })
     return [key,{top:Math.floor(rect.top),bottom:Math.ceil(rect.bottom),visible:!covered&&rect.height>0&&rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth+1}]
   }))
 },selectors)
}
const shotWidths=[320,375,1440]
async function check(browser,width,height,volume){
 const run={width,height,volume,previews:0,errors:0,passed:false}
 proof.runs.push(run)
 const context=await browser.newContext({viewport:{width,height},locale:'zh-CN',serviceWorkers:'block',extraHTTPHeaders:verification})
 const page=await context.newPage()
 page.setDefaultTimeout(7200)
 page.on('pageerror',()=>run.errors++)
 const question=firstUsersExample+(volume>1?'请按相同报价比较两组。':'')
 let manual=false
 await context.routeWebSocket('**/*',s=>{proof.blocked++;s.close()})
 await context.route('**/*',async route=>{
   const r=route.request(),url=new URL(r.url()),path=url.pathname
   try{
     if(url.origin!==origin)proof.external++
     assert.equal(url.origin,origin)
     assert.equal(r.headers()['x-gs-verification'],'public-check')
     assert(!decodeURIComponent(url.href).includes('访谈'))
     if(r.method()!=='GET'){
       assert(manual)
       assert.equal(r.method(),'POST')
       assert.equal(path,api+'briefs/preview')
       const body=r.postDataJSON()
       assert.deepEqual([body.question,body.volume,body.buyer],[question,volume,'exploring'])
       assert.equal(++run.previews,1)
       proof.posts++
     }else if(path===api+'account')return route.fulfill({json:{user:null,active:false}})
     else if(path.includes('/api/'))assert([api+'companies',api+'health'].includes(path))
     const req=new Request(url,{method:r.method(),headers:{...verification,origin,'content-type':'application/json'},body:r.postData()})
     const res=path==='/'?await ASSETS.fetch(req):await worker.fetch(req,env,{waitUntil(){}})
     assert.equal(res.status,200)
     return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())})
   }catch{proof.blocked++;return route.abort()}
 })
 try{
  await page.goto(origin+'/')
  await page.locator('a[href="/venturescope/research/first-users/"]').first().click()
  const link='.hero a[href="/#briefs/first-users"]'
  await page.waitForSelector(link)
  const terms=await page.innerText('.first-terms')
  assert.match(terms,/免费.*无需登录[\s\S]*199.*24.*含重试.*自动续费.*可取消/)
  run.guide=await visible(page,{cta:link})
  assert(run.guide.cta.visible)
  await page.click(link)
  await page.waitForURL(origin+'/#briefs')
  await page.waitForSelector('#brief-question')
  const submit='#brief-form [type=submit]'
  run.form=await visible(page,{submit})
  run.questionClipped=await page.locator('#brief-question').evaluate(t=>t.scrollHeight>t.clientHeight+1)
  assert.equal(await page.inputValue('#brief-question'),firstUsersExample)
  assert.equal(run.previews,0)
  assert.equal(await page.locator('#brief-order,[data-member=login],[data-brief-pay],.bf-price').count(),0)
  if(volume!==1){
    await page.fill('#brief-question',question)
    await page.fill('#brief-form [name=volume]',String(volume))
  }
  if(shotWidths.includes(width))await page.screenshot({path:dir+'form-'+width+'.png'})
  manual=true
  const [res]=await Promise.all([page.waitForResponse(origin+api+'briefs/preview'),page.click(submit)])
  manual=false
  const q=await res.json()
  assert.deepEqual([q.plan,q.usd,q.quota,q.qualified,q.guideKey],volume>24?['studio',1490,240,false,'support-interviews']:['team',199,24,false,'support-interviews'])
  await page.waitForSelector('#brief-quote .bf-price')
  const card=page.locator('#brief-quote')
  run.quote=await visible(page,{focus:'#brief-quote h3 + p',price:'.bf-price',limits:'[data-trial-limits]',value:'[data-trial-value]',example:'[data-case=support-interviews] summary'})
  if(shotWidths.includes(width))await page.screenshot({path:dir+'quote-'+width+'.png'})
  assert.equal(await page.evaluate(()=>document.activeElement.id),'brief-quote')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  assert.equal(page.url(),origin+'/#briefs')
  assert((await card.innerText()).includes(q.focus))
  assert.match(await card.locator('.bf-price').innerText(),volume>24?/Studio[\s\S]*1,490/:/Team[\s\S]*199/)
  assert.match(await card.locator('[data-trial-limits]').innerText(),new RegExp('一个账户.*'+q.quota+' 次.*含重试.*UTC'))
  assert.match(await card.locator('[data-trial-value]').innerText(),/免费预览[\s\S]*订阅后[\s\S]*访谈提纲[\s\S]*对照表/)
  assert.equal(new Set(q.examples.map(m=>m.source)).size,3)
  const sources=await card.locator('.bf-company a').evaluateAll(list=>list.map(a=>a.getAttribute('href')))
  assert.deepEqual(sources,q.examples.map(m=>m.source))
  assert(sources.every(h=>h.startsWith('https://')))
  run.verifiedSources=sources.length
  assert.equal(await page.locator('#brief-order,[data-brief-pay],[data-member=login]').count(),0)
  // Check native focus traversal after capturing the untouched viewport.
  const sample='[data-case=support-interviews] summary'
  await page.keyboard.press('Tab')
  assert(await card.locator('[data-brief-edit]').evaluate(b=>b===document.activeElement))
  for(let n=0;n<3;n++){
    await page.keyboard.press('Tab')
    assert(await card.locator('.bf-company a').nth(n).evaluate(a=>a===document.activeElement))
  }
  for(let n=0;n<4;n++){
    await page.keyboard.press('Tab')
    if(await card.locator(sample).evaluate(b=>b===document.activeElement))break
  }
  assert(await card.locator(sample).evaluate(b=>b===document.activeElement),'Sample not reachable by Tab')
  await page.keyboard.press('Enter')
  assert(await card.locator('[data-case=support-interviews]').evaluate(d=>d.open))
  run.keyboardChecked=true
  assert.equal(await card.locator('[data-case=support-interviews] tbody td').count(),8)
  assert((await card.locator('[data-case=support-interviews] tbody td').allTextContents()).every(t=>t==='—'))
  await card.locator('a.primary[href="#plans/briefs"]').click()
  await page.waitForSelector('[data-member=login]')
  assert.equal(page.url(),origin+'/#plans/briefs')
  assert.equal(run.previews,1)
  assert.equal(run.errors,0)
  run.protectedSave=true
  run.plan=q.plan
  run.passed=true
 }finally{await context.close()}
}
let browser
try{
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND']})
 for(const args of [[375,812,1],[1440,900,1],[390,844,25],[768,1024,24],[1280,720,25],[320,640,1]])await check(browser,...args)
 assert.deepEqual([proof.external,proof.blocked,proof.posts],[0,0,6])
 proof.visibleCounts=Object.fromEntries(['focus','price','limits','value','example'].map(key=>[key,proof.runs.filter(r=>r.quote[key].visible).length]))
 if(!before){
   for(const key of ['focus','price','limits','value'])assert.equal(proof.visibleCounts[key],6,key+' outside initial quote viewport')
   for(const run of proof.runs){
     assert(run.form.submit.visible&&!run.questionClipped,'Sample question and submit button must fit')
     assert(run.keyboardChecked)
   }
 }
 proof.passed=true
}finally{
 await browser?.close()
 db.close()
 proof.at=new Date().toISOString()
 writeFileSync(dir+'result.json',JSON.stringify(proof,null,2)+'\n')
 console.log(stage,proof.visibleCounts)
}
