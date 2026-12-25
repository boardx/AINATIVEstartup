import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { advise } from '../src/advisor.ts'

const companies = ['verified', 'portfolio'].flatMap(file =>
  JSON.parse(readFileSync(new URL('../data/' + file + '.json', import.meta.url), 'utf8')))
const names = result => result.matches.map(m => m.company.name)
const direct = result => result.matches.filter(m => m.kind === 'direct').map(m => m.company.name)

test('ecommerce support ranks actual store workflows ahead of generic support', () => {
  const r = advise('我想为跨境电商做多语言 AI 客服，哪些竞品值得研究？', companies)
  assert.equal(r.sector, 'support')
  assert.deepEqual(direct(r).slice(0, 2), ['Gorgias', 'Yuma AI'])
  assert.ok(r.matches.some(m => m.kind === 'adjacent' && /未明确覆盖/.test(m.reason)))
  assert.match(r.strategy.workflow, /人工/)
  assert.match(r.strategy.experiment, /\d+/)
  assert.match(r.strategy.position, /Gorgias/)
})

test('contract review outranks broad legal platforms and explains partial matches', () => {
  for (const q of ['面向小型律所的 AI 合同审查工具，如何差异化？', 'AI contract review tools for law firms']) {
    const r = advise(q, companies)
    assert.equal(r.sector, 'legal')
    assert.deepEqual(names(r).slice(0, 2), ['LegalOn', 'Luminance'])
    assert.ok(!direct(r).includes('Harvey'))
    assert.match(r.strategy.workflow, /律师/)
  }
})

test('a task takes priority over a buyer and unrelated sectors', () => {
  const r = advise('做一款帮销售团队自动跟进线索的 AI 助手，怎么切入？', companies)
  assert.equal(r.sector, 'sales')
  assert.ok(direct(r).includes('11x'))
  assert.ok(direct(r).includes('Artisan'))
  assert.ok(r.matches.length <= 6)
  const coding = advise('medical coding assistant', companies)
  assert.equal(coding.sector, 'health')
  assert.ok(direct(coding).includes('Nabla'))
  assert.ok(!names(coding).includes('Cursor'))
})

test('explicit focus and inferred named entities exclude self and related brands', () => {
  const parent = { ...companies[0], slug: 'wd-test', name: 'Anysphere, Inc.', sector: 'coding', summary: 'AI code editor' }
  const all = [...companies, parent]
  const byQuestion = advise('Cursor 有哪些竞品？', all)
  const bySlug = advise('分析竞品', all, 'cursor')
  assert.equal(byQuestion.subject, 'Cursor')
  assert.deepEqual(byQuestion, bySlug)
  assert.equal(names(bySlug)[0], 'Replit')
  assert.ok(!names(bySlug).includes('Cursor'))
  assert.ok(!names(bySlug).includes(parent.name))
  assert.equal(advise('open source coding alternatives', all).subject, null)
  assert.equal(advise('11x 的竞品有哪些', all).subject, '11x')
})

test('funding intelligence finds company databases and separates adjacent use cases', () => {
  for (const q of ['建立一个数据库搜集所有 AI 创业公司，追踪融资情况', 'AI startup database for tracking funding']) {
    const r = advise(q, companies)
    assert.equal(r.sector, 'research')
    for (const n of ['Harmonic', 'Dealroom', 'Crunchbase', 'Tracxn']) assert.ok(direct(r).includes(n))
    assert.ok(!names(r).includes('Glean'))
    assert.match(r.strategy.workflow, /融资公告/)
    assert.match(r.strategy.pivot, /提醒/)
  }
})

test('candidate evidence needs a shared workflow and retains provenance', () => {
  const loose = { ...companies[0], name: 'Unrelated', slug: 'wd-demo', summary: 'AI studio · code review' }
  const specific = { ...loose, name: 'Review tool', slug: 'wd-specific', summary: 'AI code review for pull requests' }
  const editorial = companies.find(c => c.name === 'Qodo')
  const r = advise('代码审查', [specific, loose, editorial])
  assert.deepEqual(direct(r), ['Qodo', 'Review tool'])
  assert.match(r.matches[1].reason, /待核实/)
})

test('insufficient evidence does not fabricate rivals or unsupported company facts', () => {
  for (const q of ['AI 原生企业', 'AI agent', '让农场节约灌溉用水', '']) {
    const r = advise(q, companies)
    assert.equal(r.sector, 'other')
    assert.deepEqual(r.matches, [])
    assert.match(r.strategy.position, /补充/)
  }
  const empty = advise('合同审查', [])
  assert.equal(empty.sector, 'legal')
  assert.deepEqual(empty.matches, [])
  assert.match(empty.strategy.position, /缺少可靠对照/)
})

test('ranking is deterministic across input order and unaffected by funding amounts', () => {
  const q = 'AI 编程助手'
  const before = advise(q, companies)
  const after = advise(q, companies.toReversed().map(c => ({ ...c, funding: null })))
  assert.deepEqual(names(before), names(after))
  assert.deepEqual(before.strategy, after.strategy)
  for (const match of before.matches) assert.ok(companies.includes(match.company))
})

test('specific workflows change the proposed experiment within a sector', () => {
  const review = advise('AI code review', companies)
  const builder = advise('产品经理用无代码建站', companies)
  assert.equal(review.sector, builder.sector)
  assert.match(review.strategy.experiment, /缺陷/)
  assert.match(builder.strategy.experiment, /原型/)
  assert.match(advise('语音合成', companies).strategy.workflow, /授权的声音/)
})

test('a company mentioned as a buyer does not turn a code repository into a startup database', () => {
  const r = advise('为创业公司的代码库生成代码', companies)
  assert.equal(r.sector, 'coding')
  assert.ok(direct(r).includes('Cursor'))
  assert.equal(advise('为创业者分析竞品的产品', companies).sector, 'research')
})
