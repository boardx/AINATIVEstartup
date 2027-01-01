import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {planForm,entryForm} from '../public/decision-forms.js'
import {assess,suggestPlan} from '../public/decision-engine.js'

const today='2026-12-26'
const report={query:'do-not-copy',founder:{
  context:{task:'复核售后退款',buyer:'小型电商商家',buyerKnown:true},
  design:{approval:'由店主复核后处理'},
  economics:{metric:'每单复核分钟数',counter:'关键错误次数'},
  paths:[{id:'service',title:'先卖交付结果'},{id:'partner',title:'嵌入现有渠道'},{id:'product',title:'做独立产品'}]
}}
const plan={...suggestPlan(report,'partner'),path:'partner',baseline:'0',target:'90.50',start:'2026-12-01'}
const log={id:'private-log-id',plan,entries:[{evidence:'do-not-copy-prior',decision:'continue',safety:'clear',n:'20',value:'97'}]}
const names=html=>[...html.matchAll(/\bname="([\w-]+)"/g)].map(m=>m[1])
const fields=['assumption','metric','direction','baseline','target','min','start','guard']
const reviews=['n','value','safety','evidence','decision']
const field=(html,key)=>html.match(new RegExp('<(?:input|textarea|select)[^>]*name="'+key+'"[^>]*>'))?.[0]
const optionList=(html,key)=>[...html.split(field(html,key))[1].split('</select>')[0].matchAll(/<option value="([^"]+)"/g)].map(m=>m[1])

test('plan has exactly the editable contract and preserves the draft without mutating it',()=>{
  const before=structuredClone(plan)
  const html=planForm(report,'partner',plan,today)
  assert.equal(planForm(report,report.founder.paths[1],plan,today),html)
  assert.deepEqual(plan,before)
  assert.deepEqual(names(html),fields)
  assert.deepEqual(optionList(html,'direction'),['up','down'])
  assert.match(html,/<form id="decision-plan"/)
  assert.match(html,/value="up" selected/)
  assert.match(html,/嵌入现有渠道/)
  assert.match(field(html,'start'),/max="2026-12-26"/)
  assert.match(field(html,'start'),/value="2026-12-01"/)
  assert.match(field(html,'baseline'),/value="0"/)
  assert.match(field(html,'target'),/value="90.50"/)
  for(const key of ['assumption','guard'])assert.match(field(html,key),/maxlength="240"/)
  assert.match(field(html,'metric'),/maxlength="100"/)
  assert.match(planForm(report,'service',suggestPlan(report,'service'),today),/value="down" selected/)
  assert.doesNotMatch(html,/data-act|do-not-copy|<script/)
})

test('review is a fresh observation at every stage and accepts immediate safety reporting',()=>{
  for(const stage of [14,45,90]){
    const html=entryForm(report,log,stage,today)
    assert.match(html,/<form id="decision-entry"[^>]*novalidate/)
    assert(html.includes('第 '+stage+' 天复盘'))
    assert(html.includes(today))
    assert.deepEqual(names(html),reviews)
    assert.deepEqual(optionList(html,'safety'),['unknown','clear','failed'])
    assert.deepEqual(optionList(html,'decision'),['undecided','continue','adjust','switch','stop'])
    assert.match(html,/value="unknown" selected/)
    assert.match(html,/value="undecided" selected/)
    assert.match(field(html,'evidence'),/maxlength="1000"/)
    for(const key of ['n','value','evidence'])assert.doesNotMatch(field(html,key),/required/)
    assert.doesNotMatch(html,/do-not-copy|private-log-id|data-act/)
  }
})

test('both forms label every input, include an alert target and render hostile strings as plain text',()=>{
  const text='"><img src=x onerror=alert(1)></textarea><script>alert(1)</script>'
  const draft={...plan,assumption:text,guard:text,metric:text,start:text,baseline:text,min:text}
  for(const html of [planForm(report,{title:text},draft,today),entryForm(report,{plan:draft},14,text)]){
    assert.match(html,/&lt;img/)
    assert.doesNotMatch(html,/<img|<script|data-act|<a\s|<form[^>]* action=/)
    assert.equal((html.match(/type="submit"/g)||[]).length,1)
    assert.match(html,/data-decision-errors role="alert"[^>]*tabindex="-1"/)
    for(const name of names(html))assert(html.includes('for="df-'+name+'"'))
  }
})

// GS_DECISION_FORMS_UI=1 node --test test/decision-forms.test.mjs
if(process.env.GS_DECISION_FORMS_UI==='1')test('offline keyboard, mobile, native validation and engine handoff',async t=>{
  const {chromium}=await import('playwright')
  const browser=await chromium.launch({channel:'chrome',headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true,serviceWorkers:'block',viewport:{width:1280,height:980}})
  const dir='.local/decision-forms'
  mkdirSync(dir,{recursive:true})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  page.setDefaultTimeout(6000)
  await page.route('**/*',route=>{errors.push(route.request().url());return route.abort()})
  const css=['style','founder','decisions','decision-forms'].map(name=>readFileSync('public/'+name+'.css','utf8')).join('\n')
  await page.setContent('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>'+css+'</style><main class="wrap page dj" id="decision-view">'+
    '<section>'+planForm(report,'partner',plan,today)+'</section><section>'+entryForm(report,log,14,today)+'</section></main>')
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const valid=selector=>page.locator(selector).evaluate(el=>el.checkValidity())
  for(const width of [1280,768,601,375,320]){
    await page.setViewportSize({width,height:940})
    await fit()
    if([320,375,1280].includes(width)){
      await page.screenshot({path:dir+'/'+width+'.png',fullPage:true})
    }
  }
  assert(await valid('#decision-plan'))
  await page.fill('#df-start','2026-12-27')
  assert.equal(await valid('#decision-plan'),false)
  await page.fill('#df-start',today)
  for(const value of ['1e2','+5','-1','12%']){
    await page.fill('#df-baseline',value)
    assert.equal(await valid('#df-baseline'),false)
  }
  await page.fill('#df-baseline','.5')
  assert(await valid('#df-baseline'))
  await page.fill('#df-min','0')
  assert.equal(await valid('#df-min'),false)
  await page.fill('#df-min','20')
  await page.locator('#decision-entry').evaluate(el=>el.requestSubmit())
  assert.equal(page.url(),'about:blank')
  await page.evaluate(()=>{
    window.submissions=[]
    document.addEventListener('submit',event=>{
      event.preventDefault()
      window.submissions.push(Object.fromEntries(new FormData(event.target)))
    })
  })
  const save=async id=>{
    await page.focus('#decision-'+id+' button[type=submit]')
    await page.keyboard.press('Enter')
    return page.evaluate(()=>window.submissions.at(-1))
  }
  const current={...await save('plan'),path:'partner'}
  assert.equal(assess(current).state,'hold')
  assert.equal(current.baseline,'.5')
  await page.fill('#df-target','100.00001')
  assert.equal(assess({...await save('plan'),path:'partner'}).state,'invalid')
  const entry=await save('entry')
  assert.deepEqual(entry,{n:'',value:'',safety:'unknown',evidence:'',decision:'undecided'})
  await page.selectOption('#df-safety','failed')
  assert.equal(assess(current,await save('entry')).state,'stop')
  await page.fill('#df-n','0')
  assert(await valid('#df-n'))
  await page.fill('#df-value','100.1')
  assert.equal(await valid('#df-value'),false)
  assert.equal(assess(current,await save('entry')).state,'stop')
  await page.selectOption('#df-safety','clear')
  await page.fill('#df-value','100')
  assert(await valid('#df-value'))
  await page.fill('#df-n','20')
  await page.fill('#df-evidence','同批脱敏样本均已复核。')
  await page.selectOption('#df-decision','continue')
  assert.equal(assess(current,await save('entry')).state,'pass')
  await page.locator('#decision-entry [data-decision-errors]').evaluate(el=>{el.textContent='测试提示'.repeat(30);el.focus()})
  await fit()
  assert.equal(await page.locator('[data-decision-errors]:focus').count(),1)
  assert.deepEqual(errors,[])
})
