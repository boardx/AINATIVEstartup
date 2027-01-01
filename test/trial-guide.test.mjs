import assert from 'node:assert/strict'
import test from 'node:test'
import worker from '../src/index.ts'
import {prices,allowances} from '../src/plans.ts'
import {trialDecision} from '../src/trial-decision.ts'
import {trialDraft} from '../public/trial-prompts.js'
import {cohortCSV} from '../public/trial.js'

const site='https://global-startup.org',base='/venturescope/research/no-card-trial/'
const read=(path,method='GET')=>worker.fetch(new Request(site+path,{method}),{},{
  waitUntil(){throw Error('The guide must not track views or start jobs')}
})
for(const zh of [true,false]){
 const path=base+(zh?'zh/':'')
 test('search guide static metadata, scope and calculation '+(zh?'zh':'en'),async()=>{
  const reply=await read(path+'?question=PRIVATE_FIXTURE')
  assert.equal(reply.status,200)
  assert.equal(reply.headers.get('set-cookie'),null)
  assert.match(reply.headers.get('content-security-policy'),/script-src 'none'/)
  const html=await reply.text()
  assert.doesNotMatch(html,/PRIVATE_FIXTURE|<script|<form|<iframe|<input|<img[^>]+src="https:|stripe\.com/)
  assert(html.includes('rel="canonical" href="'+site+path+'"'))
  for(const [code,suffix] of [['en',''],['zh-Hans','zh/'],['x-default','']]){
    assert(html.includes('hreflang="'+code+'" href="'+site+base+suffix+'"'))
  }
  const rows=[...html.matchAll(/<td>([^<]+)<\/td><td>([^<]+)<\/td>/g)].map(m=>m.slice(1))
  assert.equal(rows.length,5)
  for(let col=0;col<2;col++){
    const [offered,trials,paid,perTrial,perVisitor]=rows.map(r=>Number(r[col].replace(/[,%]/g,'')))
    assert.equal(paid*100/trials,perTrial)
    assert.equal(paid*100/offered,perVisitor)
  }
  assert.match(html,/22\.5%/)
  assert(html.includes(String(prices.team/100))&&html.includes(String(allowances.team)))
  assert.equal((await read(path,'HEAD')).status,200)
  assert.equal((await read(path.slice(0,-1))).headers.get('location'),site+path)
  assert.equal((await read(path+'private')).status,404)
 })
 test('search guide assignment unit survives preview to worksheet '+(zh?'zh':'en'),async()=>{
  const raw=(await (await read(path)).text()).match(/data-trial-start href="([^"]+)"/)[1]
  const preset=trialDraft(new URL(raw,site).hash,zh)
  assert.equal(preset.volume,1)
  const trial=trialDecision(preset.question,!zh)
  assert.equal(trial.stage,'card')
  assert.equal(trialDecision(preset.question.normalize('NFKC'),!zh).stage,'card')
  assert.equal(trialDecision('Unrelated task '+preset.question,!zh),undefined)
  const csv=cohortCSV({status:'delivered',question:'PRIVATE_FIXTURE',report:{trial}},!zh)
  assert.match(csv,zh?/合格访客.*未注册.*访客实付率.*分组总数.*退款人数/s:/eligible visitors.*non-signups.*Visitor-to-paid.*assigned total.*Visitors refunded/s)
  assert(!csv.includes('PRIVATE_FIXTURE'))
  assert(csv.trim().split('\r\n').slice(1).every(r=>r.endsWith(',"",""')))
 })
}
