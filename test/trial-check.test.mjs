import {diagnose} from '../public/trial-check.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('the first missing step is a hypothesis, with separate equal-loss and perfect cases',()=>{
 for(const [a,b,c,key] of [[100,70,7,'value'],[100,30,7,'setup'],[100,50,0,'tie'],[3,3,3,'full'],[5,0,0,'setup'],[4,4,0,'value'],[99999999,99999998,1,'value']]){
  const r=diagnose([a,b,c].map(String))
  assert.equal(r.stage,key)
  assert.equal(r.lost[0]+r.lost[1]+r.paid,a)
  assert.equal(r.rate,100*c/a)
 }
})
test('reject invalid cohorts, partial input, fractions and unbounded precision',()=>{
 for(const input of ['0 0 0','1 2 1','3 1 2','1 -1 0','4 1.5 0',' 2 1','100000000 2 1','5 4','1e9 0 0'])assert.equal(diagnose(input.split(' ')),null)
})
test('aggregate counts are only used inside the visitor tab',()=>{
 assert.doesNotMatch(readFileSync('public/trial-check.js','utf8'),/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|\.cookie|[?]starts=/)
 assert.doesNotMatch(readFileSync('public/trial-check.html','utf8'),/<form|<iframe|<script[^>]*https:/i)
})

import {trialPrompt} from '../public/trial-prompts.js'
import {trialDecision} from '../src/trial-decision.ts'
import {trialCSV} from '../public/trial.js'
test('stage presets are allowlisted, never taken from a customer URL or numeric field',()=>{
 for(const stage of ['constructor','toString','__proto__','setup?counts=1234','<svg/>','full/other',undefined])assert.equal(trialPrompt(stage,false),'')
 for(const zh of [true,false]){
  assert.equal(trialDecision('A different product decision',!zh),undefined)
  for(const stage of ['setup','value','tie','full','teamwork']){
   const q=trialPrompt(stage,zh)
   assert.doesNotMatch(q,/\d/)
   const trial=trialDecision(q,!zh)
   assert.equal(trial.stage,stage)
   const csv=trialCSV({status:'delivered',question:q,report:{trial,matches:[{name:'fixture',source:'https://example.org'}],
    strategy:{position:'A',workflow:'B',experiment:'C',pivot:'D'}}},!zh)
   for(const key of ['metric','decision','experiment'])assert(csv.includes(trial[key]))
   assert(!csv.includes(q))
   if(stage==='full')assert.match(trial.metric,zh?/无人到期时结果待核/:/unknown until/)
  }
 }
})
