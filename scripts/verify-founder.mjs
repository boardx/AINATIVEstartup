// Only the free report is exercised. Reject any non-local inference,
// payment or feedback request, even if a navigation changes the default.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const base=process.argv[2]||'http://127.0.0.1:8794'
const live=base==='https://global-startup.org'
assert(live||/^http:\/\/127\.0\.0\.1:\d+$/.test(base))
const dir='.local/iterations/'+(live?'prod':'local')
mkdirSync(dir,{recursive:true})
const sample='我们想为创业者做全球 AI 创业公司数据库，跟踪竞品和融资，按创始人的想法生成有出处的调研报告和战略路线图。现有公开公司资料，还没有付费客户，希望三个月内拿到首单。该先卖调研服务、接入孵化器，还是做独立产品？'
const proof={base,checked:new Date().toISOString(),widths:[],analyze:0}
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:1280,height:900},serviceWorkers:'block',
    extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(18000)
  const endpoint=base+'/venturescope/api/analyze'
  await page.route('**/*',route=>{
    const r=route.request()
    if(r.url().startsWith('blob:'))return route.continue()
    if(new URL(r.url()).origin===base){
      if(r.method()==='GET')return route.continue()
      if(r.method()==='POST'&&r.url()===endpoint&&r.postDataJSON()?.localOnly===true&&r.headers()['x-gs-verification']==='public-check'){
        proof.analyze++
        return route.continue()
      }
      errors.push('blocked '+r.url().split('?')[0])
    }
    return route.abort()
  })
  await page.goto(base+'/#home/founder')
  await page.waitForSelector('#idea')
  assert.equal(await page.inputValue('#idea'),sample)
  assert.equal(await page.inputValue('#mode'),'basic')
  assert.equal(proof.analyze,0)
  const req=page.waitForResponse(r=>r.url()===endpoint)
  await page.click('#ask .primary')
  const response=await req
  assert.equal(response.status(),200)
  const data=await response.json(),f=data.founder
  assert.equal(data.engine,'rules')
  assert.equal(data.scope,'')
  assert(f.context.ready&&f.context.buyerKnown)
  assert.equal(f.choices[0].order[0],'service')
  assert.equal(f.paths.length,3)
  assert(f.paths.every(p=>p.milestones.length===3&&f.trends.some(t=>t.id===p.trendId)))
  assert(data.matches.length>0&&data.matches.every(m=>m.validation?.check))
  Object.assign(proof,{engine:data.engine,revision:f.market.revision,checkedData:f.market.checked,
    pool:f.market.pool,comparable:f.market.comparable,partial:f.market.partial,headline:f.headline,
    checks:data.matches.map(m=>[m.company.name,m.validation.label]),sources:f.trends.map(t=>t.url)})
  await page.waitForSelector('.founder-report[data-bound]')
  assert.equal(await page.locator('[data-founder-trend]').count(),3)
  assert.equal(await page.locator('[data-founder-choice]').count(),4)
  const select=async key=>{
    await page.click('[data-founder-choice="'+key+'"]')
    const path=f.choices.find(c=>c.key===key).order[0]
    await page.waitForSelector('[data-founder-roadmap="'+path+'"]')
  }
  for(const key of ['control','reach','revenue','fit'])await select(key)
  await page.click('[data-founder-path="partner"]')
  await page.click('[data-founder-roadmap="partner"] [data-founder-scenario]')
  await page.click('[data-founder-back]:visible')
  await page.waitForSelector('[data-founder-roadmap="partner"]')
  for(const [id,n] of Object.entries({price:50,tools:5,minutes:30,hourly:20}))await page.fill('#founder-'+id,String(n))
  assert.match(await page.innerText('#founder-contribution'),/35\.00/)
  await page.fill('#founder-price','3')
  assert.match(await page.innerText('#founder-contribution'),/-12\.00/)
  await page.click('[data-founder-clear]')
  assert.match(await page.innerText('#founder-contribution'),/填齐/)
  const dl=page.waitForEvent('download')
  await page.click('[data-act="export"]')
  const download=await dl
  await download.saveAs(dir+'/founder.txt')
  const report=readFileSync(dir+'/founder.txt','utf8')
  for(const token of ['复盘记录','第 46–90 天','未来情景','同题核对',...proof.sources,...f.paths.map(p=>p.stop)])assert(report.includes(token),token)
  await page.goto(base+'/#history')
  await page.click('[data-report="0"]')
  await page.waitForSelector('[data-founder-roadmap="service"]')
  for(const width of [320,375,1440,1280]){
    await page.setViewportSize({width,height:900})
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width)
    proof.widths.push(width)
    if(width===375||width===1280)await page.screenshot({path:dir+'/founder-'+width+'.png'})
  }
  await page.emulateMedia({media:'print'})
  assert.equal(await page.locator('[data-founder-roadmap]:visible').count(),3)
  await page.pdf({path:dir+'/founder.pdf',format:'A4',printBackground:true,preferCSSPageSize:true,
    displayHeaderFooter:true,headerTemplate:'<span></span>',
    footerTemplate:'<div style="width:100%;padding:0 13mm;display:flex;justify-content:space-between;font-size:8pt;color:#686983"><span>Global Startup  /  global-startup.org</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
    margin:{top:'13mm',bottom:'16mm',left:'13mm',right:'13mm'}})
  assert.equal(proof.analyze,1)
  assert.deepEqual(errors,[])
  writeFileSync(dir+'/founder.json',JSON.stringify(proof,null,2)+'\n')
  console.log(proof)
}finally{await browser.close()}
