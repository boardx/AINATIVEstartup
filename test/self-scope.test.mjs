import test from 'node:test'
import assert from 'node:assert/strict'
import {selectPool} from '../src/scope.ts'

const company=(year)=>({slug:'yc-'+year,cohorts:[{
  program:'Y Combinator (YC)',batch:'S'+String(year).slice(-2),year,aiBasis:'product'
}]})
const companies=[{slug:'independent'},...[2024,2025,2026].map(company)]
const check=(q,scope,slugs)=>{
  const result=selectPool(q,companies)
  assert.equal(result.scope,scope,q)
  assert.deepEqual(result.pool.map(c=>c.slug),slugs,q)
}
test('the Global Startup founder prompt has a revenue deadline and customer roles, no admission requirement',()=>{
  for(const query of [
    '我们是 Global Startup，给 AI 创业团队的创始人提供 AI 创业公司数据库、竞品监测和投融资情报。用户输入产品、买家和资源，得到有来源的竞品对照、技术趋势和三条商业化路径。产品已上线，有 23309 条公司档案、2149 家精研资料，还没有确认付费客户。单账户订阅每月 199 美元或 1490 美元，暂不投广告。要在 30 天内拿到首单、2027 全年实现 100 万美元收入，应该怎么比较创始人自助订阅、小基金和孵化器研究负责人、从竞品研究试单到持续复查这三条路径？为什么，如何验收和改变方向？',
    '给孵化器的研究负责人做竞品分析，2027 年目标收入一百万。',
    'How do we sell startup research to accelerator research leads and reach $1M by 2027?'
  ])check(query,'',companies.map(c=>c.slug))
})
test('business dates do not filter a named programme or conflict with an explicit batch',()=>{
  const allYC=['yc-2024','yc-2025','yc-2026']
  for(const q of [
    '参考 YC 企业，计划在 2027 年推出新产品',
    '与 YC 公司比较，截至 2026 年底还没有客户，2027 年收入目标 100 万美元',
    '比较 YC 项目，如何实现 2027 年 100 万美金收入？',
    '比较 YC 项目，2027–2028 年营收目标是多少？',
    'Compare YC companies. Our revenue goal is $1M by the end of 2027.',
    'As of 2026, how should we compete with YC companies? Revenue plan for 2027.',
    'Which YC startups can help hit our 2027 ARR target?'
  ])check(q,'YC',allYC)
  check('比较 YC S25 公司，要在 2027 年实现回款。','YC / S25',['yc-2025'])
})
test('repeated dates, years, lists, seasons and ranges keep explicit enrolment limits',()=>{
  for(const q of [
    'YC 2025 年入选的项目值得参考吗？2027 全年实现 100 万美元收入。',
    '目标是 2027 年实现 100 万，分析 YC 2025 的对手。',
    '孵化器研究负责人怎么分析 YC 2025 的公司？计划 2027 年发布。',
    'Compare YC 2025 tools. We plan to launch in 2027.',
    'YC 2025 cohort, aiming for $1M in 2027.',
    'Compare YC 2025 companies to achieve $1M by winter 2027.',
    'YC 2025 入营的公司，2025 年底和 2027 年底的营收目标',
    '计划对标 2025 年入选 YC 的公司，做到 2027 年 100 万美元收入。'
  ])check(q,'YC / 2025',['yc-2025'])
  check('YC 2024 与 2026，目标是 2027 年盈利','YC / 2024 / 2026',['yc-2024','yc-2026'])
  check('2024 至 2026 年入选 YC 的公司，2027 年计划回款','YC / 2024 / 2025 / 2026',['yc-2024','yc-2025','yc-2026'])
  check('YC 2024 至 2026 年底，规划 2027 年营收目标','YC / 2024 / 2025 / 2026',['yc-2024','yc-2025','yc-2026'])
  check('YC 2025 年夏季入选，2027 年底前要盈利','YC / 2025 / S25',['yc-2025'])
  check('Compare YC 2025 revenue tools for our 2027 targets','YC / 2025',['yc-2025'])
  check('YC 2027 年的产品','YC / 2027',[])
  check('Comparing YC 2027 cohort companies.','YC / 2027',[])
  check('YC 2025 年入营，W24 only','YC / 2025 / W24',[])
})
