import test from 'node:test'
import assert from 'node:assert/strict'
import {decisionAlternatives} from '../src/decision-alternatives.ts'

const self='我们想为创业者做全球 AI 创业公司数据库，跟踪竞品和融资，按创始人的想法生成有出处的调研报告和战略路线图。现有公开公司资料，还没有付费客户，希望三个月内拿到首单。该先卖调研服务、接入孵化器，还是做独立产品？'
const names=q=>decisionAlternatives(q).map(x=>x.name)
const research='ChatGPT 深度研究'
const ideas=['ValidatorAI','DimeADozen','CustomReport',research]
const monitoring=['Visualping',research]
test('idea and market validation are distinct from competitor monitoring',()=>{
  for(const q of ['如何验证我的 AI 创业想法？','开发市场验证工具','评估电商退款助手的市场需求','给创始人提供战略指导',
    'Validate my startup idea','A market-validation tool for SaaS','ＳＴＡＲＴＵＰ　ＩＤＥＡ　ＶＡＬＩＤＡＴＩＯＮ']){
    assert.deepEqual(names(q),ideas,q)
  }
  for(const q of ['我做竞品情报','监控三家竞争对手的定价','创业团队每周追踪竞品','竞品监测和融资情报',
    'competitive intelligence for founders','Track our direct competitors','competitor-monitoring platform']){
    assert.deepEqual(names(q),monitoring,q)
  }
})
test('Global Startup example has five unique, fixed, dated sources outside the catalog',()=>{
  const references=decisionAlternatives(self+' PRIVATE_MARKER')
  assert.deepEqual(references.map(r=>r.name),[...ideas.slice(0,3),...monitoring])
  assert.equal(new Set(references.map(r=>r.url)).size,5)
  for(const r of references){
    assert.deepEqual(Object.keys(r).sort(),['checked','comparison','job','name','url'])
    assert.equal(r.checked,'2026-12-26')
    assert.match(r.url,/^https:\/\//)
    for(const text of [r.job,r.comparison])assert.match(text,/\p{Script=Han}/u)
    assert.doesNotMatch(JSON.stringify(r),/PRIVATE_MARKER|[$€¥]|美元|排名|直接竞品/)
  }
  references[0].url='https://malformed.example/'
  assert.equal(decisionAlternatives(self)[0].url,'https://validatorai.com/')
})
test('generic peer searches, unrelated fields and excluded tasks do not add research tools',()=>{
  for(const q of ['','我有一个创业想法','查 YC 创业公司的融资金额','谁是 Cursor 的竞品？','AI 退款助手，竞品有哪些？',
    '创始人如何选择代码审查工具？','分析企业知识库的竞争对手','合同审查和风险监测','我们不做竞品情报，只做财务分析',
    '无须跟踪竞品','什么是市场验证？','ChatGPT competitors','Competitors of GitHub Copilot',
    'coding tools for a startup','no competitor tracking','What is competitive intelligence?']){
    assert.deepEqual(names(q),[],q)
  }
  assert.deepEqual(names('我们不做竞品跟踪，只做市场验证'),ideas)
  assert.deepEqual(names('track competitors, not idea validation'),monitoring)
})
