// Exercise the real #briefs frontend with synthetic responses. No sockets, login, models or purchases.
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir='.local/brief-ux'
mkdirSync(dir,{recursive:true})
const root='http://127.0.0.1'
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
try{
  const page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block'})
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  const q='#brief-question',form='#brief-form',panel='#brief-quote'
  const question='我们为电商客服做退款工具，想验证多次退货是否触发累计审批。'
  let state='ok',release,saves=0
  let user=null,active=false
  const saved=[],previews=[]
  const examples=['甲公司','乙公司','丙公司'].map((name,i)=>({name,summary:'协助电商客服处理售后申请。',reason:'需核查多次退款累计金额的审批规则。',source:'https://vendor'+i+'.example/',checked:'2026-12-25'}))
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin===root){
      if(u.pathname==='/')return route.fulfill({path:'public/index.html'})
      const asset=u.pathname.match(/^\/venturescope\/([a-z-]+\.(?:js|css|svg))$/)
      if(asset)return route.fulfill({path:'public/'+asset[1]})
      const name=u.pathname.split('/api/')[1]
      if(name==='health')return route.fulfill({json:{ok:true,companies:0}})
      if(name==='companies')return route.fulfill({json:{companies:[]}})
      if(name==='account')return route.fulfill({json:{user,billing:'test',active,status:active?'active':'none',plan:'team',quota:24,used:1}})
      if(name==='briefs'&&req.method()==='GET')return route.fulfill({json:{items:saved}})
      if(name==='briefs'&&req.method()==='POST'){
        saves++
        if(state==='save-few')return route.fulfill({status:422,json:{error:'候选不足'}})
        if(state==='save-unknown')return route.abort()
        const row={...req.postDataJSON(),status:active?'queued':'waiting',created:Math.floor(Date.now()/1000),id:'fake'}
        saved.push(row)
        if(state==='save-lost')return route.abort()
        return route.fulfill({status:201,json:{id:row.id,status:row.status}})
      }
      if(name==='briefs/preview'){
        const data=req.postDataJSON()
        previews.push(data)
        const studio=data.volume>24
        if(state==='delay')await new Promise(resolve=>{release=resolve})
        if(state==='offline')return route.abort()
        if(state==='few'||state==='limit')return route.fulfill({status:state==='few'?422:429,json:{error:'暂时没找到三家可核对的候选公司。请补充行业、买家与具体任务，或从研究案例开始。'}})
        const rows=state==='short'?examples.slice(0,2):state==='duplicate'?[examples[0],examples[0],examples[1]]:
          state==='no-source'?[{...examples[0],source:''},examples[1],examples[2]]:examples
        return route.fulfill({json:{plan:studio?'studio':'team',usd:studio?1490:199,quota:studio?240:24,reason:'根据每天所需的深度分析次数推荐。',examples:rows}})
      }
    }
    errors.push(req.url())
    return route.abort()
  })
  const size=width=>page.setViewportSize({width,height:width>620?960:844})
  const assertFit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const submit=async()=>{
    await page.locator(form+' button[type=submit]').click()
    if(state!=='delay')await page.waitForSelector(form+' button[type=submit]:enabled')
  }
  const shot=async name=>page.screenshot({path:dir+'/'+name+'.png'})
  await size(390)
  await page.goto(root+'/#briefs')
  await page.waitForSelector(q)
  {
    await shot('01-entry')
    const submitPosition=await page.locator(form+' button[type=submit]').boundingBox()
    assert(submitPosition.y+submitPosition.height<=844,'Preview button should be visible at 390×844')
    await page.fill(q,question)
    await page.click('[data-theme=coding]')
    assert.match(await page.inputValue(q),/代码审查/)
    await page.click('[data-brief-undo]')
    assert.equal(await page.inputValue(q),question)
    const panelText=()=>page.innerText(panel)
    const assertClear=async()=>{
      assert.doesNotMatch(await panelText(),/US\$|推荐 Team|推荐 Studio/)
      assert.equal(await page.locator('#brief-order').count(),0)
    }
    for(state of ['few','short','duplicate','no-source']){
      await submit()
      await assertClear()
      assert.match(await panelText(),/候选不足 3 家/)
      assert.equal(await page.locator(panel+' a[href="#plans/briefs"]').count(),0)
      assert.equal(await page.evaluate(()=>document.activeElement.id),'brief-quote')
      if(state==='few')await shot('02-insufficient')
      await page.click('[data-brief-edit]')
      assert.equal(await page.evaluate(()=>document.activeElement.id),'brief-question')
      assert.equal(await page.inputValue(q),question)
      await assertFit()
    }
    for(state of ['offline','limit']){
      await submit()
      await assertClear()
      assert.match(await page.innerText('#brief-error'),state==='offline'?/保留当前输入/:/稍等一分钟/)
      assert.equal(await page.inputValue(q),question)
    }
    state='delay'
    await submit()
    assert.equal(await page.getAttribute(panel,'aria-busy'),'true')
    await page.fill(q,question+' 禁止重复退款。')
    assert(release)
    release()
    await page.waitForSelector(form+' button[type=submit]:enabled')
    await assertClear()
    state='ok'
    await submit()
    assert.match(await panelText(),/找到 3 家候选公司[\s\S]*甲公司[\s\S]*丙公司[\s\S]*US\$199/)
    assert.equal(await page.locator(panel+' .bf-company a').count(),3)
    assert.equal(await page.locator(panel+' a[href="#plans/briefs"]').count(),1)
    await shot('03-evidence')
    for(const width of [320,375,380,390,414,768,900,1280]){
      await size(width)
      await assertFit()
      assert(await page.locator(form+' select').evaluateAll(nodes=>nodes.every(n=>n.clientWidth>=135)))
    }
    await page.fill(form+' input[name=volume]','25')
    await assertClear()
    await submit()
    assert.match(await panelText(),/推荐 Studio[\s\S]*US\$1,490/)
    assert.equal(previews.at(-1).volume,25)
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('累计审批')),false)
    await page.evaluate(()=>scrollTo(0,0))
    await shot('04-studio')
    assert.equal(saved.length,0)
    user={id:'fixture',username:'演示'}
    active=true
    await page.reload()
    await page.fill(q,question)
    await submit()
    const consent=page.locator('#brief-order input[name=consent]')
    assert.equal(await consent.isChecked(),false)
    await page.click('#brief-order button[type=submit]')
    assert.equal(saved.length,0)
    await consent.check()
    await page.click('#brief-order button[type=submit]')
    await page.waitForSelector('[data-brief-status=queued]')
    assert.equal(saved.length,1)
    assert.equal(saved[0].consent,true)
    assert.equal(saved[0].question,question)
    assert.equal(await page.inputValue(q),'')
    assert.equal(saves,1)
    saved.length=0
    await page.reload()
    await page.fill(q,question)
    await submit()
    const save=async()=>{
      await consent.check()
      await page.click('#brief-order button[type=submit]')
    }
    state='save-few'
    await save()
    await page.waitForSelector('[data-brief-edit]')
    await page.locator('#brief-order').waitFor({state:'detached'})
    assert.match(await panelText(),/候选不足 3 家/)
    await assertClear()
    assert.equal(saved.length,0)
    state='save-unknown'
    await submit()
    await save()
    await page.waitForSelector('#brief-order button[type=submit]:enabled')
    assert.match(await page.innerText('#brief-order-error'),/避免重复提交/)
    assert.equal(await consent.isChecked(),false)
    assert.equal(saves,3)
    state='save-lost'
    await save()
    await page.waitForSelector('[data-brief-status=queued]')
    assert.equal(await page.locator('#brief-order').count(),0)
    assert.equal(saved.length,1)
    assert.equal(saves,4)
    console.log('Verified brief preview, sources, recovery, stale responses, 8 widths and mock consent. Button bottom',submitPosition.y+submitPosition.height)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
