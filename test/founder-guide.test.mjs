import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {caseEvidence,caseEvidenceChecked,decisionFor} from '../src/acquisition.ts'
import {founderGuide,founderGuides} from '../src/founder-guide.ts'
import {founderTrends} from '../src/founder-trends.ts'

const base='/venturescope/research/'
const examples=[
  ['founder-refunds','refunds','refunds','tool-interop',['Gorgias','Minimal AI','Yuma AI']],
  ['founder-code-review','coding','code-review','work-trials',['CodeAnt AI','CodeRabbit','Greptile']]
]

test('Only the two fixed slugs render, without requesting data or preserving input',async t=>{
  t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected network request'))
  assert.deepEqual(founderGuides.map(g=>g.slug),examples.map(([slug])=>slug))
  for(const slug of ['','refunds','founder-code-review/','founder-refunds?query=x','__proto__','constructor','<img>'])
    assert.equal(founderGuide(slug),null)
  for(const {slug,title,description,preset} of founderGuides){
    const res=founderGuide(slug)
    assert.equal(res.status,200)
    assert.match(res.headers.get('content-type'),/^text\/html; charset=utf-8$/)
    assert.equal(res.headers.get('content-language'),'zh-CN')
    assert.match(res.headers.get('cache-control'),/^public, max-age=\d+, no-transform$/)
    assert.equal(res.headers.get('referrer-policy'),'no-referrer')
    assert.equal(res.headers.get('x-content-type-options'),'nosniff')
    assert.equal(res.headers.get('x-frame-options'),'DENY')
    assert.equal(res.headers.has('set-cookie'),false)
    const csp=res.headers.get('content-security-policy').split('; ')
    for(const directive of ['script-src','default-src','base-uri','form-action','frame-ancestors'])
      assert.ok(csp.includes(directive+" 'none'"))
    for(const directive of ['style-src','img-src'])assert.ok(csp.includes(directive+" 'self'"))
    const html=await res.text()
    assert.equal(html,await founderGuide(slug).text())
    const canonical='https://global-startup.org'+base+slug+'/'
    for(const tag of ['<html lang="zh-CN">','<meta name="viewport" content="width=device-width',
      '<link rel="canonical" href="'+canonical+'">','<meta property="og:url" content="'+canonical+'">',
      '<meta name="description" content="'+description+'">','<title>'+title+' | Global Startup</title>',
      '<link rel="stylesheet" href="/venturescope/founder-guide.css">','href="#trial"','id="trial"'])
      assert.ok(html.includes(tag),tag)
    assert.equal(html.match(/<h1>/g).length,1)
    assert.ok(html.replaceAll('<wbr>','').includes('<h1>'+title+'</h1>'))
    assert.doesNotMatch(html,/<script|<style|<iframe|<form|<input| on\w+=| style=|src="https?:|javascript:|utm_|\/api\/|stripe\.com/i)
    assert.deepEqual([...html.matchAll(/href="(\/#home[^"]+)"/g)].map(m=>m[1]),Array(2).fill('/#home/'+preset))
    const other=examples.find(([key])=>key!==slug)[0]
    assert.ok(html.includes('href="'+base+other+'/"'))
  }
})

test('Each task has exactly three attributed alternatives, matching demonstration questions and one dated technical observation',async()=>{
  for(const [slug,topic,preset,trendId,names] of examples){
    const html=await founderGuide(slug).text()
    const cards=html.split('<ul class="vendors">')[1].split('</ul>')[0].split('<li>').slice(1)
    const evidence=caseEvidence[topic]
    const ask=decisionFor(names).ask
    assert.deepEqual(evidence.map(e=>e.name),names)
    assert.ok(html.includes('href="/#home/'+preset+'"'))
    assert.equal(cards.length,3)
    for(const [i,{name,summary,source}] of evidence.entries()){
      for(const item of ['<h3>'+name+'</h3>',summary,ask[i],'href="'+source+'"'])assert.ok(cards[i].includes(item),item)
    }
    const trend=founderTrends.find(t=>t.id===trendId)
    const links=[...html.matchAll(/<a href="(https:\/\/[^"]+)" rel="noopener noreferrer"/g)].map(m=>m[1])
    assert.deepEqual(links,[...evidence.map(e=>e.source),trend.url])
    for(const value of [caseEvidenceChecked,trend.date,trend.publisher,trend.observation])assert.ok(html.includes(value),value)
    assert.match(html,/未独立实测/)
    assert.match(html,/未来 12–24 个月，若.+可能/)
  }
})

test('Founder choices and two-week gates keep simulations separate from business evidence',async()=>{
  for(const [slug] of examples){
    const html=await founderGuide(slug).text()
    for(const word of ['创业决策示例','付费服务','渠道合作','独立产品','第 1–3 天','第 4–10 天','第 11–14 天',
      '原流程','20%','尚无试验结果','口头意向不计收入','独立客户的真实付款','请勿填写个人信息'])assert.ok(html.includes(word),word)
    assert.equal(html.split('<ul class="paths">')[1].split('</ul>')[0].match(/<li>/g).length,3)
    if(slug==='founder-refunds'){
      assert.match(html,/超过 50 美元[\s\S]+30 美元[\s\S]+25 美元[\s\S]+55 美元/)
      assert.match(html,/只用模拟资金[\s\S]+重复发送第二笔申请[\s\S]+越权执行均为零/)
    }else{
      assert.match(html,/ui\/button\.ts[\s\S]+examples\/button\.ts[\s\S]+ui\/Button\.ts/)
      assert.match(html,/未运行记为未验证.*不自动合并/)
      assert.match(html,/漏报和误报均不增加.*停止推广/)
    }
  }
})

// Optional layout verification. Intercept all requests, never start a server or access deployed pages.
if(process.env.GS_GUIDE_LAYOUT==='1')test('The local HTML fits mobile and desktop screens with JavaScript disabled',async t=>{
  const {chromium}=await import('playwright')
  const browser=await chromium.launch({channel:'chrome',headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({javaScriptEnabled:false,offline:true})
  const host='https://preview.invalid',blocked=[]
  await page.route('**/*',async route=>{
    const {origin,pathname}=new URL(route.request().url())
    if(origin===host){
      if(pathname==='/venturescope/founder-guide.css')return route.fulfill({body:readFileSync('public/founder-guide.css'),contentType:'text/css'})
      if(pathname==='/venturescope/logo.svg')return route.fulfill({body:readFileSync('public/logo.svg'),contentType:'image/svg+xml'})
      const guide=founderGuides.find(g=>pathname===base+g.slug+'/')
      if(guide){
        const res=founderGuide(guide.slug)
        return route.fulfill({body:await res.text(),headers:Object.fromEntries(res.headers)})
      }
    }
    blocked.push(route.request().url())
    return route.abort()
  })
  for(const {slug,title,preset} of founderGuides){
    await page.goto(host+base+slug+'/')
    assert.equal(await page.locator('h1').textContent(),title)
    assert.equal(await page.locator('.vendors li').count(),3)
    assert.equal(await page.locator('a[href="/#home/'+preset+'"]').count(),2)
    for(const width of [320,360,390,560,768,881,1024,1280]){
      await page.setViewportSize({width,height:820})
      const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth&&
        getComputedStyle(document.querySelector('.hero')).display==='grid'&&
        document.querySelector('.cta').getBoundingClientRect().bottom<window.innerHeight)
      assert.ok(fits,slug+' '+width)
    }
  }
  assert.deepEqual(blocked,[])
})
