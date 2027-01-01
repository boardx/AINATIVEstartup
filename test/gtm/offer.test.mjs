import test from 'node:test'
import assert from 'node:assert/strict'
import {prices,allowances} from '../../src/plans.ts'
import {audienceQuoteAllowed} from '../../src/briefs.ts'
import {offer,handoffValid} from '../../public/gtm/offer.js'

const example=Object.freeze({
  product:'蓝帆助手',audience:'独立工作室',pain:'新客户不知道从哪里开始',goal:'sell',
  trials:119,activated:76,paid:25,hours:16,hourlyRate:50,alternative:'人工查找',proof:'计时对照'
})
test('daily volume maps to the same single-account subscription and limits as the server',()=>{
  for(const n of [1,24,25,240]){
    const {plan,monthly,eligible,summary,breakEven}=offer(example,n)
    assert.equal(eligible,true)
    assert.equal(plan,n<=allowances.team?'Team':'Studio')
    assert.equal(monthly,prices[plan.toLowerCase()]/100)
    assert.equal(breakEven,monthly/example.hourlyRate)
    assert.ok(summary.includes('单账户每天最多 '+allowances[plan.toLowerCase()]+' 次'))
    for(const term of ['含重试','UTC','免费预览','3 家','公开来源','证据不足不报价','不扣款','两周实验','30 天','最多占 3 次','自动续费','可取消']) assert.ok(summary.includes(term),term)
  }
  assert.deepEqual(offer(example),offer(example,1))
})
test('invalid usage cannot be handed off or justify purchase',()=>{
  for(const volume of [null,0,-1,1.1,'24',241,NaN,Infinity,true,{},[1]]){
    const x=offer(example,volume)
    assert.equal(x.eligible,false)
    assert.equal(x.breakEven,null)
    assert.match(x.advice,/暂不购买/)
    assert.equal(handoffValid(x.question,volume),false)
  }
})
test('only public product, segment, task and selected goal enter the editable draft',()=>{
  const {product,audience,pain,goal}=example
  const expected=offer({product,audience,pain,goal}).question
  const {question}=offer({...example,price:572,variableCost:408,buyer:'内部经理',partners:['保密'],target:9},240)
  assert.equal(question,expected)
  for(const term of [product,audience,pain,'实际付款','用户分群','场景']) assert.ok(question.includes(term))
  assert.doesNotMatch(question,/\d|保密|内部经理|人工查找|计时对照/)
  assert.equal(new Set(['sell','activate','reach','retain'].map(goal=>offer({...example,goal}).question)).size,4)
  assert.ok(handoffValid(question,240))
  assert.ok(handoffValid(question+' 请补充反例。',24))
})
test('obvious addresses, links, credentials and private phone fields stay out of handoff',()=>{
  for(const material of ['someone@example.invalid','https://example.invalid/private','密码：sensitive','138 0000 0000']){
    const {question}=offer({audience:material,product:material,pain:material})
    assert.ok(!question.includes(material))
    assert.equal(handoffValid(question+material,1),false)
  }
})
test('the four suggested goals fit audience research while unsupported scope still stops there',()=>{
  for(const goal of ['sell','activate','reach','retain']){
    const {question}=offer({...example,goal})
    assert.equal(audienceQuoteAllowed(question),true)
    const unsupported=question+' 仅限欧洲并列出每家估值。'
    assert.equal(handoffValid(unsupported,1),true)
    assert.equal(audienceQuoteAllowed(unsupported),false)
  }
})
test('volume eligibility stays independent of minimum code points, NUL and UTF-16 upper bound',()=>{
  for(const q of ['','   '+'字'.repeat(9),'🌾'.repeat(9),'🌾'.repeat(301),'字'.repeat(601),'字'.repeat(10)+'\0',null,{}])
    assert.equal(handoffValid(q,1),false)
  for(const q of ['字'.repeat(10),'🌾'.repeat(10),' '+'🌾'.repeat(300)+' '])
    assert.equal(handoffValid(q,1),true)
  const long=offer({...example,pain:'字'.repeat(601)})
  assert.ok(long.eligible)
  assert.equal(handoffValid(long.question,1),false)
})
test('unknown or inconsistent samples and unverified savings do not justify a subscription',()=>{
  for(const hourlyRate of [null,0,-1,'50',Infinity]) assert.equal(offer({...example,hourlyRate}).breakEven,null)
  for(const change of [{hours:null},{hours:0},{trials:null},{trials:0},{activated:120},{paid:77},{paid:null},{proof:''},{alternative:''},{hours:2,hourlyRate:199}])
    assert.match(offer({...example,...change}).advice,/暂不购买/)
  assert.match(offer(example,24).advice,/复核.*质量不降.*切换成本/)
  assert.match(offer(example,25).advice,/暂不购买/)
  assert.equal(offer().eligible,true)
  assert.match(offer().advice,/暂不购买/)
})
