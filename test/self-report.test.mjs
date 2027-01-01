import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advise} from '../src/advisor.ts'
import {founderNotes} from '../src/model.ts'
import {founderResearch} from '../src/founder.ts'
import {decisionAlternatives} from '../src/decision-alternatives.ts'
import {founderText} from '../public/founder-export.js'
import {founderView} from '../public/founder.js'
const query='我们是 Global Startup，给 AI 创业团队的创始人提供 AI 创业公司数据库、竞品监测和投融资情报。用户输入产品、买家和资源，得到有来源的竞品对照、技术趋势和三条商业化路径。产品已上线，有 23309 条公司档案、2149 家精研资料，还没有确认付费客户。单账户订阅每月 199 美元或 1490 美元，暂不投广告。要在 30 天内拿到首单、2027 全年实现 100 万美元收入，应该怎么比较创始人自助订阅、小基金和孵化器研究负责人、从竞品研究试单到持续复查这三条路径？为什么，如何验收和改变方向？'
test('A commercial deadline never removes the research universe. Adjacent tools are separate and safe in exports.',async()=>{
  const brief=advise(query,[])
  const f=await founderResearch({},query,brief,[],'')
  const alternatives=decisionAlternatives(query)
  assert.equal(alternatives.length,5)
  assert.match(f.market.summary,/竞品监测/)
  const r={...brief,query,founder:f,alternatives,time:'2026-12-26T08:00:00Z',count:0}
  const body=founderView(r),txt=founderText(r)
  for(const {name,url} of alternatives)for(const s of [body,txt]){assert(s.includes(name));assert(s.includes(url))}
  assert.equal(brief.matches.length,0)
  const hostile={...r,alternatives:[{name:'<script>bad()</script>',url:'javascript:alert(0)',job:'<img onerror=bad()>',checked:'<div>'}]}
  assert.doesNotMatch(founderView(hostile),/<script>|javascript:|<img onerror/)
  assert.doesNotMatch(founderText(hostile),/javascript:/)
})
test('Drop circular AI commentary, preserve observable counterevidence',()=>{
  const notes=founderNotes({service:'如果创业团队有明确的产品方向，先验证他们是否需要决策对照服务，否则先提供一次决策对照服务。',product:'如果用户在第二次立项时仍要手工重建整个名单，就先测试如何复用第一次的筛选依据。'},advise(query,[]))
  assert.deepEqual(Object.keys(notes),['product'])
})
