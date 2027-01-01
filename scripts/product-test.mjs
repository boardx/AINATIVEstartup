import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
const base=process.argv[2]||'http://127.0.0.1:8794'
const take=process.argv.includes('--pictures')
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
const page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:960},serviceWorkers:'block',extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
if(base==='https://global-startup.org')await page.route('**/*',route=>{
  const req=route.request()
  return new URL(req.url()).origin===base&&req.method()==='GET'?route.continue():route.abort()
})
page.setDefaultTimeout(10000)
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base+'/venturescope/'))errors.push(r.status()+' '+r.url())})
const go=async(hash,selector,brand)=>{
  await page.goto(base+'/#'+hash)
  await page.waitForSelector(selector)
  assert((await page.title()).includes(brand),await page.title())
  assert((await page.title()).includes('Global Startup'))
}
const preview=async n=>{
  if(take){await mkdir('.local',{recursive:true});await page.screenshot({path:'.local/brand-'+n+'.png'})}
  assert(await page.evaluate(()=>document.querySelector('nav').scrollWidth<=document.querySelector('nav').clientWidth+1),'Nav clips '+n)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow '+n)
}
try{
  await go('home','#ask','Global Startup AI')
  assert.equal(await page.innerText('#bar .wordmark'),'Global Startup')
  assert.equal(await page.locator('.explore-list a').count(),6)
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://global-startup.org/')
  await preview('home')
  await go('cohorts/YC','#program','Accelerator Atlas')
  await go('companies','#origin','Startup Database')
  await go('venturescope/legora','#vs-query','VentureScope')
  await preview('compare')
  assert.equal(await page.locator('.vs-matrix .company').count(),3)
  await page.fill('#vs-query','reducto.ai')
  await page.click('#vs-options a:has-text("加入对比")')
  await page.waitForSelector('.vs-matrix [data-company="org-reducto-ai"]')
  assert.equal(await page.locator('.vs-matrix .company').count(),4)
  const share=page.url()
  await page.reload({waitUntil:'networkidle'})
  assert.equal(page.url(),share)
  assert.equal(await page.locator('.vs-matrix .company').count(),4)
  const download=page.waitForEvent('download')
  await page.click('#vs-csv')
  const file=await download
  assert(file.suggestedFilename().startsWith('Global-Startup-VentureScope-'))
  const csv=await readFile(await file.path(),'utf8')
  assert(csv.includes('Reducto')&&csv.includes('Legora')&&csv.includes('历史估值 USD'))
  await page.click('.vs-chip[aria-label="移除 Reducto"]')
  await page.waitForSelector('.vs-matrix [data-company="org-reducto-ai"]',{state:'detached'})
  await page.fill('#vs-query','Cursor')
  await page.locator('#vs-options a:has-text("设为基准")').first().click()
  await page.waitForSelector('.vs-matrix [data-company="cursor"]')
  await go('radar','.ix-tabs','Startup Radar')
  await page.click('.ix-tabs label:has(input[value="yc"])')
  await page.waitForSelector('.ix-yc summary')
  await preview('radar')
  await page.locator('.ix-yc summary').first().click()
  await page.locator('.ix-yc .ix-company:visible').first().click()
  await page.waitForSelector('dialog[open]')
  await page.keyboard.press('Escape')
  await page.click('.ix-tabs label:has(input[value="a16z"])')
  await page.waitForSelector('.ix-a16z summary')
  await go('insights','.ix-brief','Startup Insights')
  assert.equal(await page.locator('.ix-brief').count(),3)
  await preview('insights')
  await page.emulateMedia({media:'print'})
  assert.equal(await page.locator('.ix-brief:visible').count(),3)
  await page.emulateMedia({media:'screen'})
  for(const width of [1024,390,320]){
    await page.setViewportSize({width,height:844})
    for(const [hash,selector] of [['home','#ask'],['venturescope/legora','#vs-query'],['radar','.ix-tabs'],['insights','.ix-brief']]){
      await go(hash,selector,'Global Startup')
      await preview(hash.split('/')[0]+width)
    }
  }
  assert.deepEqual(errors,[])
  console.log('Passed brand, comparison, sharing, CSV, trends, three briefs, print and responsive checks at',base)
}finally{await browser.close()}
