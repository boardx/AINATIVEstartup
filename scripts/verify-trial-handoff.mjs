// node --experimental-strip-types scripts/verify-trial-handoff.mjs
// Local browser + Worker only. Never follow an external request or start a checkout.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {chromium} from 'playwright'
import {quoteFor} from '../mail/consultation.ts'
import {firstUsersExample} from '../public/trial-prompts.js'

const search=process.argv.length===3&&process.argv[2]==='--search'
const founderEntry=process.argv.length===3&&process.argv[2]==='--founder-entry'
assert(process.argv.length===2||search||founderEntry,'Local verification only. No live mode.')
if(founderEntry)mkdirSync('.local/first-users',{recursive:true})
let founderBaseline
const origin='http://127.0.0.1:8851', prefix='/venturescope'
const preview=origin+prefix+'/api/briefs/preview'
const verification={'X-GS-Verification':'public-check'}
const evidence={isolated:true,started:new Date().toISOString(),passed:false,payment:false,externalRequestsBlocked:0,runs:[]}
globalThis.fetch=async()=>{evidence.externalRequestsBlocked++;throw Error('Worker network disabled')}
globalThis.caches={default:{match:async()=>null,put:async()=>{}}}
const {default:worker}=await import('../src/index.ts')
const db=new DatabaseSync('exports/venturescope.sqlite',{readOnly:true})
db.exec("CREATE TEMP TABLE syncs(id INTEGER,finished TEXT,state TEXT,seen INTEGER,added INTEGER); ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS snap; PRAGMA query_only=ON")
const DB={prepare(sql,...args){return {
  bind:(...params)=>DB.prepare(sql,...params),
  first:()=>db.prepare(sql).get(...args),
  all:()=>({results:db.prepare(sql).all(...args)})
}}}
const limit={limit:async()=>({success:true})}
const mime={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml'}
const ASSETS={async fetch(req){
  const path=new URL(req.url).pathname
  const file=path==='/'?'/index.html':['/buyer','/trial-check','/pricing-comparison'].includes(path)?path+'.html':path
  assert.match(file,/^\/[\w-]+\.(?:css|js|svg|html)$/)
  return new Response(readFileSync('public'+file),{headers:{'Content-Type':mime[file.split('.').pop()]+'; charset=utf-8'}})
}}
const env={DB,ASSETS,READ_LIMIT:limit,WRITE_LIMIT:limit}
// Unique input markers long enough to avoid matches in prices or model names.
const trials='7123451', paid='1123451', invalid='9123451'
const scenarios=[
  ['teamwork','2123451',paid,/coworker.*permission/i,/同事先接入.*授权|同事先接入.*权限/],
  ['setup','2123451',paid,/stopped before activation.*guided example/i,/激活前.*引导示例/],
  ['tie','4123451',paid,/equal numbers.*one blocker/i,/流失人数相同.*一个环节/],
  ['value','6123451',paid,/activated.*before paying.*same price/i,/激活但未付款.*价格不变/],
  ['full',trials,trials,/all trial users paid.*repeat use.*renewals/i,/全部付费.*再次使用.*续费/]
]
async function fits(page){
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow')
}
async function check(browser,width,lang,[stage,active,payers,en,zh],hint=0){
  const studio=hint>24
  const chinese=lang==='zh', form=chinese?'#brief-form':'#request'
  const context=await browser.newContext({viewport:{width,height:960},locale:chinese?'zh-CN':'en-US',serviceWorkers:'block',extraHTTPHeaders:verification})
  const page=await context.newPage()
  page.setDefaultTimeout(8500)
  const errors=[],result={width,lang,stage,hint:hint||null,passed:false,previews:0,errors}
  evidence.runs.push(result)
  let manual=false,analyzing=false,question,requests=0
  function privateCounts(value){
    for(const n of [trials,active,payers,invalid])assert(!value.includes(n)&&!value.includes(Number(n).toLocaleString('en-US')),'Cohort count leaked')
  }
  page.on('pageerror',e=>errors.push(e.name))
  page.on('console',msg=>{if(msg.type()==='error')errors.push('console error')})
  page.on('framenavigated',frame=>{try{
    privateCounts(frame.url())
    if(founderEntry)assert(!decodeURIComponent(frame.url()).includes('访谈'))
  }catch{errors.push('Input in URL')}})
  await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket');socket.close()})
  await context.route('**/*',async route=>{
    requests++
    const r=route.request(),url=new URL(r.url()),path=url.pathname
    try{
      if(url.origin!==origin)evidence.externalRequestsBlocked++
      assert.equal(url.origin,origin)
      privateCounts(JSON.stringify([r.url(),r.headers(),r.postData()]))
      assert.equal(r.headers()['x-gs-verification'],'public-check')
      if(analyzing&&path===prefix+'/api/analyze'){
        assert.equal(r.method(),'POST')
        assert.equal(r.headers()['x-gs-entry'],'founder-first-users')
        assert.equal(r.postDataJSON().query,question)
        assert.equal(r.postDataJSON().localOnly,true)
        assert.equal(++result.analyses,1)
      }else if(r.method()!=='GET'){
        assert(manual,'Unexpected automatic request')
        assert.equal(r.method(),'POST')
        assert.equal(r.url(),preview)
        assert.equal(++result.previews,1)
        const body=r.postDataJSON()
        assert.equal(body.buyer,'exploring')
        assert.equal(body.question,question)
        assert.equal(body.locale??'zh',lang)
        if(stage==='pricing')assert.equal(body.source,'guide-market')
      }else if(path===prefix+'/api/account')return route.fulfill({json:{user:null,active:false}})
      else if(path.includes('/api/'))assert([prefix+'/api/companies',prefix+'/api/health'].includes(path))
      const req=new Request(url,{method:r.method(),headers:{...verification,origin,'content-type':'application/json',
        ...(analyzing?{'x-gs-entry':'founder-first-users'}:{})},body:r.postData()})
      const res=path==='/'?await ASSETS.fetch(req):await worker.fetch(req,env,{waitUntil(){}})
      assert.equal(res.status,200,'Unexpected Worker response '+res.status)
      return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())})
    }catch(e){errors.push(e.message.split('\n')[0]);return route.abort()}
  })
  try{
    if(founderEntry){
      await page.goto(origin+'/')
      await page.locator('a[href="/venturescope/research/first-users/"]').first().click()
      const quoteLink=page.locator('.hero a[href="/#briefs/first-users"]')
      await quoteLink.waitFor()
      assert(await quoteLink.evaluate(a=>a.getBoundingClientRect().bottom<=innerHeight))
      assert.match(await page.innerText('.first-terms'),/免费.*无需登录[\s\S]*每月 199 美元.*单账户.*24 次.*自动续费.*可取消/)
      await fits(page)
      await page.screenshot({path:'.local/first-users/entry-'+width+'.png'})
      question=firstUsersExample+'请核对访谈前的证据。'
      result.analyses=0
      let checks
      if(stage==='first-analysis'){
        await page.locator('.hero a[href="/#home/audience"]').click()
        await page.waitForURL(origin+'/#home')
        assert.equal(await page.inputValue('#idea'),firstUsersExample)
        await page.fill('#idea',question)
        analyzing=true
        const [analysis]=await Promise.all([page.waitForResponse(origin+prefix+'/api/analyze'),page.click('#ask .primary')])
        analyzing=false
        const {founder:f}=await analysis.json()
        assert.equal(f.context.ready,true)
        assert.equal(f.discovery.previewQuestion,question)
        assert.match(f.headline,/先访谈售后主管/)
        assert.match(f.discovery.experiment,/5 位售后主管和 5 位店主/)
        checks=f.discovery.checks.map(m=>[m.name,m.source])
        assert.equal(checks.length,3)
        const cta=page.locator('[data-brief-advisor]')
        await cta.waitFor()
        assert((await page.innerText('#view')).includes(f.headline))
        await fits(page)
        await page.screenshot({path:'.local/first-users/analysis-'+width+'.png'})
        await cta.click()
      }else await quoteLink.click()
      await page.waitForURL(origin+'/#briefs')
      await page.waitForSelector('#brief-question')
      assert.equal(await page.inputValue('#brief-question'),checks?question:firstUsersExample)
      if(!checks)await page.fill('#brief-question',question)
      assert.equal(await page.inputValue(form+' [name=role]'),'founder')
      assert.equal(await page.inputValue(form+' [name=buyer]'),'exploring')
      assert.equal(result.previews,0)
      assert.deepEqual(errors,[])
      manual=true
      const [response]=await Promise.all([page.waitForResponse(preview),page.click(form+' button[type=submit]')])
      const q=await response.json()
      assert.deepEqual([response.status(),q.plan,q.usd,q.quota,q.qualified,q.discovery],[200,'team',199,24,false,true])
      assert.match(q.focus,/先访谈售后主管/)
      assert.equal(q.guideKey,'support-interviews')
      const examples=q.examples.map(m=>[m.name,m.source])
      if(checks)assert.deepEqual(examples,checks)
      founderBaseline??={focus:q.focus,examples}
      assert.deepEqual({focus:q.focus,examples},founderBaseline)
      const panel=page.locator('#brief-quote')
      await panel.locator('.bf-price').waitFor()
      assert.equal(new Set(q.examples.map(m=>m.source)).size,3)
      for(const m of q.examples)assert(await panel.locator('a').evaluateAll((links,s)=>links.some(a=>a.getAttribute('href')===s),m.source))
      assert.match(await panel.innerText(),/Team[\s\S]*199/)
      const sample=panel.locator('details[data-case="support-interviews"]')
      await sample.locator('summary').click()
      assert.match(await sample.innerText(),/5 位售后主管和 5 位店主/)
      assert.match(await panel.locator('[data-trial-value]').innerText(),/两组商户对照表与三家工具复核表/)
      assert.equal(await sample.locator('tbody td').count(),8)
      assert((await sample.locator('tbody td').allTextContents()).every(t=>t==='—'))
      await fits(page)
      if(checks)await sample.screenshot({path:'.local/first-users/sample-'+width+'.png'})
      await panel.locator('a.primary[href="#plans/briefs"]').click()
      await page.waitForSelector('[data-member=login]')
      assert.equal(await page.locator('[data-brief-report],[data-brief-pay]').count(),0)
      assert.equal(page.url(),origin+'/#plans/briefs')
      assert.equal(result.previews,1)
      assert.deepEqual(errors,[])
      Object.assign(result,{passed:true,plan:q.plan,usd:q.usd,quota:q.quota,sources:3,qualified:q.qualified,autoSubmitted:false,guestLogin:true})
      return
    }
    if(search){
      const pricing=stage==='pricing'
      const hub=prefix+'/research/'
      const target=hub+(pricing?'competitor-pricing/':'no-card-trial/'+(chinese?'zh/':''))
      await page.goto(origin+hub)
      await page.locator('a[href="'+target+'"]').first().click()
      await page.waitForURL(origin+target)
      const cta=page.locator(pricing?'a.next':'[data-trial-start]')
      if(pricing){
        await page.locator('#plans output').first().waitFor()
        const n=requests
        for(const [units,win] of [['3000','Plan B'],['4500','Plan B and Plan C'],['6000','Plan C']]){
          await page.fill('#units',units)
          assert((await page.innerText('#summary')).startsWith(win+' ·'))
        }
        await page.fill('#units',trials)
        assert.equal(requests,n)
        assert.equal(await cta.getAttribute('href'),prefix+'/buyer#market/guide')
      }else{
        assert.equal(await page.locator('script,form,iframe,input').count(),0)
        assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),'https://global-startup.org'+target)
        assert.equal(await page.locator('link[hreflang]').count(),3)
        assert.deepEqual(await page.locator('tbody tr:last-child td').allTextContents(),['0.8%','0.6%'])
        assert.equal(await cta.getAttribute('href'),chinese?'/#briefs/trial/card':prefix+'/buyer#trial/card')
      }
      await fits(page)
      await page.screenshot({path:'planning/reach/search-'+stage+'-'+lang+'-'+width+'.png',fullPage:true})
      assert.equal(result.previews,0)
      await cta.click()
      const dest=chinese?'/#briefs':prefix+'/buyer'+(pricing?'#market/guide':'#trial')
      await page.waitForURL(origin+dest)
      const input=page.locator(form+' textarea')
      await input.waitFor()
      await page.waitForFunction(s=>document.querySelector(s)?.value.length>30,form+' textarea')
      question=await input.inputValue()
      privateCounts(question)
      assert.match(question,pricing?/competitor monitoring.*original pricing pages/:chinese?/免绑卡试用.*未注册/:/trial.*requiring a card/i)
      assert.equal(result.previews,0)
      assert.equal(await page.inputValue(form+' [name=buyer]'),'exploring')
      const daily=Number(await page.inputValue(form+' [name=volume]'))
      assert.equal(daily,pricing?5:1)
      manual=true
      const [response]=await Promise.all([page.waitForResponse(preview),page.click(form+' button[type=submit]')])
      assert.equal(response.status(),200)
      const q=await response.json()
      assert.deepEqual([q.plan,q.usd,q.quota,q.qualified],['team',199,24,false])
      const panel=page.locator(chinese?'#brief-quote':'#preview')
      await panel.locator('[data-trial-limits]').waitFor()
      assert.match(await panel.innerText(),/Team[\s\S]*199/)
      assert.equal(new Set(q.examples.map(m=>m.source)).size,3)
      assert.deepEqual(q.examples.map(m=>m.name).sort(),pricing?['Extruct AI','Harmonic','Trissino']:['Conveo','Decisions Lab','Feedback Intelligence'])
      for(const m of q.examples)assert(await panel.locator('a').evaluateAll((links,s)=>links.some(a=>a.getAttribute('href')===s),m.source))
      if(!pricing){
        assert.match(q.focus,chinese?/合格访客/:/eligible visitors/)
        assert(await panel.locator('[data-trial-value]').isVisible())
      }
      assert.equal(await page.locator('#checkout,#save,#brief-order').count(),0)
      await fits(page)
      assert.equal(result.previews,1)
      assert.deepEqual(errors,[])
      Object.assign(result,{passed:true,plan:q.plan,usd:q.usd,quota:q.quota,volume:daily,sources:3,qualified:q.qualified,autoSubmitted:false})
      return
    }
    await page.goto(origin+prefix+'/research/trial-to-paid/'+(chinese?'#zh':''))
    await page.getByText('7%',{exact:true}).waitFor()
    await page.waitForLoadState('load')
    const start=requests
    const link=page.locator(stage==='teamwork'?'#team-preview':'#preview')
    await page.fill('#paid',invalid)
    assert(await page.locator('#error').isVisible())
    assert(!await link.isVisible()||!await link.getAttribute('href'),'Invalid inputs still link to a quote')
    await page.fill('#starts',trials)
    await page.fill('#active',active)
    await page.fill('#paid',payers)
    assert(!await page.locator('#error').isVisible())
    if(stage==='teamwork'){
      const study=page.locator('#team-case')
      await study.locator('summary').click()
      assert.deepEqual(await study.locator('dd').allTextContents(),['25','1',chinese?'未知':'Unknown','0'])
      assert.equal(await study.locator('li').count(),3)
      assert.match(await study.innerText(),/4%/)
      assert.equal(await page.inputValue('#starts'),trials)
      assert.equal(await page.inputValue('#active'),active)
      assert.equal(await page.inputValue('#paid'),payers)
      await study.screenshot({path:'planning/reach/team-example-'+lang+'-'+width+'.png'})
    }
    assert.equal(await link.getAttribute('href'),(chinese?'/#briefs/trial/':prefix+'/buyer#trial/')+stage)
    await fits(page)
    assert.equal(requests,start,'Editing counts triggered a request')
    if(hint){
      const synthetic=(chinese?'试用转化，邀请同事，每天 '+hint+' 次分析':'Trial conversion, invite a coworker. '+hint+' analyses per day')+' PRIVATE_TEST'
      const target=new URL(quoteFor(synthetic,null).link)
      assert.equal(target.hash,(chinese?'#briefs/trial/':'#trial/')+'teamwork/v'+hint)
      assert.equal(target.search,'')
      await page.goto(origin+target.pathname+target.hash)
    }else await link.click()
    const input=page.locator(chinese?'#brief-question':'#question')
    // Buyer HTML contains a visible, empty textarea before its module consumes the fragment.
    await page.waitForURL(origin+(chinese?'/#briefs':prefix+'/buyer#trial'))
    await input.waitFor()
    const url=new URL(page.url())
    assert.equal(url.pathname,chinese?'/':prefix+'/buyer')
    assert.equal(url.search,'')
    assert.equal(url.hash,chinese?'#briefs':'#trial','Stage fragment not cleared')
    assert(await input.isEditable())
    question=await input.inputValue()
    privateCounts(question)
    assert.match(question,chinese?zh:en)
    assert(!question.includes('PRIVATE_TEST'))
    assert.equal(await page.inputValue(form+' [name=volume]'),String(hint||1))
    assert.equal(await page.inputValue(form+' [name=buyer]'),'exploring')
    await fits(page)
    assert.equal(result.previews,0)
    assert.deepEqual(errors,[])
    manual=true
    const [response]=await Promise.all([page.waitForResponse(preview),page.click(form+' button[type=submit]')])
    assert.equal(response.status(),200)
    const q=await response.json()
    assert.equal(q.discovery,true)
    assert.equal(q.qualified,false)
    assert.equal(q.plan,studio?'studio':'team')
    assert.equal(q.usd,studio?1490:199)
    assert.equal(q.quota,studio?240:24)
    assert.equal(q.examples.length,3)
    const sources=q.examples.map(c=>c.source)
    assert.equal(new Set(sources).size,3)
    const card=page.locator(chinese?'#brief-quote':'#preview')
    assert(q.focus?.length>5)
    await card.getByText(q.focus,{exact:true}).waitFor()
    if(stage==='teamwork')assert.match(q.focus,chinese?/授权.*真实结果/:/access.*real result/)
    assert.match(await card.innerText(),chinese?/限一个账户.*24(0)? 次深度分析尝试.*UTC 00:00/:/One account.*00:00 UTC.*until cancelled/)
    const sample=card.locator('details[data-case="discovery"]')
    await sample.locator('summary').click()
    assert(await sample.locator('table').isVisible())
    await card.locator(chinese?'.bf-price':'h2').filter({hasText:studio?/Studio[\s\S]*\$1,490/:/Team[\s\S]*\$199/}).waitFor()
    for(const source of sources){
      assert.match(source,/^https:\/\//)
      assert(await card.locator('a').evaluateAll((links,value)=>links.some(a=>a.getAttribute('href')===value),source))
    }
    await fits(page)
    assert.equal(result.previews,1)
    assert.deepEqual(errors,[])
    Object.assign(result,{passed:true,plan:q.plan,usd:q.usd,sources:sources.length,qualified:q.qualified,discovery:q.discovery})
  }finally{await context.close()}
}
let browser
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']})
  if(founderEntry){
    for(const width of [375,1440])for(const stage of ['first-users','first-analysis'])await check(browser,width,'zh',[stage,'2123451',paid])
  }else if(search){
    for(const width of [375,1440]){
      for(const lang of ['zh','en'])await check(browser,width,lang,['card','6123451',paid])
      await check(browser,width,'en',['pricing','2123451',paid])
    }
  }else{
    for(const width of [375,1440])for(const lang of ['en','zh'])for(const row of scenarios)await check(browser,width,lang,row)
    for(const lang of ['en','zh'])for(const hint of [24,25])await check(browser,375,lang,scenarios[0],hint)
  }
  assert.equal(evidence.externalRequestsBlocked,0)
  evidence.passed=true
}finally{
  await browser?.close()
  db.close()
  evidence.finished=new Date().toISOString()
  writeFileSync(founderEntry?'.local/first-users/founder-entry.json':search?'planning/reach/search-browser.json':'planning/reach/round3-isolated.json',JSON.stringify(evidence,null,2)+'\n')
  console.log(evidence.runs.filter(r=>r.passed).length+'/'+(founderEntry?4:search?6:scenarios.length*4+4)+' passed',evidence.runs.filter(r=>!r.passed))
}
