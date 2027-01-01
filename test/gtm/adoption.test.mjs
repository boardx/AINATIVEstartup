import test from 'node:test'
import assert from 'node:assert/strict'
import {steps,probes} from '../../public/gtm/adoption.js'

const run=(id,s)=>steps.find(o=>o.id===id).apply(s)
const pair=id=>{
  const {a,b}=probes.find(o=>o.id===id)
  return [run(id,a),run(id,b)]
}

test('31 从交接、选型或核验任务得出不同的交付物，未知任务保留待核',()=>{
  const [a,b]=pair(31)
  assert.match(a.action,/决策单.*接收人.*待决定事项.*责任岗位/)
  assert.match(b.action,/对照表.*改变推荐/)
  assert.match(run(31,{pain:'核对异常工单'}).action,/例外记录/)
  assert.equal(run(31,{pain:'帮助成长'}).status,'todo')
})
test('32 不同入口模拟活动结束后独立操作或移动到桌面的中断',()=>{
  const [a,b]=pair(32)
  assert.match(a.action,/撤掉主持人的投屏.*请求示范.*页面.*秒数/)
  assert.match(b.action,/手机.*桌面.*重复填写/)
  assert.equal(run(32,{channel:'other'}).metric,'入口待选')
})
test('33 空白、零完成和有完成分别使用纸面、可替换样本或独立复做',()=>{
  const [a,b]=pair(33)
  assert.match(a.action,/虚构样本/)
  assert.match(b.action,/样本编号.*引导来源及次数.*求助后完成.*三组总数/)
  assert.equal(run(33,{trials:0,activated:0}).metric,'纸面原型')
  assert.equal(run(33,{trials:3,activated:null}).metric,'纸面原型')
  assert.equal(run(33,{trials:2,activated:3}).metric,'批次待核')
})
test('34 空泛主张需补充可复验材料，出现证据字样不视为已证实',()=>{
  const [a,b]=pair(34)
  assert.equal(a.status,'todo')
  assert.equal(b.status,'info')
  assert.match(b.detail,/仍需复查/)
  assert.match(b.action,/第二人照材料独立复演/)
  assert.equal(run(34,{}).metric,'缺验收依据')
  const wrong=run(34,{pain:'交给主管',proof:'同一周期内核对首次任务与实付机构数量'})
  assert.equal(wrong.status,'todo')
  assert.match(wrong.action,/无法验证交接.*去重机构数.*分母为零时留空/)
})
test('35 相同流程不作对照，独立工作方式分别生成四段用时记录',()=>{
  const [a,b]=pair(35)
  assert.equal(a.metric,'缺少对照')
  assert.equal(run(35,{product:'FORM',alternative:' Form '}).status,'todo')
  assert.match(b.action,/共享文档.*准备.*制作.*返工.*交接\D+\n虚构设计台.*准备.*制作.*返工.*交接/)
  assert.match(b.action,/仅在成果同样可用时比较/)
  assert.match(b.detail,/字段数和异常数.*接收方确认/)
})
test('36 同岗与异步跨岗交接采用不同隔离方式，岗位未知不安排评审',()=>{
  const [a,b]=pair(36)
  assert.match(a.detail,/另一位同岗/)
  assert.match(a.action,/两分钟/)
  assert.match(b.action,/独立作答.*接收与决定时间.*最多重测两轮/)
  assert.match(b.detail,/设计总监独立判断/)
  assert.equal(run(36,{buyer:'负责人'}).metric,'待指定')
})
test('37 交接单逐项检查缺漏，只能准备评审，不能代替客户决定',()=>{
  const [a,b]=pair(37)
  assert.equal(run(37,{}).metric,'待补 5 项')
  assert.equal(a.metric,'待补 1 项')
  assert.match(a.action,/采用独立交接.*保留现场讲解/)
  assert.doesNotMatch(a.action,/实付数量/)
  assert.equal(b.metric,'待内部评审')
  assert.match(b.action,/交给 设计总监\n待决定.*\n交付物.*\n验收依据 · 接收人独立判断记录.*接收人复核记录\n决定［继续 \/ 补证 \/ 撤回］/)
})
test('38 异步三轮或现场 25 分钟，依据情况决定复演还是补证',()=>{
  const [a,b]=pair(38)
  assert.match(a.action,/第一轮.*第二轮.*复演.*第三轮/)
  assert.match(a.detail,/版本号.*取证岗位.*复做日期/)
  assert.match(b.action,/缺失的原始材料/)
  assert.equal([...b.action.matchAll(/(\d+) 分钟/g)].reduce((acc,m)=>acc+Number(m[1]),0),25)
})
test('39 两期复用量不能推出同一机构续费，未填保留未知',()=>{
  const [a,b]=pair(39)
  assert.match(a.detail,/本期 0 家，上期 待核/)
  assert.match(a.action,/下次模板/)
  assert.match(b.detail,/本期 2 家，上期 1 家.*无法确认/)
  assert.match(b.action,/更新这次发生变化的输入.*原系统按机构去重.*两期重合.*本期新增/)
  assert.equal(run(39,{}).metric,'定义复用')
})
test('40 优先保护已付未交付，再分配复用检查，空缺与批次冲突单独处理',()=>{
  const [a,b]=pair(40)
  assert.equal(a.metric,'优先履约')
  assert.match(a.detail,/相差 2 家.*当日/)
  assert.match(a.action,/修复原领取入口.*状态不明时暂停重试.*复验结果/)
  assert.match(b.detail,/3 家尚无复购记录/)
  assert.equal(run(40,{paid:5,delivered:3,eligible:4,renewed:1}).metric,'优先履约')
  assert.equal(run(40,{paid:0,delivered:null}).metric,'交付待核')
  assert.equal(run(40,{paid:0,delivered:0}).metric,'演练交付')
  assert.equal(run(40,{paid:2,delivered:2}).metric,'核验取回')
  for(const s of [{paid:0,delivered:1},{eligible:1,renewed:2},{paid:-1}])assert.equal(run(40,s).metric,'范围冲突')
})
