import test from 'node:test'
import assert from 'node:assert/strict'
import {labView,labForm,applyLab,labSummary} from '../../public/gtm/lab.js'
import {decisionPreview} from '../../public/gtm/offer.js'
import {example} from '../../public/gtm/engine.js'

const today='2026-12-30',end='2027-01-13'
const workspace=(demo=false)=>({s:structuredClone(example),demo})
const preview=decisionPreview(example)
const start={revision:'0',minimum:'40',lift:'3',review:end,change:'增加一份样例',stop:'交付异常'}
const results={revision:'1',control:'100',controlSuccess:'10',changed:'100',changedSuccess:'40',proof:'两组去重结算记录',next:'保持价格，核对履约',decision:'adopt',random:'on',closed:'on'}
const value={revision:'2',count:'2',cash:'350.50',refunds:'20',cost:'10.25',checked:'on',proof:'已对账的两笔独立增量交易'}
const time={revision:'0',old1:'60',old2:'50',new1:'30',new2:'10',check1:'10',check2:'15',equivalent:'on',proof:'同任务计时表'}
function apply(op,d,m,s=preview,day=end){
  const result=applyLab(op,d,m,s,day)
  assert(result.message,JSON.stringify(result))
  return result.message
}
function reject(op,d,m,s=preview,day=end){
  const before=structuredClone(m)
  assert(applyLab(op,d,m,s,day).error,op)
  assert.deepEqual(m,before)
}
function open(p=preview){
  const m=workspace()
  apply('start',start,m,p,today)
  return m
}
test('five study plans depend on diagnosis, hold never suggests an experiment',()=>{
  const m=workspace()
  const labels=['setup','value','tie','reach','retain'].map(lane=>{
    const f=labForm('lab-start',m,{lane},today)
    assert.match(f.html,/name="revision" value="0"/)
    assert(!f.html.includes('checked'))
    return f.html
  })
  assert.equal(new Set(labels).size,5)
  assert.equal(labForm('start',m,{lane:'hold',blocked:true},today),null)
  reject('start',start,m,{lane:'hold'},today)
  assert.match(labView(m,preview,today),/待复盘/)
  assert(!labView(m,preview,today).includes('$0'))
})
test('locked window prevents peeking, duplicate or stale experimental actions',()=>{
  const m=open()
  assert.equal(labSummary(m,today).due,false)
  assert.equal(labSummary(m,end).due,true)
  assert.equal(labForm('finish',m,preview,today),null)
  reject('finish',results,m,preview,today)
  reject('start',start,m,preview,today)
  reject('finish',{...results,revision:'0'},m)
  apply('finish',results,m)
  reject('finish',results,m)
  assert.deepEqual(labSummary(m,end),{active:false,due:false,changes:1,decision:'采用改动 · 保持价格，核对履约'})
  assert.match(labView(m,preview,end),/30.00 个百分点/)
  assert.equal(m.lab.entries[0].change,start.change)
  assert.equal(m.lab.entries[0].cash,undefined)
})
test('preregistration rejects impossible inputs and sensitive details',()=>{
  for(const patch of [{review:today},{review:'2027-02-30'},{review:'2028-12-30'},{minimum:0},{minimum:1.2},{lift:0},{lift:101},{change:'person@example.org'},{stop:'https://example.org'},{change:'<b>敏感字段</b>'},{stop:'订单号：987654'}])
    reject('start',{...start,...patch},workspace(),preview,today)
})
test('stopping early archives evidence but cannot settle cash or count a tested change',()=>{
  const m=open()
  apply('stop',{revision:1,proof:'发现交付问题',next:'核查报告领取'},m,preview,today)
  assert.equal(labSummary(m,end).changes,0)
  assert.equal(labSummary(m,end).active,false)
  assert.equal(labForm('value',m,preview,end),null)
  assert.match(labView(m,preview,end),/已停止实验/)
})
test('missing denominators, unequal scope, tiny or negative effects prevent adoption',()=>{
  for(const patch of [{control:''},{changed:0},{changedSuccess:''},{controlSuccess:101},{random:false},{closed:false},{issue:'on'},{control:39},{changedSuccess:13},{changedSuccess:0},{proof:'a@b.cn'},{decision:'bad'}]){
    const m=open()
    reject('finish',{...results,...patch},m)
  }
  const m=open()
  reject('finish',results,m,{lane:'hold'})
  apply('finish',{...results,decision:'rollback'},m,{lane:'hold'})
  assert.match(labView(m,preview,end),/已触发暂停/)
  reject('value',value,m)
})
test('inconclusive result remains explicit and does not unlock attributed benefit',()=>{
  const m=open()
  apply('finish',{...results,changedSuccess:13,decision:'defer'},m)
  assert.match(labView(m,preview,end),/区间下限未达到/)
  assert.equal(labSummary(m,end).changes,0)
  reject('value',value,m)
})
test('reconciled contribution is incremental amount net of costs and refunds, once per result',()=>{
  const m=open()
  apply('finish',results,m)
  assert.match(labView(m,preview,end),/核对增量净贡献/)
  for(const patch of [{count:41},{count:0},{checked:false},{cost:''},{refunds:'355'},{proof:''},{cash:0},{cash:'1e5'},{cost:'0.002'}])
    reject('value',{...value,...patch},m)
  apply('value',value,m)
  assert.match(labView(m,preview,end),/\$320\.25/)
  reject('value',{...value,revision:3},m)
})
test('loss is reported and does not get clamped to zero',()=>{
  const m=open()
  apply('finish',results,m)
  apply('value',{...value,cost:'345.50'},m)
  assert.match(labView(m,preview,end),/−\$15\.00/)
})
test('non-payment metrics cannot be converted into attributed cash',()=>{
  for(const lane of ['reach','retain','setup']){
    const p={lane}
    const m=open(p)
    apply('finish',results,m,p)
    reject('value',value,m,p)
  }
})
test('two timed runs include correction and rework without multiplying by projected frequency',()=>{
  const m=workspace()
  for(const patch of [{new1:''},{old1:0},{check1:-1},{equivalent:false},{proof:''}])
    reject('time',{...time,...patch},m)
  apply('time',{...time,frequency:10000},m)
  assert.match(labView(m,preview,end),/45 分钟/)
  apply('time',{...time,revision:'1',check1:'65'},m)
  assert.match(labView(m,preview,end),/多用 10 分钟/)
})
test('demo can exercise same-day review but has no cash entry or cross-scope summary',()=>{
  const m=workspace(true)
  apply('start',{...start,review:today},m,preview,today)
  apply('finish',results,m,preview,today)
  assert.match(labView(m,preview,today),/虚构演练/)
  reject('value',value,m)
  const changed={...m,demo:false}
  assert.match(labView(changed,preview,end),/记录待核/)
  assert.equal(labSummary(changed,end).changes,0)
})
test('round trip retains locked conditions across projects changes in focus and escapes text',()=>{
  const m=JSON.parse(JSON.stringify(open()))
  assert.equal(labForm('finish',m,{lane:'setup'},end).html.includes('试用实付率'),true)
  m.lab.active.change='<img src=x onerror=alert(1)>'
  assert(!labView(m,preview,end).includes('<img'))
  assert.equal(labForm('start',{...m,lab:{schema:2}},preview,end),null)
})
test('invalid restored deadlines, performance summaries and amounts suppress stale conclusions',()=>{
  const m=open()
  const stale=structuredClone(m)
  stale.lab.active.review=today
  assert.equal(labSummary(stale,end).active,false)
  apply('finish',results,m)
  apply('value',value,m)
  for(const patch of [{result:'保证回报'},{changedPaid:1},{cash:{...m.lab.entries[0].cash,cost:null}},{cash:{...m.lab.entries[0].cash,date:today}}]){
    const edited=structuredClone(m)
    Object.assign(edited.lab.entries[0],patch)
    assert.match(labView(edited,preview,end),/记录待核/)
    assert.equal(labSummary(edited,end).changes,0)
  }
})
const review={kind:'accept',name:'示例公司',day:today,key:'yc|s1|1735689600|业务',note:'验证预算签核材料',source:'https://example.org/record',lane:'value'}
test('review requires explicit confirmation and persists its source once across restarts',()=>{
  const m=workspace()
  m.reviews=[review]
  const f=labForm('start',m,preview,today)
  assert(f.html.includes('name="change" value="'+review.note+'"'))
  assert(f.html.includes(review.name))
  assert(!f.html.includes('checked'))
  const d={...start,change:'核对预算人审批步骤',reviewKey:review.key}
  reject('start',d,m,preview,today)
  reject('start',{...d,confirmReview:'on',reviewKey:'stale'},m,preview,today)
  apply('start',{...d,confirmReview:'on'},m,preview,today)
  assert.equal(m.lab.active.change,d.change)
  assert.equal(m.lab.active.origin.name,review.name)
  assert.match(labView(m,preview,today),/复核来源/)
  apply('stop',{revision:1,proof:'暂停核查',next:'调整观察期'},m,preview,today)
  assert(!labForm('start',m,preview,today).html.includes('reviewKey'))
  assert.equal(m.lab.entries[0].origin.key,review.key)
})
test('review outside the current scope, date or supported source cannot prefill the plan',()=>{
  for(const patch of [{lane:'setup'},{day:'2026-12-23'},{day:end},{source:'ftp://example.org'},{kind:'wait'},{note:'a@b.com'}]){
    const m={...workspace(),reviews:[{...review,...patch}]}
    assert(!labForm('start',m,preview,today).html.includes('reviewKey'))
  }
  const m={...workspace(),reviews:[{...review,note:'证'.repeat(216)}]}
  assert(labForm('start',m,preview,today).html.includes('value="'+'证'.repeat(160)+'"'))
})
test('existing trial stays locked when a review arrives, adoption becomes the new control',()=>{
  const m=open()
  m.reviews=[{...review,day:end}]
  assert.equal(m.lab.active.change,start.change)
  assert.equal(labForm('start',m,preview,end),null)
  apply('finish',results,m)
  const form=labForm('start',m,preview,end)
  assert(form.html.includes('新对照组　'+start.change))
  assert(form.html.includes(review.note))
  const d={...start,revision:2,review:'2027-01-28',reviewKey:review.key,confirmReview:'on'}
  reject('start',d,m)
  apply('start',{...d,change:review.note},m)
  assert.equal(m.lab.active.controlLabel,start.change)
  assert.equal(m.lab.active.origin.key,review.key)
})
test('rolled back or revised proposals never silently repeat the failed intervention',()=>{
  for(const decision of ['rollback','adjust']){
    const m=open()
    m.reviews=[review]
    apply('finish',{...results,decision,controlSuccess:40,changedSuccess:10},m)
    const html=labForm('start',m,preview,end).html
    assert(html.includes('name="change" value=""'))
    assert(html.includes(results.next))
    assert(!html.includes('reviewKey'))
  }
})
