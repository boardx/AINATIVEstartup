// Synthetic, free previews do not count as analytics. No user, order, AI request or Stripe redirect.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const base='https://global-startup.org/venturescope/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({locale:'en-US',extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
const errors=[],results=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(22000)
mkdirSync('.local',{recursive:true})
try{
  for(const [slug,width,volume,usd] of [['research',1250,4,199],['market',390,25,1490]]){
    await page.setViewportSize({width,height:940})
    await page.goto(base+'buyer#'+slug)
    await page.waitForSelector('#register')
    await page.waitForSelector('[data-topic="'+slug+'"][aria-pressed="true"]')
    assert.equal(await page.locator('#preview article').count(),0)
    await page.fill('[name=volume]',String(volume))
    const [r]=await Promise.all([page.waitForResponse(r=>r.url()===base+'api/briefs/preview'),page.click('#request button.primary')])
    assert.equal(r.status(),200)
    const data=await r.json()
    assert.equal(data.usd,usd)
    assert.equal(data.qualified,false)
    await page.waitForSelector('[data-act=sign]')
    assert.equal(await page.locator('#preview article a').count(),3)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const names=data.examples.map(x=>x.name)
    assert.deepEqual(names,slug==='research'?['Harmonic','Crunchbase','Dealroom']:['Extruct AI','Trissino','Harmonic'])
    for(const name of names)assert((await page.innerText('#preview')).includes(name))
    await page.screenshot({path:'.local/en-'+slug+'.png',fullPage:true})
    results.push({utc:new Date().toISOString(),slug,width,names,usd})
  }
  assert.deepEqual(errors,[])
  console.log(results)
  writeFileSync('.local/buyer-qa.json',JSON.stringify({qa:true,customers:0,results},null,2)+'\n')
}finally{await browser.close()}
