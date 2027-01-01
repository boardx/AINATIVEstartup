// Production checks stop before account creation, checkout or signed webhooks.
// Synthetic visits are omitted from acquisition metrics. No authorization depends on this header.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { cases,caseEvidence } from '../src/acquisition.ts'
import { writeFileSync, mkdirSync } from 'node:fs'
const base='https://global-startup.org', api=base+'/venturescope/api/'
const result={checked:new Date().toISOString(),host:base,kind:'Public QA, no customer or purchase',cases:[]}
async function get(url){
  const r=await fetch(url,{headers:{'X-GS-Verification':'public-check'},redirect:'error',signal:AbortSignal.timeout(30000)})
  assert(r.ok,url+' returned '+r.status)
  return r
}
const account=await (await get(api+'account')).json()
assert(!account.user && account.billing==='live')
result.billing=account.billing
assert.equal((await fetch(api+'briefs')).status,401)
result.unauthenticatedInboxDenied=true
const sitemap=await (await get(base+'/venturescope/sitemap.xml')).text()
const feed=await (await get(base+'/venturescope/updates.xml')).text()
assert(feed.includes('<rss ') && feed.includes('</rss>'))
result.releases=(feed.match(/<item>/g)||[]).length
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block',extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
  page.setDefaultTimeout(20000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    const ok=url.origin===base&&(route.request().method()==='GET'||url.href===api+'briefs/preview')
    return ok?route.continue():route.abort()
  })
  for(const [key,{question}] of Object.entries(cases)){
    const path=base+'/venturescope/research/'+key
    assert(sitemap.includes('<loc>'+path+'</loc>'))
    const volume=key==='contracts'?25:5
    const expected=volume>24?1490:199
    await page.setViewportSize({width:volume>24?390:1280,height:920})
    const pageResponse=await page.goto(path)
    assert.equal(pageResponse.status(),200)
    await page.locator('a.cta').first().click()
    assert.equal(await page.inputValue('#brief-question'),question)
    await page.fill('#brief-form input[name=volume]',String(volume))
    const [r]=await Promise.all([page.waitForResponse(r=>r.url()===api+'briefs/preview'),page.click('#brief-form button[type=submit]')])
    assert.equal(r.status(),200)
    const {plan,usd,quota,examples,qualified}=await r.json()
    assert.equal(usd,expected)
    assert.equal(qualified,false)
    assert.deepEqual(examples.map(x=>x.source).sort(),caseEvidence[key].map(x=>x.source).sort())
    await page.waitForSelector('#brief-quote a[href="#plans/briefs"]')
    assert((await page.innerText('#brief-quote')).includes(usd.toLocaleString('en-US')))
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    result.cases.push({key,plan,usd,quota,qualified,citations:examples.length})
  }
  const updates=await page.goto(base+'/venturescope/updates')
  assert.equal(updates.status(),200)
  assert(await page.locator('a[href="/venturescope/updates.xml"]').count())
  assert.deepEqual(errors,[])
  result.operations=await (await get(api+'operations')).json()
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/public-qa.json',JSON.stringify(result,null,2)+'\n')
  console.log(result)
}finally{await browser.close()}
