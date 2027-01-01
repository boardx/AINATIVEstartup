// Public released pages and anonymous evidence only. No registration, charges,
// real lists, billing actions or model requests. The server excludes these QA calls.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
const base=process.argv[2]||'https://global-startup.org'
const live=base==='https://global-startup.org'
assert(live||/^http:\/\/127\.0\.0\.1:\d+$/.test(base))
const dir='.local/iterations/'+(live?'prod':'local')
mkdirSync(dir,{recursive:true})
const checks={date:new Date().toISOString(),base}
const headers={'X-GS-Verification':'public-check'}
const host=base+'/venturescope/'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:390,height:844},serviceWorkers:'block',extraHTTPHeaders:headers})
  const errors=[]
  page.setDefaultTimeout(45000)
  page.on('requestfailed',r=>{if(r.url().startsWith(base+'/'))console.log('Request failed',r.url().split('?')[0],r.failure()?.errorText)})
  page.on('response',r=>{if(r.request().isNavigationRequest()||r.url().endsWith('/api/match'))console.log('Route',r.status(),r.url().split('?')[0],r.headers()['cache-control'])})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/Content Security|Refused to|violates/i.test(m.text()))errors.push(m.text())})
  await page.route('**/*',route=>{
    const r=route.request()
    if(r.url().startsWith('blob:'))return route.continue()
    if(new URL(r.url()).origin===base&& (r.method()==='GET'||(r.method()==='POST'&&[host+'api/match',host+'api/briefs/preview'].includes(r.url()))))return route.continue()
    return route.abort()
  })
  const capture=async name=>{
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+name)
    await page.screenshot({path:dir+'/'+name+'.png'})
  }
  await page.goto(base+'/#home')
  await page.waitForSelector('#ask')
  await page.waitForFunction(()=>[...document.querySelectorAll('.hero svg use')].some(i=>i.getBBox().width>0))
  assert((await page.innerText('.hero h1')).includes('该走哪条路'))
  if(live)assert.equal(await page.inputValue('#mode'),'basic')
  await capture('home')
  await page.locator('.hero .bf-discover a[href="#briefs"]').click()
  await page.fill('#brief-question','YC 2025年为财务团队做发票处理，谁值得对比？')
  const post=async selector=>{
    const request=page.waitForResponse(r=>r.url()===host+'api/briefs/preview')
    await page.click(selector)
    const r=await request
    assert.equal(r.status(),200,await r.text().then(s=>s.slice(0,100)))
    return r.json()
  }
  const yc=await post('#brief-form button[type=submit]')
  assert.equal(yc.examples.length,3)
  assert(yc.examples.every(x=>x.source.startsWith('https://www.ycombinator.com/companies/')))
  checks.yc=yc.examples.map(x=>x.name)
  await page.waitForSelector('#brief-quote .bf-company:nth-of-type(2)')
  assert.equal(await page.locator('#brief-quote .bf-company').count(),3)
  if(live)await page.waitForSelector('#brief-quote a[href="#plans/briefs"]')
  await capture('preview')
  await page.goto(base+'/#companies')
  await page.locator('a[href^="/venturescope/match"]').first().click()
  await page.waitForURL(host+'match**',{waitUntil:'load'})
  await page.waitForFunction(()=>typeof document.querySelector('#example')?.onclick==='function')
  await page.click('#example')
  assert.match(await page.inputValue('#items'),/Stripe/)
  const [match]=await Promise.all([page.waitForResponse(r=>r.url()===host+'api/match'),page.click('#run')])
  assert.equal(match.status(),200)
  assert.match(match.headers()['cache-control'],/no-store/)
  const data=await match.json()
  assert.deepEqual(data.rows.map(x=>x.status).sort(),['ambiguous','matched','matched','missing'])
  assert(data.rows.find(x=>x.status==='ambiguous').candidates.length>=2)
  const rows=page.locator('#rows details[data-status]')
  await rows.nth(3).waitFor()
  const dl=page.waitForEvent('download')
  await page.click('#download')
  const file=await dl
  assert.match(file.suggestedFilename(),/\.csv$/)
  assert.equal(await file.failure(),null)
  checks.match={revision:data.revision,example:data.rows.map(x=>x.status)}
  await capture('match')
  await page.setViewportSize({width:1230,height:880})
  await page.goto(host+'research/')
  await page.click('a[href$="/code-review-evaluation/"]')
  await page.waitForSelector('a.cta')
  assert(await page.evaluate(()=>getComputedStyle(document.body).fontFamily.toLowerCase().includes('sans-serif')))
  await capture('guide')
  await page.locator('a.cta[href="/venturescope/buyer#coding/guide"]').first().click()
  await page.waitForSelector('[data-topic="coding"][aria-pressed="true"]')
  assert.match(await page.inputValue('#question'),/GitLab.*repeat comments/i)
  const en=await post('#request button.primary')
  assert.equal(en.examples.length,3)
  assert.equal(en.usd,199)
  assert.equal(en.qualified,false)
  assert.equal(page.url(),host+'buyer#coding/guide')
  checks.en=en.examples.map(c=>c.name)
  await page.waitForSelector('#preview article')
  await capture('english')
  const fail=await page.request.post(host+'api/briefs/preview',{headers:{...headers,Origin:base},data:{question:'YC 2025 年代码审查工具应该选什么？',role:'product',buyer:'exploring',days:90,volume:3}})
  assert.equal(fail.status(),422)
  assert.deepEqual(errors,[])
  checks.withheld=fail.status()
  writeFileSync(dir+'/result.json',JSON.stringify(checks,null,2)+'\n')
  console.log(checks)
}finally{await browser.close()}
