import test from 'node:test'
import assert from 'node:assert/strict'
import {mount,forget} from '../public/gtm/desk.js'
import {evaluate,example,due} from '../public/gtm/engine.js'
import {comparePinned} from '../public/gtm/radar.js'

const checked=Math.floor(Date.now()/1000)-60
const source={feed:'yc',checked,previousChecked:checked-86400,status:'current'}
function fixture(id,name,field){
  const url='https://example.org/'+id
  return {...source,id,name,field,source:url,previousSource:url,category:'业务',before:'访谈',after:'分析',provenance:'目录记录'}
}
const peer=fixture('a','A','工作任务')
const other=fixture('b','B','工作任务')

// Exercise the workspace's events against synthetic snapshots. No real
// browser profile, outbound calls, credentials or customer data.
function workspace(t,snapshot={},changes=[peer,other],companies=[]){
  const listeners={},main={querySelector:()=>null},alert={scrollIntoView(){}}
  const modal={addEventListener(){},showModal(){this.open=true},close(){this.open=false},
    querySelector:q=>q==='[role=alert]'?alert:null}
  const root={addEventListener:(k,fn)=>listeners[k]=fn,replaceChildren(){},
    querySelector:q=>q==='.page'?main:q==='dialog'?modal:{}}
  let data=JSON.stringify({s:{...example,today:'2026-12-28'},saved:true,history:[],pins:[],
    done:[89,85],timing:{},watch:[{id:'a',name:'A'},{id:'b',name:'B'}],autoReview:true,...snapshot})
  const localDigest={status:'ready',sources:[source],changes}
  globalThis.window={addEventListener(){},removeEventListener(){}}
  const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>data,setItem:(_k,v)=>{data=v}}})
  t.mock.method(globalThis,'FormData',class {constructor(form){return Object.entries(form.fields)}})
  const view=mount({isConnected:true,attachShadow:()=>root},{localDigest,companies})
  t.after(()=>{
    view.dispose();forget();delete globalThis.window
    if(storage)Object.defineProperty(globalThis,'localStorage',storage)
    else delete globalThis.localStorage
  })
  return {main,modal,alert,saved:()=>JSON.parse(data),
    start:()=>listeners.click({target:{closest:()=>({dataset:{do:'start'}})}}),
    save:(result,note)=>listeners.submit({preventDefault(){},target:{matches:()=>false,fields:{result,note}}})}
}

test('weekly action opens the exact watched field even without comparison candidates and after unrelated completions',t=>{
  const w=workspace(t,{},[peer,{...peer,field:'工作流程'},other])
  assert.match(w.main.innerHTML,/复核这条变化/)
  assert.doesNotMatch(w.main.innerHTML,/data-item="(?:89|85)"/)
  for(const item of [peer,{...peer,field:'工作流程'},other]){
    w.start()
    assert.ok(w.modal.open)
    assert.ok(w.modal.innerHTML.includes(item.name+' · '+item.field))
    assert.ok(w.modal.innerHTML.includes(item.source))
    assert.match(w.modal.innerHTML,/上期来源.*访谈/s)
    assert.match(w.modal.innerHTML,/本期来源.*分析/s)
    w.save('keep','任务没有重叠')
  }
  assert.equal(new Set(w.saved().closed).size,3)
  assert.deepEqual(w.saved().done,[89,85])
  assert.doesNotMatch(w.main.innerHTML,/复核这条变化/)
})

test('an unresolved review stays open and changed evidence cannot inherit a pending answer',t=>{
  const changes=[{...peer}]
  const w=workspace(t,{},changes)
  w.start()
  w.save('wait','等待原始公告')
  assert.match(w.main.innerHTML,/复核这条变化/)
  w.start()
  changes[0]={...peer,after:'修订的说明'}
  w.save('keep','已复核原文')
  assert.match(w.alert.textContent,/更新或过期/)
  assert.equal(w.saved().reviews.length,1)
  assert.equal(w.saved().closed,undefined)
})

test('delivery issues keep a watched change out of the primary action',t=>{
  const w=workspace(t,{s:{...example,delivered:0}})
  assert.match(w.main.innerHTML,/交付优先/)
  assert.match(w.main.innerHTML,/稍后核查/)
  assert.doesNotMatch(w.main.innerHTML,/复核这条变化/)
})

test('a running experiment keeps its original priority',t=>{
  const active={lane:'value',start:'2026-12-28',review:'2027-01-12',minimum:40,lift:3,change:'案例简报',stop:'交付异常'}
  const w=workspace(t,{lab:{schema:1,demo:false,id:1,entries:[],active}})
  assert.match(w.main.innerHTML,/稍后核查/)
  assert.doesNotMatch(w.main.innerHTML,/复核这条变化/)
  assert.deepEqual(w.saved().lab.active,active)
})

test('a changed pinned summary opens its comparison without auto-accepting the new baseline',t=>{
  const prior={name:'A',source:peer.source,observed:'2020-01-01',summary:'访谈',reviewed:'supports'}
  const w=workspace(t,{s:{...example,competitors:[prior]}},[],[{...prior,summary:'分析',checked:'2020-01-02'}])
  assert.match(w.main.innerHTML,/比较两期摘要/)
  w.start()
  assert.match(w.main.innerHTML,/data-do="baseline-0"/)
  assert.equal(w.saved().s.competitors[0].observed,'2020-01-01')
})

test('freshness advances without moving the start or deadline of a saved plan',()=>{
  const prior={name:'A',source:peer.source,observed:'2026-12-27',summary:'访谈'}
  const current={...prior,checked:'2026-12-30',summary:'分析'}
  const [p]=comparePinned([prior],[current],'2026-12-30')
  assert.ok(p.changed)
  const s={...example,today:'2026-12-28',competitors:[{...prior,observed:p.checked,summary:p.after}]}
  const row=asOf=>evaluate({...s,evidenceAsOf:asOf})[82]
  assert.equal(row('2026-12-29').status,'risk')
  assert.equal(row('2026-12-30').status,'ok')
  assert.equal(row('2027-03-30').status,'ok')
  assert.equal(row('2027-03-31').status,'todo')
  assert.equal(due(s),'2027-01-04')
})
