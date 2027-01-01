import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advise} from '../src/advisor.ts'
import {founderResearch} from '../src/founder.ts'
import {founderText} from '../public/founder-export.js'
import {founderView} from '../public/founder.js'
import {firstUsersExample as question} from '../public/trial-prompts.js'
import {inferredBasis} from '../src/audience.ts'
import {supportInterviews} from '../src/support-interviews.ts'
import {founderGuide} from '../src/founder-guide.ts'
const db={prepare(){throw Error('offline')}}
test('the public experiment and the three selectable evidence hints survive handoff',async()=>{
  const page=await founderGuide('first-users').text()
  assert.match(page,/5 位售后主管和 5 位店主/)
  assert.doesNotMatch(page,/推荐组|原名单/)
  for(const [hint,basis] of [['暂无数据','starting'],['有授权行为数据','observed'],['AI 模拟画像','synthetic']]){
    assert.equal(inferredBasis(question+'。画像来源补充为'+hint+'。'),basis)
  }
})
async function analyze(query,basis){
  const brief=advise(query,[])
  const founder=await founderResearch(db,query,brief,[],'',basis)
  return {...brief,founder,query,engine:'rules'}
}
test('the case keeps the customer support founder as decision maker in the report, roadmap and export',async()=>{
  const report=await analyze(question)
  const f=report.founder
  assert.match(f.headline,/先.*售后主管/)
  assert.match(f.context.buyer,/售后主管.*店主/)
  assert.match(f.conclusion,/店主/)
  assert.equal(f.paths.length,3)
  for(const path of f.paths){
    assert.equal(path.milestones.length,3)
    assert(path.milestones.every(m=>m.action&&m.gate))
    assert.notEqual(path.id,path.moveTo)
  }
  for(const choice of f.choices)assert.deepEqual([...choice.order].sort(),['partner','product','service'])
  for(const content of [founderText(report),founderView(report)]){
    assert.match(content,/5 位售后主管.*5 位店主/)
    assert.match(content,/实际付[费款]|真实付费/)
    assert.doesNotMatch(content,/与孵化器做|选人做成自助订阅|按次交付首批用户研究|收窄画像库/)
  }
})
test('new consent, simulation, or no data changes the first step and never becomes paid evidence',async()=>{
  const activities=[]
  for(const [basis,pattern] of [['starting',/没有数据|无样本/],['observed',/授权/],['synthetic',/模拟.*不计/]]){
    const {founder:f}=await analyze(question,basis)
    assert.match(f.discovery.experiment,pattern)
    assert.match(f.discovery.gate,/实付|实际付|真实付/)
    activities.push(f.discovery.experiment)
  }
  assert.equal(new Set(activities).size,3)
})
test('a vendor or a different customer segment must never inherit the fictional store decision',async()=>{
  for(const query of [question.replace('AI 客服创业团队','做用户研究产品的创业团队，帮助 AI 客服企业'),question.replace('售后主管','物流经理'),question+'不要访谈店主。']){
    const {founder:f}=await analyze(query)
    assert.doesNotMatch(f.headline,/先.*售后主管/)
  }
})
test('lack of mandate changes priority instead of assuming authorization',async()=>{
  const {founder:f}=await analyze(question+'售后主管无权试点，店主已在付费外包。')
  assert.match(f.headline,/先.*店主/)
  assert.equal(f.choices[0].order[0],'product')
})
test('negative, hypothetical and disputed claims do not establish a paying owner without an authorized supervisor',()=>{
  for(const note of [
    '售后主管无权试点，店主还没有付过钱。','售后主管不能批准，店主从未付过钱。',
    '售后主管无权试点，店主并非没有付过钱。','售后主管不是没有预算，店主已经付费。',
    '售后主管无权试点，店主的客户已付费。','售后主管无权试点，店主已在付费吗？',
    '如果售后主管无权试点，店主已在付费外包，应该选谁？',
    '售后主管无权试点，假设店主已购买。','售后主管无权，店主已付费的说法尚未核实。'
  ]){
    const plan=supportInterviews(question+note,'unknown')
    assert.equal(plan?.ownerFirst,false,note)
  }
  for(const note of ['售后主管无权试点，店主已在付费外包。','售后主管没有预算，而店主已经在为外包付费。']){
    assert.equal(supportInterviews(question+note,'unknown')?.ownerFirst,true,note)
  }
})
test('the final source selection takes precedence over older statements in the saved question',async()=>{
  for(const [history,choice,marker] of [
    ['之前用 AI 模拟画像。','observed','有授权行为数据'],
    ['起初还没有数据。','synthetic','AI 模拟画像'],
    ['已有授权行为数据。','starting','暂无数据']
  ]){
    const query=question+history
    const preview=(await analyze(query,choice)).founder.discovery
    const saved=query+'。画像来源补充为'+marker+'。'
    const basis=inferredBasis(saved)
    assert.equal(basis,choice)
    assert.equal(supportInterviews(saved,basis).experiment,preview.experiment)
    assert.equal(inferredBasis(saved,'starting'),'starting')
  }
})
test('unavailable and ambiguous consent cannot be treated as a source of observed data',()=>{
  for(const note of ['没有得到授权使用行为数据','我有未经授权的行为数据','没有获得授权的真实访谈']){
    assert.equal(inferredBasis(question+note),'starting',note)
  }
  for(const note of ['并非没有数据','不是没有样本','并非没有授权使用行为数据']){
    assert.equal(inferredBasis(question+note),'unknown',note)
  }
})
