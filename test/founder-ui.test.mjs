import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {advise} from '../src/advisor.ts'
import {founderResearch} from '../src/founder.ts'
import {founderView} from '../public/founder.js'

const query='我有两个人，想给中小电商商家做售后退款自动化。三个月内需要回款，应该先开发系统还是先卖服务？'
const example=async()=>({founder:await founderResearch({},query,advise(query,[]),[],'')})

test('historical entries stay intact and an unclear task leads to questions alone',async()=>{
  for(const report of [null,{}, {founder:{version:2}},{founder:{version:1}}])assert.equal(founderView(report),'')
  const report=await example(),f=report.founder
  f.context.ready=false
  const html=founderView(report)
  assert(html.includes(f.context.questions[0]))
  assert.doesNotMatch(html,/data-founder-path|data-founder-choice|founder-price|90 天路线图/)
})

test('all three plans, gates, observations and scenarios are readable without fetching or mutating a report',async t=>{
  const report=await example(),f=report.founder
  const network=t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected network'))
  f.paths[0].aiNote='未核实的推演'
  assert.doesNotMatch(founderView(report),/未核实的推演/)
  f.aiUsed=true
  const original=structuredClone(report)
  const html=founderView(report)
  assert.match(html,/模型补充建议 · 待验证/)
  assert.equal((html.match(/data-founder-roadmap=/g)||[]).length,3)
  assert.equal((html.match(/data-founder-choice=/g)||[]).length,4)
  for(const p of f.paths){
    for(const field of [p.offer,p.tradeoff,p.why,p.stop,...p.milestones.flatMap(m=>[m.action,m.gate])])assert(html.includes(field))
  }
  for(const trend of f.trends){
    for(const value of [trend.observation,trend.scenario,trend.implication,trend.watch,trend.date])assert(html.includes(value))
  }
  assert.deepEqual(report,original)
  assert.equal(network.mock.callCount(),0)
})

test('report markup and attributes do not execute text or use unsafe links',async()=>{
  const report=await example(),f=report.founder
  const attack='"><img src=x onerror=alert(1)> & <script>alert(1)</script>'
  f.headline=f.unknown=f.context.task=f.economics.unit=f.paths[0].title=f.paths[0].aiNote=attack
  f.aiUsed=true
  f.choices[0].label=attack
  f.trends=[]
  f.market.signals=['javascript:alert(1)','https://user@bad.invalid/','http://bad.invalid/','//bad.invalid',
    'https://bad.invalid/" onmouseover="alert(1)','https://good.example/document?a=1&b=2'].map(url=>({title:attack,detail:attack,date:attack,url}))
  const html=founderView(report)
  assert.doesNotMatch(html,/<img|<script|javascript:|bad\.invalid/)
  assert.match(html,/&lt;img/)
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),['https://good.example/document?a=1&amp;b=2'])
  f.paths[0].id=attack
  assert.doesNotMatch(founderView(report),/data-founder-roadmap|<img/)
})

// Opt in with GS_FOUNDER_UI=1. Everything in this isolated page is served from disk or memory.
if(process.env.GS_FOUNDER_UI==='1')test('offline local browser, keyboard preferences, trial, mobile and print',async t=>{
  const {chromium}=await import('playwright')
  const browser=await chromium.launch({channel:'chrome',headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true,serviceWorkers:'block',viewport:{width:1280,height:960}})
  const dir='.local/founder-ui'
  mkdirSync(dir,{recursive:true})
  const report=await example(),f=report.founder
  f.aiUsed=true
  f.paths[0].aiNote='若试单数据不足，先访谈执行者。'
  f.market.signals.push({title:'离线示例公司',detail:'仅供布局验证',url:'https://source.example/article',date:'2026-01-01'})
  const errors=[],base='http://127.0.0.1/venturescope/'
  const styles=[...readFileSync('public/index.html','utf8').matchAll(/href="\/venturescope\/([\w-]+\.css)"/g)].map(m=>m[1])
  if(!styles.includes('founder.css'))styles.push('founder.css')
  const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    styles.map(file=>'<link rel="stylesheet" href="'+file+'">').join('')+
    '<main id="view"><section class="wrap page report"><div class="flex toolbar"><a href="#">← 返回</a>'+
    '<button class="button">调整问题</button><button class="button">打印 / PDF</button><button class="button">导出报告</button></div>'+
    '<h1>'+query+'</h1><p class="muted">2026-12-26 · 规则分析</p>'+founderView(report)+'</section></main><script type="module" src="fixture.js"></script>'
  const csp=readFileSync('public/_headers','utf8').match(/Content-Security-Policy: (.+)/)[1]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(8000)
  await page.route('**/*',route=>{
    const req=route.request(),url=req.url()
    if(req.method()==='GET'){
      if(url===base+'test')return route.fulfill({body:html,contentType:'text/html',headers:{'Content-Security-Policy':csp}})
      if(url===base+'fixture.js')return route.fulfill({contentType:'application/javascript',body:"import {bindFounder} from './founder.js';bindFounder(document);bindFounder(document)"})
      for(const file of [...styles,'founder.js'])if(url===base+file)return route.fulfill({path:'public/'+file})
    }
    errors.push(url)
    return route.abort()
  })
  await page.goto(base+'test')
  await page.waitForSelector('.founder-report[data-bound]')
  const visible=()=>page.locator('[data-founder-roadmap]:visible').count()
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const card=id=>page.locator('[data-founder-path="'+id+'"]')
  const plan=id=>page.locator('[data-founder-roadmap="'+id+'"]')
  const shot=name=>page.screenshot({path:dir+'/'+name+'.png'})
  assert.equal(await visible(),1)
  await shot('desktop')
  for(const choice of f.choices){
    await page.click('[data-founder-choice="'+choice.key+'"]')
    assert.deepEqual(await page.locator('[data-founder-path]').evaluateAll(els=>els.map(el=>el.dataset.founderPath)),choice.order)
    assert(await plan(choice.order[0]).isVisible())
    assert.equal(await visible(),1)
  }
  await page.focus('[data-founder-choice="fit"]')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.getAttribute('[data-founder-choice="revenue"]','aria-pressed'),'true')
  await card('product').focus()
  await page.keyboard.press('Enter')
  assert(await plan('product').isVisible())
  await plan('product').locator('[data-founder-jump]').click()
  assert(await plan('service').isVisible())
  await plan('service').locator('[data-founder-scenario]').click()
  assert(await page.locator('[data-founder-trend] h3:focus').count())
  await page.click('[data-founder-back]:visible')
  assert.equal(await page.locator('[data-founder-scenario]:focus').count(),1)
  assert.equal(await page.locator('[data-founder-back]:visible').count(),0)
  const output=()=>page.textContent('#founder-contribution')
  for(const id of ['price','tools','minutes','hourly'])assert.equal(await page.inputValue('#founder-'+id),'')
  await page.fill('#founder-price','50')
  await page.fill('#founder-tools','5.5')
  await page.fill('#founder-minutes','30')
  assert.match(await output(),/填齐/)
  await page.fill('#founder-hourly','60')
  assert.match(await output(),/每件贡献 14.50.*30.00/)
  await page.fill('#founder-price','0')
  assert.match(await output(),/每件贡献 -35.50/)
  for(const bad of ['-1','1e3','abc','0.1234567','Infinity']) {
    await page.fill('#founder-price',bad)
    assert.match(await output(),/请填非负数/)
  }
  await page.click('[data-founder-clear]')
  assert.equal(await page.inputValue('#founder-tools'),'')
  assert.match(await output(),/填齐/)
  await page.click('[data-founder-choice="fit"]')
  for(const width of [320,375,660,680,900,1280]){
    await page.setViewportSize({width,height:940})
    await fit()
    for(const p of f.paths){
      await card(p.id).click()
      await fit()
      assert(await plan(p.id).isVisible())
    }
    if(width===375){
      await page.evaluate(()=>window.scrollTo(0,0))
      await shot('mobile')
      await plan('product').evaluate(el=>el.scrollIntoView())
      await shot('mobile-plan')
    }
  }
  await page.emulateMedia({media:'print'})
  assert.equal(await visible(),3)
  assert.equal(await page.locator('[data-founder-reason]:visible').count(),4)
  assert.equal(await page.locator('.fr-phases li:visible').count(),9)
  await page.pdf({path:dir+'/preview.pdf',format:'A4'})
  await page.emulateMedia({media:'screen'})
  assert.equal(await visible(),1)
  assert.deepEqual(await page.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)]),[])
  assert.deepEqual(errors,[])
})
