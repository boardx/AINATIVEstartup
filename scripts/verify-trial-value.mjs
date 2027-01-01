// node scripts/verify-trial-value.mjs — isolated browser only. No live mode.
// Real site assets, synthetic preview, account and delivered report. All
// requests are fulfilled in memory or rejected, including unexpected writes.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {trialPrompt,firstUsersExample} from '../public/trial-prompts.js'

const interviews=process.argv.length===3&&process.argv[2]==='--founder-entry'
assert(process.argv.length===2||interviews,'No live mode')
const origin='http://127.0.0.1:8942',site='/venturescope',api=site+'/api/'
const proof={isolated:true,synthetic:['anonymous quote','owner session','delivered brief'],started:new Date().toISOString(),passed:false,
  blocked:0,checkoutRequests:0,otherWrites:0,runs:[]}
const names=['Decisions Lab','Conveo','Feedback Intelligence']
const examples=names.map((name,i)=>({name,checked:'2026-11-18',source:'https://fixture'+i+'.example.org/reference',
  summary:'Synthetic browser example.',reason:'Testing only.'}))
const account={user:{id:'fixture-account',username:'fixture-owner'},billing:'test',active:true,status:'active',plan:'team',quota:24,used:1}
const marker='PRIVATE_ORIGINAL_9864',id='fixture-private-report'
const work={stage:'teamwork',decision:'Team decision',experiment:'Team trial',metric:'First result'}
const report={engine:'fixture',time:'2026-12-01T10:00:00.000Z',matches:examples,trial:work,
  strategy:{position:'Decision',workflow:'Handoff',experiment:'Two week trial',pivot:'Stop rule'}}
if(interviews){
  delete report.trial
  report.guide={key:'support-interviews',decision:'先访谈售后主管',ask:['谁负责审批？'],steps:['核对预算'],pass:'独立商户实付'}
}
const mime={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml'}
const fits=async page=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow')

async function sheet(page,selector,lang,cohort,question){
  const zh=lang==='zh'
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()])
  assert.equal(download.suggestedFilename(),'Global-Startup-'+(cohort?'Cohort':'Trial')+'-2026-12-01-'+lang+'.csv')
  const csv=readFileSync(await download.path(),'utf8')
  await download.delete()
  for(const secret of [question,marker,id,account.user.id,account.user.username])assert(!csv.includes(secret),'Private field in CSV')
  const [header,...rows]=csv.trim().split(/\r?\n/)
  assert(rows.length>5)
  if(cohort){
    const columns=interviews?['阶段','记录项','填写方法','售后主管组','店主组']:zh?['阶段','记录项','填写方法','对照组（原流程）','实验组（只改一项）']:
      ['Phase','Measure','Instructions','Control (current)','Variant (one change)']
    assert.equal(header,columns.map(v=>'"'+v+'"').join(','))
    assert(rows.every(line=>/^(?:"(?:[^"]|"")+",){3}"",""$/.test(line)),'Expected five cells with both observations empty')
    assert.match(csv,interviews?/受邀商户数.*已访谈商户数/s:zh?/7 天内用真实结果做出决定的团队/:/Teams deciding from a real result within 7 days/)
    assert.match(csv,interviews?/待审批商户数.*已实付商户数.*已退款商户数/s:zh?/试用实付率/:/Trial-to-paid rate/)
    assert(names.every(name=>!csv.includes(name)))
  }else{
    assert(header.endsWith(names.map(n=>'"'+n+'"').join(',')))
    assert(rows.some(line=>line.endsWith(examples.map(m=>'"'+m.source+'"').join(','))))
    for(const phase of zh?['第 1 周','第 2 周','第 14 天']:['Week 1','Week 2','Day 14']){
      const measurements=rows.filter(line=>line.startsWith('"'+phase+'",'))
      assert(measurements.length&&measurements.every(line=>line.endsWith(',"","","",""')))
    }
  }
  return {rows:rows.length,blankObservations:true,privateFieldsAbsent:true}
}

async function scenario(browser,lang,width){
  const zh=lang==='zh',question=interviews?firstUsersExample:trialPrompt('teamwork',zh)
  const item={id,question:question+' '+marker,status:'delivered',locale:lang,plan:'team',report,
    created:Math.floor(Date.now()/1000)-86400,expires:Math.floor(Date.now()/1000)+86400}
  const ctx=await browser.newContext({viewport:{width,height:950},locale:zh?'zh-CN':'en-US',acceptDownloads:true,serviceWorkers:'block'})
  const page=await ctx.newPage()
  page.setDefaultTimeout(6500)
  const run={lang,width,passed:false,previews:[],reads:0,downloads:0,errors:[]}
  proof.runs.push(run)
  let owner=false,manual=null
  page.on('pageerror',err=>run.errors.push(err.name))
  page.on('download',()=>run.downloads++)
  page.on('framenavigated',frame=>{if(frame.url().includes(marker))run.errors.push('Private marker in URL')})
  await ctx.routeWebSocket('**/*',socket=>{run.errors.push('WebSocket');socket.close()})
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname
    try{
      if(url.origin!==origin)proof.blocked++
      if(path.includes('/billing/')||/stripe\.com$/.test(url.host))proof.checkoutRequests++
      assert.equal(url.origin,origin)
      assert(!url.search&&!req.url().includes(marker))
      const json=body=>route.fulfill({json:body,headers:{'cache-control':'no-store'}})
      if(req.method()!=='GET'){
        if(req.method()!=='POST'||path!==api+'briefs/preview')proof.otherWrites++
        assert.equal(req.method(),'POST')
        assert.equal(path,api+'briefs/preview')
        assert(!owner&&manual,'Unexpected preview')
        const volume=manual
        manual=null
        const body=req.postDataJSON()
        assert.deepEqual([body.question,body.volume,body.buyer,body.locale??'zh'],[question,volume,'exploring',lang])
        const plan=volume===24?'team':'studio',quota=volume===24?24:240,usd=volume===24?199:1490
        return json({plan,usd,quota,qualified:false,discovery:true,examples,focus:report.guide?.decision??work.decision,guideKey:report.guide?.key,reason:'Fixture'})
      }
      if(path===api+'account')return json(owner?account:{billing:'test',user:null,active:false,status:'none'})
      if(path===api+'companies')return json({companies:[]})
      if(path===api+'health')return json({})
      if(path===api+'briefs'){
        assert(owner)
        run.reads++
        return json({items:[item]})
      }
      assert(!path.startsWith(api))
      const name=path==='/'?'index.html':path===site+'/buyer'?'buyer.html':path.slice(site.length+1)
      assert(path==='/'||path.startsWith(site+'/'))
      assert.match(name,/^[a-z0-9_-]+\.(html|svg|css|js)$/i)
      return route.fulfill({body:readFileSync('public/'+name),contentType:mime[name.split('.').at(-1)]+'; charset=utf-8'})
    }catch(error){run.errors.push(error.name+' '+path);return route.abort()}
  })
  try{
    const address=origin+(zh?'/#briefs/trial/':site+'/buyer#trial/')
    const form=zh?'#brief-form':'#request',card=page.locator(zh?'#brief-quote':'#preview')
    for(const volume of [24,25]){
      await page.goto(interviews?origin+'/#briefs/first-users':address+'teamwork/v'+volume)
      await page.waitForURL(origin+(zh?'/#briefs':site+'/buyer#trial'))
      if(interviews)await page.fill(form+' [name=volume]',String(volume))
      assert.equal(await page.inputValue(form+' textarea'),question)
      assert.equal(await page.inputValue(form+' [name=volume]'),String(volume))
      assert.equal(run.reads,0)
      manual=volume
      const [response]=await Promise.all([page.waitForResponse(origin+api+'briefs/preview'),page.click(form+' [type=submit]')])
      assert.equal(response.status(),200)
      const value=card.locator('[data-trial-value]'),limits=card.locator('[data-trial-limits]')
      await value.waitFor()
      await limits.waitFor()
      const text=await value.innerText(),terms=await limits.innerText()
      if(interviews)assert.match(text,/两组商户对照表与三家工具复核表/)
      assert.match(text,zh?/免费/:/free/i)
      assert.match(text,zh?/正式|订阅|付费|完整简报/:/subscriber|subscription|paid|full brief|after payment/i)
      assert.match(terms,zh?/一个账户/:/one account/i)
      assert.match(terms,zh?/含重试/:/retries/i)
      assert.match(terms,/UTC/)
      assert.match(terms,volume===24?/\b24\b/:/\b240\b/)
      assert.match(await card.innerText(),volume===24?/Team[\s\S]*199/:/Studio[\s\S]*1,490/)
      for(const company of examples){
        const row=card.locator(zh?'.bf-company':'article').filter({hasText:company.name})
        assert(await row.locator('a[href="'+company.source+'"]').isVisible())
      }
      assert.equal(await page.locator('#save,#brief-order,#checkout,[data-brief-pay],[data-trial-cohort]').count(),0)
      assert.equal(run.downloads,0)
      await fits(page)
      run.previews.push({volume,quota:volume===24?24:240,freeAndPaid:true,terms:true})
    }
    owner=true
    await page.reload()
    if(zh)await page.locator('[data-brief-report] summary').click()
    const cohort='[data-trial-cohort]',suppliers=zh?'[data-brief-trial]':'[data-trial]'
    await page.locator(cohort).waitFor()
    assert(await page.locator(suppliers).isVisible())
    assert.equal(await page.locator('#checkout,[data-brief-pay]').count(),0)
    assert.equal(run.reads,1)
    await fits(page)
    run.cohort=await sheet(page,cohort,lang,true,question)
    run.suppliers=await sheet(page,suppliers,lang,false,question)
    assert.equal(run.downloads,2)
    assert.deepEqual(run.errors,[])
    run.passed=true
  }finally{await ctx.close()}
}
let browser
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND']})
  for(const width of [375,1440])for(const lang of (interviews?['zh']:['zh','en']))await scenario(browser,lang,width)
  assert.deepEqual([proof.blocked,proof.checkoutRequests,proof.otherWrites],[0,0,0])
  proof.passed=true
}finally{
  await browser?.close()
  proof.finished=new Date().toISOString()
  const dir=interviews?'.local/first-users':'planning/reach'
  mkdirSync(dir,{recursive:true})
  writeFileSync(dir+'/trial-value-browser.json',JSON.stringify(proof,null,2)+'\n')
  console.log(proof.runs.filter(r=>r.passed).length+'/'+(interviews?2:4)+' passed',proof.runs.filter(r=>!r.passed))
}
