import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { enQuestion } from './m3-input.mjs'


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

const referral='abcdef1234567890abcdef12'
export async function preview(page,origin,api){
  await page.goto(origin+'/venturescope/buyer#research/'+referral)
  await page.waitForSelector('#register')
  for(const key of ['coding','refunds','contracts','market','research']){
    await page.setViewportSize({width:key==='market'?385:1260,height:900})
    await page.click('[data-topic="'+key+'"]')
    await page.fill('[name=volume]',key==='market'?'25':'4')
    const [r]=await Promise.all([page.waitForResponse(x=>x.url()===api+'briefs/preview'),page.click('#request button.primary')])
    assert.equal(r.status(),200,key)
    const quote=await r.json()
    assert.equal(quote.examples.length,3)
    assert.equal(quote.usd,key==='market'?1490:199)
    await page.waitForSelector('[data-act=sign]')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.equal(await page.locator('#preview article').count(),3)
  }
  assert.equal(await page.inputValue('#question'),enQuestion)
  assert.equal(calls(),0)
  evidence.entry='/venturescope/buyer'
}
export async function save(page,api){
  await page.check('#save input')
  await page.click('#save button')
  await page.waitForSelector('#checkout')
  id=read('SELECT id FROM agent_briefs').id
  assert.equal(row().referral,referral)
  assert.equal(row().campaign,'invited')
  assert.equal(row().status,'waiting')
  assert.equal(row().qualified,0)
  assert.equal(row().locale,'en')
  assert.equal(row().usd,199)
  assert(!await page.isChecked('#checkout input'))
}
export function returned(checkout){
  assert.equal(row().status,'waiting')
  assert.equal(row().report,null)
  assert.equal(calls(),0)
  evidence.checkout=checkout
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
  // Five previews, a save, a denial and checkout consume all eight writes.
  // Respect the actual production rate window before testing anonymous access.
  await sleep(Math.max(0,Date.parse(evidence.browserClosed)+61500-Date.now()))
  console.log('Delivered before browser restart. Checking report on a fresh login.')
}

export async function retrieve(page,origin,api){
  await page.goto(origin+'/venturescope/buyer')
  await page.waitForSelector('[data-download]')
  const content=await page.innerText('#list')
  const report=JSON.parse(row().report)
  const raw=JSON.parse(read('SELECT result FROM m3_calls ORDER BY id DESC LIMIT 1').result)
  const model=typeof raw==='string'?JSON.parse(raw):raw
  for(const [field,advice] of Object.entries(report.strategy)){
    assert.equal(model[field].trim(),advice)
    assert(content.includes(advice))
  }
  assert.equal(report.matches.length,3)
  const links=await page.locator('#list a').evaluateAll(nodes=>nodes.map(n=>n.href))
  for(const m of report.matches){
    assert(links.includes(m.source))
    assert(read('SELECT 1 FROM companies WHERE name=? AND source=? AND origin=?',m.name,m.source,'curated'))
  }
  evidence.citations=report.matches.map(({name,source})=>({name,source}))
  evidence.language='English'
  evidence.previewChecks=5
  await page.goto(origin+'/#plans')
  await page.waitForSelector('[data-member=agent]')
}
export function finish(){
  assert.equal(calls(),evidence.background.attempts,'Replay triggered duplicate inference')
  assert.equal(row().status,'delivered')
  db.close()
  const file='.local/m3-en-'+mode+'.json'
  writeFileSync(file,JSON.stringify({...evidence,finished:new Date().toISOString(),passed:true,
    checks:['guest quote','signup','consented order','return URL cannot grant','invoice required','signed payment',
      'checkout form consent and click','intercepted Stripe navigation','pending return without repeat payment',
      'browser closed during delivery','fresh passkey login','model text and citations','signed renewal',
      'duplicate invoice','portal link','cancellation','late invoice denied','paid agent denied']},null,2)+'\n')
  console.log('M3 '+mode+' passed. '+evidence.citations.length+' D1 companies and editorial citations verified. '+file)
}
