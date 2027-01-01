import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './autonomy-fixture.mjs'
import {currentPolicy,recordStages,closeStages} from '../src/autonomy/stages.ts'
import {scanAllDemand} from '../src/demand.ts'
const stages={core:'ok',demand:'failed',staff:'idle'}
test('R1 disabled, expired, stale, duplicate and revocation protection',async t=>{
 const {DB,db,now,policy}=fixture(t)
 assert.equal(await recordStages(DB,now,stages),undefined)
 policy('site',now-1)
 assert.equal(await currentPolicy(DB,now),null)
 policy()
 assert.throws(()=>db.exec("UPDATE gs_policy SET mode='observe'"))
 assert.throws(()=>db.exec('UPDATE gs_policy SET revision=revision+1,spend_cents=1'))
 assert.equal(await recordStages(DB,now-1234,stages),undefined)
 const r=await Promise.all([recordStages(DB,now,stages),recordStages(DB,now,stages)])
 assert.equal(r.filter(Boolean).length,1)
 const {tick}=r.find(Boolean)
 await closeStages(DB,tick,'failed')
 await closeStages(DB,tick,'applied')
 assert.deepEqual({...db.prepare('SELECT core,demand,staff,strategy FROM gs_stages').get()},{...stages,strategy:'failed'})
 policy('off')
 assert.equal(await currentPolicy(DB,now),null)
})
test('R1 settled provider failures stay distinct from successful operations and idle ticks',async t=>{
 const {DB,now}=fixture(t)
 const providers={a:async()=>[],b:async()=>{throw Error('stalled')}}
 assert.equal(await scanAllDemand(DB,now,providers),'partial')
 assert.equal(await scanAllDemand(DB,now,providers),'idle')
 assert.equal(await scanAllDemand(DB,now,{c:async()=>[]}), 'ok')
 assert.equal(await scanAllDemand(DB,now,{d:providers.b}),'failed')
})
test('R1 corrupted expiry or replayed policy cannot activate a case',t=>{
 const {db,policy}=fixture(t)
 policy()
 for(const sql of ["UPDATE gs_policy SET expires='bad',revision=3","DELETE FROM gs_policy",
 "REPLACE INTO gs_policy VALUES(1,1,'site',9999999999,0)"])assert.throws(()=>db.exec(sql))
 assert.equal(db.prepare('SELECT revision FROM gs_policy').get().revision,2)
})
