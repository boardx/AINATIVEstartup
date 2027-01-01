import {test} from 'node:test'
import assert from 'node:assert/strict'
import {groups,steps,example,blank,evaluate,focus,search,invalid,percent,timing,due,safeLink} from '../../public/gtm/engine.js'

const files=['discovery','strategy','partner','adoption','governance','pilot','funnel','copy','evidence','buyer']
const mods=await Promise.all(files.map(k=>import('../../public/gtm/'+k+'.js')))
const probes=mods.flatMap(m=>m.probes)
const base={...example,today:'2026-12-30'}
test('Exposed work products have distinct titles, cases and runnable behavior',()=>{
  assert.equal(groups.length,10)
  assert.equal(steps.length,100)
  assert.equal(new Set(steps.map(r=>r.title)).size,100)
  assert.equal(new Set(steps.map(r=>r.gap)).size,100)
  assert.equal(probes.length,100)
  for(const [i,item] of steps.entries()){
    assert.equal(i+1,item.id)
    const p=probes.find(x=>x.id===item.id)
    assert(p)
    const a=item.apply(structuredClone(p.a)),b=item.apply(structuredClone(p.b))
    assert.notDeepEqual([a.detail,a.action,a.metric],[b.detail,b.action,b.metric],'response '+item.id)
    for(const rec of [a,b,item.apply({}),item.apply(base)]){
      assert(['ok','info','todo','risk'].includes(rec.status),'status '+item.id)
      assert(rec.action?.trim()&&rec.detail?.trim())
      assert.doesNotMatch(JSON.stringify(rec),/undefined|NaN|Infinity/)
    }
  }
})
test('Replay and undo R001 to R100 without modifying any previous action',()=>{
  for(const snapshot of [blank(),base]){
    let previous=evaluate(snapshot,0)
    assert.deepEqual(previous,[])
    for(let i=1;i<=100;i++){
      const result=evaluate(snapshot,i)
      assert.equal(result.length,i)
      assert.equal(result.at(-1).id,i)
      assert.deepEqual(result.slice(0,-1),previous)
      previous=result
    }
  }
})
test('7% alone cannot determine prioritization, delivery overrides volume',()=>{
  const plan=patch=>{const x={...base,...patch};return focus(x,evaluate(x))}
  assert.match(plan({}).title,/63/)
  assert.match(plan({activated:15}).title,/85/)
  assert.match(plan({delivered:6}).title,/交付/)
  assert.match(evaluate({...base,delivered:6})[39].detail,/实付 7 家，已交付 6 家/)
  assert.match(evaluate(base)[63].action,/2\.1 倍/)
  assert.match(evaluate({...base,windowDays:14,previous:{...base.previous,windowDays:7}})[66].detail,/观察时长/)
  assert.match(evaluate(base)[92].action,/120 分钟.*64 分钟.*较低值/)
})
test('Separate missing cohorts, calendar limits and renewal base',()=>{
  assert.equal(percent(0,0),'—')
  assert.equal(percent(null,10),'—')
  assert.equal(percent(0,10),'0%')
  assert.equal(due(base),'2027-01-06')
  assert(invalid({trials:9,paid:10}))
  assert(invalid({eligible:1,renewed:2}))
  assert(invalid({paid:2,delivered:3}))
  assert(invalid({paid:0.2}))
  assert.equal(invalid({trials:10,paid:0}),'')
})
test('Conservative, quality-controlled time comparison does not hide extra time spent',()=>{
  const f={old1:120,new1:35,check1:20,old2:111,new2:40,check2:11,frequency:6}
  assert.deepEqual(timing(f),{minutes:[65,60],net:360,hours:6})
  assert.equal(timing({...f,check2:undefined}),null)
  assert.equal(timing({...f,new1:130}).net,-180)
  assert.equal(timing({...f,new1:130}).hours,0)
})
test('Directory matches have a documented reason, active status and HTTPS evidence',()=>{
  const a={name:'Lighthouse',summary:'帮助客户做市场调研',source:'https://example.org'}
  const b={...a,name:'Other',summary:'帮助团队完成并购和购买决策'}
  const c={...a,inactiveListing:true}
  const hits=search([a,b,c,{...a,source:'javascript:void(0)'}],example.pain)
  assert.deepEqual(hits.map(i=>i.name),['Lighthouse'])
  assert(hits[0].hits.includes('市场调研'))
  assert(!safeLink('http://example.org'))
  assert(!safeLink('https://user@example.org'))
})

import {testReadout,provenance,recordBasis,factReview} from '../../public/gtm/engine.js'
test('A/B comparison separates uncertainty, assignment and delivery exceptions',()=>{
  const f={control:100,controlPaid:7,changed:100,changedPaid:10,random:true}
  assert.match(testReadout(f).text,/3.00.*-5.10 至 11.25.*证据不足/)
  assert.match(testReadout({...f,random:false}).text,/只作描述/)
  assert.match(testReadout({...f,issue:true}).text,/先恢复原流程/)
  assert(testReadout({...f,changedPaid:45}).low>0)
  assert(testReadout({...f,changedPaid:0,controlPaid:45}).high<0)
  assert.equal(testReadout({...f,control:0}),null)
  assert.equal(testReadout({...f,changedPaid:101}),null)
})
test('Source basis must be dated and cannot treat incomplete periods as adjacent',()=>{
  const prev={...base,recordSource:'合成周报',periodEnd:'2026-12-23'}
  const current={...prev,previous:prev,periodEnd:'2026-12-30'}
  assert.equal(recordBasis({...current,periodEnd:'2026-12-31'}),null)
  assert.equal(recordBasis({...current,periodEnd:'2026-02-30'}),null)
  assert.match(provenance(current),/12-24 至 2026-12-30.*合成周报[\s\S]*两期相邻/)
  assert.match(provenance({...current,periodEnd:'2026-12-28'}),/只按输入/)
})
test('A selected source alone does not count as a confirmed observation',()=>{
  const source={source:'https://example.org/',reviewed:'supports',signal:'合成产品页明确包含审批'}
  assert.match(factReview([source,{...source,signal:''},{...source,reviewed:'against'}]),/2 \/ 3.*支持 1.*反驳 1.*33.3%/)
  assert.match(factReview([]),/尚无分母/)
})
