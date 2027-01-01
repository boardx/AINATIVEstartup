// Exercise the disclosure with local quote containers and actual page styles.
// The mock continuation control is inert. All browser requests are intercepted.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {briefExample} from '../public/brief-example.js'

const cases={
  coding:['Greptile','CodeAnt AI','CodeRabbit'],
  refunds:['Minimal AI','Yuma AI','Gorgias'],
  contracts:['Luminance','LegalOn','General Legal'],
  research:['Harmonic','Crunchbase','Dealroom'],
  market:['Extruct AI','Trissino','Harmonic'],
  invoice:['Clerked','IronLedger.ai','Cifrato'],
  'industrial-quotes':['Modern Industrials','Emanate','Forgepoint'],
  tickets:['Duckie','Open','Parahelp'],
  simulation:['Tenera','Rehearsals','Primitive Labs'],
  knowledge:['Sentra','Kanu AI','Verra'],
  general:['<img src=x onerror="alert(1)">','CodeAnt AI','Greptile']
}
const preview=key=>cases[key].map(name=>({name,source:'javascript:alert(1)',summary:'<script>untrusted</script>',reason:'Do not copy this text'}))
for(const english of [false,true]){
  for(const key of Object.keys(cases)){
    const rows=preview(key),markup=briefExample(english,rows)
    assert(markup.includes('data-case="'+key+'"'))
    assert.equal(briefExample(english,[...rows].reverse()),markup)
    assert.doesNotMatch(markup,/<(?:a |article|input|button|form|img|script|iframe|style)|javascript:|onerror|untrusted|Do not copy|\$[0-9]/i)
    if(english)assert.doesNotMatch(markup,/\p{Script=Han}/u)
  }
  const coding=preview('coding')
  for(const rows of [null,{},[],coding.slice(1),[...coding,null],[coding[0],coding[0],coding[1]],[{},null,42]]){
    assert.equal(briefExample(english,rows),briefExample(english,preview('general')))
  }
}
assert.match(briefExample(true,preview('knowledge')),/unauthorized disclosure/)
assert.match(briefExample(false,preview('simulation')),/模拟反应无法预测成交/)
assert.match(briefExample(false,preview('tickets')),/必须转交/)
const dir='.local/brief-example',origin='http://127.0.0.1'
mkdirSync(dir,{recursive:true})
const csp=readFileSync('public/_headers','utf8').match(/Content-Security-Policy: (.+)/)[1]
const widths=[320,375,390,760,761,880,881,1280]
function fixture(english,key){
  const title=english?'Sample brief':'交付示例'
  const css=english?['buyer']:['style','briefs']
  const before=english?'<main><div class="split"><form class="card"></form><section class="card tint" id="preview">':
    '<main><section class="wrap page bf"><div class="bf-grid"><form class="bf-card"></form><section class="bf-card" id="brief-quote">'
  const after=english?'</section></div></main>':'</section></div></section></main>'
  return `<!doctype html><html lang="${english?'en':'zh-CN'}"><head><meta charset="utf-8"><title>${title}</title>
    <meta name="viewport" content="width=device-width,initial-scale=1">
    ${[...css,'brief-example'].map(name=>'<link rel="stylesheet" href="/venturescope/'+name+'.css">').join('')}</head>
    <body>${before}
      <h2>${english?'Your shortlist':'候选公司'}</h2>
      ${['A','B','C'].map(letter=>english?'<article><h3>Candidate '+letter+'</h3></article>':'<div class="bf-company">候选 '+letter+'</div>').join('')}
      ${briefExample(english,preview(key))}
      <button class="primary" type="button" id="mock-next">${english?'Continue':'继续'}</button>
    ${after}</body></html>`
}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({serviceWorkers:'block'})
  page.setDefaultTimeout(6500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin===origin&&route.request().method()==='GET'){
      const headers={'Content-Security-Policy':csp}
      if(url.pathname==='/example')return route.fulfill({contentType:'text/html',headers,body:fixture(url.searchParams.has('en'),url.searchParams.get('case'))})
      const asset=url.pathname.match(/^\/venturescope\/(style|briefs|buyer|brief-example)\.css$/)
      if(asset)return route.fulfill({path:'public/'+asset[1]+'.css',headers})
    }
    errors.push(url.href)
    return route.abort()
  })
  const details=page.locator('[data-brief-example]'),summary=details.locator('summary')
  const body=details.locator('.be-page')
  const fits=async()=>{
    const dimensions=await details.evaluate(el=>{
      const box=el.getBoundingClientRect(),button=document.querySelector('#mock-next').getBoundingClientRect()
      return {overflow:document.documentElement.scrollWidth>innerWidth||el.scrollWidth>el.clientWidth+1,
        coversNext:box.bottom>button.top+1,height:box.height}
    })
    assert.equal(dimensions.overflow,false)
    assert.equal(dimensions.coversNext,false)
    return dimensions.height
  }
  for(const english of [false,true]){
    const language=english?'en':'zh'
    for(const key of Object.keys(cases)){
      await page.goto(origin+'/example?case='+key+(english?'&en':''))
      assert.equal(await details.count(),1)
      assert(await body.isHidden())
      assert((await summary.innerText()).includes(english?'Sample brief':'交付示例'))
      assert.equal(await details.locator('a,button,input,form,article').count(),0)
      assert.equal(await details.locator('h3').count(),4)
      assert.equal(await details.locator('li').count(),2)
      assert.equal(await details.locator('table tbody tr').count(),1)
      assert.deepEqual(await details.locator('td').allTextContents(),Array(4).fill('—'))
      const subset=key==='coding'?widths:[320]
      for(const width of subset){
        await page.setViewportSize({width,height:844})
        const height=await fits()
        assert(height>=44&&height<=80)
        await summary.focus()
        await page.keyboard.press('Enter')
        assert(await body.isVisible())
        assert.match(await body.innerText(),english?/Untested example. No customer report or measured results/:/未经实测，非真实客户报告/)
        await fits()
        if(['coding','simulation'].includes(key)&&[320,1280].includes(width)){
          await details.screenshot({path:dir+'/'+language+'-'+key+'-'+width+'.png'})
        }
        await summary.press('Space')
        assert(await body.isHidden())
        assert.equal(await fits(),height)
        await page.keyboard.press('Tab')
        assert.equal(await page.evaluate(()=>document.activeElement.id),'mock-next')
      }
    }
  }
  assert.deepEqual(errors,[])
  assert.deepEqual(await page.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)]),[])
  console.log('Passed bilingual mock quote examples, ten topic groups plus fallback, input isolation, keyboard controls and layout',widths)
}finally{await browser.close()}
