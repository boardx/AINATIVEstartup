import test from 'node:test'
import assert from 'node:assert/strict'
import {steps,probes} from '../../public/gtm/partner.js'

const run=(id,s)=>steps.find(o=>o.id===id).apply(s)
function pair(id){
  const {a,b}=probes.find(o=>o.id===id)
  return [run(id,a),run(id,b)]
}
test('21 清单只保留去重名称，不将联系方式传给其他动作',()=>{
  const [a,b]=pair(21)
  assert.equal(a.status,'risk')
  assert.equal(a.metric,'1 家候选')
  assert.equal(b.metric,'3 家候选')
  const partners=[' Ａ workshop','A   WORKSHOP ','A+','A-','one@example.invalid','https://example.invalid','133 0000 0000']
  const r=run(21,{partners})
  assert.equal(r.metric,'3 家候选')
  assert.match(r.detail,/合并 1 条重复，跳过 3 条/)
  assert.match(r.action,/重名待核 · A workshop。.*城市/)
  assert.equal(run(21,{partners:['甲','甲']}).status,'todo')
  for (const o of steps) assert.doesNotMatch(JSON.stringify(o.apply({partners})),/example.invalid|133 0000/)
})
test('22 首轮不足三个保留补位，超过五个记录后续入口',()=>{
  const [a,b]=pair(22)
  assert.match(a.detail,/还可补 2 家/)
  assert.equal(b.metric,'首批 5 家')
  assert.match(b.action,/下一批从 丙营 开始/)
  assert.match(b.action,/最近活动.*日期.*链接/)
  assert.equal(run(22,{partners:['甲','甲','乙']}).status,'todo')
})
test('23 发现模式切换到具体组织核查，无远程搜索',()=>{
  const [a,b]=pair(23)
  assert.match(a.action,/"工业团队" 孵化器/)
  assert.equal(b.action.split('\n').length,3)
  assert.match(b.action,/"晨光创业营".*合作申请\n"远山社群".*\n"北岸工坊"/)
  assert.match(b.detail,/项目批次.*日期.*公开来源/)
  assert.doesNotMatch(a.action,/晨光/)
})
test('24 组别完整匹配，只将具备 HTTPS 来源的去重样本列为候选',()=>{
  const [a,b]=pair(24)
  assert.equal(a.metric,'待核标签')
  assert.match(a.detail,/不可核验/)
  assert.match(a.action,/改查.*成员名单.*跳过比较/)
  assert.match(b.action,/晨光创业营 的 1 个样本，例如 纸桥/)
  const source='https://example.org/x'
  const r=run(24,{partners:['Ｓ组','甲营'],competitors:[
    {name:'早期',source,group:'甲营'},{name:'样本1',source,group:'s组'},
    {name:'样本1',source,group:'S组'},{name:'样本2',source,group:'Ｓ组'},
    {name:'不应纳入',source,group:'S组第二期'},{name:'不应纳入',source:'http://example.org',group:'S组'}
  ]})
  assert.match(r.action,/S组 的 2 个样本/)
  assert.doesNotMatch(r.action,/不应纳入/)
})
test('25 候选不足时保留单组，不虚构另一个伙伴，比较前锁定分母',()=>{
  const [a,b]=pair(25)
  assert.equal(a.metric,'待补对照')
  assert.match(b.detail,/主动要求核对购买条件的机构数/)
  assert.match(b.detail,/单场或单家只作定性复盘/)
  assert.match(b.action,/甲组 晨光创业营，乙组 远山社群/)
  assert.match(b.action,/实际参与机构.*多场.*分母/)
})
test('26 提案由待补材料切换到具备目标、样例与验收标准的内部文档',()=>{
  const [a,b]=pair(26)
  assert.equal(a.status,'todo')
  assert.equal(b.status,'info')
  assert.match(b.detail,/核对工单.*双方尚未确认/)
  assert.doesNotMatch(b.action,/核对工单/)
  assert.match(b.action,/实操课.*\n.*工业团队.*\n.*纸桥.*\n.*独立完成指定任务/)
})
test('27 未指定验收人时保留空位，组织方无需接触参与者个人信息',()=>{
  const [a,b]=pair(27)
  assert.equal(a.metric,'验收人待定')
  assert.match(b.action,/交付主管拟确认交付标准，仅接收机构级汇总/)
  assert.equal(b.action.match(/状态 \/ 日期/g).length,3)
  assert.match(b.detail,/不排正式活动/)
  assert.doesNotMatch(a.action,/交付主管/)
})
test('28 目标变化时议程替换现场任务和总结指标，合计仍为 30 分钟',()=>{
  const [a,b]=pair(28)
  assert.match(a.action,/从样本开始独立完成/)
  assert.match(b.action,/上次的成果处理一个新问题.*\n.*再次使用成果/)
  assert.match(b.action,/自愿反馈方式。会后核对/)
  for(const x of [a,b]) assert.equal([...x.action.matchAll(/(\d+) 分钟/g)].reduce((sum,m)=>sum+Number(m[1]),0),30)
})
test('29 活动排期使用自然日闭区间，处理闰日、跨年和不存在的日期',()=>{
  const [a,b]=pair(29)
  assert.match(a.action,/2028-02-27 内部彩排\n2028-03-01 拟办/)
  assert.match(a.action,/2028-03-03 复核/)
  assert.match(b.action,/2028-01-12 复核/)
  assert.equal(run(29,{today:'2027-02-29',windowDays:7}).status,'todo')
  assert.equal(run(29,{today:'2027-03-01'}).metric,'日期待补')
})
test('30 缺失、实测零与正数触发不同复盘，不把咨询分给合作组织',()=>{
  const [a,b]=pair(30)
  assert.match(run(30,{}).detail,/咨询 未知/)
  assert.match(a.detail,/咨询 0/)
  assert.match(a.action,/先查实际参加/)
  assert.match(b.action,/主动说明来自本活动的机构［待核］/)
  assert.match(b.action,/自愿注明的来源活动.*首次接触日.*未说明留空/)
  assert.equal(b.metric,'归因待核')
})
