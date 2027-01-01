import test from 'node:test'
import assert from 'node:assert/strict'
import {briefExample,trialValue} from '../public/brief-example.js'
import {cohortCSV} from '../public/trial.js'
import {trialDecision} from '../src/trial-decision.ts'
import {trialPrompt} from '../public/trial-prompts.js'

test('merchant interviews offer the sheet that a delivered report provides',()=>{
 const key='support-interviews',focus='private-test'
 const quote={discovery:true,focus,guideKey:key}
 const offer=trialValue(quote)
 const sample=briefExample(false,[],key)
 assert.match(offer,/两组商户对照表与三家工具复核表/)
 assert.match(sample,/售后主管组.*店主组/s)
 assert.doesNotMatch(sample+offer,/每组选 3 位|随机向一半|private-test/)
 const item={status:'delivered',question:focus,report:{guide:{key,decision:focus}}}
 const sheet=cohortCSV(item)
 assert.match(sheet,/售后主管组.*店主组.*待审批商户数.*已实付商户数.*已退款商户数/s)
 assert.doesNotMatch(sheet,/private-test|改版/)
 assert(sheet.trim().split('\r\n').slice(1).every(line=>line.endsWith(',"",""')))
 for(const status of ['waiting','running','failed','expired'])assert.equal(cohortCSV({...item,status}),'')
 assert.equal(cohortCSV({...item,report:{guide:{key:'audience'}}}),'')
 assert.equal(cohortCSV(item,true),'')
})

test('the offer promises a second sheet only for a supported trial scenario',()=>{
 for(const quote of [null,{}, {discovery:true},{discovery:true,focus:' '},{focus:'Focus'}]){
   assert.equal(trialValue(quote),'')
 }
 for(const en of [false,true]){
   const html=trialValue({discovery:true,focus:'<script>private</script>'},en)
   assert.match(html,en?/Free preview.*subscriber brief.*two-group.*You run/s:/免费预览.*订阅后.*两组对照表.*访谈/s)
   assert.doesNotMatch(html,/private|script|href=|<form|<input/)
 }
})

test('missing, expired, malformed or undelivered jobs expose no worksheet through this function',()=>{
 for(const item of [null,{},...['queued','failed','expired','waiting'].map(status=>({status,report:{trial:{stage:'teamwork'}}})),
  ...['unknown','constructor','__proto__',null].map(stage=>({status:'delivered',report:{trial:{stage}}}))]){
   assert.equal(cohortCSV(item),'')
 }
})
for(const stage of ['setup','tie','value','teamwork','full'])for(const en of [false,true]){
 test('two independent, empty observation columns for '+stage+' '+(en?'en':'zh'),()=>{
  const question=trialPrompt(stage,!en)+' confidential'
  const trial=trialDecision(question,en)
  const sheet=cohortCSV({status:'delivered',question,report:{trial:{...trial,extra:'confidential'},matches:[{name:'confidential'}]}},en)
  const rows=sheet.trim().split('\r\n')
  assert(rows.length>=9)
  assert.match(rows[0],en?/Control.*Variant/:/对照组.*实验组/)
  assert(rows.slice(1).every(r=>r.endsWith(',"",""')&&r.split('","').length===5))
  assert.doesNotMatch(sheet,/confidential|https?:|undefined|NaN|"(?:=|@|\+|-)/)
  if(en)assert.doesNotMatch(sheet,/\p{Script=Han}/u)
  assert.match(sheet,en?/percentage points/:/百分点/)
  if(stage==='teamwork')assert.match(sheet,en?/Teams connected.*Teams deciding/s:/接入的团队数.*用真实结果做出决定/s)
  if(stage==='setup')assert.match(sheet,en?/first real task/:/首次真实任务/)
  if(stage==='full'){
   assert.match(sheet,en?/accounts due.*blank if none are due/is:/已到期账户.*无人到期时留空/s)
   assert.doesNotMatch(sheet,/试用实付率|Trial-to-paid rate/)
  }else assert.match(sheet,en?/Paid count.*assigned total/s:/实付数.*分组总数/s)
 })
}
