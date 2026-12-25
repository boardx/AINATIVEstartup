import {test} from 'node:test'
import assert from 'node:assert/strict'
import {merge} from '../scripts/merge.mjs'
import {selectPool} from '../src/scope.ts'
import {advise} from '../src/advisor.ts'
import {readPlan} from '../src/model.ts'
import {domain} from '../src/store.ts'
const {records,memberships}=merge()
const groups=Object.groupBy(memberships,m=>m.domain)
const companies=records.map(c=>({...c,cohorts:groups[domain(c.website)]||[]}))
test('each enrollment links to a company and dated program evidence',()=>{
  const hosts=new Set(companies.map(c=>domain(c.website)))
  assert.equal(hosts.size,companies.length)
  for(const m of memberships) {
    assert(hosts.has(m.domain))
    assert([2024,2025,2026].includes(m.year))
    assert.equal(new URL(m.source).protocol,'https:')
    assert(['product','cohort'].includes(m.aiBasis))
  }
  assert(memberships.length>1000)
  assert(Object.keys(groups).length<memberships.length)
})
test('a16z investments are not evidence of selection in speedrun',()=>{
  const {pool}=selectPool('a16z 的加速器 2026 年入选的客服产品',companies)
  assert(pool.length>0)
  assert(pool.every(c=>c.cohorts.some(m=>m.year===2026&&m.program.startsWith('a16z'))))
  assert(!pool.some(c=>c.slug==='harvey'))
})
test('cohort scope, date range and region apply to the same membership',()=>{
  const {pool}=selectPool('欧洲 2024–2026 孵化器的 AI 创业公司',companies)
  assert(pool.length>100)
  assert(pool.every(c=>c.cohorts.some(m=>m.region==='欧洲'&&m.aiBasis==='product')))
  const yc=selectPool('YC 2025 入选的法律公司',companies)
  assert(yc.pool.length>=50&&yc.pool.every(c=>c.cohorts.some(m=>m.year===2025&&m.program.includes('(YC)'))))
})
test('weak AI evidence and discontinued services do not become recommendations',()=>{
  const ended={...companies[0],event:{text:'产品停止服务'}}
  const weak={...companies[1],cohorts:[{aiBasis:'cohort'}]}
  assert.equal(selectPool('企业软件',[ended,weak]).pool.length,0)
  const {pool}=selectPool('客服',companies)
  assert(pool.length<companies.length)
  assert(!advise('我想为跨境电商做多语言 AI 客服，哪些竞品值得研究？',pool).matches.some(m=>m.company.name==='ChargeMate'))
})
test('model cannot introduce links, unknown competitors, or duplicate candidates',()=>{
  const {pool}=selectPool('跟踪融资动态',companies)
  const r=advise('跟踪融资动态的创业公司数据库',pool)
  assert(r.matches.some(m=>m.company.name==='Harmonic'))
  const p={...r.strategy,priority:[2,2,0,-1,9000],matches:['invented']}
  const next=readPlan(p,r)
  assert.equal(next.matches.length,r.matches.length)
  assert.equal(next.matches[0].company,r.matches[1].company)
  assert.throws(()=>readPlan({...p,workflow:'这条不能作为模型操作建议 https://example.org'},r))
  assert.throws(()=>readPlan({},r))
})
test('a generated claim about a competitor cannot replace the evidence-based position',()=>{
  const r=advise('电商客服',companies)
  const p={...r.strategy,position:'区别于 Gorgias 的是支持更多小语种，现有方案无法有效解决。'}
  assert.equal(readPlan(p,r).strategy.position,r.strategy.position)
  const scoped=selectPool('a16z speedrun 批次里有哪些产品',companies)
  assert(scoped.pool.length && scoped.pool.every(c=>c.cohorts.some(m=>m.program==='a16z speedrun')))
})
