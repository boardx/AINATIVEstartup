import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {suggestPlan,assess,reviewDates} from '../public/decision-engine.js'
import {founderPlaybook} from '../src/founder-playbooks.ts'
import {sectors} from '../src/types.ts'

function report(sector,query){
  const b=founderPlaybook(sector,query)
  return {query,sector,founder:{
    context:{task:b.job,buyer:'试点客户',buyerKnown:true,signals:[]},
    design:{approval:b.approval},economics:{unit:b.costUnit,metric:b.metric,counter:b.counter},
    paths:['service','partner','product'].map(id=>({id,offer:'拟议报价',stop:'如不能验收则暂停'}))
  }}
}
const refund=report('support','核查跨境电商退款')
const plan=Object.freeze({...suggestPlan(refund,'service'),path:'service',start:'2026-12-26',baseline:'12',target:'8',min:'20'})
const entry=Object.freeze({n:'20',value:'8',safety:'clear',evidence:'已核对脱敏批次 A 的复核记录，含退回案例。',decision:'undecided'})
function check(expected,p,e){
  const outcome=assess(p,e)
  assert.deepEqual(Object.keys(outcome).sort(),['errors','next','reason','state','title'])
  assert.equal(outcome.state,expected,JSON.stringify(outcome))
  for(const key of ['title','reason','next']){
    assert.ok(typeof outcome[key]==='string'&&outcome[key].length)
    assert.doesNotMatch(outcome[key],/undefined|NaN|Infinity|已经证明|保证成功/)
  }
  assert.ok(Array.isArray(outcome.errors)&&outcome.errors.every(s=>typeof s==='string'&&s.length))
  if(expected==='invalid')assert.ok(outcome.errors.length)
  else if(expected!=='stop')assert.deepEqual(outcome.errors,[])
  return outcome
}

test('each path proposes a distinct task, unit and guard with no invented measurements',()=>{
  const examples=[...sectors.map(s=>[s,'']),['coding','代码审查'],['support','复核退款'],['finance','供应商发票'],
    ['research','创业者追踪创业公司融资情况'],['other','停车场无人值守'],['voice','餐厅语音点餐']]
  for(const [sector,query] of examples){
    const r=report(sector,query),before=structuredClone(r)
    const templates=['service','partner','product'].map(path=>{
      const p=suggestPlan(r,path)
      assert.deepEqual(Object.keys(p).sort(),['assumption','baseline','direction','guard','metric','min','target'])
      assert.equal(p.baseline,'')
      assert.equal(p.target,'')
      assert.match(p.min,/^[1-9]\d*$/)
      assert.ok(p.assumption.includes(r.founder.context.task))
      assert.ok(p.guard.includes(r.founder.design.approval))
      assert.ok(p.guard.includes(r.founder.economics.counter))
      assert.match(p.metric,/分钟|秒数|轮数|小时|元|%/)
      assert.equal(p.direction,path==='service'?'down':'up')
      if(path==='service')assert.ok(p.metric.includes(r.founder.economics.metric))
      else assert.ok(p.metric.includes(r.founder.context.task))
      check('invalid',{...p,path,start:plan.start})
      check('hold',{...p,path,start:plan.start,baseline:'20',target:p.direction==='up'?'25':'15'})
      return p
    })
    for(const key of ['assumption','metric','guard'])assert.equal(new Set(templates.map(t=>t[key])).size,3)
    assert.deepEqual(r,before)
  }
})

test('suggestions keep buyer uncertainty, permissions and incomplete historical reports explicit',()=>{
  const r=structuredClone(refund)
  Object.assign(r.founder.context,{buyerKnown:false,buyer:'未确认的个人姓名',signals:[{key:'no-data'}]})
  const s=suggestPlan(r,'service')
  assert.doesNotMatch(s.assumption,/未确认的个人姓名/)
  assert.match(s.guard,/未取得数据授权/)
  for(const [metric,direction] of [['一次验收通过率','up'],['错误率（%）','down']]){
    r.founder.economics.metric=metric
    const rate=suggestPlan(r,'service')
    assert.equal(rate.direction,direction)
    assert.match(rate.metric,/%/)
  }
  for(const incomplete of [null,{}, {founder:{context:{task:'<script>unsafe</script>',signals:{}},design:{approval:{}}}}]){
    const p=suggestPlan(incomplete,'product')
    assert.doesNotMatch(JSON.stringify(p),/script|undefined|NaN|Object/)
    assert.equal(p.target,'')
  }
})

test('a complete plan waits for a review and a threshold must strictly improve the baseline',()=>{
  check('hold',plan)
  check('hold',plan,null)
  check('hold',plan,{})
  for(const p of [undefined,null,[],{},'invalid'])check('invalid',p)
  for(const key of Object.keys(plan)){
    check('invalid',{...plan,[key]:' '})
    check('invalid',{...plan,[key]:{}})
  }
  for(const changed of [{target:'12.0000'},{target:'13'},{direction:'up'},{direction:'sideways'},
    {start:'2026-02-29'},{path:'__proto__'},{path:'not-a-path'},{min:'0'},{min:'2.5'},{guard:'无'}]){
    check('invalid',{...plan,...changed},entry)
  }
  check('hold',{...plan,guard:'错退 > 0 次时停止试验。'})
  check('hold',{...plan,baseline:'0',direction:'up',target:'.01'})
  check('hold',{...plan,baseline:'1',target:'0'})
})

test('a breach takes priority over missing, malformed or favorable data and the recorded choice',()=>{
  for(const decision of ['continue','adjust','switch','stop','undecided']){
    check('stop',plan,{...entry,value:'0',safety:'failed',decision})
    check('stop',plan,{n:'0',value:'',safety:'failed',decision})
    check('stop',null,{safety:'failed',value:'NaN',decision})
  }
  const result=check('stop',plan,{...entry,safety:'failed',value:'broken'})
  assert.ok(result.errors.length)
  assert.match(result.next,/停止/)
})

test('missing self-reported evidence, unconfirmed safety and undersized samples cannot pass',()=>{
  for(const changed of [{n:''},{n:'0'},{n:'19'},{value:''},{value:null},{safety:'unknown'},{safety:''},
    {evidence:null},{evidence:'  \n '},{evidence:'暂无'},{evidence:'N/A'},{evidence:'---'},{evidence:'待补充'},
    {evidence:'没有证据。'},{evidence:'No evidence'}]){
    check('hold',plan,{...entry,decision:'continue',...changed})
  }
  const result=check('hold',plan,{...entry,n:'4',safety:'unknown',evidence:''})
  assert.match(result.reason,/风险线/)
  assert.match(result.reason,/样本/)
  assert.match(result.reason,/证据/)
  check('hold',plan,{...entry,n:'1',value:'9999'})
})

test('literal measurements and sample sizes reject coercion, nonfinite and malformed forms',()=>{
  for(const v of [0,true,[],{},NaN,Infinity,'-1','-0','+2','1e3','2E-5','0x10','NaN','Infinity','1 2','1,000','6kg','1.2.3','1'.repeat(800)]){
    for(const field of ['min','baseline','target'])check('invalid',{...plan,[field]:v},entry)
    for(const field of ['n','value'])check('invalid',plan,{...entry,[field]:v})
  }
  for(const n of ['1.1','.5','9007199254740992'])check('invalid',plan,{...entry,n})
  for(const value of [{safety:'yes'},{decision:'confirmed'},{evidence:false},{evidence:'x'.repeat(1001)}])
    check('invalid',plan,{...entry,...value})
  for(const raw of [[],false,'raw'])check('invalid',plan,raw)
  check('pass',plan,{...entry,n:' 20 ',value:'0'})
})

test('percentages stay in range and actual equality meets a strict improvement threshold',()=>{
  const p={...plan,path:'partner',metric:'渠道独立完成率（%）',direction:'up',baseline:'0',target:'75'}
  check('pass',p,{...entry,value:'75.000'})
  check('pass',p,{...entry,value:'100'})
  check('miss',p,{...entry,value:'74.999'})
  check('invalid',p,{...entry,value:'100.000000000000000001'})
  check('invalid',{...p,target:'101'},entry)
  check('invalid',{...p,direction:'down',baseline:'101'},entry)
  check('invalid',{...p,baseline:'75'},entry)
  check('pass',plan,entry)
  check('miss',plan,{...entry,value:'8.00000000000000000001'})
  check('pass',{...plan,target:'0'},{...entry,value:'0.000'})
})

test('no binary rounding at the boundary, either direction, including large values',()=>{
  for(const [a,b,c] of [['0.09999999999999999999','.1','0.10000000000000000001'],
    ['009007199254740992.123','9007199254740992.1240','9007199254740992.1241'],['9.9','10','11']]){
    const up={...plan,direction:'up',baseline:a,target:b}
    const down={...plan,direction:'down',baseline:c,target:b}
    for(const actual of [a,b,c]){
      check(actual===a?'miss':'pass',up,{...entry,value:actual})
      check(actual===c?'miss':'pass',down,{...entry,value:actual})
    }
  }
})

test('a founder choice is recorded separately from the evidence check',()=>{
  for(const decision of ['continue','adjust','switch','stop','undecided']){
    const met=check('pass',plan,{...entry,decision})
    const missed=check('miss',plan,{...entry,decision,value:'11'})
    if(decision==='stop'){
      assert.match(met.next,/停止/)
      assert.match(missed.next,/停止/)
    }
  }
  assert.doesNotMatch(JSON.stringify(assess(plan,entry)),/脱敏批次 A/)
})

test('day one is the start date across month ends, leap days, century and year boundaries',()=>{
  assert.deepEqual(reviewDates('2025-01-01'),['2025-01-14','2025-02-14','2025-03-31'])
  assert.deepEqual(reviewDates('2024-02-16'),['2024-02-29','2024-03-31','2024-05-15'])
  assert.deepEqual(reviewDates('2024-02-29'),['2024-03-13','2024-04-13','2024-05-28'])
  assert.deepEqual(reviewDates('2026-12-26'),['2027-01-08','2027-02-08','2027-03-25'])
  assert.deepEqual(reviewDates('2099-12-31'),['2100-01-13','2100-02-13','2100-03-30'])
  for(const invalid of [null,undefined,1,{},'','0000-01-01','2025-02-29','2026-04-31','2026-00-01','2026-01-00','2026-13-01','2026-2-3','2026-01-01T00:00:00Z',' 2026-02-01','9999-12-31'])
    assert.deepEqual(reviewDates(invalid),[])
})

test('isolated local time zones agree across daylight saving changes',()=>{
  const moduleUrl=new URL('../public/decision-engine.js',import.meta.url).href
  const run='import {reviewDates} from '+JSON.stringify(moduleUrl)+';console.log(JSON.stringify(["2026-03-01","2026-10-31"].map(reviewDates)))'
  for(const TZ of ['America/New_York','Pacific/Kiritimati','Asia/Shanghai']){
    const output=execFileSync(process.execPath,['--input-type=module','-e',run],{env:{...process.env,TZ},encoding:'utf8'})
    assert.deepEqual(JSON.parse(output),[['2026-03-14','2026-04-14','2026-05-29'],['2026-11-13','2026-12-14','2027-01-28']])
  }
})
