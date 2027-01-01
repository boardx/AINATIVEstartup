import assert from 'node:assert/strict'
import test from 'node:test'
import {requestedBatches,selectPool} from '../src/scope.ts'
import {ycMore} from '../src/yc-more.ts'

const enrollment=batch=>({program:'Y Combinator (YC)',batch,year:2000+Number(batch.slice(1)),aiBasis:'product'})
const support=ycMore.find(g=>g.key==='support-tickets').companies.map(c=>({
  slug:c.id,cohorts:[enrollment(c.cohort)]
}))

test('a direct batch limit keeps only the two W24 support vendors without a YC marker',()=>{
  for(const query of [
    'Compare tools for triaging customer support tickets only from W24.',
    'Choose support ticket software limited to w24.',
    'Compare support tools, W24 only.',
    '客服工单处理工具只看 W24。','仅限Ｗ２４的客服工单处理公司。','只从 W24 挑选能处理客服工单的公司。',
    '只考虑 W24 的客服工单工具。','客服工单处理工具限定在 W24。'
  ]){
    const {scope,pool}=selectPool(query,support)
    assert.equal(scope,'YC / W24',query)
    assert.deepEqual(pool.map(c=>c.slug).sort(),['open','org-duckie-ai'],query)
    assert.ok(pool.every(row=>row.cohorts.every(c=>c.batch==='W24')))
  }
  assert.deepEqual(selectPool('只选 S24 的客服工单处理公司',support).pool.map(c=>c.slug),['org-parahelp-com'])
})

test('cohort aliases and a deliberately named list preserve the requested set',()=>{
  for(const q of ['W24 cohort','only W24 and S24','仅限 W24、S24','W24 or S24 only']){
    const expected=q==='W24 cohort'?['W24']:['W24','S24']
    assert.deepEqual(requestedBatches(q),expected,q)
  }
  assert.deepEqual(requestedBatches('YC W24, YCS24'),['W24','S24'])
  assert.deepEqual(requestedBatches('only from X25'),['P25'])
  assert.deepEqual(requestedBatches('Y Combinator Spring 2025'),['P25'])
  assert.deepEqual(requestedBatches('a16z SR007'),['SR007'])
  assert.equal(selectPool('YC 2025, W24 only',support).pool.length,0)
})

test('a model number does not imply enrollment or broaden another explicit cohort',()=>{
  for(const q of [
    'Galaxy S25 谈谈竞品','Samsung Galaxy S25 only','仅限 Galaxy S25 的配件。',
    'Only S25 Ultra cases','Compare the S25 and other phones','Compare model W24 only.',
    'Only from W240','只看 WS24','Cases for Galaxy S25 from the same batch'
  ]){
    assert.deepEqual(requestedBatches(q),[],q)
    assert.equal(selectPool(q,support).scope,'',q)
  }
  for(const q of [
    'Compare YC W24 tools for Galaxy S25 users.',
    'Compare tools for Galaxy S25 only from W24.',
    'YC W24 批次中谁能处理 Galaxy S25 的客服工单？'
  ])assert.deepEqual(requestedBatches(q),['W24'],q)
})
