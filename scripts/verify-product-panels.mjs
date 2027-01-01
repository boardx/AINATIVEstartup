// node --experimental-strip-types scripts/verify-product-panels.mjs [base] [--directory-only]
// No sign-in, saved brief, checkout, vendor navigation or automatic retry.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {invoiceGroup} from '../src/invoice-evidence.ts'
import {speedrunGroups} from '../src/speedrun-evidence.ts'

const local='http://127.0.0.1:8794',production='https://global-startup.org'
const args=process.argv.slice(2),directoryOnly=args.includes('--directory-only')
const bases=args.filter(s=>s!=='--directory-only')
const base=bases[0]??local
assert(bases.length<=1&&args.length===bases.length+Number(directoryOnly)&&[local,production].includes(base),
  'Expected a supported base URL and at most one --directory-only flag')
const groups=[invoiceGroup,speedrunGroups.find(g=>g.key==='industrial-quotes')]
for(const g of groups)assert.equal(g?.companies.length,3)
const api=base+'/venturescope/api/',preview=api+'briefs/preview'
const headers={'X-GS-Verification':'public-check'}
const output='.local/iterations/'+(base===local?'local':'prod')
const report={base,qaOnly:true,checked:new Date().toISOString(),directoryOnly,posts:0,results:[]}
const han=/\p{Script=Han}/u

async function directory(){
  let revision
  for(const group of groups)for(const c of group.companies){
    const kind=group===invoiceGroup?'yc':'speedrun'
    const params=new URLSearchParams({group:kind,batch:c.cohort,ai:'1',q:c.name,limit:'100'})
    const response=await fetch(api+'directory?'+params,{headers,redirect:'error',signal:AbortSignal.timeout(30000)})
    assert.equal(response.status,200,c.name)
    const data=await response.json()
    assert.ok(data.revision)
    revision??=data.revision
    assert.equal(data.revision,revision,'Directory changed during verification')
    const rows=data.items.filter(row=>row.id===c.id)
    assert.equal(rows.length,1,c.name)
    const [row]=rows
    assert.equal(row.name,c.name)
    assert.equal(row.ai,true)
    assert.ok(kind==='yc'?row.status==='Active':[null,'Unknown','Active'].includes(row.status))
    assert.equal(new URL(row.website).hostname.replace(/^www\./,''),c.host)
    const links=row.links.filter(l=>l.kind===kind&&l.source===c.profile&&l.batch===c.cohort)
    assert.equal(links.length,1,c.name)
    assert.equal(links[0].year,c.cohort==='SR006'?2026:2025)
    assert.deepEqual(row.productReview,{key:group.key,task:group.task,summary:c.summary,check:c.check,
      profile:c.profile,source:c.source,checked:c.checked},c.name)
    report.results.push({revision,id:row.id,name:row.name,kind,batch:c.cohort,status:row.status,productReview:row.productReview})
  }
}

async function panel(browser,group,en){
  const lang=en?'en':'zh',key=group.key
  const address=base+(en?'/venturescope/buyer#':'/#briefs/')+key
  const context=await browser.newContext({locale:en?'en-US':'zh-CN',serviceWorkers:'block',
    extraHTTPHeaders:headers,viewport:{width:en?375:390,height:850}})
  const page=await context.newPage()
  page.setDefaultTimeout(25000)
  const errors=[]
  let armed=false,posts=0,question,anonymous=false
  page.on('pageerror',error=>errors.push(error.message))
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    try{
      assert.equal(url.origin,base)
      assert.equal(req.headers()['x-gs-verification'],'public-check')
      if(req.method()==='GET'){
        assert(['/','/venturescope/buyer','/favicon.ico'].includes(url.pathname)||
          /^\/venturescope\/(?:[\w.-]+\.(?:js|css|svg)|api\/(?:account|health|companies))$/.test(url.pathname))
      }else{
        assert.equal(req.method(),'POST')
        assert.equal(req.url(),preview)
        assert(armed&&posts===0,'Unexpected preview before the click or a duplicate request')
        armed=false
        const input=req.postDataJSON()
        assert.equal(input.question,question)
        assert.equal(input.source,key)
        assert.equal(input.locale??'zh',lang)
        assert.equal(input.buyer,'exploring')
        assert(!input.selection&&!input.referral&&!input.consent)
        posts++
        report.posts++
      }
      // Browser redirects can leave the request interceptor. Never follow one.
      // Chromium revalidates SVG symbols when the preview replaces the form.
      const requestHeaders={...req.headers()}
      delete requestHeaders['if-none-match']
      delete requestHeaders['if-modified-since']
      const response=await route.fetch({headers:requestHeaders,maxRedirects:0,maxRetries:0,timeout:25000})
      assert(response.status()<300||response.status()===304||response.status()>=400,'Redirect refused '+response.status())
      if(url.href===api+'account'){
        assert.equal(response.status(),200)
        const account=await response.json()
        assert(!account.user)
        if(base===local)assert.equal(account.billing,'off')
        anonymous=true
      }
      return await route.fulfill({response})
    }catch(error){
      errors.push(req.method()+' '+url.pathname+' '+error.message)
      await route.abort()
    }
  })
  try{
    const response=await page.goto(address)
    assert.equal(response.status(),200)
    const form=page.locator(en?'#request':'#brief-form')
    const button=form.locator('button[type=submit]')
    await button.waitFor()
    assert.equal(page.url(),address)
    question=(await form.locator('[name=question]').inputValue()).trim()
    assert.ok(question.length>=10,lang+' '+key+' needs a prefilled question')
    if(en)assert.doesNotMatch(question+await form.innerText(),han)
    assert.equal(posts,0)
    assert.deepEqual(errors,[])
    armed=true
    const [reply]=await Promise.all([page.waitForResponse(r=>r.url()===preview&&r.request().method()==='POST'),button.click()])
    assert.equal(reply.status(),200,address)
    const value=await reply.json()
    assert.equal(value.plan,'team')
    assert.equal(value.usd,199)
    assert.equal(value.qualified,false)
    assert.equal(value.examples.length,3)
    if(en)assert.doesNotMatch(JSON.stringify(value),han)
    const card=page.locator(en?'#preview':'#brief-quote')
    const rows=card.locator(en?'article':'.bf-company')
    await rows.nth(2).waitFor()
    assert.equal(await rows.count(),3)
    const text=await card.innerText()
    assert.match(text,/Team[\s\S]*\$199\b/)
    if(en)assert.doesNotMatch(text,han)
    assert.equal(await card.locator('a[href^="https://"]').count(),6)
    if(base===local)assert.equal(await card.locator('[data-act=sign],a[href="#plans/briefs"]').count(),0)
    assert.equal(await page.locator('#checkout,#save,#brief-order,a[href*="stripe.com"]').count(),0)
    for(const [i,c] of group.companies.entries()){
      const example=value.examples[i],row=rows.nth(i)
      assert.deepEqual([example.name,example.checked,example.source,example.documentation,example.summary],
        [c.name,c.checked,c.profile,c.source,en?c.englishSummary:c.summary])
      const program=group===invoiceGroup?'YC':'a16z Speedrun'
      assert.ok(example.reason.includes(program+' '+c.cohort),example.reason)
      assert.ok(example.reason.includes(en?c.englishCheck:c.check),example.reason)
      const shown=await row.innerText()
      for(const detail of [c.name,c.checked,example.summary,example.reason])assert.ok(shown.includes(detail),c.name+' missing '+detail)
      const links=row.locator('a[href^="https://"]')
      assert.deepEqual((await links.evaluateAll(items=>items.map(a=>a.href))).sort(),[c.profile,c.source].sort())
      for(const link of await links.all())assert(await link.isVisible())
    }
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:880})
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),address+' overflow '+width)
      if(width===390)await card.screenshot({path:output+'/panel-'+lang+'-'+key+'.png'})
    }
    assert.equal(posts,1)
    assert.ok(anonymous,'Missing anonymous account check')
    assert.deepEqual(errors,[])
    report.results.push({lang,key,address,plan:value.plan,usd:value.usd,examples:value.examples})
  }catch(error){
    if(errors.length)console.error(address,errors)
    throw error
  }finally{await context.close()}
}

async function rejectScope(source,question){
  const input={question,source,locale:'en',role:'product',buyer:'exploring',days:90,volume:5}
  report.posts++
  const response=await fetch(preview,{method:'POST',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(25000),
    headers:{...headers,Origin:base,'Content-Type':'application/json'},body:JSON.stringify(input)})
  assert.equal(response.status,422,question)
  const body=await response.json()
  assert.deepEqual(Object.keys(body),['error'])
  assert.ok(typeof body.error==='string'&&body.error.trim())
  assert.doesNotMatch(body.error,han)
  report.results.push({source,question,status:response.status,error:body.error})
}

mkdirSync(output,{recursive:true})
if(directoryOnly)await directory()
else{
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{
    for(const en of [false,true])for(const group of groups)await panel(browser,group,en)
  }finally{await browser.close()}
  await rejectScope('invoice','Show me only YC 2024 invoice processing tools for accounts payable')
  await rejectScope('industrial-quotes','Compare a16z Speedrun SR006 AI companies for industrial RFQ quoting, with sales review before sending quotes.')
}
assert.equal(report.posts,directoryOnly?0:6)
assert.equal(report.results.length,6)
writeFileSync(output+(directoryOnly?'/product-directory.json':'/product-panels.json'),JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report))
