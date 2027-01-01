import test from 'node:test'
import assert from 'node:assert/strict'
import {advise} from '../src/advisor.ts'
import {founderContext} from '../src/founder-context.ts'

const input='我们是 Global Startup，给 AI 创业团队的创始人提供 AI 创业公司数据库、竞品监测和投融资情报。用户输入产品、买家和资源，得到有来源的竞品对照、技术趋势和三条商业化路径。产品已上线，有 23309 条公司档案、2149 家精研资料，还没有确认付费客户。单账户订阅每月 199 美元或 1490 美元，暂不投广告。要在 30 天内拿到首单、2027 全年实现 100 万美元收入，应该怎么比较创始人自助订阅、小基金和孵化器研究负责人、从竞品研究试单到持续复查这三条路径？为什么，如何验收和改变方向？'
const context=q=>founderContext(q,advise(q,[]))
const signal=(c,key)=>c.signals.find(s=>s.key===key)?.quote

test('Global Startup names an audience and a launch, but reports no confirmed paying customers',()=>{
  const c=context(input)
  assert.equal(c.ready,true)
  assert.equal(c.buyerKnown,true)
  assert.equal(c.buyer,'AI 创业团队的创始人')
  assert.equal(c.stage,'pilot')
  assert.equal(signal(c,'launched'),'产品已上线')
  assert.equal(signal(c,'no-customers'),'还没有确认付费客户')
  assert.equal(signal(c,'customers'),undefined)
  assert.equal(signal(c,'cash'),'30 天内拿到首单')
  assert.ok(c.questions.some(q=>q.includes('验收')))
})

test('An explicit founding team takes precedence over later segments under comparison',()=>{
  for(const audience of ['AI startup founders','founders of AI startups','AI founders']){
    const c=context('We build a startup database for '+audience+'. Our product is live, with no confirmed paying customers. Compare small funds, investors and research teams.')
    assert.equal(c.buyer,audience)
    assert.equal(c.stage,'pilot')
    assert.equal(signal(c,'no-customers'),'no confirmed paying customers')
    assert.equal(signal(c,'customers'),undefined)
  }
  const c=context('我们面向 AI 原生创业团队提供竞品研究工具，接下来是卖给投资人还是卖给银行？')
  assert.equal(c.buyer,'AI 原生创业团队')
  assert.equal(signal(c,'customers'),undefined)
})

test('Negations, our own identity, and lists of prospects leave the buyer uncertain',()=>{
  for(const q of [
    '我们是 AI 创业团队的创始人，做投融资情报和竞品监测。',
    '我们的创业公司数据库不是给AI创业团队的创始人提供的。',
    '创业公司数据库，比较AI创业团队的创始人和投资机构。',
    'We are AI startup founders building a startup database.',
    'We do not serve AI startup founders with this startup database.',
    'Our target customers are not founders of AI startups. We build a startup database.',
    'We build a startup database. Compare AI startup founders and research teams.'
  ]){
    const c=context(q)
    assert.equal(c.buyerKnown,false,q)
    assert.equal(signal(c,'customers'),undefined,q)
  }
})

test('No launch or payment inferred from denial, a hypothetical, or a competitor',()=>{
  for(const q of [
    'AI 创业公司数据库，产品尚未上线，目标是 10 家付费客户。',
    'AI 竞品监测，如果产品已上线，我们希望有 5 家付费客户。',
    'AI 竞品监测，竞争对手的产品已上线，我们准备开发。',
    'Startup database. Our product is not live. We plan to get ten paying customers.',
    'Startup database. If our product is live, we hope to reach 10 paying customers.',
    'We live in London. Their product is live. We plan to launch a startup database.'
  ]){
    const c=context(q)
    assert.ok(!['pilot','selling','scale'].includes(c.stage),q)
    assert.equal(signal(c,'launched'),undefined,q)
    assert.equal(signal(c,'customers'),undefined,q)
  }
})

test('Actual paying customers outrank the launch signal',()=>{
  for(const q of [
    '我们给 AI 创业团队提供竞品监测，平台已经上线，已有 3 家付费客户。',
    'We just launched a startup database for AI startup founders. We have 3 paying customers.'
  ]){
    const c=context(q)
    assert.equal(c.stage,'selling',q)
    assert.ok(signal(c,'launched'))
    assert.ok(signal(c,'customers'))
    assert.equal(signal(c,'no-customers'),undefined)
  }
})
