import test from 'node:test'
import assert from 'node:assert/strict'
import {merge} from '../scripts/merge.mjs'
import {acquisition, caseEvidence, caseEvidenceChecked, decisionFor} from '../src/acquisition.ts'
import {englishCandidates} from '../src/buyer.ts'

// Pin the reviewed publisher and the two decision-critical distinctions for
// each scenario. These are offline regression tests, not live vendor checks.
const scenarios = {
  refunds: ['Check Shopify refund approvals', {
    Gorgias: ['docs.gorgias.com', /单笔上限/, /per refund/i],
    'Minimal AI': ['gominimal.ai', /交易.*状态/, /transaction status/i],
    'Yuma AI': ['yuma.ai', /人工/, /escalates/i]
  }],
  contracts: ['Compare AI contract review', {
    LegalOn: ['www.legalontech.com', /严重程度/, /severity/i],
    Luminance: ['www.luminance.com', /核对清单/, /checklist/i],
    'General Legal': ['general.legal', /律师.*审核全文/, /lawyer reviews the full/i]
  }],
  coding: ['Compare code review tools', {
    'CodeAnt AI': ['docs.codeant.ai', /文件匹配模式/, /file patterns/i],
    CodeRabbit: ['docs.coderabbit.ai', /路径过滤器/, /path filters/i],
    Greptile: ['www.greptile.com', /感叹号/, /exclamation mark/i]
  }]
}

const {records} = merge()
for (const [slug, [query, expected]] of Object.entries(scenarios)) {
  test(`Chinese and English ${slug} evidence shares the same nine-vendor review date and sources`, async () => {
    const html = await acquisition('/research/'+slug).text()
    const {matches} = englishCandidates(query, records)
    assert.equal(matches.length, 3)
    assert.equal(decisionFor(Object.keys(expected)).checked, caseEvidenceChecked)
    assert.ok(html.includes(`<time datetime="${caseEvidenceChecked}">`))
    for (const [name,[host,zh,en]] of Object.entries(expected)) {
      const item = caseEvidence[slug].find(c=>c.name===name)
      const row = matches.find(m=>m.company.name===name).company
      assert.equal(new URL(item.source).origin, 'https://'+host)
      assert.ok(html.includes(`href="${item.source}"`))
      assert.equal(row.source, item.source)
      assert.equal(row.checked, caseEvidenceChecked)
      assert.match(item.summary, zh)
      assert.match(row.summary, en)
      if (name==='CodeAnt AI') {
        assert.match(row.source,/\/pull_request\/customize\/rules$/)
        assert.doesNotMatch(row.summary,/enforced through quality gates/i)
      }
    }
  })
}

test('the case review never redates unrelated startup research evidence', () => {
  const historical = records.map(r=>({...r,checked:'2025-01-01'}))
  const {matches} = englishCandidates('Compare startup research tools', historical)
  assert.equal(matches.length, 3)
  for (const {company} of matches) assert.equal(company.checked, '2025-01-01')
})
