// Anonymous preview only, including on the production domain.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'

const base=process.argv[2]||'https://global-startup.org'
const live=base==='https://global-startup.org'
assert(live||/^http:\/\/127\.0\.0\.1:\d+$/.test(base))
const root=base+'/venturescope/',guide=root+'research/startup-data-evaluation/'
const dir='.local/iterations/'+(live?'prod':'local')
mkdirSync(dir,{recursive:true})
const seen={base,checked:new Date().toISOString(),qaOnly:true,results:[]}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  for(const en of [true,false]){
    const lang=en?'en':'zh'
    const page=await browser.newPage({extraHTTPHeaders:{'X-GS-Verification':'public-check'},serviceWorkers:'block',
      locale:en?'en-US':'zh-CN',viewport:{width:en?375:390,height:850}})
    const posts=[],errors=[]
    page.setDefaultTimeout(25000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',r=>{if(!r.ok()&&r.status()!==304&&r.status()!==422&&r.status()!==301)console.log(r.status(),r.url().split('?')[0])})
    await page.route('**/*',route=>{
      const r=route.request(),u=new URL(r.url())
      if(u.origin===base&&r.headers()['x-gs-verification']==='public-check'){
        if(r.method()==='GET')return route.continue()
        if(r.method()==='POST'&&['match','briefs/preview'].some(s=>r.url()===root+'api/'+s)){
          posts.push(r.postDataJSON())
          return route.continue()
        }
      }
      errors.push('blocked '+r.method()+' '+u.pathname)
      return route.abort()
    })
    if(en){
      const r=await page.goto(guide)
      assert.equal(r.status(),200)
      assert.match(await page.title(),/startup database/i)
      await page.locator('a[href*="from=coverage"]').first().click()
      await page.waitForURL(root+'match?lang=en&from=coverage')
    }else await page.goto(root+'match?lang=zh')
    await page.click('#code-example')
    await page.click('#run')
    const ids=['codeant-ai','coderabbit','greptile']
    for(const id of ids){
      const item=page.locator('[data-pick="'+id+'"]').first()
      await item.waitFor({state:'attached'})
      const details=page.locator('#rows details').filter({has:page.locator('[data-pick="'+id+'"]')}).first()
      if(!await details.evaluate(d=>d.open))await details.locator('summary').click()
      await item.click()
    }
    assert(await page.isDisabled('#shortlist-brief'))
    await page.check('#shortlist-consent')
    await page.click('#shortlist-brief')
    await page.waitForURL(en?root+'buyer#selected':base+'/#briefs/selected')
    await page.waitForSelector('[data-selected]')
    assert.equal(posts.length,1)
    assert(await page.evaluate(()=>!sessionStorage.getItem('gs.shortlist.once')))
    assert.match(await page.innerText('[data-selected]'),/CodeAnt AI.*CodeRabbit.*Greptile/s)
    const preview=en?'#request button[type=submit]':'#brief-form button[type=submit]'
    const card=en?'#preview':'#brief-quote'
    const [r]=await Promise.all([page.waitForResponse(r=>r.url()===root+'api/briefs/preview'),page.click(preview)])
    assert.equal(r.status(),200)
    const value=await r.json()
    assert.deepEqual(value.selection.ids,ids)
    assert.equal(posts.length,2)
    assert.deepEqual(posts[1].selection,value.selection)
    assert(!JSON.stringify(posts[1]).includes('https://'))
    assert.deepEqual(value.examples.map(e=>e.name),['CodeAnt AI','CodeRabbit','Greptile'])
    assert.equal(value.usd,199)
    await page.waitForSelector(en?'#preview article':'#brief-quote .bf-company')
    if(live)await page.waitForSelector(en?'[data-act=sign]':'#brief-quote a[href="#plans/briefs"]')
    else assert.equal(await page.locator('[data-act=sign],#brief-quote a[href="#plans/briefs"]').count(),0)
    assert.equal(await page.locator(card+' a[href^="https://"]').count(),3)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:dir+'/selected-'+lang+'.png'})
    const stale=await page.evaluate(async input=>{
      const response=await fetch('/venturescope/api/briefs/preview',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...input,selection:{...input.selection,revision:'expired'}})})
      return [response.status,Object.keys(await response.json())]
    },posts[1])
    assert.deepEqual(stale,[422,['error']])
    await page.reload()
    await page.waitForSelector(en?'#choices a[href="#research"]':'a[href="#briefs"].external, .bf a[href="#briefs"]')
    assert(!await page.isVisible(preview))
    assert.equal(posts.length,3)
    assert.deepEqual(errors,[])
    seen.results.push({lang,revision:value.selection.revision,names:value.examples.map(m=>m.name),price:value.usd,stale:stale[0],replay:'blocked'})
    await page.close()
  }
  writeFileSync(dir+'/selected.json',JSON.stringify(seen,null,2)+'\n')
  console.log(JSON.stringify(seen))
}finally{await browser.close()}
