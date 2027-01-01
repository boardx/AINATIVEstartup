import test from 'node:test'
import assert from 'node:assert/strict'
import {founderPlaybook} from '../src/founder-playbooks.ts'
import {wedges} from '../src/founder-wedges.ts'

const examples=[
  ['research','给创始人提供创业情报和战略指导',/创始人.*决策对照.*决策数/,/孵化器.*验证.*项目占比/,/创业团队.*战略假设.*转向建议.*占比/],
  ['research','想做一个 AI 创业公司数据库，跟踪融资动态，帮创始人分析竞品。该从哪里切入？',/创始人.*每周竞品与融资变动简报.*错报数/,/创投平台.*原文.*时间/,/产品团队.*订阅.*提醒占比/],
  ['support','电商退款',/网店.*主管审批.*复核耗时/,/客服系统.*重复退款.*笔数/,/售后主管.*例外规则.*分歧率/],
  ['legal','合同审查',/小型企业.*偏差表.*漏报数/,/合同管理平台.*合同比例/,/法务团队.*条款范本.*误报率/],
  ['coding','代码审查',/开发团队.*行号.*复现问题占比/,/代码托管平台.*合并请求.*误报率/,/多仓库.*规则版本.*缺陷数/],
  ['finance','供应商发票核对',/会计.*差异表.*复核时间/,/财务软件.*重复入账.*笔数/,/采购团队.*匹配规则.*差异数/],
  ['health','门诊病历',/门诊医生.*草稿.*修改耗时/,/电子病历系统.*医生.*字段数/,/连锁诊所.*文书模板.*遗漏率/],
  ['operations','停车场无人值守',/商场.*核验单.*误识别率/,/道闸集成商.*值班员核验.*接管时间/,/停车运营商.*错放和误拦次数/],
  ['support','客服工单分流',/客服主管.*队列.*时间/,/工单平台.*转交.*占比/,/多品牌客服团队.*升级规则.*工单数/],
  ['research','企业知识检索',/培训负责人.*版本.*错引数/,/文档平台.*获准查看.*耗时/,/管理员.*测试集.*误引次数/]
]

test('all three offers name a customer, a specific workflow and a distinct acceptance measure',()=>{
  const distinct=new Set()
  for(const [sector,q,...patterns] of examples){
    const b=founderPlaybook(sector,q)
    const rows=wedges(b)
    assert.deepEqual(Object.keys(rows).sort(),['partner','product','service'],b.job)
    for(const [i,path] of ['service','partner','product'].entries()){
      const sentence=rows[path]
      assert.match(sentence,patterns[i],q+' '+path)
      assert.match(sentence,/^[\p{Script=Han}，、]{34,64}。$/u,sentence)
      assert.ok(sentence.replace(/[，、。]/g,'').length>=35,sentence)
      assert.doesNotMatch(sentence,/保证|必定|承诺|百分之|收费|报价|定价|元钱|美元|收益翻倍/)
      distinct.add(sentence)
    }
  }
  assert.equal(distinct.size,examples.length*3)
})
test('one decision, comparative cohort validation and recurring strategic checks remain separate',()=>{
  const book=founderPlaybook('research','为创业团队提供融资情报和商业化路径对照')
  const {service,partner,product}=wedges(book)
  assert.match(service,/近期.*产品方向.*一次决策对照.*依据/)
  assert.match(partner,/横向比较.*验证方案.*孵化器.*同一标准.*一批项目/)
  assert.match(product,/持续跟踪竞品变化和战略假设.*证据.*转向建议/)
  assert.doesNotMatch(wedges(founderPlaybook('research','追踪竞品和融资变化')).service,/战略|决策对照/)
})
test('only the exact job selects offers, without mutating the playbook or exposing shared state',()=>{
  const b=Object.freeze(founderPlaybook('support','售后退款'))
  const first=wedges(b)
  const again=wedges({...b,deliverable:'untrusted input'})
  assert.deepEqual(again,first)
  again.partner='changed'
  assert.deepEqual(wedges(b),first)
  for(const job of ['',b.job+'附加条件','退款','constructor','__proto__','toString'])
    assert.deepEqual(wedges({...b,job}),{})
  assert.deepEqual(wedges(founderPlaybook('other','方向还不确定')),{})
})
