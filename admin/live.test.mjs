import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readOperations} from '../src/read-operations.ts'
import {liveSnapshot,readLive} from './live.mjs'
import {page} from './v2-worker.mjs'
const db=new DatabaseSync(':memory:')
for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+f,'utf8'))
db.exec("INSERT INTO acquisition_daily(day,source,visits,previews) VALUES(current_date,'private-label',5,2),(date('now','-1 days'),'private-label',7,3),(current_date,'other',2,1);PRAGMA query_only=ON")
const data=await readOperations({prepare:s=>db.prepare(s),batch:async list=>list.map(q=>({results:q.all(),success:true}))},readFileSync('scripts/funnel-audit.sql','utf8'))
test('readonly D1 projection',()=>{
 const s=liveSnapshot(data)
 assert.equal(s.data.metrics.dailyRequests,7)
 assert.equal(s.data.trend[0].requests,7)
 assert.equal(s.data.metrics.delivered,0)
 assert.equal(s.extra.profiles,null)
 assert.doesNotMatch(JSON.stringify(data),/private-label/)
 assert.match(page('a'.repeat(32),null,s),/今日请求/)
})
for(const patch of [{project_id:'other'},{version:0},{observed:data.observed-350},{observed:data.observed+55},{raw:'secret'},{counts:{...data.counts,retrieved:1}},{days:[...data.days,...data.days]}]){
 test('reject invalid '+Object.keys(patch)[0],()=>assert.throws(()=>liveSnapshot({...data,...patch})))
}
test('fail closed on service failure',async()=>{
 for(const env of [{},{OPERATIONS:{summary:async()=>{throw Error('missing')}}},{OPERATIONS:{summary:async()=>({})}}])assert.equal(await readLive(env),null)
})
db.close()

import {portfolio} from '../src/summary-projection.ts'
import {keys} from '../.local/gs-admin-v2/contract.mjs'
test('central v1 exact keys, timing and suppression',()=>{
 const sample={...data,health:{...data.health,sources:9,failing:1},counts:{...data.counts,retained:2,delivered:2,retrieved:1,raw:'never'}}
 const result=portfolio(sample)
 assert.deepEqual(result.groups[0].metrics,{checks:9,errors:1,healthy:8,heartbeatAgeSec:null})
 assert.deepEqual(result.groups[1].metrics,{dailyRequests:7,subscriptions:0,cancelled:0,delivered:null,retrieved:null})
 assert.equal(portfolio(sample,(data.observed+301)*1000).groups.length,0)
 assert.equal(portfolio({...sample,project_id:'other'}).groups.length,0)
 for(const g of result.groups)for(const key of Object.keys(g.metrics))assert.ok(keys.includes(key)&&!/Cents|quota|used|remaining/.test(key))
 assert.doesNotMatch(JSON.stringify(result),/never|private-label/)
})
