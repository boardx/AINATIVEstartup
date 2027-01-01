// node --experimental-strip-types scripts/verify-more-panels.mjs [base] [--directory-only]
// --offline checks the read-only snapshot and sample rendering without a browser or network.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {speedrunMore} from '../src/speedrun-more.ts'
import {ycMore} from '../src/yc-more.ts'

const local='http://127.0.0.1:8794',production='https://global-startup.org'
const args=process.argv.slice(2),offline=args.length===1&&args[0]==='--offline'
const directoryOnly=args.includes('--directory-only')
const bases=args.filter(arg=>arg!=='--directory-only'),base=offline?local:bases[0]??local
assert(offline||bases.length<=1&&args.length===bases.length+Number(directoryOnly)&&[local,production].includes(base),
  'Use --offline alone or supply a supported origin and optional --directory-only')
const groups=[...ycMore,...speedrunMore]
const cases={
  'support-tickets':['tickets','Open','Duckie','Parahelp'],
  'user-simulation':['simulation','Rehearsals','Primitive Labs','Tenera'],
  'knowledge-retrieval':['knowledge','Sentra','Verra','Kanu AI']
}
assert.deepEqual(groups.map(g=>g.key).sort(),Object.keys(cases).sort())
for(const g of groups)assert.deepEqual(g.companies.map(c=>c.name),cases[g.key].slice(1))
const han=/\p{Script=Han}/u
const api=base+'/venturescope/api/',preview=api+'briefs/preview'
const headers={'X-GS-Verification':'public-check'}
const output='.local/iterations/'+(base===local?'local':'prod')
const report={base,checked:new Date().toISOString(),qaOnly:true,directoryOnly,posts:0,cards:[],results:[]}
const kind=g=>g.key==='support-tickets'?'yc':'speedrun'
const search=(g,host='')=>api+'directory?'+new URLSearchParams({page:'1',limit:'25',...(host?{q:host}:{}),group:kind(g)})
function payload(g,en){
  // Pin the request to the public example shipped with this checkout.
  const js=readFileSync(en?'public/buyer.js':'public/briefs.js','utf8')
  const line=js.split('\n').find(s=>s.trim().startsWith("'"+g.key+"':["))
  const question=line?.match(/,'([^']+)'\],?$/)?.[1]
  assert.ok(question?.length>=10,g.key)
  return {question,source:g.key,role:'product',buyer:'exploring',days:90,volume:5,
    ...(en?{locale:'en',campaign:'organic',referral:null}:{})}
}
function cardData(data,g,c){
  assert.ok(data.revision)
  report.revision??=data.revision
  assert.equal(data.revision,report.revision,'Directory revision changed')
  const rows=data.items.filter(r=>r.id===c.id)
  assert.equal(rows.length,1,c.name)
  const [r]=rows
  assert.equal(r.name,c.name)
  assert.equal(r.ai,true)
  assert.equal(new URL(r.website).origin.replace('https://www.','https://'),'https://'+c.host)
  assert(kind(g)==='yc'?r.status==='Active':[null,'Unknown','Active'].includes(r.status))
  assert.deepEqual(r.links.filter(l=>l.kind===kind(g)).map(l=>[l.batch,l.year,l.source]),[[c.cohort,c.year,c.profile]])
  assert.deepEqual(r.productReview,{key:g.key,task:g.task,summary:c.summary,check:c.check,
    profile:c.profile,source:c.source,checked:c.checked})
  report.cards.push({id:r.id,name:r.name,kind:kind(g),batch:c.cohort,year:c.year,status:r.status,review:r.productReview})
  return r
}
function examples(rows,g,en){
  assert.deepEqual(rows.map(r=>r.name),cases[g.key].slice(1))
  for(const [i,c] of g.companies.entries()){
    const r=rows[i]
    assert.deepEqual([r.checked,r.source,r.documentation,r.summary],[c.checked,c.profile,c.source,en?c.englishSummary:c.summary])
    assert(r.reason.includes((kind(g)==='yc'?'YC ':'a16z Speedrun ')+c.cohort))
    assert(r.reason.includes(en?c.englishCheck:c.check))
    if(report.cards.find(item=>item.id===c.id)?.status!=='Active'){
      assert(r.reason.includes(en?'Operating status unknown':'当前营业状态待核实'))
    }
  }
}
async function sources(container,c){
  const links=container.locator('a[href^="https://"]')
  assert.deepEqual((await links.evaluateAll(nodes=>nodes.map(a=>a.href))).sort(),[c.profile,c.source].sort())
  for(const link of await links.all())assert(await link.isVisible())
}
async function directory(page,g){
  await page.locator('#rows[aria-busy="false"] .dir-result').first().waitFor()
  for(const c of g.companies){
    const [reply]=await Promise.all([page.waitForResponse(r=>r.url()===search(g,c.host)),page.fill('#search',c.host)])
    assert.equal(reply.status(),200)
    const row=cardData(await reply.json(),g,c)
    const card=page.locator('.dir-result').filter({has:page.locator('.dir-product[aria-label="'+c.name+' 的同一任务对照"]')})
    await card.locator('summary').click()
    assert.equal(await card.locator('.dir-company b').innerText(),c.name)
    const product=card.locator('.dir-product'),text=await product.innerText()
    for(const detail of [g.task,c.summary,c.check,c.checked,c.cohort,'未实测'])assert(text.includes(detail),c.name+' missing '+detail)
    assert.equal(text.includes('营业状态待核实'),row.status!=='Active')
    await sources(product,c)
    const next=product.locator('[data-dir-brief]')
    assert.equal(await next.getAttribute('href'),'#briefs/'+g.key)
    assert(await next.isVisible())
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await product.screenshot({path:output+'/more-card-'+c.id+'.png'})
    if(c===g.companies.at(-1)&&!directoryOnly)await next.click()
  }
}
async function sample(card,g,en){
  const details=card.locator('[data-brief-example]'),body=details.locator('.be-page'),toggle=details.locator('summary')
  assert.equal(await details.count(),1)
  assert.equal(await details.getAttribute('data-case'),cases[g.key][0])
  assert((await toggle.innerText()).includes(en?'Sample brief':'交付示例'))
  assert(await body.isHidden())
  await toggle.click()
  assert(await body.isVisible())
  assert.match(await body.innerText(),en?/Untested example\. No customer report or measured results/:/未经实测，非真实客户报告/)
  assert.equal(await body.locator('h3').count(),4)
  assert.equal(await body.locator('li').count(),2)
  assert.deepEqual(await body.locator('td').allTextContents(),Array(4).fill('—'))
  assert.equal(await details.locator('a,button,input,form').count(),0)
  return details
}
async function panel(browser,g,en){
  const lang=en?'en':'zh',key=g.key,input=payload(g,en)
  const address=base+(en?'/venturescope/buyer#':'/#briefs/')+key
  const context=await browser.newContext({locale:en?'en-US':'zh-CN',serviceWorkers:'block',
    extraHTTPHeaders:headers,viewport:{width:390,height:850}})
  const errors=[],page=await context.newPage()
  let armed=false,posts=0,anonymous=false
  page.setDefaultTimeout(25000)
  page.on('pageerror',e=>errors.push(e.message))
  const searches=new Set(en?[]:[search(g),...g.companies.map(c=>search(g,c.host))])
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    try{
      assert.equal(url.origin,base)
      assert(!url.username&&!url.password)
      const h=await req.allHeaders()
      assert.equal(h['x-gs-verification'],'public-check')
      assert(!h.cookie&&!h.authorization,'Credentials refused')
      if(req.method()==='GET'){
        assert(searches.delete(url.href)||!url.search&&(['/','/venturescope/buyer','/favicon.ico'].includes(url.pathname)||
          /^\/venturescope\/(?:[\w.-]+\.(?:js|css|svg)|api\/(?:account|health|companies))$/.test(url.pathname)))
      }else{
        assert.equal(req.method(),'POST')
        assert.equal(req.url(),preview)
        assert(armed&&!directoryOnly&&posts===0,'Unexpected preview')
        armed=false
        assert.deepEqual(req.postDataJSON(),input)
        posts++
        report.posts++
      }
      const requestHeaders={...req.headers()}
      delete requestHeaders['if-none-match']
      delete requestHeaders['if-modified-since']
      const response=await route.fetch({headers:requestHeaders,maxRedirects:0,maxRetries:0,timeout:25000})
      assert(response.status()<300||response.status()>=400,'Redirect refused')
      if(url.href===api+'account'){
        assert.equal(response.status(),200)
        const account=await response.json()
        assert(!account.user)
        if(base===local)assert.equal(account.billing,'off')
        anonymous=true
      }
      await route.fulfill({response})
    }catch(error){
      errors.push(req.method()+' '+url.pathname+' '+error.message)
      await route.abort()
    }
  })
  try{
    const start=en?address:base+'/#cohorts/'+(kind(g)==='yc'?'YC':'speedrun')
    assert.equal((await page.goto(start)).status(),200)
    if(!en)await directory(page,g)
    assert.equal(searches.size,0)
    if(directoryOnly)return
    const form=page.locator(en?'#request':'#brief-form'),button=form.locator('button[type=submit]')
    if(en)await page.locator('#account [data-act=login]').waitFor()
    await button.waitFor()
    assert.equal(page.url(),address)
    assert.equal((await form.locator('[name=question]').inputValue()).trim(),input.question)
    if(en)assert.doesNotMatch(input.question+await form.innerText(),han)
    assert.deepEqual(errors,[])
    assert(anonymous)
    armed=true
    const [reply]=await Promise.all([page.waitForResponse(r=>r.url()===preview&&r.request().method()==='POST'),button.click()])
    assert.equal(reply.status(),200,address)
    const value=await reply.json()
    assert.deepEqual([value.plan,value.usd,value.qualified],['team',199,false])
    examples(value.examples,g,en)
    if(en)assert.doesNotMatch(JSON.stringify(value),han)
    const card=page.locator(en?'#preview':'#brief-quote'),rows=card.locator(en?'article':'.bf-company')
    await rows.nth(2).waitFor()
    assert.equal(await rows.count(),3)
    assert.match(await card.innerText(),/Team[\s\S]*\$199\b/)
    assert.equal(await card.locator('a[href^="https://"]').count(),6)
    for(const [i,c] of g.companies.entries()){
      const row=rows.nth(i),text=await row.innerText(),example=value.examples[i]
      assert.equal(await row.locator(en?'h3':'strong').innerText(),c.name)
      for(const part of [example.summary,example.reason,c.checked])assert(text.includes(part),c.name+' missing '+part)
      await sources(row,c)
    }
    const details=await sample(card,g,en)
    if(en)assert.doesNotMatch(await card.innerText(),han)
    if(base===local)assert.equal(await card.locator('[data-act=sign],a[href="#plans/briefs"]').count(),0)
    assert.equal(await page.locator('#checkout,#save,#brief-order,a[href*="stripe.com"]').count(),0)
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:880})
      assert(await details.evaluate(el=>document.documentElement.scrollWidth<=innerWidth&&el.scrollWidth<=el.clientWidth+1),address+' overflow '+width)
      if(width===390)await card.screenshot({path:output+'/more-panel-'+lang+'-'+key+'.png'})
    }
    await details.locator('summary').click()
    assert(await details.locator('.be-page').isHidden())
    assert.equal(posts,1)
    report.results.push({lang,key,address,sample:cases[key][0],plan:value.plan,usd:value.usd,examples:value.examples})
  }finally{
    await context.close()
    assert.deepEqual(errors,[])
  }
}

async function offlineCheck(){
  const {DatabaseSync}=await import('node:sqlite')
  const {directory}=await import('../src/directory.ts')
  const {selectedResearch}=await import('../src/selection.ts')
  const {briefExample}=await import('../public/brief-example.js')
  const sqlite=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
  const db={prepare(sql){
    const statement=sqlite.prepare(sql)
    const bind=(...args)=>({bind,first:async()=>statement.get(...args),all:async()=>({results:statement.all(...args)})})
    return bind()
  }}
  try{
    for(const g of groups){
      for(const c of g.companies)cardData(await (await directory(db,new URL(search(g,c.host)))).json(),g,c)
      for(const en of [false,true]){
        const {question}=payload(g,en)
        const selected=await selectedResearch(db,question,en,{revision:report.revision,ids:g.companies.map(c=>c.id)},false)
        const rows=selected.matches.map(({company,reason})=>({...company,reason}))
        examples(rows,g,en)
        assert(briefExample(en,rows).includes('data-case="'+cases[g.key][0]+'"'))
      }
    }
    assert.equal(report.cards.length,9)
    console.log('Offline only. Checked nine directory entries and six bilingual selections and samples.',report.revision)
  }finally{sqlite.close()}
}
if(offline)await offlineCheck()
else{
  const {chromium}=await import('playwright')
  mkdirSync(output,{recursive:true})
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{
    for(const en of directoryOnly?[false]:[false,true])for(const g of groups)await panel(browser,g,en)
  }finally{await browser.close()}
  assert.equal(report.posts,directoryOnly?0:6)
  assert.equal(report.results.length,report.posts)
  assert.equal(new Set(report.cards.map(c=>c.id)).size,9)
  writeFileSync(output+(directoryOnly?'/more-directory.json':'/more-panels.json'),JSON.stringify(report,null,2)+'\n')
  console.log(JSON.stringify(report))
}
