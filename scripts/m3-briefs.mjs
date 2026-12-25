import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { question } from './m3-input.mjs'
import { caseEvidence } from '../src/acquisition.ts'

const mode=process.env.M3_MODE
assert(['offline','real-ai'].includes(mode))
const db=new DatabaseSync(process.env.M3_TEST_DB,{readOnly:true})
const read=(sql,...args)=>db.prepare(sql).get(...args)
const calls=()=>read('SELECT COUNT(*) AS n FROM m3_calls').n
const now=()=>Math.floor(Date.now()/1000)
let id
const row=()=>read('SELECT * FROM agent_briefs WHERE id=?',id)
const evidence={started:new Date().toISOString(),mode,database:'isolated local D1',
  companies:read('SELECT COUNT(*) AS n FROM companies').n,
  stripe:'signed simulated test events',revenueUsd:0,customer:'synthetic',browser:'Chrome virtual WebAuthn authenticator'}
assert(evidence.companies>0)
function checkSources(matches){
  const expected=caseEvidence.refunds
  assert.deepEqual(matches.map(x=>x.name).sort(),expected.map(x=>x.name).sort())
  for(const {name,summary,source} of expected){
    assert(read('SELECT 1 FROM companies WHERE name=? AND origin=?',name,'curated'),'Company missing from local D1')
    assert(matches.some(m=>m.name===name&&m.summary===summary&&m.source===source),'Unverified editorial citation for '+name)
  }
}
async function submit(page,form,url) {
  const [r]=await Promise.all([page.waitForResponse(r=>r.url()===url&&r.request().method()==='POST'),
    page.click(form+' button[type=submit]')])
  assert(r.ok(),form+' HTTP '+r.status())
  return r.json()
}
export async function preview(page,origin,api){
  const article=await page.goto(origin+'/venturescope/research/refunds')
  assert.equal(article.status(),200)
  const cta=new URL(await page.locator('a.cta').first().getAttribute('href'))
  assert.equal(cta.href,'https://global-startup.org/#briefs/refunds')
  // Validate the public link, then keep all navigation inside the isolated Worker.
  await page.goto(origin+cta.pathname+cta.hash)
  evidence.entry=article.url().slice(origin.length)
  await page.fill('#brief-question',question)
  for(const [name,value] of Object.entries({role:'product',buyer:'owner',days:'30'}))
    await page.selectOption('#brief-form select[name='+name+']',value)
  await page.fill('#brief-form input[name=volume]','5')
  const {plan,usd,quota,qualified,examples}=await submit(page,'#brief-form',api+'briefs/preview')
  assert.deepEqual({plan,usd,quota,qualified},{plan:'team',usd:199,quota:24,qualified:true})
  checkSources(examples)
  assert.match(await page.innerText('#brief-quote'),/US\$199/)
  assert.equal(read('SELECT COUNT(*) AS n FROM agent_briefs').n,0)
  assert.equal(calls(),0)
  evidence.quote={plan,usd,quota,qualified,examples:examples.length}
  await page.click('#brief-quote a[href="#plans/briefs"]')
}
export async function save(page,api){
  await page.check('#brief-order input[name=consent]')
  const saved=await submit(page,'#brief-order',api+'briefs')
  assert.equal(saved.status,'waiting')
  id=saved.id
  assert.equal(row().question,question)
  assert.equal(row().source,'refunds')
  assert.equal(row().qualified,1)
  const funnel=read("SELECT visits,previews FROM acquisition_daily WHERE source='refunds'")
  assert(funnel.visits>0&&funnel.previews>0)
  assert.equal(row().report,null)
  await page.click('[data-brief-status=waiting] [data-brief-pay]')
  await page.waitForSelector('[data-member=logout]')
  console.log('Passed guest quote, passkey registration and consent. Waiting for simulated payment.')
}
export function signedOut(){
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
  checkSources(matches)
  assert.equal(guide.key,'refunds')
  assert.equal(guide.ask.length,3)
  assert.equal(guide.steps.length,3)
  assert.match(guide.pass,/30.*55/)
  const acceptance=[guide.decision,...guide.ask,...guide.steps,guide.pass]
  await page.goto(origin+'/#briefs')
  await page.click('[data-brief-status=delivered] [data-brief-report] summary')
  const body=await page.innerText('[data-brief-report]')
  for(const field of fields)assert(body.includes(strategy[field]))
  assert(acceptance.every(q=>q.length>5&&body.includes(q)))
  const urls=await page.locator('[data-brief-report] a').evaluateAll(nodes=>nodes.map(n=>n.href))
  evidence.citations=matches.map(({name,source})=>{
    const url=new URL(source)
    assert(['http:','https:'].includes(url.protocol))
    assert(urls.includes(url.href)&&body.includes(name))
    return {name,source}
  })
  evidence.modelFieldsUsed=used
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('[data-brief-download]')])
  const text=readFileSync(await download.path(),'utf8')
  assert(text.includes(question)&&matches.every(m=>text.includes(m.source))&&fields.every(k=>text.includes(strategy[k])))
  assert(acceptance.every(q=>text.includes(q)))
  evidence.acceptance={scenario:guide.key,vendorQuestions:guide.ask.length,steps:guide.steps.length,pass:guide.pass}
  evidence.downloadVerified=true
  await page.goto(origin+'/#plans')
}
export function finish(){
  assert.equal(calls(),evidence.background.attempts,'Replay triggered duplicate inference')
  assert.equal(row().status,'delivered')
  db.close()
  const file='.local/m3-'+mode+'.json'
  writeFileSync(file,JSON.stringify({...evidence,finished:new Date().toISOString(),passed:true,
    checks:['guest quote','signup','consented order','return URL cannot grant','invoice required','signed payment',
      'browser closed during delivery','fresh passkey login','model text and citations','signed renewal',
      'duplicate invoice','portal link','cancellation','late invoice denied','paid agent denied']},null,2)+'\n')
  console.log('M3 '+mode+' passed. '+evidence.citations.length+' D1 companies and editorial citations verified. '+file)
}
