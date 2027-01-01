// Public, anonymous checks only. Never create an account, call a model, save a lead,
// request checkout or change a paid entitlement. The Worker omits marked QA from GTM.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {audienceExample} from './m3-input.mjs'
const question=audienceExample.question
const origin='https://global-startup.org'
const dir=process.argv.includes('--private-evidence')?'.local/advisor-'+new Date().toISOString().replace(/[:.]/g,'-')+'/':'planning/release-advisor/'
mkdirSync(dir,{recursive:true})
const api='/venturescope/api/'
const proof={started:new Date().toISOString(),mode:'public-check',paid:false,accountsCreated:0,modelCalls:0,runs:[]}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 for(const width of [1440,375]){
  const context=await browser.newContext({viewport:{width,height:width===375?920:1100},locale:'zh-CN',serviceWorkers:'block',extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
  const page=await context.newPage()
  page.setDefaultTimeout(25000)
  const errors=[]
  const run={width,analyses:0,previews:0}
  proof.runs.push(run)
  page.on('pageerror',e=>errors.push(e.name))
  await page.route('**/*',route=>{
    const r=route.request(),url=new URL(r.url())
    if(url.origin===origin&&r.headers()['x-gs-verification']==='public-check'){
      if(r.method()==='GET')return route.continue()
      if(r.method()==='POST'&&url.pathname===api+'analyze'&&r.postDataJSON().query===question&&r.postDataJSON().localOnly===true&&++run.analyses<=2)return route.continue()
      if(r.method()==='POST'&&url.pathname===api+'briefs/preview'&&r.postDataJSON().buyer==='exploring'&&++run.previews===1)return route.continue()
    }
    errors.push('blocked '+r.method());return route.abort()
  })
  const action=async(selector,endpoint)=>{
    const [response]=await Promise.all([page.waitForResponse(r=>r.url()===origin+api+endpoint),page.click(selector)])
    assert.equal(response.status(),200,endpoint+' HTTP '+response.status())
    return response.json()
  }
  assert.equal((await page.goto(origin+'/')).status(),200)
  await page.click('a[href="/venturescope/research/first-users/"]')
  await page.waitForSelector('.trial')
  assert.equal(await page.locator('.trial li').count(),3)
  assert(!(await page.innerText('main')).includes(question))
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.screenshot({path:dir+'guide-'+width+'.png'})
  await page.locator('.cta').first().click()
  await page.waitForSelector('#idea')
  assert((await page.inputValue('#idea')).includes('用户研究'))
  assert.equal(run.analyses,0)
  run.guide=true
  await page.goto(origin+'/',{waitUntil:'load'})
  await page.reload()
  assert.equal(await page.inputValue('#idea'),'')
  await page.fill('#idea',question)
  assert.equal(await page.inputValue('#mode'),'basic')
  const data=await action('#ask .primary','analyze')
  const f=data.founder
  Object.assign(run,{sample:data.count,sector:data.sector,headline:f.headline,task:f.context.task,buyer:f.context.buyer,engine:data.engine,
    paths:f.paths.map(p=>p.title),market:f.market.comparable,revision:f.market.revision,peers:data.matches.map(m=>m.company.name)})
  console.log(width,run.headline,run.sample,run.peers)
  assert.equal(data.engine,'rules')
  assert(f.context.ready&&f.context.buyerKnown&&f.context.buyer==='创业企业')
  assert.equal(f.paths.length,3)
  assert(data.matches.length>=3&&data.matches.every(m=>m.kind==='adjacent'))
  assert.equal(f.discovery.basis,'unknown')
  assert.equal(f.discovery.previewQuestion,question)
  await page.waitForSelector('[data-brief-advisor]')
  assert.equal(await page.locator('.fr-peeks article').count(),3)
  assert.equal(await page.locator('[data-founder-path]').count(),3)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.screenshot({path:dir+'answer-'+width+'.png'})
  if(width===1440){
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('[data-act=export]')])
    const report=readFileSync(await download.path(),'utf8')
    assert([question,f.headline,f.discovery.experiment,...f.paths.map(p=>p.title),...f.discovery.checks.map(c=>c.source)].every(s=>report.includes(s)))
    writeFileSync(dir+'report.txt',report)
    run.export=true
    await page.click('[data-founder-path=partner]')
    await page.waitForSelector('[data-founder-roadmap=partner]:visible')
    await page.click('[data-founder-path=service]')
    await page.waitForSelector('[data-founder-roadmap=service]:visible')
  }else{
    const refined=await action('[data-basis=synthetic]','analyze')
    assert.equal(refined.founder.discovery.basis,'synthetic')
    assert.notEqual(refined.founder.discovery.experiment,f.discovery.experiment)
    await page.waitForSelector('[data-basis=synthetic][aria-pressed=true]')
    run.corrected=true
  }
  await page.locator('.fr-offer-next').screenshot({path:dir+'offer-'+width+'.png'})
  await page.click('[data-brief-advisor]')
  await page.waitForSelector('#brief-question')
  assert.equal(new URL(page.url()).hash,'#briefs')
  assert.equal(await page.inputValue('#brief-question'),question+(width===375?'。画像来源补充为AI 模拟画像。':''))
  assert.equal(await page.inputValue('#brief-form [name=role]'),'founder')
  assert.equal(await page.inputValue('#brief-form [name=buyer]'),'exploring')
  const price=await action('#brief-form button[type=submit]','briefs/preview')
  assert(price.discovery&&!price.qualified&&price.usd===199&&price.plan==='team'&&price.quota===24)
  assert.deepEqual(price.examples.map(c=>c.source),f.discovery.checks.map(c=>c.source))
  run.quote={names:price.examples.map(c=>c.name),plan:price.plan,usd:price.usd,quota:price.quota,qualified:price.qualified}
  await page.waitForSelector('#brief-quote .bf-price')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.locator('#brief-quote').screenshot({path:dir+'quote-'+width+'.png'})
  await page.click('#brief-quote a.primary[href="#plans/briefs"]')
  await page.waitForSelector('[data-member=login]')
  assert.equal(new URL(page.url()).hash,'#plans/briefs')
  assert.equal(await page.locator('[data-brief-report]').count(),0)
  run.guest=(await context.request.get(origin+api+'briefs',{maxRedirects:0})).status()
  assert.equal(run.guest,401)
  assert.deepEqual(errors,[])
  run.passed=true
  await context.close()
 }
 proof.passed=true
}finally{
 proof.finished=new Date().toISOString()
 writeFileSync(dir+'live.json',JSON.stringify(proof,null,2))
 await browser.close()
}
console.log('Live advisor, trial choice, export, quote and protected login passed.')
