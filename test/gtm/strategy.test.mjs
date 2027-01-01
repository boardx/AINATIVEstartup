import assert from 'node:assert/strict'
import test from 'node:test'
import {steps,probes} from '../../public/gtm/strategy.js'
const run=(id,s)=>steps.find(x=>x.id===id).apply(s)
const pair=id=>{
 const {a,b}=probes.find(x=>x.id===id)
 return [run(id,a),run(id,b)]
}
test('11 Choose a single primary path and protect outstanding obligations',()=>{
 const [a,b]=pair(11)
 assert.equal(a.metric,'乙 · 首次成功')
 assert.equal(b.metric,'丙 · 推进采购')
 for(const [input,title] of [
  [{trials:10,activated:9,paid:1,target:11},'甲 · 找对人'],
  [{trials:10,activated:9,paid:1,target:10},'乙 · 首次成功'],
  [{trials:10,activated:9,paid:1,target:1},'丙 · 再次使用'],
  [{trials:10,activated:9,paid:1,delivered:0},'优先保护交付'],
  [{trials:10,activated:9,paid:1,delivered:2},'先核对口径'],
  [{trials:2,paid:null,delivered:3},'先核对口径'],
  [{goal:'retain',eligible:2,renewed:3},'先核对口径'],
  [{trials:0,activated:0,paid:0,goal:'sell'},'甲 · 找对人'],
  [{trials:10,activated:0,paid:0},'乙 · 首次成功'],
  [{trials:10,activated:10,paid:10},'丙 · 再次使用'],
  [{trials:20,activated:11,paid:2,goal:'sell'},'丙 · 推进采购'],
  [{trials:20,activated:11,paid:2,goal:'activate'},'乙 · 首次成功'],
  [{trials:20,activated:11,paid:2,goal:'reach',qualified:0},'甲 · 找对人']
 ])assert.equal(run(11,input).metric,title)
 assert.match(run(11,{goal:'sell'}).detail,/尚缺同批数据/)
 const zero=run(11,{trials:0,activated:0,paid:0})
 assert.equal(zero.status,'todo')
 assert.match(zero.action,/免费预览.*来源、核对日期/)
})
test('12 Draft a screening question only from a scoped activity',()=>{
 const [a,b]=pair(12)
 assert.match(a.action,/三栏/)
 assert.match(b.action,/何时完成核对月末发票/)
 assert.match(b.detail,/财务运营负责人/)
 const question=run(12,{audience:'财务部门',pain:'周期太长'})
 assert.match(question.action,/最晚哪天.*预算范围/)
 assert.doesNotMatch(question.action,/完成周期太长/)
})
test('13 Convert observable proof into a minimum handoff test',()=>{
 const [a,b]=pair(13)
 assert.match(a.action,/拒收原因/)
 assert.match(b.action,/财务主管/)
 assert.match(b.detail,/例外单/)
 assert.match(b.action,/首次耗时、可查来源条数/)
})
test('14 Keep exactly one leading assignment across all three alternatives',()=>{
 const [a,b]=pair(14)
 assert.match(a.detail,/财务总监/)
 assert.match(a.action,/费用与周期.*交付天数.*未知/)
 assert.match(b.action,/复用和实付续期/)
 for(const goal of ['reach','activate','sell','retain']){
  for(const ctx of [{},{trials:5,activated:2,paid:1},{trials:5,activated:5,paid:5},{trials:5,activated:4,paid:1}]){
   const rows=[12,13,14].map(id=>run(id,{goal,...ctx}))
   assert.equal(rows.filter(r=>r.metric==='本轮首选').length,1,JSON.stringify({goal,...ctx}))
  }
 }
})
test('15 Defer competing investments but keep delivering existing work',()=>{
 const [a,b]=pair(15)
 assert.match(a.action,/更改采购说明/)
 assert.match(a.detail,/暂不向其他市场追加投入/)
 assert.doesNotMatch(a.action,/重做新手流程/)
 assert.match(b.action,/重做新手流程/)
 assert.equal(run(15,{paid:3,delivered:2}).metric,'冻结三条路径')
 assert.match(run(15,{goal:'retain',trials:5,activated:1,paid:0}).action,/增加复用功能/)
})
test('16 Identify a single-record change that can flip priorities',()=>{
 const [a,b]=pair(16)
 assert.equal(a.status,'risk')
 assert.match(a.detail,/完成数加一/)
 assert.equal(b.metric,'4 种仍同向')
 assert.equal(run(16,{trials:5,activated:5,paid:5,delivered:5}).metric,'缺可比情形')
 assert.equal(run(16,{trials:5}).metric,'暂不推演')
 assert.match(run(16,{trials:0,competitors:[{name:'示例甲'}]}).action,/示例甲.*来源、日期.*移除/)
})
test('17 Route a handoff to the next role with an explicit rejection condition',()=>{
 const [a,b]=pair(17)
 assert.match(a.action,/采购主管.*退回条件/)
 assert.match(b.action,/研究人员/)
 assert.match(run(17,{goal:'reach',buyer:'事业部总经理'}).action,/事业部总经理.*选择该市场/)
 assert.match(run(17,{paid:2,delivered:0}).action,/运营负责人/)
})
test('18 Compare decisions with consistent goals and distinguish purchase from reuse',()=>{
 const [a,b]=pair(18)
 assert.equal(a.metric,'方向一致')
 assert.equal(b.metric,'方向有变化')
 const input={trials:20,activated:20,paid:20,windowDays:14,previous:{trials:20,activated:18,paid:4}}
 assert.match(run(18,input).action,/同属路径丙/)
 assert.equal(run(18,{...input,windowDays:null}).metric,'待配对')
 const zero=run(18,{trials:0,activated:0,paid:0})
 assert.match(zero.action,/两个日期分别预览/)
 assert.match(zero.detail,/无法代替付费/)
 assert.equal(run(18,{...input,previous:{...input.previous,delivered:3}}).metric,'先核旧问题')
})
test('19 Set different falsifiers for unmet needs, approval timing and stale evidence',()=>{
 const [a,b]=pair(19)
 assert.match(a.detail,/近期要做的任务/)
 assert.match(b.action,/停止反复报价/)
 assert.match(b.action,/来源无法复核/)
 assert.match(run(19,{goal:'retain',eligible:2}).action,/资料更新速度/)
 assert.match(run(19,{goal:'activate'}).action,/恢复原流程/)
})
test('20 Build date-specific milestones including leap days and reject malformed clocks',()=>{
 const [a,b]=pair(20)
 assert.equal(a.metric,'2028-03-05')
 assert.equal(b.metric,'2028-03-12')
 assert.match(a.action,/2028-03-01/)
 assert.equal(run(20,{today:'2027-12-20',windowDays:30}).metric,'2028-01-19')
 const dates=run(20,{today:'2026-12-30',windowDays:7})
 assert.match(dates.detail,/2026-12-30 至 2027-01-05，.*7 天/)
 assert.match(dates.action,/2027-01-06 复核/)
 for(const today of ['2027-02-29','2027-12-32','2026-04-31','2027-01-01T00:00:00Z','',null])
  assert.equal(run(20,{today,windowDays:7}).metric,'日期待补')
 assert.equal(run(20,{today:'2027-12-20',windowDays:30,paid:3,delivered:0}).metric,'先处理阻碍')
})
