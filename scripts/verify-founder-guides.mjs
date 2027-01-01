// Public, read-only navigation. Never generate a report, send a form or follow a vendor link.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'

const base=process.argv[2]||'http://127.0.0.1:8794'
const canonicalOrigin='https://global-startup.org'
const live=base===canonicalOrigin
assert(live||(/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(base)&&new URL(base).origin===base),'Unsupported origin')
const dir='.local/iterations/'+(live?'prod':'local')
mkdirSync(dir,{recursive:true})
const guides=[
  {key:'refunds',vendors:['Gorgias','Minimal AI','Yuma AI'],title:/退款助手/,
    sample:'我们是两人创业团队，想为跨境电商做 AI 客服，协助核对退货与退款。还没有客户，希望三个月内拿到首单。先做产品还是服务？'},
  {key:'code-review',vendors:['CodeAnt AI','CodeRabbit','Greptile'],title:/代码审查/,
    sample:'我想为研发团队做 AI 代码审查。已有渠道合作伙伴，计划接入 GitLab，如何验证工程师愿意使用，客户愿意付费？'}
].map(g=>({...g,path:'/venturescope/research/founder-'+g.key+'/',target:'/#home/'+g.key}))
const research='/venturescope/research/',sitemap='/venturescope/sitemap.xml'
const documents=new Set(['/',sitemap,research,...guides.map(g=>g.path)])
// The landing page initializes three read-only guest requests and local assets.
const reads=new Set(['companies','health','account'].map(k=>'/venturescope/api/'+k))
const files=new Set(['logo.svg','icons.svg','research/theme.css','founder-guide.css',
  ...'style intelligence membership briefs brief-example catalog pilot recheck founder decisions decision-forms'.split(' ').map(k=>k+'.css'),
  ...'app founder founder-export founder-resume handoff membership briefs brief-example brief-provenance launch-brief trial-prompts compare intelligence art land catalog decisions decision-store decision-engine decision-interview decision-diff decision-export decision-forms'.split(' ').map(k=>k+'.js')
].map(file=>'/venturescope/'+file))
const proof={base,checked:new Date().toISOString(),passed:false,sitemap:[],checks:[],get:{},writes:0,analyze:0,blocked:[],errors:[]}
const verification={'X-GS-Verification':'public-check'}
const browser=await chromium.launch({channel:'chrome',headless:true})
async function intercept(route){
  const r=route.request(),url=new URL(r.url()),path=url.pathname
  if(r.method()!=='GET')proof.writes++
  if(path==='/venturescope/api/analyze')proof.analyze++
  const allowed=r.isNavigationRequest()?documents.has(path):reads.has(path)||files.has(path)
  if(r.method()!=='GET'||url.origin!==base||url.username||url.password||url.search||!allowed||
    r.headers()['x-gs-verification']!=='public-check'){
    proof.blocked.push(r.method()+' '+url.origin+path)
    return route.abort('blockedbyclient')
  }
  // route.continue can let the browser follow a cross-origin redirect without a
  // second interception. Resolve this exact GET only and refuse all redirects.
  let response
  try{
    response=await route.fetch({maxRedirects:0,timeout:20000})
    if(response.status()!==200){
      proof.errors.push(path+' returned '+response.status())
      return await route.abort('failed')
    }
    proof.get[path]=(proof.get[path]||0)+1
    await route.fulfill({response})
  }catch(err){
    proof.errors.push(path+' '+err.message.split('\n')[0])
    await route.abort('failed').catch(()=>{})
  }finally{await response?.dispose()}
}
function readOnly(){
  assert.equal(proof.writes,0,'A write was attempted')
  assert.equal(proof.analyze,0,'An analysis was requested')
  assert.deepEqual(proof.blocked,[])
  assert.deepEqual(proof.errors,[])
}
async function run(width){
  const mobile=width<600
  const context=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',extraHTTPHeaders:verification,
    viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile})
  try{
    await context.route('**/*',intercept)
    await context.routeWebSocket('**/*',ws=>{proof.blocked.push('WebSocket');return ws.close()})
    await context.addInitScript(()=>{
      if(location.pathname!=='/')return
      window.__guideStart=location.hash
      window.__guideSubmits=0
      document.addEventListener('submit',()=>{window.__guideSubmits++},true)
    })
    const page=await context.newPage()
    page.setDefaultTimeout(22000)
    page.on('pageerror',err=>proof.errors.push(err.message))
    const fit=async where=>{
      const dimensions=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth])
      assert.equal(dimensions[0],width,'viewport '+where)
      assert(dimensions[1]<=width,'horizontal overflow '+where+' '+dimensions.join('/'))
    }
    const activate=async link=>mobile?link.tap():link.press('Enter')
    const screenshot=async (file,fullPage=false)=>{
      const name='founder-guide-'+file+'-'+width+'.png'
      await page.screenshot({path:dir+'/'+name,fullPage,animations:'disabled'})
      return name
    }
    if(!proof.sitemap.length){
      const response=await page.goto(base+sitemap)
      assert.equal(response.status(),200)
      assert.match(response.headers()['content-type'],/xml/)
      const urls=[...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1])
      for(const guide of guides){
        const expected=canonicalOrigin+guide.path
        assert.equal(urls.filter(s=>s===expected).length,1,expected)
        proof.sitemap.push(expected)
      }
    }
    // Use both entry surfaces and both calls to action for each topic across widths.
    for(const [i,guide] of guides.entries()){
      const fromHome=mobile?i===1:i===0
      const source=fromHome?'/#home':research
      await page.goto(base+source)
      if(fromHome)await page.waitForSelector('#ask #idea')
      const linkFor=g=>page.locator('main a[href="'+g.path+'"]')
      for(const g of guides){
        assert.equal(await linkFor(g).count(),1,'guide link '+source+' '+g.key)
        assert(await linkFor(g).isVisible())
      }
      await fit(source)
      const loaded=page.waitForResponse(r=>r.url()===base+guide.path)
      await activate(linkFor(guide))
      const response=await loaded
      assert.equal(response.status(),200)
      assert.match(response.headers()['content-type'],/text\/html/)
      assert.match(response.headers()['content-security-policy'],/script-src 'none'/)
      await page.waitForURL(base+guide.path)
      const title=await page.innerText('h1')
      assert.match(title,guide.title)
      const canonical=canonicalOrigin+guide.path
      assert.equal(await page.getAttribute('link[rel=canonical]','href'),canonical)
      assert.equal(await page.getAttribute('meta[property="og:url"]','content'),canonical)
      assert.equal(await page.locator('form,script').count(),0)
      assert.deepEqual(await page.locator('.vendors h3').allTextContents(),guide.vendors)
      assert.equal(await page.locator('.vendors li a[href^="https://"]').count(),3)
      assert.equal(await page.locator('.paths li').count(),3)
      assert.equal(await page.locator('#trial .trial li').count(),3)
      assert.equal(await page.locator('.outlook a[href^="https://"]').count(),1)
      assert.match(await page.innerText('#trial aside'),/尚无试验结果/)
      const calls=page.locator('a.cta')
      assert.deepEqual(await calls.evaluateAll(els=>els.map(a=>a.getAttribute('href'))),[guide.target,guide.target])
      await fit(guide.path)
      const guideShot=await screenshot(guide.key,true)
      const position=fromHome?'hero':'end'
      const cta=page.locator('.'+position+' a.cta')
      assert(await cta.isVisible())
      await activate(cta)
      const idea=page.locator('#ask #idea')
      await idea.waitFor({state:'visible'})
      await page.waitForURL(base+'/#home')
      assert.equal(await page.evaluate(()=>window.__guideStart),guide.target.slice(1))
      assert.equal(await idea.inputValue(),guide.sample)
      assert(await idea.isEditable())
      assert.equal(await page.inputValue('#mode'),'basic')
      assert.match(await page.innerText('#ask button[type=submit]'),/免费报告/)
      assert.equal(await page.evaluate(()=>window.__guideSubmits),0)
      await fit(guide.target)
      const homeShot=await screenshot(guide.key+'-prefill')
      const changed=guide.sample+' 我还需要验证实施成本。'
      await idea.fill(changed)
      await idea.press('Tab')
      await page.waitForLoadState('networkidle')
      assert.equal(await idea.inputValue(),changed)
      assert.equal(await page.inputValue('#mode'),'basic')
      assert.equal(page.url(),base+'/#home')
      assert.equal(await page.evaluate(()=>window.__guideSubmits),0)
      assert.equal(await page.locator('.report,.pending').count(),0)
      assert.equal(context.pages().length,1)
      readOnly()
      proof.checks.push({width,source,position,title,canonical,target:guide.target,sample:guide.sample,
        mode:'basic',editable:true,submits:0,guideShot,homeShot})
    }
  }finally{await context.close()}
}
try{
  for(const width of [1280,375,320])await run(width)
  readOnly()
  assert.equal(proof.checks.length,6)
  proof.passed=true
  console.log('Founder guide checks passed',base,proof.checks.length,'desktop/mobile paths, no writes or analyses',dir+'/founder-guides.json')
} catch(err){
  proof.errors.push(err.message.split('\n')[0])
  throw err
} finally{
  await browser.close()
  writeFileSync(dir+'/founder-guides.json',JSON.stringify(proof,null,2)+'\n')
}
