import {DatabaseSync} from 'node:sqlite'
const db=new DatabaseSync('exports/venturescope.sqlite',{readOnly:true})
// Operational sync logs are never part of the exported public dataset.
db.exec('CREATE TEMP TABLE syncs(id INTEGER,finished TEXT,state TEXT,seen INTEGER,added INTEGER)')
db.exec("ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS snap; PRAGMA query_only=ON")
const DB={prepare(sql,...bindings){return {bind:(...a)=>DB.prepare(sql,...a),first:()=>db.prepare(sql).get(...bindings),all:()=>({results:db.prepare(sql).all(...bindings)})}}}
const q='我要做一个百万用户画像的帮助创业企业找到突破口的用户和场景的产品，创业公司，需要制定战略'
import worker from '../src/index.ts'
import {founderText} from '../public/founder-export.js'
import {founderView} from '../public/founder.js'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const dir='planning/ux/'
mkdirSync(dir,{recursive:true})
const base='http://127.0.0.1:8787'
const limit={limit:async()=>({success:true})}
const reports=[],errors=[]
globalThis.caches={default:{match:async()=>null,put:async()=>{}}}
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
 const page=await browser.newPage({viewport:{width:1440,height:1090},locale:'zh-CN',serviceWorkers:'block'})
 page.setDefaultTimeout(8000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname.replace(/^\/venturescope/,'')
  try{
   assert.equal(url.origin,base)
   if(path==='/api/account')return route.fulfill({json:{user:null,active:false}})
   if(path==='/api/feedback'){
    assert.deepEqual(request.postDataJSON(),{helpful:false})
    return route.fulfill({json:{ok:true}})
   }
   if(path==='/research/first-users/'){
    const r=await worker.fetch(new Request(url,{headers:{'X-GS-Verification':'public-check'}}),{DB},{waitUntil(){}})
    assert.equal(r.status,200)
    return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()})
   }
   if(path.startsWith('/api/')){
    assert(['/api/health','/api/companies','/api/analyze','/api/briefs/preview'].includes(path))
    if(path==='/api/analyze')assert.equal(request.postDataJSON().localOnly,true)
    const r=await worker.fetch(new Request(url,{headers:{'X-GS-Verification':'public-check',origin:base,'content-type':'application/json'},method:request.method(),body:request.postData()}),
       {DB,READ_LIMIT:limit,WRITE_LIMIT:limit},{waitUntil(){}})
    assert.equal(r.status,200,path)
    const json=await r.json()
    if(path==='/api/analyze')reports.push({...json,query:request.postDataJSON().query})
    return route.fulfill({json})
   }
   assert(/^\/[\w.-]*$/.test(path))
   return await route.fulfill({path:'public'+(path==='/'?'/index.html':path)})
  }catch(e){console.error(path,e.message);errors.push(path);return route.abort()}
 })
 await page.goto(base+'/#home')
 await page.fill('#idea',q)
 await page.click('#ask .primary')
 await page.waitForSelector('.fr-basis')
 const first=reports[0]
 assert(first.founder.context.ready&&first.matches.length>0&&first.matches.every(m=>m.kind==='adjacent'))
 writeFileSync(dir+'report.txt',founderText(first))
 await page.screenshot({path:dir+'answer.png'})
 for(const width of [375,768,1280]){
   await page.setViewportSize({width,height:900})
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width))
   if(width===375)await page.screenshot({path:dir+'mobile.png'})
 }
 for(const basis of ['observed','synthetic','starting']){
   await page.click('[data-basis="'+basis+'"]')
   await page.waitForSelector('[data-basis="'+basis+'"][aria-pressed=true]')
   assert.equal(reports.at(-1).query,q)
   assert.equal(reports.at(-1).founder.discovery.basis,basis)
 }
 assert.equal(new Set(reports.map(r=>r.founder.discovery.experiment)).size,4)
 await page.click('[data-feedback=no]')
 assert.equal(await page.inputValue('#revised-idea'),q)
 await page.fill('#revised-idea','帮创业企业做一个产品')
 await page.click('#refine-idea button')
 await page.waitForSelector('.fr-correct[open] textarea')
 assert.equal(reports.at(-1).founder.context.ready,false)
 await page.fill('#revised-idea',q)
 await page.click('#refine-idea button')
 await page.waitForSelector('.fr-basis')
 assert.equal(reports.length,6)
 await page.setViewportSize({width:375,height:890})
 await page.click('[data-basis="synthetic"]')
 await page.waitForSelector('[data-basis="synthetic"][aria-pressed=true]')
 await page.click('[data-brief-advisor]')
 assert.equal(await page.inputValue('#brief-question'),q+'。画像来源补充为AI 模拟画像。')
 assert.equal(await page.inputValue('#brief-form [name=buyer]'),'exploring')
 assert.equal(new URL(page.url()).hash,'#briefs')
 const [price]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/briefs/preview')),page.click('#brief-form button[type=submit]')])
 const offer=await price.json()
 assert(offer.discovery&&offer.usd===199&&!offer.qualified&&offer.examples.length===3)
 await page.waitForSelector('.bf-price')
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await page.locator('#brief-quote').screenshot({path:dir+'mobile-quote.png'})
 await page.goto(base+'/')
 await page.click('a[href="/venturescope/research/first-users/"]')
 await page.waitForSelector('.trial')
 for(const width of [375,1440]){
   await page.setViewportSize({width,height:990})
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   await page.screenshot({path:dir+'guide-'+width+'.png'})
 }
 await page.locator('.cta').first().click()
 await page.waitForSelector('#idea')
 const prompt=await page.inputValue('#idea')
 assert(prompt.includes('用户研究')&&!prompt.includes(q))
 assert.equal(await page.inputValue('#mode'),'basic')
 const [exampleRequest]=await Promise.all([page.waitForRequest(r=>r.url().endsWith('/api/analyze')),page.click('#ask .primary')])
 assert.equal(exampleRequest.headers()['x-gs-entry'],'founder-first-users')
 await page.waitForSelector('[data-brief-advisor]')
 await page.click('[data-brief-advisor]')
 assert.equal(await page.inputValue('#brief-question'),prompt)
 await page.click('#brief-form button[type=submit]')
 await page.waitForSelector('.bf-price')
 assert.match(await page.innerText('.bf-price'),/199/)
 // Bundle just the four local snapshots. No model, cookies, network or storage.
 const snapshots=Object.fromEntries(reports.slice(0,4).map(r=>[r.founder.discovery.basis,founderView(r)]))
 const css=['style','founder'].map(s=>readFileSync('public/'+s+'.css','utf8')).join('\n')
 const js=readFileSync('public/founder.js','utf8').replaceAll('export function ','function ')
 const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
 <title>Global Startup · 首批用户选择实验</title><style>${css}
 .fr-correct,.fr-try,.fr-offer-next{display:none!important} .report{padding-block:28px} .sample{color:#5534ce;font-weight:650;margin-bottom:24px}
 .sample button{border:1px solid #ded6ff;border-radius:9px;padding:5px 10px;float:right;font-size:13px}
 @media print{.sample button{display:none}}</style>
 <main class="wrap report"><div class="sample"><button type="button" id="reset">恢复原判断</button>Global Startup　/　离线示例</div>
 <h1>首批用户和场景，该先验证哪一个？</h1><p class="fr-query">${q}</p>
 <p class="muted">本地规则分析 · 检索 ${first.count} 家 · ${first.founder.market.comparable} 家相关 · 选取 ${first.matches.length} 家对照 · 可切换画像来源和战略路径</p>
 <div id="sample"></div></main><script>${js}
 const mount=document.getElementById('sample')
 const snapshots=${JSON.stringify(snapshots).replaceAll('<','\\u003c')}
 function show(key){mount.innerHTML=snapshots[key];bindFounder(mount)}
 mount.onclick=event=>{const el=event.target.closest('[data-basis]');if(el){show(el.dataset.basis);mount.querySelector('.fr-lead h2').focus()}}
 document.getElementById('reset').onclick=()=>show('unknown')
 show('unknown')</script></html>`
 writeFileSync(dir+'demo.html',html)
 await page.setContent(html)
 await page.click('[data-basis="synthetic"]')
 await page.waitForSelector('[data-basis="synthetic"][aria-pressed=true]')
 await page.click('[data-founder-path="partner"]')
 await page.waitForSelector('[data-founder-roadmap="partner"]:visible')
 await page.click('#reset')
 assert.equal(await page.textContent('.fr-lead h2'),first.founder.headline)
 assert.deepEqual(errors,[])
 const proof={local:true,accountAndFeedback:'stub',time:new Date().toISOString(),pool:first.count,matches:first.matches.map(m=>m.company.name),widths:[375,768,1280,1440],reports:reports.length,choices:reports.slice(0,4).map(r=>r.founder.discovery.basis),correction:true,mobilePreview:{usd:offer.usd,qualified:offer.qualified,names:offer.examples.map(c=>c.name)},errors}
 writeFileSync(dir+'browser.json',JSON.stringify(proof,null,2))
 console.log(proof)
}finally{await browser.close();db.close()}
