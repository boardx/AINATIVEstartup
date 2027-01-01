// Live, read-only checks plus two anonymous, specifically marked quote previews.
// A fresh context cannot sign in. Only requests to the public hostname are permitted.
import {chromium} from 'playwright'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const base='https://global-startup.org'
const events=[]
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  for (const [suffix,width,amount,plan,volume] of [
    ['/#briefs/refunds/v5',390,199,'team',5],
    ['/venturescope/buyer#coding/v25',1280,1490,'studio',25],
    ['/venturescope/buyer#account',390,0,'',0],
    ['/#plans',1280,0,'',0],
    ['/',390,0,'',0]
  ]) {
    const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',
      extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
    const page=await context.newPage(),failed=[],errors=[]
    let previews=0
    page.on('pageerror',err=>errors.push(err.name))
    await context.route('**/*',async route=>{
      const r=route.request(),u=new URL(r.url())
      const safe=u.origin===base && !u.search && r.headers()['x-gs-verification']==='public-check'
      if(safe && r.method()==='GET' && (u.pathname==='/' ||
        /^\/venturescope\/(?:buyer|[a-z-]+\.(js|css|svg)|api\/(?:health|account|companies))$/.test(u.pathname)))return route.continue()
      if(safe && r.method()==='POST' && u.pathname==='/venturescope/api/briefs/preview' && amount && !previews){
        const data=r.postDataJSON()
        if(!data.consent && data.buyer==='exploring' && data.volume===volume && data.question.length<300){
          previews++
          return route.continue()
        }
      }
      failed.push(u.pathname)
      return route.abort()
    })
    const en=suffix.startsWith('/venturescope/')
    const resp=await page.goto(base+suffix,{waitUntil:'domcontentloaded',timeout:45000})
    assert.equal(resp.status(),200)
    const addresses=['hello@global-startup.org','support@global-startup.org']
    for(const addr of addresses){
      const anchor=page.locator('a[href="mailto:'+addr+'"]')
      await anchor.waitFor({state:'visible',timeout:12000})
      assert.equal((await anchor.textContent()).trim(),addr)
    }
    const item={suffix,width,mailto:addresses,errors,failed}
    if(amount){
      const form=en?'#request':'#brief-form'
      await page.waitForSelector(form,{timeout:30000})
      assert.equal(await page.inputValue(form+' input[name=volume]'),String(volume))
      assert.match(await page.inputValue(form+' textarea'),en?/code review/i:/Shopify/)
      const [response]=await Promise.all([page.waitForResponse(r=>r.url()===base+'/venturescope/api/briefs/preview'),page.click(form+' button[type=submit]')])
      const quote=await response.json()
      assert.equal(response.status(),200)
      assert.equal(quote.plan,plan)
      assert.equal(quote.usd,amount)
      assert.equal(quote.examples.length,3)
      assert(!quote.qualified)
      const ready=en?'#preview [data-act=sign]':'#brief-quote a[href="#plans/briefs"]'
      await page.waitForSelector(ready)
      Object.assign(item,{previews,plan,volume,amount,companies:quote.examples.map(x=>x.name),saved:false})
    }else if(suffix.endsWith('#account')){
      await page.waitForSelector('#account #register')
      assert.equal(new URL(page.url()).hash,'#account')
    }else if(suffix.endsWith('#plans'))await page.waitForSelector('.mb-account')
    assert.deepEqual(failed,[])
    assert.deepEqual(errors,[])
    item.overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)
    assert(item.overflow<=1)
    events.push(item)
    await context.close()
    console.log('Verified',suffix,plan,volume)
  }
  mkdirSync('.local/loop',{recursive:true})
  writeFileSync('.local/loop/public.json',JSON.stringify({utc:new Date(),events},null,2)+'\n')
}finally{await browser.close()}
