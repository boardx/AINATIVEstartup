import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reviewedTasks,taskReview} from '../public/gtm/directory.js'
const d='2026-12-30',checked=Date.parse(d)/1000
const view=t=>({candidate:{name:t.name,slug:t.id,source:t.url},sources:[{checked,url:t.url}]})
test('product notes are bound to one name, ID, allowed URL and observation day',()=>{
 assert.equal(reviewedTasks.length,148)
 assert.equal(new Set(reviewedTasks.map(t=>t.id)).size,148)
 for(const t of reviewedTasks){
  const x=view(t)
  assert.match(t.url,/^https:\/\/(?:www\.ycombinator\.com|speedrun\.a16z\.com)\/companies\/[a-z0-9-]+$/)
  assert.equal(taskReview(x,d),t)
  for(const k of ['name','slug','source'])assert.equal(taskReview({...x,candidate:{...x.candidate,[k]:'another'}},d),undefined)
  assert.equal(taskReview({...x,sources:[{url:t.url,checked:checked-1}]},d),undefined)
  assert.equal(taskReview({...x,sources:[]},d),undefined)
  assert.equal(taskReview(x,'2026-12-29'),undefined)
  assert.equal(taskReview(x,'2027-01-30'),undefined)
 }
})
test('a shared name cannot create a shared use case or an implicit client or rival',()=>{
 const [yc,sr]=reviewedTasks.filter(t=>t.name.toLowerCase()==='nomi')
 assert.match(taskReview(view(yc),d).output,/销售通话/)
 assert.match(taskReview(view(sr),d).output,/游戏/)
 assert.notEqual(yc.buyer,sr.buyer)
 assert.equal(taskReview({...view(yc),sources:view(sr).sources},d),undefined)
 assert.equal(new Set(reviewedTasks.map(t=>t.trial)).size,148)
 for(const t of reviewedTasks)assert.doesNotMatch(t.output+t.buyer,/\$|\d%|已付|竞品|客户名单/)
})
