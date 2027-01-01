// Guest-only proof. Permit one marked, fixed example per explicit preview click.
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const local='http://127.0.0.1:8794',live='https://global-startup.org'
const base=process.argv[2]??local
assert(process.argv.length<=3&&(base===local||base===live),'Unsupported origin')
const dir='.local/iterations/'+(base===local?'local':'prod')
mkdirSync(dir,{recursive:true})
const launch='/venturescope/research/launch/',sitemap='/venturescope/sitemap.xml'
const preview='/venturescope/api/briefs/preview'
const pages=new Set(['/',launch,sitemap])
const reads=new Set(['companies','health','account'].map(k=>'/venturescope/api/'+k))
const cases=[
  ['coding','我们的开发团队想用 AI 自动审查代码，如何比较代码审查工具在合并请求中检查团队规范、减少误报的能力？',
    ['CodeAnt AI','CodeRabbit','Greptile'],['docs.codeant.ai','docs.coderabbit.ai','www.greptile.com']],
  ['refunds','我们做 Shopify 电商客服，如何比较售后退货与退款自动化产品，验证多次退款能否累计触发审批？',
    ['Gorgias','Minimal AI','Yuma AI'],['docs.gorgias.com','gominimal.ai','yuma.ai']],
  ['contracts','企业法务要采购 AI 合同审查工具，如何比较按内部标准审阅合同、发现遗漏条款并生成修订建议的能力？',
    ['LegalOn','Luminance','General Legal'],['www.legalontech.com','www.luminance.com','general.legal']]
]
const proof={base,checked:new Date().toISOString(),passed:false,previews:0,checks:[],screens:[],blocked:[],errors:[]}
let permit=null
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const context=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',viewport:{width:1280,height:900},
    extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
  await context.routeWebSocket('**/*',ws=>{proof.blocked.push('WebSocket');return ws.close()})
  await context.route('**/*',async route=>{
    const r=route.request(),u=new URL(r.url()),path=u.pathname
    const approved=u.origin===base&&!u.username&&!u.password&&!u.search&&r.headers()['x-gs-verification']==='public-check'
    const asset=/^\/venturescope\/(?:research\/theme\.css|[a-z-]+\.(?:js|css|svg))$/.test(path)
    const read=r.method()==='GET'&&(r.isNavigationRequest()?pages.has(path):asset||reads.has(path))
    let clicked=false
    if(approved&&permit&&r.method()==='POST'&&path===preview&&r.headers()['content-type']==='application/json'){
      try{
        assert.deepEqual(r.postDataJSON(),permit)
        clicked=true
        permit=null
        proof.previews++
      }catch{ /* any extra field, such as consent, is forbidden */ }
    }
    if(!approved||(!read&&!clicked)){
      proof.blocked.push(r.method()+' '+u.origin+path)
      return route.abort('blockedbyclient')
    }
    let response
    try{
      response=await route.fetch({maxRedirects:0,maxRetries:0,timeout:40000})
      // A cached local icon can revalidate during navigation. A 304 supplies
      // no Location and is only valid for a read of a previously fetched asset.
      if(response.status()!==200&&!(read&&asset&&response.status()===304)){
        proof.errors.push(path+' HTTP '+response.status())
        if(response.status()>=300&&response.status()<400)return await route.abort('failed')
      }
      await route.fulfill({response})
    }catch(err){
      proof.errors.push(path+' '+err.message.split('\n')[0])
      await route.abort('failed').catch(()=>{})
    }finally{await response?.dispose()}
  })
  const page=await context.newPage()
  page.setDefaultTimeout(45000)
  page.on('pageerror',e=>proof.errors.push(e.message))
  function clean(count){
    assert.equal(permit,null)
    assert.equal(proof.previews,count)
    assert.deepEqual(proof.blocked,[])
    assert.deepEqual(proof.errors,[])
    assert.equal(context.pages().length,1)
  }
  async function fit(label,target){
    for(const width of [375,1280]){
      await page.setViewportSize({width,height:width===375?844:900})
      const sizes=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth])
      assert.equal(sizes[0],width)
      assert(sizes[1]<=width,'overflow '+label+' '+sizes.join('/'))
      if(target){
        const name='launch-'+label+'-'+width+'.png'
        await target.screenshot({path:dir+'/'+name,animations:'disabled'})
        proof.screens.push(name)
      }
    }
  }
  const map=await page.goto(base+sitemap)
  assert.equal(map.status(),200)
  assert.match(map.headers()['content-type'],/xml/)
  const urls=[...(await map.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1])
  assert.equal(urls.filter(s=>s===live+launch).length,1)
  proof.sitemap=live+launch
  await page.goto(base+'/#home')
  const entry=page.locator('main a[href="'+launch+'"]')
  await entry.waitFor({state:'visible'})
  assert.equal(await entry.count(),1)
  await fit('home')
  await entry.click()
  await page.waitForURL(base+launch)
  assert.equal(await page.getAttribute('link[rel=canonical]','href'),live+launch)
  assert.equal(await page.locator('main form,main script').count(),0)
  assert.match(await page.innerText('main .box'),/Team 每月 199 美元.*24 次/)
  const cardSources=await page.locator('main .cards article a').evaluateAll(els=>els.map(a=>a.href))
  assert.equal(cardSources.length,3)
  await fit('sample',page.locator('main'))
  clean(0)
  for(const [i,[key,question,names,hosts]] of cases.entries()){
    if(i)await page.goto(base+launch)
    const source='launch-'+key,target='/#briefs/'+source
    const links=page.locator('main a[href="'+target+'"]')
    assert.equal(await links.count(),key==='coding'?2:1)
    await links.first().click()
    await page.waitForURL(base+target)
    const input=page.locator('#brief-question')
    await input.waitFor({state:'visible'})
    assert(await input.isEditable())
    assert.equal(await input.inputValue(),question)
    await fit(key+'-prefill')
    assert.equal(await page.locator('[data-launch-preview],.bf-price,.bf-inbox').count(),0)
    const button=page.locator('#brief-form button[type="submit"]')
    assert.match(await button.innerText(),/免费预览/)
    clean(i)
    permit={source,question,role:'other',buyer:'exploring',days:30,volume:1}
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.url()===base+preview&&r.request().method()==='POST'),button.click()
    ])
    assert.equal(response.status(),200)
    const quote=await response.json()
    assert.deepEqual([quote.plan,quote.usd,quote.quota,quote.qualified],['team',199,24,false])
    assert.deepEqual(quote.examples.map(e=>e.name).sort(),[...names].sort())
    const box=page.locator('#brief-quote'),matrix=box.locator('[data-launch-preview]')
    await matrix.locator('summary').click()
    assert.match(await box.locator('.bf-price').innerText(),/Team\s*US\$199\s*\/ 月/)
    const rows=matrix.locator('tbody tr')
    assert.equal(await rows.count(),3)
    const sources=[]
    for(const [j,e] of quote.examples.entries()){
      const row=rows.nth(j),anchor=row.locator('th a')
      assert.equal((await anchor.innerText()).replace(/ ↗$/,''),e.name)
      const href=await anchor.getAttribute('href')
      assert.equal(href,new URL(e.documentation||e.source).href)
      const url=new URL(href)
      assert.equal(url.protocol,'https:')
      assert.equal(url.hostname,hosts[names.indexOf(e.name)])
      assert.equal(await row.locator('td span').innerText(),e.summary)
      if(e.checked)assert.equal(await row.locator('small').innerText(),e.checked)
      sources.push(href)
    }
    if(key==='coding')assert.deepEqual([...sources].sort(),[...cardSources].sort())
    await fit(key,box)
    clean(i+1)
    proof.checks.push({source,plan:quote.plan,usd:quote.usd,names:quote.examples.map(e=>e.name),sources})
  }
  clean(3)
  proof.passed=true
  console.log('Launch preview passed',base,proof.previews,'guest checks,',proof.screens.length,'screens',dir+'/launch.json')
}catch(err){
  proof.errors.push(err.message.split('\n')[0])
  throw err
}finally{
  await browser.close()
  writeFileSync(dir+'/launch.json',JSON.stringify(proof,null,2)+'\n')
}
