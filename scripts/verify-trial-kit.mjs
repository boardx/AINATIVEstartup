// Run after export-team-case.mjs --action. Local assets and public example only.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const dir='planning/reach/action/',origin='http://127.0.0.1:8921'
const sample=pathToFileURL(dir+'verified-sample.html').href
const calc=origin+'/venturescope/research/trial-to-paid/'
const evidence={at:new Date().toISOString(),network:false,blocked:0,runs:[]}
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND']})
try{
 for(const width of [375,1440]){
  const ctx=await browser.newContext({viewport:{width,height:940},acceptDownloads:true,serviceWorkers:'block'})
  const page=await ctx.newPage(),errors=[]
  page.setDefaultTimeout(4000)
  page.on('pageerror',err=>errors.push(err.name))
  await page.route('**/*',r=>{
   const req=r.request(),url=req.url()
   if(req.method()==='GET'){
    if(url===sample||/^file:/.test(url)&&['cohort-zh.csv','cohort-en.csv','team-trial-zh.csv','team-trial-en.csv'].some(n=>pathToFileURL(dir+n).href===url))return r.continue()
    const asset=url===calc?'trial-check.html':['trial-check.css','trial-check.js','logo.svg'].find(n=>url===origin+'/venturescope/'+n)
    if(asset)return r.fulfill({path:'public/'+asset})
   }
   evidence.blocked++
   return r.abort()
  })
  for(const lang of ['zh','en']){
   const zh=lang==='zh'
   await page.goto(sample+'#'+lang)
   const section=page.locator('section:visible')
   assert.equal(await section.getAttribute('id'),lang)
   assert.equal(await section.locator('a[download]').count(),2)
   assert.equal(await section.locator('.method a').count(),3)
   assert.match(await section.innerText(),zh?/产品负责人.*同期另一半/:/product lead.*other half/i)
   assert.doesNotMatch(await section.innerText(),/下方计算器|calculator below/i)
   assert.match(await section.innerText(),zh?/激活，单独记录接入/:/track setup separately/)
   const downloaded=[]
   for(const prefix of ['cohort','team-trial']){
    const name=prefix+'-'+lang+'.csv'
    const [d]=await Promise.all([page.waitForEvent('download'),section.locator('a[download][href="'+name+'"]').click()])
    assert.equal(d.suggestedFilename(),name)
    assert.deepEqual(readFileSync(await d.path()),readFileSync(dir+name))
    downloaded.push(name)
   }
   const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)
   assert(await fits())
   if(zh)await page.screenshot({path:dir+'report-'+width+'.png',fullPage:true})
   await page.goto(calc+(zh?'#zh':''))
   await page.locator('#preview[href]').waitFor()
   assert(await page.isHidden('#next-step'))
   await page.fill('#starts','54321')
   for(const [active,paid,stage] of [['12345','5678','setup'],['49500','5678','value'],['32321','10321','tie'],['54321','54321','full']]){
    await page.fill('#active',active)
    await page.fill('#paid',paid)
    assert(await page.isVisible('#result-preview'))
    const href=(zh?'/#briefs/trial/':'/venturescope/buyer#trial/')+stage
    assert.equal(await page.getAttribute('#result-preview','href'),href)
    assert.equal(await page.getAttribute('#preview','href'),href)
    assert(await fits())
    if(zh&&stage==='value')await page.screenshot({path:dir+'calculator-'+width+'.png',fullPage:true})
   }
   await page.fill('#starts','0')
   assert.equal(await page.getAttribute('#result-preview','href'),null)
   await page.click('#reset')
   assert(await page.isHidden('#next-step'))
   assert.equal(await page.getAttribute('#result-preview','href'),null)
   assert.deepEqual(errors,[])
   evidence.runs.push({width,lang,downloaded,stages:4,invalidAndReset:true})
  }
  await ctx.close()
 }
 assert.equal(evidence.blocked,0)
 writeFileSync(dir+'checks.json',JSON.stringify(evidence,null,2)+'\n')
 console.log('Offline 4/4, 8 files byte-verified. 16 stage links and invalid/reset states checked.')
}finally{await browser.close()}
