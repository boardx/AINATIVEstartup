// Anonymous read-only release check, except for a marked free preview.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const origin='https://global-startup.org',calculator=origin+'/venturescope/research/competitor-pricing/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const data={checked:new Date().toISOString(),widths:[]}
try{
  for(const width of [375,1280]){
    const context=await browser.newContext({viewport:{width,height:870},serviceWorkers:'block',extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
    const page=await context.newPage()
    const problems=[]
    page.on('pageerror',e=>problems.push(e.name))
    let payload=null
    await context.route('**/*',async route=>{
      const r=route.request(),url=new URL(r.url())
      if(url.origin===origin&&r.headers()['x-gs-verification']==='public-check'){
        if(r.method()==='GET')return route.continue()
        if(r.method()==='POST'&&url.pathname==='/venturescope/api/briefs/preview'&&!payload){
          payload=r.postDataJSON()
          return route.continue()
        }
      }
      problems.push(r.method())
      return route.abort()
    })
    const landing=await page.goto(calculator)
    assert.equal(landing.status(),200)
    await page.waitForSelector('#plans output')
    assert.match(await page.innerText('#summary'),/Plan B.*174\.00/)
    await page.fill('#units','100')
    assert.match(await page.innerText('#summary'),/Plan A.*49\.00/)
    await page.fill('#units','10000')
    assert.match(await page.innerText('#summary'),/Plan C.*249\.00/)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    await page.fill('#units','')
    assert.match(await page.innerText('#summary'),/Check/)
    data.widths.push(width)
    if(width===1280){
      await page.click('a.next')
      await page.waitForSelector('#account #register')
      await page.waitForSelector('#choices [data-topic="market"][aria-pressed=true]')
      assert.match(await page.inputValue('#question'),/competitor monitoring/)
      assert.equal(await page.evaluate(()=>document.querySelector('#request').checkValidity()),true)
      assert.match(page.url(),/#market\/guide$/)
      const [r]=await Promise.all([page.waitForResponse(r=>r.url()===origin+'/venturescope/api/briefs/preview',{timeout:14000}),page.click('#request button[type=submit]')]).catch(e=>{console.log(problems,!!payload);throw e})
      assert.equal(r.status(),200)
      const result=await r.json()
      assert.equal(payload.source,'guide-market')
      assert.equal(result.examples.length,3)
      data.preview={source:payload.source,usd:result.usd,companies:result.examples.map(c=>c.name)}
    }
    await page.goto(origin+'/#plans/briefs')
    await page.waitForSelector('[data-member=login]')
    assert.match(await page.innerText('main'),/登录查看我的简报/)
    assert.equal((await page.request.get(origin+'/venturescope/api/briefs')).status(),401)
    assert.equal(await page.locator('[data-brief-report]').count(),0)
    await page.goto(origin+'/venturescope/buyer#account')
    await page.waitForSelector('#account #register')
    assert.equal(new URL(page.url()).hash,'#account')
    assert.deepEqual(problems,[])
    console.log('checked width',width)
    await context.close()
  }
  data.reportGuestStatus=401
  data.signedIn=false
  data.checkout=false
  console.log(data)
  writeFileSync(process.argv.includes('--conversion')?'planning/conversion/english.json':'planning/receipts/public.json',JSON.stringify(data,null,2))
}finally{await browser.close()}
