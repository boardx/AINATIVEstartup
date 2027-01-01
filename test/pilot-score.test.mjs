import test from 'node:test'
import assert from 'node:assert/strict'
import {assessPilot} from '../public/pilot-score.js'

const goals={passRate:90,saving:20,minCases:100}
const loose={passRate:0,saving:0,minCases:1}
const row=(total=100,passed=90,minutes=80,critical=0)=>({total,passed,minutes,critical})
const week=(control=row(100,80,100),trial=row())=>({control,vendors:[{...trial},{...trial},{...trial}]})
const plan=()=>[week(),week()]
const first=(weeks,targets=goals)=>assessPilot(weeks,targets).vendors[0]
const states=(weeks,targets=goals)=>assessPilot(weeks,targets).vendors.map(v=>v.state)
function checkIssue(result,code,week,side,field){
  assert.ok(result.reasons.includes(code),JSON.stringify(result.reasons))
  assert.ok(result.issues.some(i=>i.code===code&&i.week===week&&i.side===side&&i.field===field),
    JSON.stringify({issues:result.issues,expected:{week,side,field,code}}))
}

test('three slots, two measured weeks, no mutation, no dispatch, no private input in results',t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected request'))
  const weeks=plan()
  weeks[1].vendors[1].private='private-case-name'
  const copy=structuredClone(weeks)
  const result=assessPilot(weeks,goals)
  assert.deepEqual(weeks,copy)
  assert.equal(fetch.mock.callCount(),0)
  assert.equal(result.vendors.length,3)
  const metrics={passRate:90,controlPassRate:80,minutesPerCase:.8,controlMinutesPerCase:1,saving:20}
  for(const v of result.vendors){
    assert.equal(v.state,'advance')
    assert.deepEqual(v.reasons,[])
    assert.deepEqual(v.issues,[])
    assert.deepEqual(v.weeks,[metrics,metrics])
    assert.deepEqual(v.combined,metrics)
  }
  assert.doesNotMatch(JSON.stringify(result),/private|case-name/)
  assert.deepEqual(result,assessPilot(weeks,goals))
})

test('pooled metrics use sums of cases, passes and minutes rather than an average of weekly percentages',()=>{
  const weeks=[week(row(10,5,30),row(10,10,15)),week(row(90,81,90),row(90,81,81))]
  const result=first(weeks,{passRate:90,saving:10,minCases:10})
  assert.equal(result.state,'advance')
  assert.deepEqual(result.weeks.map(w=>w.saving),[50,10])
  assert.deepEqual(result.combined,{passRate:91,controlPassRate:86,minutesPerCase:.96,controlMinutesPerCase:1.2,saving:20})
})

test('one bad week cannot be hidden behind passing pooled quality and speed',()=>{
  for(const i of [0,1]){
    const weeks=plan()
    weeks[1-i]=week(row(100,50,100),row(100,100,40))
    weeks[i].control.passed=95
    weeks[i].vendors[0].passed=94
    weeks[i].vendors[1].passed=89
    weeks[i].vendors[2]=row(100,95,110)
    const {vendors}=assessPilot(weeks,goals)
    for(const v of vendors){
      assert.ok(v.combined.passRate>=goals.passRate&&v.combined.passRate>=v.combined.controlPassRate)
      assert.ok(v.combined.saving>=goals.saving)
      assert.equal(v.state,'retest')
    }
    checkIssue(vendors[0],'pass_below_control',i+1,'vendor','passed')
    checkIssue(vendors[1],'pass_below_goal',i+1,'vendor','passed')
    checkIssue(vendors[2],'saving_below_goal',i+1,'vendor','minutes')
    assert.equal(vendors[2].weeks[i].saving,-10)
  }
})

test('positive critical counts outrank missing evidence, bad goals and all other scores',()=>{
  const weeks=plan()
  weeks[0].vendors[0].critical=1
  weeks[1].vendors[0]=null
  weeks[1].vendors[2].critical=1
  weeks[0].control.critical=2
  assert.deepEqual(states(weeks),['stop','advance','stop'])
  assert.deepEqual(states(weeks,null),['stop','insufficient','stop'])
  const result=first(weeks,null)
  assert.equal(result.reasons[0],'critical')
  checkIssue(result,'critical',1,'vendor','critical')
  checkIssue(result,'missing',2,'vendor','total')
  checkIssue(result,'missing',null,'goals','passRate')
  assert.equal(result.combined.passRate,null)
  assert.equal(result.combined.saving,null)
  assert.equal(result.combined.controlPassRate,80)
})

test('only comparable weekly pairs count, even when unequal totals cancel over two weeks',()=>{
  const weeks=plan()
  weeks[0].vendors[0].total=99
  weeks[1].vendors[0].total=101
  const result=first(weeks,loose)
  assert.equal(result.state,'insufficient')
  assert.deepEqual(result.reasons,['unequal_cases'])
  for(const i of [0,1]){
    checkIssue(result,'unequal_cases',i+1,'vendor','total')
    assert.equal(result.weeks[i].saving,null)
  }
  assert.equal(result.combined.saving,null)
  assert.deepEqual(states(weeks,loose),['insufficient','advance','advance'])
  const short=first([week(row(99,90,99),row(99,91,60)),week()])
  assert.equal(short.state,'insufficient')
  checkIssue(short,'too_few_cases',1,'control','total')
  checkIssue(short,'too_few_cases',1,'vendor','total')
})

test('missing values never default to zero and each field points to the affected week and side',()=>{
  for(const side of ['control','vendor'])for(const field of ['total','passed','minutes','critical']){
    const weeks=plan()
    const target=side==='control'?weeks[1].control:weeks[1].vendors[0]
    target[field]=null
    const result=first(weeks)
    assert.equal(result.state,'insufficient')
    checkIssue(result,'missing',2,side,field)
    assert.equal(states(weeks)[1],side==='control'?'insufficient':'advance')
    delete target[field]
    checkIssue(first(weeks),'missing',2,side,field)
  }
})

test('invalid counts, non-numeric values and out-of-range minutes are rejected, not coerced',()=>{
  for(const field of ['total','passed','minutes','critical']){
    const bad=[NaN,Infinity,-Infinity,-1,'','100',false,10n,{},[],1e8+1]
    if(field!=='minutes')bad.push(.5,1e6+1)
    for(const value of bad){
      const weeks=plan()
      weeks[0].vendors[0][field]=value
      const result=first(weeks)
      assert.equal(result.state,'insufficient',field)
      checkIssue(result,'invalid',1,'vendor',field)
      assert.doesNotThrow(()=>JSON.stringify(result))
    }
  }
  const weeks=plan()
  weeks[0].vendors[0].passed=101
  weeks[0].vendors[1].critical=101
  const {vendors}=assessPilot(weeks,goals)
  assert.equal(vendors[0].state,'insufficient')
  assert.equal(vendors[0].weeks[0].passRate,null)
  assert.equal(vendors[1].state,'stop')
  checkIssue(vendors[0],'inconsistent',1,'vendor','passed')
  checkIssue(vendors[1],'inconsistent',1,'vendor','critical')
  weeks[1].control.critical=101
  assert.equal(states(weeks)[2],'insufficient')
})

test('missing and invalid buyer-set goals cannot silently qualify a trial',()=>{
  for(const value of [null,undefined,{}]){
    const result=assessPilot(plan(),value).vendors[0]
    assert.equal(result.state,'insufficient')
    for(const field of Object.keys(goals))checkIssue(result,'missing',null,'goals',field)
  }
  for(const field of Object.keys(goals)){
    const missing={...goals,[field]:null}
    assert.equal(first(plan(),missing).state,'insufficient')
    checkIssue(first(plan(),missing),'missing',null,'goals',field)
    const invalid=field==='minCases'?[0,1.5,1e6+1]:[-1,100.001]
    for(const value of [...invalid,Infinity,NaN,'1',false]){
      const result=first(plan(),{...goals,[field]:value})
      assert.equal(result.state,'insufficient')
      checkIssue(result,'invalid',null,'goals',field)
    }
  }
})

test('zero time and zero cases are distinct. A zero reference time has no defined saving',()=>{
  for(const minutes of [0,12]){
    const weeks=[week(row(10,10,0),row(10,10,minutes)),week()]
    const result=first(weeks,loose)
    assert.equal(result.state,'insufficient')
    checkIssue(result,'zero_control_time',1,'control','minutes')
    assert.equal(result.weeks[0].controlMinutesPerCase,0)
    assert.equal(result.weeks[0].saving,null)
    assert.equal(result.combined.saving,null)
  }
  const fast=week(row(1,1,1),row(1,1,0))
  const result=first([fast,fast],{passRate:100,saving:100,minCases:1})
  assert.equal(result.state,'advance')
  assert.equal(result.combined.saving,100)
  const empty=first([week(row(0,0,0),row(0,0,0)),week()],loose)
  assert.equal(empty.state,'insufficient')
  checkIssue(empty,'zero_cases',1,'control','total')
  assert.equal(empty.weeks[0].passRate,null)
  assert.equal(empty.weeks[0].minutesPerCase,null)
  assert.equal(empty.combined.passRate,null)
})

test('exact decimal goals cannot be crossed by rounding or binary floating-point tolerances',()=>{
  const exact=week(row(10_000,29,.30),row(10_000,29,.24))
  const target={passRate:.29,saving:20,minCases:10_000}
  const weeks=[exact,structuredClone(exact)]
  assert.equal(first(weeks,target).state,'advance')
  assert.equal(first(weeks,target).combined.saving,20)
  assert.equal(first(weeks,{...target,passRate:.29000000000000004}).state,'retest')
  assert.equal(first(weeks,{...target,saving:20.000000000000004}).state,'retest')
  weeks[1].vendors[0].minutes=.24000000000000002
  assert.equal(first(weeks,target).state,'retest')
  checkIssue(first(weeks,target),'saving_below_goal',2,'vendor','minutes')
  const small=week(row(1,1,1e-20),row(1,1,8e-21))
  assert.equal(first([small,small],{...loose,saving:20}).state,'advance')
})

test('upper limits and extreme finite time ratios do not produce invalid numbers or permit false advances',()=>{
  const max=week(row(1e6,999999,1e8),row(1e6,999999,.1))
  const target={minCases:1e6,passRate:99.9999,saving:99.9999999}
  assert.equal(first([max,max],target).state,'advance')
  assert.equal(first([max,max],{...target,passRate:99.99990000000001}).state,'retest')
  for(const [baseline,trial] of [[Number.MIN_VALUE,1e8],[1e8,Number.MIN_VALUE]]){
    const edge=week(row(1,1,baseline),row(1,1,trial))
    const result=first([edge,edge],{...loose,saving:100})
    assert.equal(result.state,'retest')
    for(const metrics of [...result.weeks,result.combined]){
      assert.ok(Object.values(metrics).every(x=>x===null||Number.isFinite(x)))
    }
    assert.doesNotThrow(()=>JSON.stringify(result))
  }
})

test('missing weeks or vendor slots keep their positions. Malformed containers never advance',()=>{
  for(const data of [null,{},[],[week()],Array(2),[week(),week(),week()]]){
    assert.deepEqual(states(data),Array(3).fill('insufficient'))
  }
  const weeks=plan()
  delete weeks[1].vendors[1]
  assert.deepEqual(states(weeks),['advance','insufficient','advance'])
  weeks[0].vendors.push(row())
  assert.deepEqual(states(weeks),Array(3).fill('insufficient'))
  const inherited=plan()
  inherited[1].vendors[2]=Object.create(row())
  assert.deepEqual(states(inherited),['advance','advance','insufficient'])
  checkIssue(first(plan(),'90%'),'invalid',null,'goals','passRate')
})

test('integer reference calculations agree with the decimal comparison over 900 two-week decisions',()=>{
  // Generate cents of a minute and hundredths of a percentage point. All
  // comparison products below stay below Number.MAX_SAFE_INTEGER.
  let seed=176421
  const draw=bound=>{
    seed=seed*48271%2147483647
    return seed%bound
  }
  const seen=new Set()
  for(let round=0;round<300;round++){
    const minCases=1+draw(15),quality=draw(10001),saving=draw(10001)
    const samples=Array.from({length:2},()=>{
      const n=1+draw(200),controlPassed=draw(n+1),controlTime=1+draw(10000)
      const control=row(n,controlPassed,controlTime/100)
      const vendors=Array.from({length:3},(_,i)=>{
        const passed=i===0?n:draw(n+1),time=i===0?0:draw(12000)
        const critical=i&&draw(19)===0?1:0
        const pass=passed>=controlPassed&&passed*10000>=quality*n&&time*10000<=controlTime*(10000-saving)
        return {value:row(n,passed,time/100,critical),critical,short:n<minCases,pass}
      })
      return {control,vendors}
    })
    const weeks=samples.map(({control,vendors})=>({control,vendors:vendors.map(v=>v.value)}))
    const expected=[0,1,2].map(i=>{
      const pair=samples.map(w=>w.vendors[i])
      return pair.some(v=>v.critical)?'stop':pair.some(v=>v.short)?'insufficient':
        pair.every(v=>v.pass)?'advance':'retest'
    })
    expected.forEach(state=>seen.add(state))
    assert.deepEqual(states(weeks,{passRate:quality/100,saving:saving/100,minCases}),expected)
  }
  assert.deepEqual(seen,new Set(['stop','insufficient','advance','retest']))
})
