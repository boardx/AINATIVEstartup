import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {page} from './v2-worker.mjs'
import {projection,notes,project,root} from './v2-adapter.mjs'
import {modules,views,version} from '../.local/gs-admin-v2/views.mjs'
import {validate} from '../.local/gs-admin-v2/contract.mjs'
import {readFunnel} from '../scripts/read-funnel.mjs'
const nonce='A'.repeat(32), html=page(nonce)
const observed='2026-01-01T02:00:00.000Z'
const fixture={project_id:project,source:'fixture',observed,counts:{active:3,canceled:1,shared:0,delivered:8,retrieved:2}}
test('2.0.2, exact brand, nine scoped links, no untrusted resources',()=>{
 assert.equal(version,'2.0.2')
 assert.equal(notes.length,20)
 assert.equal(views.length,20)
 for(const m of modules)assert(html.includes('href="'+root+'/api/'+m+'"'))
 assert.equal(html.split('nonce="'+nonce+'"').length,3)
 assert.doesNotMatch(html,/ShareX|sx-admin|<iframe|<form| style=|https?:|fetch\(|@boardx|example.invalid|SYNTHETIC|>NaN<|>Infinity</i)
 assert.match(html,/Global Startup/)
 assert.throws(()=>page('bad">'))
})
for(const [i,[area,title]] of views.entries()){
 test('view '+(i+1)+' · '+title,()=>{
  const part=html.split('<article id="'+modules[area]+'"')[1].split('</article>')[0]
  const sections=part.split('data-round="'+(i+1)+'"')
  assert.equal(sections.length,2)
  const view=sections[1].split('</section>')[0]
  for(const phrase of [...title.split('|'),...notes[i].split('|')])assert(view.includes(phrase),phrase)
 })
}
test('unverified business numbers stay null and the simulation uses exactly two monthly plans',()=>{
 const data=projection()
 assert(Object.values(data.metrics).every(n=>n===null))
 assert.equal(data.observed,null)
 assert.deepEqual(data.plans,[{name:'Team',mode:'monthly',cents:19900},{name:'Studio',mode:'monthly',cents:149000}])
 assert.equal(data.targetCents,100000000)
 assert.equal(data.currency,'USD')
 assert.match(html,/USD 1,000,572/)
 assert.match(html,/USD 1,017,612/)
 assert.match(html,/USD 1,001,280/)
 assert.equal(html.match(/data-factor="12"/g).length,2)
 assert.match(html,/趋势数据不足/)
})
test('synthetic fixtures visibly labelled, no inference about receipts or delivery',()=>{
 assert.match(page(nonce,fixture),/SYNTHETIC/)
 const x=projection(fixture)
 assert.equal(x.metrics.delivered,8)
 assert.equal(x.metrics.retrieved,2)
 assert.equal(x.metrics.paid,null)
 assert.equal(x.metrics.independentOrders,null)
 assert.equal(x.metrics.netCents,null)
 assert.equal(x.metrics.settledCents,null)
 assert.equal(projection({...fixture,counts:{...fixture.counts,shared:1}}).metrics.subscriptions,null)
})
test('existing health evidence, no live request and no user metrics',()=>{
 const r=JSON.parse(readFileSync('planning/admin/health-at-review.json'))
 const {healthy,failed,sources}=r.ops.feeds
 const record={project_id:project,source:'service',observed:r.utc,counts:{healthy,failed,sources}}
 const x=projection(record)
 assert.equal(x.metrics.checks,sources)
 assert.equal(x.metrics.p95ms,null)
 assert.equal(x.metrics.runs,null)
 assert.equal(x.metrics.requests,null)
 assert(page(nonce,record).includes(r.utc.slice(0,16).replace('T',' ')))
})
test('historical ledger uses its own timestamp and does not turn saved intent into a buyer',()=>{
 const f=JSON.parse(readFileSync('planning/first/online.json')).funnel
 readFunnel([{success:true,results:[f]}])
 const {active,canceled,shared,delivered,retrieved}=f
 const record={project_id:project,observed:f.checked_utc.replace(' ','T')+'Z',source:'ledger',counts:{active,canceled,shared,delivered,retrieved}}
 const x=projection(record)
 assert.equal(x.basis,'historical')
 assert.equal(x.metrics.delivered,delivered)
 assert.equal(x.metrics.buyers,null)
 assert.equal(x.metrics.qualified,null)
 assert.equal(x.metrics.members,null)
 assert.equal(x.metrics.cashCents,null)
 assert.equal(x.metrics.refunds,null)
 assert.match(page(nonce,record),/历史快照/)
})
test('reject unrelated projects, invalid fields, impossible and future aggregates',()=>{
 for(const patch of [{project_id:'other'},{source:'customer'},{observed:'2999-04-01T00:00:00Z'},
  {email:'sensitive'},{source:'service'}, {source:'ledger',counts:{sources:5,healthy:5,failed:0}},
  ...[{raw:'private'},{active:-1},{shared:8},{retrieved:12},{canceled:1.1},{active:'3'}].map(a=>({counts:{...fixture.counts,...a}}))])
  assert.throws(()=>projection({...fixture,...patch}))
 assert.throws(()=>validate(projection(),'other'))
})

