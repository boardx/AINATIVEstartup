// Fully offline. Browser requests are intercepted, including the free preview.
import {chromium} from 'playwright'
import {marketGuide} from '../src/market-guide.ts'
import {caseEvidence} from '../src/acquisition.ts'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  const page=await browser.newPage()
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  let preview
  const path='/venturescope/research/code-review-evaluation/'
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    assert.equal(url.host,'global-startup.test')
    const p=url.pathname
    if(p===path){
      const guide=marketGuide()
      return route.fulfill({headers:Object.fromEntries(guide.headers),body:await guide.text()})
    }
    if(p==='/venturescope/api/account')return route.fulfill({json:{user:null,billing:'off'}})
    if(p==='/venturescope/api/briefs/preview'){
      preview=route.request().postDataJSON()
      return route.fulfill({json:{usd:199,plan:'team',reason:'QA',quota:24,examples:caseEvidence.coding}})
    }
    const files={'/venturescope/logo.svg':['logo.svg','image/svg+xml'],'/venturescope/buyer':['buyer.html','text/html'],'/venturescope/buyer.js':['buyer.js','text/javascript'],'/venturescope/buyer.css':['buyer.css','text/css']}
    files['/venturescope/brief-example.js']=['brief-example.js','text/javascript']
    files['/venturescope/brief-provenance.js']=['brief-provenance.js','text/javascript']
    files['/venturescope/trial-prompts.js']=['trial-prompts.js','text/javascript']
    files['/venturescope/brief-example.css']=['brief-example.css','text/css']
    files['/venturescope/recheck.css']=['recheck.css','text/css']
    files['/venturescope/pilot.css']=['pilot.css','text/css']
    files['/venturescope/handoff.js']=['handoff.js','text/javascript']
    if(files[p])return route.fulfill({contentType:files[p][1],body:readFileSync('public/'+files[p][0])})
    errors.push(p)
    return route.abort()
  })
  await page.goto('https://global-startup.test'+path)
  for(const width of [320,390,768,941,1280,1440]){
    await page.setViewportSize({width,height:860})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Overflow '+width)
    const card=page.locator('article').first(),verdict=()=>card.locator('.verdict').innerText()
    const result=async(value,wanted)=>{await card.locator('select').last().selectOption(value);assert.equal(await verdict(),wanted)}
    assert.equal(await verdict(),'More evidence needed')
    await result('fail','Hold for review')
    await result('pass','More evidence needed')
    await card.locator('select').first().selectOption('pass')
    await card.locator('select').nth(1).selectOption('pass')
    assert.equal(await verdict(),'Ready for a pilot')
    await result('fail','Hold for review')
    assert.equal(await page.locator('article').nth(1).locator('.verdict').innerText(),'More evidence needed')
    for(const select of await card.locator('select').all())await select.selectOption('open')
  }
  const d=page.waitForEvent('download')
  await page.locator('.download').click()
  assert.equal((await d).suggestedFilename(),'gitlab-review-scorecard.csv')
  await page.locator('.end a').click()
  await page.waitForURL('https://global-startup.test/venturescope/buyer#coding/guide')
  await page.locator('#request button.primary').click()
  await page.waitForSelector('#preview h2:has-text("Recommended")')
  assert.match(preview.question,/code review.*GitLab.*missed rules.*false positives.*repeat comments/i)
  assert.equal(preview.locale,'en')
  assert.equal(preview.source,'guide-coding')
  assert.equal(preview.campaign,'organic')
  assert.ok(!preview.referral)
  await page.locator('[data-topic="research"]').click()
  assert.equal(new URL(page.url()).hash,'#research')
  await page.locator('[data-topic="coding"]').click()
  assert.equal(new URL(page.url()).hash,'#coding')
  await page.locator('#request button.primary').click()
  await page.waitForSelector('#preview h2:has-text("Recommended")')
  assert.equal(preview.source,'coding')
  assert.equal(preview.campaign,'organic')
  assert.ok(!preview.referral)
  assert.deepEqual(errors,[])
  console.log('Guide verified offline at six widths. Score transitions, CSV, English preview, source attribution and reset passed.')
}finally{await browser.close()}
