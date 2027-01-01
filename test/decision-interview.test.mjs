import assert from 'node:assert/strict'
import test from 'node:test'
import {interviewGuide} from '../public/decision-interview.js'
import {founderPlaybook} from '../src/founder-playbooks.ts'
import {advise} from '../src/advisor.ts'
import {founderResearch} from '../src/founder.ts'

const jobs=[
  ['research','给创始人提供创业情报和战略指导','商业化路径','孵化器','决定','内部决策材料'],
  ['research','跟踪竞品和融资动态','融资动态','创投平台','核查耗时','关注名单'],
  ['support','电商退款','退款申请','客服系统','改判次数','订单号'],
  ['support','客服工单分流','工单分派','工单平台','转交次数','聊天记录'],
  ['legal','合同审查','合同条款','合同平台','初审用时','合同原文'],
  ['coding','代码审查','代码合并','代码托管','补改次数','源代码'],
  ['finance','供应商发票核对','发票与入库','财务软件','补件次数','银行账号'],
  ['health','门诊病历','门诊记录','病历系统','修改次数','患者信息'],
  ['operations','停车场无人值守','停车场车辆','道闸系统','人工接手','车牌'],
  ['research','企业知识检索','企业内部资料','企业文档','查找用时','内部文档']
]
const report=(task,stage='unknown')=>({founder:{version:1,context:{ready:true,task,stage,buyerKnown:false}}})
const paths=['service','partner','product']

test('The ten full playbook tasks select specific recent events, counterparties and privacy limits',()=>{
  const traces=new Set()
  for(const [sector,query,event,partner,metric,sensitive] of jobs){
    const {job}=founderPlaybook(sector,query)
    const stages=new Set()
    for(const stage of ['idea','pilot','selling','scale','unknown']){
      const r=report(job,stage)
      const [service,channel,product]=paths.map(path=>interviewGuide(r,path))
      for(const g of [service,channel,product]){
        assert.deepEqual(Object.keys(g).sort(),['avoid','proof','questions','who'])
        assert.ok(g.questions.length>=3&&g.questions.length<=5)
        assert.equal(new Set(g.questions).size,g.questions.length)
        assert.ok(g.questions[0].includes(event),job)
        assert.match(g.questions[0],/过去 30 天.*可以是零/)
        assert.match(g.questions[1],/最近一次/)
        traces.add(g.questions[1])
        stages.add(g.questions[2])
        for(const q of g.questions){
          assert.match(q,/^[\p{Script=Han}，、（） 0-9]+？$/u)
          assert.doesNotMatch(q,/会不会买|愿意|想不想|是不是|一定|肯定|痛点|节省了|省了|请提供|上传|发给我|多少钱/)
        }
        assert.ok(g.proof.includes(metric),job)
        assert.match(g.proof,/记零.*未知.*停问/)
        assert.match(g.avoid,/同意.*匿名.*不收.*购买意愿不算实际付款/)
        assert.ok(g.avoid.includes(sensitive),job)
        assert.match(g.who,/付费方待核实/)
      }
      assert.ok(channel.who.includes(partner),job)
      assert.match(channel.proof,/双方.*无法确认.*待验证/)
      assert.match(service.proof,/未付.*内部完成.*搁置/)
      assert.match(product.proof,/每次.*重新设计.*共用/)
      assert.match(service.questions.join(''),/验收.*付过费/)
      assert.match(channel.questions.join(''),/服务商.*接入或放弃/)
      assert.match(product.questions.join(''),/照用.*换工具/)
    }
    assert.equal(stages.size,5,job)
  }
  assert.equal(traces.size,10)
})

test('Real founder reports work offline and no interview data is stored or shared between calls',async t=>{
  const network=t.mock.method(globalThis,'fetch',()=>assert.fail('Unexpected network access'))
  const query='我想为研发团队做 AI 代码审查，尚未有客户。'
  const r={query,founder:await founderResearch({},query,advise(query,[]),[],'')}
  const before=structuredClone(r)
  const g=interviewGuide(r,'product')
  assert.match(g.who,/维护者/)
  assert.match(g.questions[0],/代码合并/)
  assert.doesNotMatch(JSON.stringify(g),/现有客户|已购|已签约/)
  g.questions.fill('改写')
  g.who='改写'
  assert.doesNotMatch(JSON.stringify(interviewGuide(r,'product')),/改写/)
  assert.deepEqual(r,before)
  assert.equal(network.mock.callCount(),0)
})

test('Private free text, partial matches, old reports and invalid keys cannot manufacture a customer or task',()=>{
  const unknown=interviewGuide(null,'service')
  assert.match(unknown.who,/具体任务待核实/)
  assert.doesNotMatch(unknown.questions.join(''),/接入外部服务|单独.*付过费|换工具/)
  const task=founderPlaybook('support','电商退款').job
  for(const r of [undefined,{}, {founder:{version:2,context:{ready:true,task}}},
    {founder:{version:1,context:{ready:false,task}}}]){
    assert.deepEqual(interviewGuide(r,'partner'),unknown)
  }
  const note='<img src=x> 李某 private@example.org 13812345678'
  const r=report(task)
  r.query=r.subject=r.founder.context.buyer=note
  r.founder.context.buyerKnown=true
  r.founder.context.signals=[{key:'customers',quote:note}]
  r.matches=[{name:note}]
  assert.match(interviewGuide(r,'partner').who,/售后人员/)
  assert.doesNotMatch(JSON.stringify(interviewGuide(r,'partner')),/李某|13812345678|@|<img/)
  for(const key of ['退款',task+' ',task+note,'constructor','__proto__','toString',null,[],{toString(){throw Error('coercion')}}]){
    const fallback=interviewGuide(report(key,key),key)
    assert.deepEqual(fallback,unknown)
  }
  const unsupported=interviewGuide(report('未识别工作','pilot'),'partner')
  assert.match(unsupported.who,/待核实/)
  assert.match(unsupported.questions.join(''),/试过另一种做法.*外部服务/)
  assert.doesNotMatch(JSON.stringify(unsupported),/退款|工单|合同|医疗/)
})
