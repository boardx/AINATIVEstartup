import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { question as refundQuestion, selectedExample, audienceExample } from './m3-input.mjs'
import { pickCompanies, checkSnapshot, checkWorksheet } from './m3-selection.mjs'
import { caseEvidence } from '../src/acquisition.ts'
import { reviewed } from '../src/buyer.ts'

const mode=process.env.M3_MODE
assert(['offline','real-ai'].includes(mode))
const selected=process.env.M3_SELECTION==='yes'
if(selected)assert.equal(mode,'offline')
const en=selected&&process.env.M3_EN==='yes',locale=en?'en':'zh'
const audience=process.env.M3_AUDIENCE==='yes'
const question=audience?audienceExample.question:selected?selectedExample[locale].question:refundQuestion
const db=new DatabaseSync(process.env.M3_TEST_DB,{readOnly:true})
const read=(sql,...args)=>db.prepare(sql).get(...args)
const calls=()=>read('SELECT COUNT(*) AS n FROM m3_calls').n
const now=()=>Math.floor(Date.now()/1000)
let id,examples
const row=()=>read('SELECT * FROM agent_briefs WHERE id=?',id)
const evidence={started:new Date().toISOString(),mode,database:'isolated local D1',
  companies:read('SELECT COUNT(*) AS n FROM companies').n,
  stripe:'signed simulated test events',revenueUsd:0,customer:'synthetic',browser:'Chrome virtual WebAuthn authenticator'}
assert(evidence.companies>0)
function checkSources(matches){
  if(audience){
    assert.deepEqual(matches.map(x=>x.name).sort(),['Conveo','Decisions Lab','Feedback Intelligence'])
    for(const m of matches)assert(read("SELECT 1 FROM companies WHERE name=? AND summary=? AND source=? AND origin='curated'",m.name,m.summary,m.source))
    return
  }
  const expected=selected?caseEvidence.coding:caseEvidence.refunds
  assert.deepEqual(matches.map(x=>x.name).sort(),expected.map(x=>x.name).sort())
  for(const {name,summary,source} of expected){
    assert(read('SELECT 1 FROM companies WHERE name=? AND origin=?',name,'curated'),'Company missing from local D1')
    const description=en?reviewed[name][0]:summary
    assert(matches.some(m=>m.name===name&&m.summary===description&&m.source===source),'Unverified editorial citation for '+name)
  }
}
async function submit(page,form,url) {
  const [r]=await Promise.all([page.waitForResponse(r=>r.url()===url&&r.request().method()==='POST'),
    page.click(form+(form==='#save'?' button':' button[type=submit]'))])
  assert(r.ok(),form+' HTTP '+r.status())
  return r.json()
}
export async function preview(page,origin,api){
  const form=en?'#request':'#brief-form'
  if(audience){
    await page.goto(origin+'/#home')
    await page.fill('#idea',question)
    await page.click('#ask .primary')
    await page.waitForSelector('[data-brief-advisor]')
    assert.match(await page.innerText('.fr-lead'),/访谈/)
    await page.locator('.fr-offer-next').screenshot({path:'.local/first/offer.png'})
    await page.click('[data-brief-advisor]')
    assert.equal(await page.inputValue('#brief-question'),question)
    assert.equal(await page.inputValue(form+' select[name=buyer]'),'exploring')
    assert.equal(await page.inputValue(form+' select[name=role]'),'founder')
    assert(!page.url().includes(encodeURIComponent(question)))
    evidence.entry='#home -> #report -> #briefs'
  }else if(selected){
    Object.assign(evidence,await pickCompanies(page,origin,api,locale),{language:locale})
    assert.equal(await page.inputValue(form+' textarea'),question)
    const meta=read("SELECT version,json_extract(stats,'$.total') AS total FROM directory_meta WHERE id=1")
    assert.equal(evidence.selection.revision,meta.version)
    evidence.directoryProfiles=meta.total
  }else if(!en&&process.env.M3_MAIL==='yes'){
    const {quoteFor}=await import('../mail/consultation.ts')
    const offer=quoteFor('每天 5 次深度分析','refunds')
    assert.equal(offer.link,'https://global-startup.org/#briefs/refunds/v5')
    evidence.entry=new URL(offer.link).hash
    await page.goto(origin+'/'+evidence.entry)
    await page.waitForSelector('#brief-question')
    assert.match(await page.inputValue('#brief-question'),/Shopify/)
    assert.equal(await page.inputValue(form+' input[name=volume]'),'5')
    assert.equal(await page.inputValue(form+' select[name=buyer]'),'exploring')
    assert.equal(await page.locator('a[href="mailto:hello@global-startup.org"]').count(),1)
    assert.equal(await page.locator('a[href="mailto:support@global-startup.org"]').count(),1)
    await page.fill('#brief-question',question)
  }else if(!en&&process.env.M3_LAUNCH==='yes'){
    const article=await page.goto(origin+'/venturescope/research/launch/')
    assert.equal(article.status(),200)
    await page.click('a[href="/#briefs/launch-refunds"]')
    await page.waitForSelector('#brief-question')
    evidence.entry='/venturescope/research/launch/'
    await page.fill('#brief-question',question)
  }else{
    const article=await page.goto(origin+'/venturescope/research/refunds')
    assert.equal(article.status(),200)
    const cta=new URL(await page.locator('a.cta').first().getAttribute('href'))
    assert.equal(cta.href,'https://global-startup.org/#briefs/refunds')
    // Validate the public link, then keep all navigation inside the isolated Worker.
    await page.goto(origin+cta.pathname+cta.hash)
    evidence.entry=article.url().slice(origin.length)
    await page.fill('#brief-question',question)
  }
  for(const [name,value] of Object.entries({role:audience?'founder':'product',buyer:'owner',days:'30'}))
    await page.selectOption(form+' select[name='+name+']',value)
  await page.fill(form+' input[name=volume]','5')
  const quote=await submit(page,form,api+'briefs/preview')
  const {plan,usd,quota,qualified}=quote
  examples=quote.examples
  if(selected)assert.deepEqual(quote.selection,evidence.selection)
  assert.deepEqual({plan,usd,quota,qualified},{plan:'team',usd:199,quota:24,qualified:true})
  checkSources(examples)
  if(audience){
    assert.equal(quote.discovery,true)
    assert.match(await page.innerText('#brief-quote'),/退款问题/)
    await page.locator('#brief-quote').screenshot({path:'.local/first/quote.png'})
  }
  const sign=en?'[data-act=sign]':'#brief-quote a[href="#plans/briefs"]'
  await page.waitForSelector(sign)
  if(!audience&&!selected&&process.env.M3_MAIL==='yes'){
    const sample=page.locator('#brief-quote [data-case="refunds"]')
    await sample.locator('summary').click()
    assert(await sample.locator('table').isVisible())
    assert.match(await page.innerText('#brief-quote'),/一个账户.*24 次深度分析尝试.*重试.*UTC 00:00/)
    assert(!decodeURIComponent(page.url()).includes(question))
    evidence.sampleOpened=true
  }
  assert.match(await page.innerText(en?'#preview':'#brief-quote'),en?/\$199/:/US\$199/)
  assert.equal(read('SELECT COUNT(*) AS n FROM agent_briefs').n,0)
  assert.equal(calls(),0)
  evidence.quote={plan,usd,quota,qualified,examples:examples.length}
  await page.click(sign)
}
export async function save(page,api){
  await page.check(en?'#save input':'#brief-order input[name=consent]')
  const saved=await submit(page,en?'#save':'#brief-order',api+'briefs')
  assert.equal(saved.status,'waiting')
  id=saved.id
  assert.equal(row().question,question)
  assert.equal(row().qualified,1)
  if(selected){
    assert.equal(row().locale,locale)
    checkSnapshot(row(),evidence.selection,examples)
    evidence.snapshotVerified=true
  }else if(audience){
    assert.equal(row().source,'direct')
    assert.equal(row().role,'founder')
  }else if(!en&&process.env.M3_MAIL==='yes'){
    assert.equal(row().source,'refunds')
    assert(read("SELECT previews n FROM acquisition_daily WHERE source='refunds'").n>0)
  }else if(!en&&process.env.M3_LAUNCH==='yes'){
    assert.equal(row().source,'launch-refunds')
    assert(read("SELECT visits n FROM acquisition_daily WHERE source='launch'").n>0)
    assert(read("SELECT previews n FROM acquisition_daily WHERE source='launch-refunds'").n>0)
  }else{
    assert.equal(row().source,'refunds')
    const funnel=read("SELECT visits,previews FROM acquisition_daily WHERE source='refunds'")
    assert(funnel.visits>0&&funnel.previews>0)
  }
  assert.equal(row().report,null)
  await page.waitForSelector(en?'#checkout':'[data-brief-status=waiting]')
  if(!audience&&!selected&&process.env.M3_MAIL==='yes'){
    const waiting=page.locator('[data-brief-status=waiting]')
    assert.equal(await waiting.getAttribute('data-brief-id'),id)
    assert.equal(await waiting.locator('h3').innerText(),question)
    assert.match(await waiting.locator('[data-brief-receipt]').innerText(),/Team.*199.*一个账户.*24 次深度分析尝试.*UTC 00:00.*自动续费/)
    assert(!decodeURIComponent(page.url()).includes(question))
    assert(!(await page.locator('#brief-fetch-error').innerText()).trim())
    evidence.ownerReadbackBeforePayment=true
  }
  if(selected)assert.equal(await page.locator('[data-trial],[data-brief-trial]').count(),0)
  if(en)assert(!await page.isChecked('#checkout input'))
  else{
    await page.click('[data-brief-status=waiting] [data-brief-pay]')
    await page.waitForSelector('[data-member=logout]')
  }
  console.log('Passed guest quote, passkey registration and consent. Waiting for simulated payment.')
}
export function returned(checkout){
  assert.equal(row().status,'waiting')
  assert.equal(row().report,null)
  assert.equal(calls(),0)
  evidence.checkout=checkout
}
export function signedOut(){
  if(process.env.M3_RECEIPTS)assert.equal(read('SELECT count(*) AS n FROM receipt_outbox').n,0)
  assert.equal(row().status,'waiting')
  assert.equal(calls(),0)
  evidence.browserClosed=new Date().toISOString()
}
export async function background(origin){
  const deadline=now()+180
  let retry=0
  while(now()<deadline){
    const {status,attempts,next_attempt,error,opened}=row()
    assert.equal(opened,null)
    if(status==='delivered')break
    assert(['waiting','queued','running'].includes(status),'Delivery stopped: '+status+' / '+error)
    if(status==='queued'&&attempts&&attempts>retry){
      assert.equal(attempts,1,'Repeated model error: '+error)
      const delay=next_attempt-now()
      assert(delay>0&&delay<=61,'Retry backoff not applied')
      console.log('First model call failed ('+mode+'). Waiting '+delay+'s for retry.')
      await sleep((delay+1)*1000)
      const result=await fetch(origin+'/__scheduled?cron=m3-offline',{redirect:'error',signal:AbortSignal.timeout(60000)})
      assert.equal(result.status,200,'Scheduled retry failed')
      retry=attempts
    }
    await sleep(350)
  }
  assert.equal(row().status,'delivered','Report was not delivered with browser closed')
  if(process.env.M3_RECEIPTS){
    for(let i=0;i<90;i++){
      const states=db.prepare('SELECT kind,state,attempts FROM receipt_outbox ORDER BY kind').all()
      if(states.length===2&&states.every(s=>s.state!=='pending'&&s.state!=='sending'))break
      await sleep(350)
    }
    const notices=db.prepare('SELECT kind,state,attempts FROM receipt_outbox ORDER BY kind').all()
    console.log('Isolated receipt states',JSON.stringify(notices))
    assert.deepEqual(notices.map(r=>[r.kind,r.state,r.attempts]),[['payment','accepted',1],['report','accepted',1]])
    evidence.notices={destination:'owned sink only',mode:process.env.M3_RECEIPTS,notices}
  }
  assert.equal(row().opened,null)
  if(mode==='offline')assert.equal(retry,1)
  assert.equal(calls(),1+retry)
  const last=read('SELECT * FROM m3_calls ORDER BY id DESC LIMIT 1')
  assert.equal(last.mode,mode)
  assert(last.finished&&last.result)
  evidence.background={delivered:new Date().toISOString(),browserOpen:false,attempts:calls(),scheduledRetries:retry,
    provider:mode==='offline'?'test fixture':'Cloudflare Workers AI (remote binding)',model:mode==='offline'?null:last.model}
  console.log('Delivered before browser restart. Checking report on a fresh login.')
}
export async function retrieve(page,origin,api){
  const r=await page.request.get(api+'briefs',{maxRedirects:0})
  assert.equal(r.status(),200)
  assert.match(r.headers()['cache-control']||'',/no-store/)
  const {items}=await r.json()
  assert.equal(items.length,1)
  assert.equal(items[0].id,id)
  assert.equal(items[0].status,'delivered')
  const {strategy,matches,engine,guide}=items[0].report
  assert(engine&&engine!=='rules')
  const result=JSON.parse(read('SELECT result FROM m3_calls ORDER BY id DESC LIMIT 1').result)
  const plan=typeof result==='string'?JSON.parse(result):result
  const fields=['position','workflow','experiment','pivot']
  assert(fields.every(k=>strategy[k]?.length>7))
  const used=fields.filter(k=>strategy[k]===plan[k]?.trim().replace(/^[:：,，。、\s]+/u,''))
  assert(used.length,'No model text used')
  if(audience)assert.equal(used.length,4)
  checkSources(matches)
  if(selected){
    assert.equal(items[0].report.revision,evidence.selection.revision)
    assert.deepEqual(matches,examples)
    assert.equal(used.length,fields.length)
    assert.equal(items[0].selection_snapshot,undefined)
  }
  if(!en){
    assert.equal(guide.key,audience?'audience':selected?'coding':'refunds')
    assert.equal(guide.ask.length,3)
    assert.equal(guide.steps.length,3)
    assert.match(guide.pass,audience?/真实付费试点/:selected?/目录.*误报/:/30.*55/)
  }
  const acceptance=en?[]:[guide.decision,...guide.ask,...guide.steps,guide.pass]
  if(process.env.M3_RECEIPTS){
    await page.waitForURL(origin+'/#briefs')
    await page.goto(origin+'/#plans/briefs')
    await page.waitForURL(origin+'/#briefs')
    evidence.reportLink={entry:'#plans/briefs',guest:401,signedIn:'#briefs',alreadySignedIn:'#briefs'}
  }else await page.goto(origin+(en?'/venturescope/buyer':'/#briefs'))
  if(en)await page.waitForSelector('#list [data-download]')
  else await page.click('[data-brief-status=delivered] [data-brief-report] summary')
  const panel=en?'#list':'[data-brief-report]'
  const body=await page.innerText(panel)
  if(!en){
    assert.equal(await page.locator('[data-launch-plan]').count(),1)
    assert(body.includes('30 天竞品决策书'))
    for(const day of [1,7,14,30])assert(body.includes('第 '+day+' 天'))
  }
  if(selected)assert(body.includes(evidence.selection.revision))
  for(const field of fields)assert(body.includes(strategy[field]))
  assert(acceptance.every(q=>q.length>5&&body.includes(q)))
  const urls=await page.locator(panel+' a').evaluateAll(nodes=>nodes.map(n=>n.href))
  evidence.citations=matches.map(({name,source})=>{
    const url=new URL(source)
    assert(['http:','https:'].includes(url.protocol))
    assert(urls.includes(url.href)&&body.includes(name))
    return {name,source}
  })
  evidence.modelFieldsUsed=used
  if(!en)evidence.launchPlan=[1,7,14,30]
  const [download]=await Promise.all([page.waitForEvent('download'),page.click(en?'[data-download]':'[data-brief-download]')])
  const text=readFileSync(await download.path(),'utf8')
  if(!en){
    assert(text.includes('30 天竞品决策书'))
    for(const day of [1,7,14,30])assert(text.includes('第 '+day+' 天'))
  }
  assert(text.includes(question)&&matches.every(m=>text.includes(m.source))&&fields.every(k=>text.includes(strategy[k])))
  assert(acceptance.every(q=>text.includes(q)))
  if(!en)evidence.acceptance={scenario:guide.key,vendorQuestions:guide.ask.length,steps:guide.steps.length,pass:guide.pass}
  if(selected)evidence.worksheet=await checkWorksheet(page,locale,items[0])
  evidence.downloadVerified=true
  await page.goto(origin+'/#plans')
  if(selected)await page.waitForSelector('[data-member=agent]')
}
export function finish(){
  assert.equal(calls(),evidence.background.attempts,'Replay triggered duplicate inference')
  assert.equal(row().status,'delivered')
  db.close()
  const file='.local/m3-'+(audience?'audience-':selected?'selection-'+locale+'-':'')+mode+'.json'
  writeFileSync(file,JSON.stringify({...evidence,finished:new Date().toISOString(),passed:true,
    checks:[...(selected?['three directory picks','one-time handoff','snapshot and order retained','delivered-only CSV']:[]),
      'guest quote','signup','consented order','return URL cannot grant','invoice required','signed payment',
      'checkout form consent and click','intercepted Stripe navigation','pending return without repeat payment',
      'browser closed during delivery','fresh passkey login','model text and citations','signed renewal',
      'duplicate invoice','portal link','cancellation','late invoice denied','paid agent denied']},null,2)+'\n')
  console.log('M3 '+mode+' passed. '+evidence.citations.length+' D1 companies and editorial citations verified. '+file)
}
