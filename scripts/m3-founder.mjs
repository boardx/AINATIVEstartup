// Browser checks for the disposable, offline founder journey only.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { founderExample } from './m3-input.mjs'

assert(process.env.M3_FOUNDER==='yes'&&process.env.M3_MODE==='offline'&&process.env.M3_TEST_DB)
const db=new DatabaseSync(process.env.M3_TEST_DB,{readOnly:true})
const {question,response}=founderExample
const started=new Date().toISOString(), modes=[]
const resume='[data-founder-resume]'
function usage(n){
  // Check browser submissions, authoritative account attempts and actual model calls separately.
  assert.deepEqual(modes,n?[true,false]:[true])
  const totals=db.prepare(`SELECT
    (SELECT COUNT(*) FROM m3_calls) calls,
    (SELECT total(attempts) FROM agent_usage) used,
    (SELECT total(attempts) FROM daily) attempts,
    (SELECT total(generated) FROM daily) generated,
    (SELECT COUNT(*) FROM agent_briefs) briefs`).get()
  assert.deepEqual({...totals},{calls:n,used:n,attempts:n,generated:n,briefs:0})
}
async function submit(page,api,basic){
  assert.equal(await page.inputValue('#idea'),question)
  assert.equal(await page.inputValue('#mode'),basic?'basic':'deep')
  assert.match(await page.innerText('#ask .primary'),basic?/免费报告/:/深度报告/)
  const [result]=await Promise.all([
    page.waitForResponse(r=>r.url()===api+'analyze'&&r.request().method()==='POST'),
    page.click('#ask .primary')
  ])
  assert.equal(result.status(),200)
  assert.deepEqual(result.request().postDataJSON(),{query:question,localOnly:basic})
  const report=await result.json()
  assert.equal(report.founder.context.ready,true)
  assert.equal(await page.innerText('.fr-query'),question)
  return report
}
export async function draft(page,url){
  assert.equal(page.url(),url)
  assert.equal(page.context().pages().length,1)
  assert.match(await page.innerText(resume),/返回免费编辑/)
  assert.match(await page.innerText('.fu-notice'),/付款不会自动提交/)
  usage(0)
}
export async function preview(page,origin,api){
  page.on('request',r=>{
    if(r.url()===api+'analyze'&&r.method()==='POST')modes.push(r.postDataJSON().localOnly)
  })
  await page.goto(origin+'/#home')
  await page.selectOption('#mode','basic')
  await page.fill('#idea',question)
  const report=await submit(page,api,true)
  assert.equal(report.engine,'rules')
  assert.equal(report.fallback,'local')
  assert.equal(await page.locator('.fr-model').count(),0)
  usage(0)
  await page.click('[data-founder-upgrade]')
  await page.waitForSelector('#register')
  await draft(page,origin+'/#plans/founder')
}
async function balance(page,a,used){
  assert.equal(a.active,true)
  assert.equal(a.plan,'team')
  assert.equal(a.quota,24)
  assert.equal(a.used,used)
  assert.equal(await page.getAttribute('.mb-usage progress','value'),String(24-used))
  assert.equal(await page.getAttribute('.mb-usage progress','max'),'24')
  usage(used)
}
export async function plans(page,origin,active){
  assert.equal(page.url(),origin+'/#plans')
  await balance(page,active,1)
  assert.equal(await page.locator(resume).count(),0,'The draft should be consumed once')
}
export async function deep(page,origin,api,account){
  assert.equal(page.url(),origin+'/#plans/success')
  await balance(page,await account(),0)
  assert.match(await page.innerText(resume),/继续深度分析/)
  await page.click(resume)
  await page.waitForSelector('#idea')
  assert.equal(page.url(),origin+'/#home')
  assert.equal(page.context().pages().length,1)
  assert.match(await page.innerText('.fu-quota'),/剩余 24 次.*按模型尝试计次/)
  usage(0)
  const report=await submit(page,api,false)
  usage(1)
  const call=db.prepare("SELECT model,result FROM m3_calls WHERE finished IS NOT NULL AND mode='offline'").get()
  assert.equal(report.engine,call.model)
  assert.deepEqual(JSON.parse(call.result),response)
  assert.equal(report.founder.aiUsed,true)
  assert.equal(report.founder.paths.length,3)
  assert.equal(await page.locator('.fr-model').count(),3)
  for(const id of ['service','partner','product']){
    assert.equal(report.founder.paths.find(p=>p.id===id)?.aiNote,response[id])
    await page.click('[data-founder-path="'+id+'"]')
    const note=page.locator('[data-founder-roadmap="'+id+'"] .fr-model p')
    await note.waitFor({state:'visible'})
    assert.equal(await note.innerText(),response[id])
  }
  assert.equal((await account()).used,1)
  await page.reload()
  await page.click('[data-report="0"]')
  await page.waitForSelector('.fr-model p')
  assert.equal(await page.innerText('.fr-query'),question)
  await page.click('#bar a[href="#plans"]')
  await page.waitForSelector('[data-member=logout]')
  await plans(page,origin,await account())
}
export async function canceled(page,account){
  assert.equal(account.quota,0)
  await page.click('#bar a[href="#plans"]')
  assert.equal(await page.innerText('.mb-state'),'订阅已结束')
  assert.equal(await page.locator('.mb-usage,[data-member=agent],[data-founder-resume]').count(),0)
}
export function finish(posts,visits){
  assert.equal(posts,1)
  assert.equal(visits,1)
  usage(1)
  for(const source of ['founder-direct','founder-deep'])
    assert.equal(db.prepare('SELECT total(previews) AS n FROM acquisition_daily WHERE source=?').get(source).n,1)
  db.close()
  const file='.local/m3-founder-offline.json'
  writeFileSync(file,JSON.stringify({started,finished:new Date().toISOString(),passed:true,
    mode:'offline',database:'isolated local D1',stripe:'signed simulated test events',customer:'synthetic',
    revenueUsd:0,provider:'test fixture',freeReports:1,modelCalls:1,quotaUsed:1,visiblePathNotes:3,
    checks:['same-tab guest draft','virtual passkey signup','Team consent','pending return','invoice required',
      'explicit resume and submit','reload and reopen','login balance','cancellation and late invoice denied']
  },null,2)+'\n')
  console.log('M3 offline founder passed. One explicit model attempt and three visible path notes. '+file)
}
