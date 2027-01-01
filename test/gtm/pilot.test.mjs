import {test} from 'node:test'
import assert from 'node:assert/strict'
import {steps,probes} from '../../public/gtm/pilot.js'
function pair(id){
  const {a,b}=probes.find(p=>p.id===id)
  const {apply}=steps.find(s=>s.id===id)
  return [apply(a),apply(b),apply]
}
const base={capacity:120,reserved:60,perReport:10,allocated:0}
test('51 申请先查缺失的决策背景，材料齐全仍须自愿申请',()=>{
  const [a,b,apply]=pair(51)
  assert.equal(a.metric,'待补 4 项')
  assert.match(a.action,/首批顾客/)
  assert.match(b.detail,/自愿申请/)
  assert.match(b.action,/预算审批/)
  assert.match(b.action,/决策日.*最晚交付日/)
  assert.equal(apply({product:'演练',buyer:'  '}).metric,'待补 3 项')
})
test('52 同一机构占满末席后再次提交仍返回原申请',()=>{
  const [a,b,apply]=pair(52)
  assert.equal(a.metric,'演练新增 1 家')
  assert.match(a.detail,/再次返回原申请，换账号核验归属/)
  assert.equal(b.metric,'演练新增 0 家')
  const full=apply({...base,capacity:60})
  assert.match(full.detail,/首次待核，再次待核/)
})
test('53 首批与后续隔离，超额不可清零，未知分配量不按零',()=>{
  const [a,b,apply]=pair(53)
  assert.equal(a.metric,'首批余 3 席')
  assert.equal(b.metric,'名额已满')
  assert.equal(apply({allocated:5}).metric,'后续余 15 席')
  assert.equal(apply({allocated:21}).status,'risk')
  assert.equal(apply({allocated:null}).status,'todo')
})
test('54 总额不足先保护付费承诺，已知零与未知额度不同',()=>{
  const [a,b,apply]=pair(54)
  assert.equal(a.metric,'试点池 60')
  assert.match(a.action,/含重试，不保证 24 份交付/)
  assert.equal(b.metric,'预留缺 10')
  assert.equal(apply({capacity:0,reserved:0}).metric,'无机动额度')
  assert.equal(apply({capacity:null,reserved:0}).metric,'待核 1 项')
})
test('55 完整份数向下取整，零、负数和小数不能作为份额',()=>{
  const [a,b,apply]=pair(55)
  assert.equal(a.metric,'容量 6 份')
  assert.match(a.detail,/余 7 个单位/)
  assert.match(apply({...base,allocated:2}).detail,/已包含 2 份，资源还可支持 4 份/)
  assert.match(apply({...base,allocated:null}).detail,/已分配量待核/)
  assert.equal(b.metric,'输入无效')
  for(const n of [-1,0,0.01,'10'])assert.equal(apply({...base,perReport:n}).status,'risk')
  assert.equal(apply({...base,capacity:69}).metric,'容量 0 份')
})
test('56 已发名额扣减后缺口精确，极大整数也不溢出',()=>{
  const [a,b,apply]=pair(56)
  assert.equal(a.metric,'未承诺 30')
  assert.equal(b.metric,'履约缺 10')
  assert.equal(apply({...base,allocated:20,perReport:Number.MAX_SAFE_INTEGER}).metric,'履约缺 180143985094819760')
})
test('57 区分补齐本批的缺口与可承接一份新报告的余额',()=>{
  const [a,b,apply]=pair(57)
  assert.equal(a.metric,'补齐余 10')
  assert.match(a.detail,/需 3 份 × 10 = 30/)
  assert.equal(b.metric,'补齐差 140')
  const sample={capacity:10,reserved:4,allocated:2,perReport:2}
  const calc=id=>steps.find(x=>x.id===id).apply(sample)
  assert.match(calc(55).detail,/共 3 份.*已包含 2 份.*支持 1 份/)
  assert.match(calc(56).detail,/总额 10 − 预留 4 − 已发 2 × 每份 2 = 2/)
  assert.match(calc(57).detail,/3 份 × 2 = 6 .*还差 6 − 余额 2 = 4 .*再覆盖 1 份/)
  assert.equal(calc(60).metric,'首批拟增 1 家')
  assert.match(calc(60).action,/三者最小值/)
  assert.equal(apply({...base,allocated:20}).metric,'名额已满')
})
test('58 交付全局汇总不可冒充试点同账户取回',()=>{
  const [a,b,apply]=pair(58)
  assert.equal(a.metric,'先做隔离验收')
  assert.match(a.action,/无绑卡、扣款或自动续订/)
  assert.equal(b.status,'todo')
  assert.match(b.detail,/后续 3 份.*无法证明/)
  assert.match(apply({allocated:3,delivered:3}).action,/他人被拒.*实际取回时间或未知.*零账单且无订阅/)
})
test('59 候补阶段只提供草案，已分配后保留主动跳过及选择权',()=>{
  const [a,b]=pair(59)
  assert.equal(a.metric,'仅反馈草案')
  assert.match(a.action,/哪条证据已经改变/)
  assert.equal(b.metric,'领取后自愿答')
  assert.match(b.action,/预算负责人.*原表格耗时.*报告含复核耗时.*主动选择/)
  assert.match(b.detail,/跳过不影响领取/)
})
test('60 首批限制、已承诺容量、复核和审批共同约束拟增数量',()=>{
  const [a,b,apply]=pair(60)
  assert.equal(a.metric,'首批拟增 5 家')
  assert.equal(b.metric,'扩批待审批')
  assert.match(b.detail,/最多再覆盖 1 家/)
  assert.equal(apply({...base,allocated:3,capacity:105}).metric,'首批拟增 1 家')
  assert.equal(apply({...base,allocated:3,capacity:90}).metric,'新增容量为 0')
  assert.equal(apply({...base,capacity:null,permission:'allowed'}).metric,'待核 1 项')
  assert.equal(apply({...base,allocated:6,capacity:2000,permission:'allowed'}).status,'todo')
  for(let n=0;n<=20;n++){
    for(const budget of [60,63,99,110,260,300]){
      const decision=apply({...base,allocated:n,capacity:budget})
      assert.notEqual(decision.status,'ok')
      if(decision.metric.startsWith('首批拟增')){
        const count=Number(decision.metric.split(' ')[1])
        assert.ok(n+count<=5 && (n+count)*10+60<=budget)
      }
    }
  }
})
