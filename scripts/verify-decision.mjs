// Isolated visitor. Only the example and its explicit, free recheck can POST.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'

const base=process.argv[2]||'http://127.0.0.1:8794'
const live=base==='https://global-startup.org'
assert(live||(/^http:\/\/127\.0\.0\.1:\d+$/.test(base)&&new URL(base).origin===base),'Unexpected QA origin')
const dir='.local/iterations/'+(live?'prod':'local')
mkdirSync(dir,{recursive:true})
const sample='我们想为创业者做全球 AI 创业公司数据库，跟踪竞品和融资，按创始人的想法生成有出处的调研报告和战略路线图。现有公开公司资料，还没有付费客户，希望三个月内拿到首单。该先卖调研服务、接入孵化器，还是做独立产品？'
const marker='QA_LOCAL_ONLY_DECISION_83'
const endpoint=base+'/venturescope/api/analyze'
const proof={base,checked:new Date().toISOString(),analyze:0,requests:[],externalBlocked:0,widths:[],interviews:{},verdicts:[]}
const errors=[]
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const context=await browser.newContext({locale:'zh-CN',viewport:{width:1280,height:900},
    serviceWorkers:'block',acceptDownloads:true,extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
  let armed=''
  await context.routeWebSocket('**/*',ws=>ws.close())
  await context.route('**/*',async route=>{
    const req=route.request(),url=req.url(),method=req.method()
    if(method==='GET'&&url.startsWith('blob:'+base+'/'))return route.continue()
    if(new URL(url).origin!==base){
      proof.externalBlocked++
      return route.abort()
    }
    try{
      assert(!url.includes(marker),'Trial content in URL')
      if(method!=='GET'){
        assert.equal(method,'POST')
        assert.equal(url,endpoint)
        assert.equal(req.headers()['x-gs-verification'],'public-check')
        assert.equal(req.headers().authorization,undefined)
        assert.equal(req.headers()['content-type'],'application/json')
        assert(armed&&proof.analyze<2,'Unrequested write')
        assert.equal(armed,proof.analyze?'recheck':'example')
        const body=req.postDataJSON()
        assert(body&&body.localOnly===true&&body.query===sample,'Only free example analysis is allowed')
        assert(Object.keys(body).every(k=>['query','focus','localOnly'].includes(k)),'Unexpected analysis field')
        assert(body.focus==null,'Example must have no selected company')
        assert(req.postData()===JSON.stringify(body),'Unexpected payload encoding')
        proof.requests.push({action:armed,keys:Object.keys(body).sort(),localOnly:true})
        proof.analyze++
        armed=''
      }
      // A redirect must not silently replay the body or escape the allowed origin.
      const reply=await route.fetch({maxRedirects:0,maxRetries:0})
      assert(!reply.headers().location||reply.status()<300||reply.status()>=400,'Unexpected redirect')
      await route.fulfill({response:reply})
    }catch(e){
      errors.push(method+' '+new URL(url).pathname+' · '+e.message)
      await route.abort().catch(()=>{})
    }
  })
  const page=await context.newPage()
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>errors.push(e.message))
  let removing=false
  page.on('dialog',async d=>{
    if(removing&&d.type()==='confirm'&&d.message().includes('删除这份计划')){
      removing=false
      return d.accept()
    }
    errors.push('Unexpected dialog')
    await d.dismiss()
  })
  const click=selector=>page.locator(selector).click()
  const stageButton=n=>'[data-dj-stage="'+n+'"]'
  async function analyze(action,selector){
    armed=action
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='POST'&&r.url()===endpoint),click(selector)
    ])
    assert.equal(armed,'')
    assert.equal(response.status(),200)
    const data=await response.json()
    assert.equal(data.engine,'rules')
    assert.equal(data.scope,'')
    assert.equal(data.founder?.context?.ready,true)
    assert.equal(data.founder.paths.length,3)
    return data
  }
  async function widths(step,selector){
    for(const width of [320,375,1440,1280]){
      await page.setViewportSize({width,height:900})
      await page.locator(selector).evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
      const actual=await page.evaluate(()=>document.documentElement.scrollWidth)
      assert(actual<=width,step+' overflows '+width+'px at '+actual+'px')
      proof.widths.push({step,width,actual})
      if(width===375||width===1280)await page.screenshot({path:dir+'/decision-'+step+'-'+width+'.png',animations:'disabled'})
    }
  }
  async function download(button,ext){
    const [file]=await Promise.all([page.waitForEvent('download'),click('[data-dj="'+button+'"]')])
    assert(file.suggestedFilename().endsWith('.'+ext))
    const path=dir+'/decision.'+ext
    await file.saveAs(path)
    return readFileSync(path,'utf8')
  }
  await page.goto(base+'/#home/founder')
  assert.equal(await page.inputValue('#idea'),sample)
  assert.equal(await page.inputValue('#mode'),'basic')
  assert.equal(proof.analyze,0)
  const initial=await analyze('example','#ask .primary')
  proof.revision=initial.founder.market.revision
  await click('.toolbar [data-start-review]')
  await page.waitForSelector('#decision-plan')
  for(const path of ['partner','product','service']){
    const button='[data-dj-path="'+path+'"]'
    await click(button)
    await page.waitForSelector(button+'[aria-pressed="true"]')
    const expected=initial.founder.paths.find(p=>p.id===path)
    assert.equal(await page.innerText('.dj-offer'),expected.offer)
    await click('.dj-interview summary')
    const prompts=await page.locator('.dj-interview[open] li').allInnerTexts()
    assert(prompts.length>=4&&prompts.every(q=>q.trim().length>6))
    assert.equal(new Set(prompts).size,prompts.length)
    assert.match(await page.innerText('.dj-interview'),/核对证据/)
    proof.interviews[path]=prompts
  }
  assert.equal(new Set(Object.values(proof.interviews).map(q=>q.join('|'))).size,3)
  await widths('plan','#decision-view')
  const metric='每份简报复核分钟数'
  const start=await page.inputValue('#df-start')
  assert.match(start,/^\d{4}-\d\d-\d\d$/)
  const dates=[14,45,90].map(n=>new Date(Date.parse(start+'T00:00:00Z')+(n-1)*86400000).toISOString().slice(0,10))
  await page.selectOption('#df-direction','down')
  for(const [key,value] of Object.entries({metric,baseline:'20',target:'12',min:'5',
    assumption:marker+' 模拟简报复核耗时会下降。',guard:'未经复核出现错误金额即停止。'}))
    await page.fill('#df-'+key,value)
  await click('#decision-plan button[type=submit]')
  await page.waitForSelector('#decision-entry')
  const trial=page.url()
  assert.match(new URL(trial).hash,/^#review\/[\da-f-]{36}$/i)
  const plan=await page.innerText('.dj-summary')
  for(const value of [metric,marker,'20','12','5'])assert(plan.includes(value))
  for(const [i,n] of [14,45,90].entries())assert((await page.innerText(stageButton(n))).includes(dates[i]))
  const checks=[
    [14,'3','10','clear','adjust','hold','样本不足'],
    [45,'5','12','clear','continue','pass','达到门槛'],
    [90,'8','9','failed','stop','stop','立即暂停']
  ]
  for(const [stage,n,value,safety,decision,state,message] of checks){
    await click(stageButton(stage))
    await page.waitForSelector(stageButton(stage)+'[aria-pressed="true"]')
    await page.fill('#df-n',n)
    await page.fill('#df-value',value)
    await page.selectOption('#df-safety',safety)
    await page.fill('#df-evidence',marker+'-'+stage+' 合成测试样本，与基线逐项对照。')
    await page.selectOption('#df-decision',decision)
    await click('#decision-entry button[type=submit]')
    const card=page.locator('.dj-observed').first()
    await page.waitForSelector('.dj-observed[data-verdict="'+state+'"]')
    assert.equal(await card.getAttribute('data-verdict'),state)
    const result=await card.innerText()
    assert(result.includes(message)&&result.includes(marker+'-'+stage))
    proof.verdicts.push(state)
  }
  assert.equal(await page.locator('.dj-observed').count(),3)
  assert.match(await page.innerText('.dj-tools'),/触及底线/)
  await widths('results','#dj-observations')
  const ics=await download('calendar','ics')
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length,3)
  assert.equal(ics.match(/CLASS:PRIVATE/g)?.length,3)
  for(const date of dates)assert(ics.includes('DTSTART;VALUE=DATE:'+date.replaceAll('-','')))
  for(const privateText of [sample,marker,metric,initial.founder.context.task])assert(!ics.includes(privateText))
  const memo=await download('memo','txt')
  for(const token of [sample,metric,initial.time,...dates, ...checks.flatMap(([day,,,,,,message])=>[marker+'-'+day,message])])
    assert(memo.includes(token),'Expected record in memo: '+token)
  proof.downloads={calendarEvents:3,memoEntries:3}

  await page.goto(base+'/#history')
  await page.reload()
  await page.waitForSelector('.dj-trial-link')
  assert.equal(await page.locator('.dj-trial-link').count(),1)
  assert.match(await page.innerText('.dj-trial-link'),/3 条记录/)
  await click('.dj-trial-link')
  await page.waitForSelector('#dj-observations')
  assert.equal(page.url(),trial)
  assert.equal(await page.innerText('.dj-summary'),plan)
  assert.deepEqual(await page.locator('.dj-observed').evaluateAll(nodes=>nodes.map(n=>n.dataset.verdict)),['stop','pass','hold'])
  assert.equal(proof.analyze,1)
  const current=await analyze('recheck','[data-dj="refresh"]')
  assert.equal(current.founder.context.task,initial.founder.context.task)
  await page.waitForSelector('.dj-check-result')
  const diff=await page.innerText('.dj-check-result')
  assert.match(diff,/与原报告对照/)
  assert(!diff.includes(marker))
  assert(await page.locator('.dj-check-result article').count()<=8)
  proof.recheckedRevision=current.founder.market.revision
  await widths('recheck','.dj-recheck')
  await page.reload()
  assert.equal(await page.innerText('.dj-check-result'),diff)
  assert.equal(await page.innerText('.dj-summary'),plan)
  assert.equal(await page.locator('.dj-observed').count(),3)
  proof.persisted=true
  removing=true
  await click('[data-dj="remove"]')
  await page.waitForURL(base+'/#history')
  assert.equal(removing,false)
  await page.reload()
  await page.waitForSelector('[data-report="0"]')
  assert.equal(await page.locator('.dj-trial-link').count(),0)
  assert.equal(await page.locator('[data-report]').count(),1)
  await page.goto(trial)
  await page.waitForSelector('#decision-view h1')
  assert.match(await page.innerText('#decision-view h1'),/未找到这份计划/)
  proof.deleted=true
  assert.equal(proof.analyze,2)
  assert.deepEqual(errors,[])
  writeFileSync(dir+'/decision.json',JSON.stringify(proof,null,2)+'\n')
  console.log(proof)
}catch(error){
  if(errors.length)console.error(errors)
  throw error
}finally{await browser.close()}
