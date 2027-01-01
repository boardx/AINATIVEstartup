// node scripts/verify-brief-recovery.mjs
// Exercise the actual web pages against strictly in-memory responses. No server,
// external login, credentials, AI, live checkout, mail or real account state.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'

assert.equal(process.argv.length,2,'Offline only. No arguments accepted.')
const origin='http://127.0.0.1:8937',base='/venturescope',api=base+'/api/'
const file='planning/reach/recovery-browser'
mkdirSync('planning/reach',{recursive:true})
const evidence={isolated:true,synthetic:true,started:new Date().toISOString(),passed:false,
  externalRequestsBlocked:0,checkoutRequests:0,simulated:['signed-in session','preview API','save and owner inbox','quota wait','report and dates'],runs:[]}
const formats={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'}
const entry=[['zh',375],['en',1440],['en',375],['zh',1440]]
const marker='SYNTHETIC_X89'
const account={user:{id:'fixture',username:'TEST-ACCOUNT'},billing:'test',active:true,status:'active',plan:'team',used:24,quota:24,portal:false,cancelAtEnd:false}
const examples=['2026-11-02','2026-11-13','2026-11-24'].map((checked,i)=>({
  name:'Fixture '+(i+1),source:'https://fixture'+i+'.example.org/source',checked,
  summary:'Offline sample for layout testing.',reason:'Verify the cited observation.'
}))
const report={engine:'fixture',time:'2026-12-01T01:00:00.000Z',matches:examples,
  strategy:{position:'Synthetic decision',workflow:'Synthetic workflow',experiment:'Synthetic comparison',pivot:'Synthetic decision rule'}}
const until=(Math.floor(Date.now()/86400000)+1)*86400
const fit=async page=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow')
async function check(browser,[lang,width]){
  const zh=lang==='zh'
  const context=await browser.newContext({viewport:{width,height:940},locale:zh?'zh-CN':'en-US',serviceWorkers:'block'})
  const page=await context.newPage()
  page.setDefaultTimeout(6000)
  const run={lang,width,passed:false,previewStatuses:[],writes:0,readsAfterSave:0,errors:[]}
  evidence.runs.push(run)
  let question='',manual='',item=null,deliver=false
  const form=zh?'#brief-form':'#request',offer=zh?'#brief-quote':'#preview',save=zh?'#brief-order':'#save'
  const inbox=zh?'#brief-items':'#list'
  const reject=width===375?422:429
  const noPay=async()=>assert.equal(await page.locator('#checkout, [data-brief-pay]').count(),0,'Unexpected checkout')
  const noWrite=async()=>{assert.equal(run.writes,0);await noPay()}
  page.on('pageerror',e=>run.errors.push(e.name))
  page.on('framenavigated',frame=>{if(frame.url().includes(marker))run.errors.push('Marker in URL')})
  await context.routeWebSocket('**/*',socket=>{run.errors.push('WebSocket');socket.close()})
  await context.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url()),path=url.pathname
    try{
      if(url.origin!==origin)evidence.externalRequestsBlocked++
      if(path.includes('billing/')||/stripe\.com$/.test(url.host))evidence.checkoutRequests++
      assert.equal(url.origin,origin)
      assert(!url.search&&!r.url().includes(marker))
      const json=(data,status=200)=>route.fulfill({json:data,status,headers:{'cache-control':'no-store'}})
      if(r.method()==='GET'){
        if(path===api+'account')return json(account)
        if(path===api+'companies')return json({companies:[]})
        if(path===api+'health')return json({})
        if(path===api+'briefs'){
          if(!item)return json({items:[]})
          run.readsAfterSave++
          if(deliver)return json({items:[{...item,status:'delivered',report}]})
          return json({items:[{...item,status:'queued',wait:{kind:'allowance',until}}]})
        }
        assert(!path.startsWith(api))
        const name=path==='/'?'index.html':path===base+'/buyer'?'buyer.html':path.slice(base.length+1)
        assert(path==='/'||path.startsWith(base+'/'))
        assert(/^[a-z0-9_-]+\.(js|css|svg|html)$/i.test(name))
        return route.fulfill({body:readFileSync('public/'+name),contentType:formats[name.split('.').at(-1)]+'; charset=utf-8'})
      }
      assert.equal(r.method(),'POST')
      const payload=r.postDataJSON()
      assert.equal(payload.question,question)
      assert.equal(payload.volume,25)
      assert.equal(payload.locale??'zh',lang)
      assert.equal(payload.buyer,'exploring')
      if(path===api+'briefs/preview'){
        assert.equal(manual,'preview')
        manual=''
        const status=run.previewStatuses.length?200:reject
        run.previewStatuses.push(status)
        if(status!==200)return json({error:status===429?(zh?'请求较多，请稍等一分钟再试。':'Please wait one minute before retrying.'):(zh?'无法在指定范围核实三家可比较的公司。':'We could not verify three comparable companies for this request.')},status)
        return json({plan:'studio',usd:1490,quota:240,qualified:false,examples,reason:zh?'预计用量超过 Team 上限。':'Requested volume exceeds Team.'})
      }
      assert.equal(path,api+'briefs')
      assert.equal(manual,'save')
      manual=''
      assert.equal(payload.consent,true)
      assert(!payload.plan&&!payload.usd&&!payload.quota)
      assert.equal(++run.writes,1)
      const created=Math.floor(Date.now()/1000)
      item={id:'fixture-brief',question,locale:lang,status:'queued',plan:'studio',created,expires:created+86400*30,report:null}
      return json({id:item.id,status:'queued'},201)
    }catch(err){run.errors.push(path+' '+err.message.split('\n')[0]);return route.abort()}
  })
  try{
    const hash=(zh?'#briefs/trial/':'#trial/')+'teamwork/v25'
    await page.goto(origin+(zh?'/':base+'/buyer')+hash)
    await page.waitForURL(origin+(zh?'/#briefs':base+'/buyer#trial'))
    await page.locator(zh?'[data-brief-refresh]':'#refresh').waitFor()
    const input=page.locator(form+' textarea'),send=page.locator(form+' [type=submit]')
    assert.equal(await page.inputValue(form+' [name=volume]'),'25')
    question=(await input.inputValue())+' '+marker
    await input.fill(question)
    assert.equal(run.previewStatuses.length,0)
    const preview=async()=>{
      manual='preview'
      const [res]=await Promise.all([page.waitForResponse(origin+api+'briefs/preview'),send.click()])
      return res.status()
    }
    assert.equal(await preview(),reject)
    const problem=page.locator(zh?(reject===422?'#brief-quote':'#brief-error'):'#preview')
    await problem.filter({hasText:zh?(reject===422?/不足|无法|核实/:/分钟|稍等|稍后/):reject===422?/verif|narrow|edit|comparable/i:/wait|minute|retry/i}).waitFor()
    assert.equal(await input.inputValue(),question)
    assert.equal(await page.inputValue(form+' [name=volume]'),'25')
    assert.equal(await page.locator(save).count(),0)
    assert.match(await problem.innerText(),zh?/没有保存.*扣款/:/Nothing was saved or charged/)
    if(!zh||reject===422){
      await problem.locator(zh?'[data-brief-edit]':'[data-act=edit]').click()
      await page.waitForFunction(()=>document.activeElement?.tagName==='TEXTAREA')
    }
    await noWrite()
    if(reject===422){
      question+=zh?' 复核团队场景。':' Recheck team trials.'
      await input.fill(question)
    }
    assert.equal(await preview(),200)
    const terms=page.locator(offer+' [data-active-plan]')
    await terms.waitFor()
    const active=await terms.innerText()
    assert.match(active,/Team/)
    assert.match(active,/(?:^|\D)0\s*(?:\/|of)\s*24\b/i)
    assert.match(active,/UTC/)
    assert.match(active,zh?/不会更换|不会升级|无需更换/:/no new|keep|unchanged|not switch/i)
    assert.match(await page.innerText(offer),/Studio[\s\S]*1,490/)
    assert.doesNotMatch(await page.innerText(offer),zh?/再确认订阅|前往 Stripe/:/payment require[s]? a separate confirmation/i)
    assert.match(await page.innerText(offer),zh?/无需重复购买/:/no additional payment is needed/i)
    const consent=page.locator(save+' input[type=checkbox]')
    assert(!await consent.isChecked())
    assert(await consent.evaluate(el=>el.required))
    await fit(page)
    await page.locator(save+' button').click()
    assert(!await consent.isChecked())
    await noWrite()
    await terms.screenshot({path:file+'-'+lang+'-'+width+'-plan.png'})
    await consent.check()
    await noWrite()
    manual='save'
    await page.locator(save+' button').click()
    const wait=page.locator(inbox+' [data-brief-wait]')
    await wait.waitFor()
    const reason=await wait.innerText()
    assert.match(reason,/UTC/)
    assert.match(reason,zh?/额度|配额/:/quota|allowance|limit|attempts/i)
    assert.equal(run.writes,1)
    assert.equal(await page.locator(save).count(),0)
    await noPay()
    assert((await page.innerText(inbox)).includes(marker))
    await fit(page)
    await wait.screenshot({path:file+'-'+lang+'-'+width+'-wait.png'})
    deliver=true
    await page.locator(zh?'[data-brief-refresh]':'#refresh').click()
    if(zh)await page.locator('[data-brief-report] summary').click()
    const proof=page.locator(inbox+' [data-brief-proof]')
    await proof.waitFor()
    const text=await proof.innerText()
    assert.match(text,/2026-11-02/)
    assert.match(text,/2026-11-24/)
    assert(!text.includes(marker))
    assert.equal(await wait.count(),0)
    assert.equal(run.writes,1)
    assert.equal(run.readsAfterSave,2)
    await noPay()
    await fit(page)
    await proof.screenshot({path:file+'-'+lang+'-'+width+'-proof.png'})
    assert.deepEqual(run.previewStatuses,[reject,200])
    assert.deepEqual(run.errors,[])
    Object.assign(run,{passed:true,priorInputRetained:true,existingPlan:'team',remaining:0,estimate:'studio',consentVerified:true,queuedWait:'allowance',proofDatesVerified:true})
  }finally{await context.close()}
}
let browser
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND']})
  for(const c of entry)await check(browser,c)
  assert.equal(evidence.externalRequestsBlocked,0)
  assert.equal(evidence.checkoutRequests,0)
  evidence.passed=true
}finally{
  await browser?.close()
  evidence.finished=new Date().toISOString()
  writeFileSync(file+'.json',JSON.stringify(evidence,null,2)+'\n')
  console.log(evidence.runs.filter(r=>r.passed).length+'/'+entry.length+' passed',evidence.runs.filter(r=>!r.passed))
}
