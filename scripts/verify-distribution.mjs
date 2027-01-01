import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
const base=process.argv[2]||'http://127.0.0.1:8794'
const live=base==='https://global-startup.org'
assert(live||/^http:\/\/127\.0\.0\.1:\d+$/.test(base))
const dir='.local/iterations/'+(live?'prod':'local')
mkdirSync(dir,{recursive:true})
const sample='我们在做开源 AI 智能体框架，有人下载，但还没有付费客户。如何判断目标受众，先做付费部署服务、通过工具目录分发，还是推出团队托管版？'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:320,height:780},serviceWorkers:'block',extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
  let sent=0
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const r=route.request()
    if(new URL(r.url()).origin!==base)return route.abort()
    if(r.method()==='GET')return route.continue()
    if(r.url()===base+'/venturescope/api/analyze'&&r.method()==='POST'&&sent===0&&
       r.headers()['x-gs-verification']==='public-check'&&r.postData()===JSON.stringify({query:sample,localOnly:true})){
      sent++
      return route.continue()
    }
    errors.push('blocked write')
    return route.abort()
  })
  await page.goto(base+'/venturescope/research/')
  await page.locator('a[href="/#home/open-agent"]').click()
  await page.waitForSelector('#idea')
  assert.equal(await page.inputValue('#idea'),sample)
  assert.equal(await page.inputValue('#mode'),'basic')
  assert.equal(sent,0)
  for(const width of [320,360,375,1280]){
    await page.setViewportSize({width,height:800})
    const card=await page.locator('#ask').boundingBox(),cta=await page.locator('#ask .primary').boundingBox()
    assert(cta.x+cta.width<=card.x+card.width-2,'Button outside composer at '+width)
  }
  const pending=page.waitForResponse(r=>r.url()===base+'/venturescope/api/analyze')
  await page.click('#ask .primary')
  const response=await pending
  assert.equal(response.status(),200)
  const data=await response.json(),f=data.founder
  assert.equal(data.engine,'rules')
  assert(f.context.ready&&f.context.task.includes('开源智能体'))
  assert.equal(f.choices[0].order[0],'service')
  assert(f.trends.some(t=>t.id==='agent-discovery'))
  for(const path of f.paths)assert.deepEqual(path.milestones.map(m=>m.period),['第 1–14 天','第 15–45 天','第 46–90 天'])
  await page.waitForSelector('.founder-report')
  await page.click('[data-founder-path="partner"]')
  await page.waitForSelector('[data-founder-roadmap="partner"]')
  assert.match(await page.innerText('[data-founder-roadmap="partner"]'),/目录/)
  assert.match(await page.innerText('[data-founder-roadmap="partner"]'),/第 15–45 天/)
  assert.equal(sent,1)
  assert.deepEqual(errors,[])
  await page.screenshot({path:dir+'/distribution.png'})
  await page.setViewportSize({width:1280,height:900})
  await page.click('[data-founder-path="service"]')
  const download=page.waitForEvent('download')
  await page.click('[data-act="export"]')
  await (await download).saveAs(dir+'/distribution.txt')
  await page.emulateMedia({media:'print'})
  assert.equal(await page.locator('[data-founder-roadmap]:visible').count(),3)
  await page.pdf({path:dir+'/distribution.pdf',format:'A4',printBackground:true,preferCSSPageSize:true,
    displayHeaderFooter:true,headerTemplate:'<span></span>',
    footerTemplate:'<div style="width:100%;padding:0 13mm;display:flex;justify-content:space-between;font-size:8pt;color:#686983"><span>Global Startup  /  global-startup.org</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
    margin:{top:'13mm',bottom:'16mm',left:'13mm',right:'13mm'}})
  assert.equal(sent,1)
  assert.deepEqual(errors,[])
  const proof={checked:data.time,origin:base,engine:data.engine,revision:f.market.revision,query:sample,
    subject:data.subject,sector:data.sector,market:f.market.summary,headline:f.headline,
    paths:f.paths.map(p=>p.offer),milestones:f.paths.map(p=>p.milestones),evidence:f.trends.map(t=>t.url),candidateCount:data.matches.length,submitted:sent}
  writeFileSync(dir+'/distribution.json',JSON.stringify(proof,null,2)+'\n')
  console.log(proof)
}finally{await browser.close()}
