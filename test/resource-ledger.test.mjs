import {test} from 'node:test'
import assert from 'node:assert/strict'
import {simulateLedger} from '../scripts/resource-ledger.mjs'
const row={mode:'synthetic',counter:'research',sequence:1,amount:5,usd:0}
const budget={research:5,database:100}
test('isolated simulation never sends and never sums different units',t=>{
  const trap=t.mock.method(globalThis,'fetch',()=>{throw Error('no network')})
  const result=simulateLedger([row,row,{...row,counter:'database'}],budget)
  assert.equal(result.live,false)
  assert.deepEqual(result.totals,[{counter:'research',unit:'neurons',amount:5},{counter:'database',unit:'rows_read',amount:5}])
  assert.equal(trap.mock.callCount(),0)
})
test('resource projection rejects paid, live, PII, tampering or unbudgeted input',()=>{
  for(const change of [{usd:1},{mode:'live'},{prompt:'sample'},{counter:'customer'},{amount:-1},{amount:NaN},{amount:6},{counter:'compute'}])
    assert.throws(()=>simulateLedger([{...row,...change}],budget))
  assert.throws(()=>simulateLedger([row,{...row,sequence:2}],budget))
  assert.throws(()=>simulateLedger([row,{...row,amount:2}],budget),/conflicting/)
  assert.throws(()=>simulateLedger([row],null))
})
