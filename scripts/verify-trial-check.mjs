import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const live=process.argv.includes('--live')
const who=live?'live':'local'
const origin=live?'https://global-startup.org':'http://127.0.0.1:8851'
const agent=await chromium.launch({channel:'chrome',headless:true})
const results=[]
try{
 for(const width of [375,1440]){
  const context=await agent.newContext({viewport:{width,height:970},serviceWorkers:'block',extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
  const p=await context.newPage()
  p.setDefaultTimeout(live?20000:5000)
  const errors=[],req=[]
  p.on('pageerror',e=>errors.push(e.name))
  await p.route('**/*',route=>{
    const r=route.request(),u=new URL(r.url())
    if(u.origin!==origin||r.method()!=='GET'||u.search||r.headers()['x-gs-verification']!=='public-check'){errors.push(u.pathname);return route.abort()}
    req.push(u.pathname)
    if(live)return route.continue()
    const file=u.pathname.endsWith('trial-to-paid/')?'trial-check.html':u.pathname.split('/').pop()
    if(!['trial-check.js','trial-check.css','trial-check.html','logo.svg'].includes(file))return route.abort()
    return route.fulfill({path:'public/'+file})
  })
  await p.goto(origin+'/venturescope/research/trial-to-paid/')
  await p.getByText('7%',{exact:true}).waitFor()
  await p.waitForLoadState('load')
  const mark=req.length
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await p.screenshot({fullPage:true,path:'planning/reach/'+who+width+'.png'})
  await p.fill('#active','0')
  assert(await p.locator('#error').isVisible())
  assert(!await p.locator('#experiment').isVisible())
  assert(!await p.locator('#preview').isVisible())
  assert.equal(await p.getAttribute('#preview','href'),null)
  await p.fill('#active','21')
  assert.match(await p.innerText('#decision'),/before their first/)
  await p.click('#lang')
  await p.getByText('试用转付费计算器').waitFor()
  assert.equal(await p.inputValue('#active'),'21')
  assert.equal(await p.getAttribute('#preview','href'),'/#briefs/trial/setup')
  await p.fill('#starts','99999999')
  assert.equal(await p.innerText('#rate'),'<0.1%')
  await p.click('#reset')
  assert.equal(await p.innerText('#rate'),'7%')
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await p.screenshot({fullPage:true,path:'planning/reach/'+who+width+'zh.png'})
  assert.deepEqual(req.slice(mark).filter(path=>path!=='/venturescope/logo.svg'),[])
  if(live){
    if(width===1440){await p.click('#lang');await p.getByText('Trial-to-paid calculator',{exact:true}).waitFor()}
    await p.click('#preview')
    if(width===1440)await p.locator('#choices [data-topic="trial"][aria-pressed=true]').waitFor()
    const value=await p.inputValue(width===375?'#brief-question':'#question')
    assert.match(value,width===375?/已激活但未付款/:/activated but stopped before paying/)
    assert(!p.url().includes('99999999'))
  }
  assert.deepEqual(errors,[])
  results.push({width,live,changesSent:0,errors,checkedPreviewForm:live})
  await context.close()
 }
 writeFileSync('planning/reach/'+who+'.json',JSON.stringify({at:new Date().toISOString(),results},null,2))
 console.log(results)
}finally{await agent.close()}
