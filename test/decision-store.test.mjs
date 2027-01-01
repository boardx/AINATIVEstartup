import assert from 'node:assert/strict'
import test from 'node:test'
import {canReview,trialStore,localDay} from '../public/decision-store.js'
import {reviewIndex} from '../public/decisions.js'
import {founderResume,availableCalls,upgradeBlock,resumeBlock} from '../public/founder-resume.js'

function memory(){
  const map=new Map()
  return {get length(){return map.size},getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),key:i=>[...map.keys()][i],removeItem:k=>map.delete(k)}
}
const report={query:'测试创始人的一个想法',time:'2026-12-25T08:00:00.000Z',engine:'rules',
  founder:{version:1,context:{ready:true},paths:['service','partner','product'].map(id=>({id,title:id,milestones:[{},{},{}]}))}}
const plan={metric:'<script>never()</script>',path:'service',start:'2026-12-22'}
const entry={date:'2026-12-23',stage:14,evidence:'trial feedback',decision:'adjust',safety:'clear'}

test('A pinned trial survives rotation and keeps an immutable plan across additional observations and evidence updates',()=>{
  const db=memory(),store=trialStore(()=>'vs-trials',()=>db)
  assert.equal(canReview(report),true)
  assert.equal(canReview({query:'没有明确任务'}),false)
  let log=store.create(report,plan)
  db.setItem('vs-history','[]')
  assert.equal(store.list().length,1)
  assert.deepEqual(store.get(log.id).report,report)
  assert.doesNotMatch(reviewIndex(store.list()),/<script>/)
  assert.match(reviewIndex(store.list()),/&lt;script&gt;/)
  const stale=store.get(log.id)
  stale.plan.metric='ignored'
  log=store.append(stale,entry)
  assert.equal(log.plan.metric,plan.metric)
  assert.throws(()=>store.append(stale,entry),/更新/)
  assert.throws(()=>store.remove(stale),/更新/)
  log=store.rechecked(log,{date:localDay(),summary:'快照'})
  log=store.append(log,{...entry,stage:45,safety:'failed'})
  assert.equal(log.entries.length,2)
  assert.match(reviewIndex(store.list()),/暂停/)
  assert.equal(store.list()[0].check.summary,'快照')
  store.remove(log)
  assert.throws(()=>store.append(log,entry),/删除/)
  assert.equal(store.list().length,0)
  assert.equal(db.getItem('vs-history'),'[]')
})
test('An account change cannot expose, delete or rewrite a guest trial. Denied storage never fakes persistence.',()=>{
  let key='vs-trials'
  const db=memory(),guest=trialStore(()=>key,()=>db)
  const log=guest.create(report,plan)
  key='vs-account-user-trials'
  const account=trialStore(()=>key,()=>db)
  assert.equal(guest.get(log.id),null)
  assert.equal(account.get(log.id),null)
  assert.equal(guest.list().length,0)
  assert.throws(()=>guest.append(log,entry),/账户已切换/)
  assert.throws(()=>guest.clear(),/重新打开/)
  account.create(report,plan)
  account.clear()
  key='vs-trials'
  assert.equal(guest.list().length,1)
  const unavailable=trialStore(()=>key,()=>{throw Error('denied')})
  assert.throws(()=>unavailable.create(report,plan),/存储权限/)
  assert.deepEqual(unavailable.list(),[])
})
test('A handoff needs local login, expires in the same tab, never contains a trial, and can only be consumed once',()=>{
  let now=Date.now()
  const storage=memory(),ticket=founderResume(()=>storage,()=>now)
  assert(ticket.save({...report,focus:'demo',log:{entry}},''))
  assert(!JSON.stringify(ticket.peek('')).includes(entry.evidence))
  ticket.sync('other',false)
  assert(!ticket.peek('other'))
  assert(ticket.save({...report,focus:'demo'},''))
  ticket.sync('alice',true)
  assert(!ticket.peek(''))
  assert(!ticket.peek('bob'))
  const resumed=founderResume(()=>storage,()=>now)
  resumed.sync('alice')
  assert.equal(resumed.take('alice').focus,'demo')
  assert(!ticket.peek('alice'))
  ticket.save(report,'alice')
  ticket.sync('')
  assert(!ticket.peek('alice'))
  ticket.save(report,'alice')
  now+=7200000
  assert(!ticket.take('alice'))
  assert.equal(storage.length,0)
  assert(!founderResume(()=>{throw Error('denied')}).save(report,''))
  assert(!ticket.save({query:' ',focus:'../x'},''))
})
test('Only ready free reports offer an upgrade and exhausted quotas go to a free editor',()=>{
  const active={active:true,quota:24,used:24}
  assert(availableCalls(active)===0)
  assert(availableCalls({...active,used:17})===7)
  assert(availableCalls({active:false})===null)
  assert.equal(upgradeBlock({...report,engine:'@cf/test'},active),'')
  assert.equal(upgradeBlock({...report,founder:null},null),'')
  assert.match(upgradeBlock(report,null),/data-founder-upgrade/)
  assert.doesNotMatch(upgradeBlock(report,active),/data-founder-upgrade/)
  assert.match(resumeBlock(active),/返回免费编辑/)
  assert.match(resumeBlock({...active,used:22}),/继续深度分析/)
})
