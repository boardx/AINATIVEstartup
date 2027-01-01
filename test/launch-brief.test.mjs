import {test} from 'node:test'
import assert from 'node:assert/strict'
import {launchPlan,launchPreview,launchText} from '../public/launch-brief.js'
import {caseEvidence,caseEvidenceChecked} from '../src/acquisition.ts'
import {productGroups} from '../src/reviewed-products.ts'
import {reviewed} from '../src/buyer.ts'

const item=matches=>({
  status:'delivered',question:'PRIVATE-QUESTION',receipt:{usd:1234567},
  report:{matches,strategy:{
    position:'访谈一名真正承担验收责任的人。',
    experiment:'核对 15 份脱敏样本，记录回复耗时。',
    pivot:'如果复核耗时反而增加就先暂停。'
  }}
})
const curated=names=>names.map((name,i)=>({name,summary:reviewed[name][0],source:'https://example.org/'+i}))
const examples=[
  ...Object.values(caseEvidence).map(rows=>rows.map(r=>({...r,checked:caseEvidenceChecked}))),
  ...productGroups.map(g=>g.companies.map(r=>({...r,source:r.profile,documentation:r.source}))),
  curated(['Extruct AI','Trissino','Harmonic']),curated(['Harmonic','Crunchbase','Dealroom'])
]

test('Three sourced alternatives per topic, each with a distinct question in current list order',()=>{
  assert.equal(examples.length,10)
  for(const matches of examples){
    const reversed=[...matches].reverse()
    const html=launchPreview(reversed)
    assert.match(html,/三家候选的核对重点/)
    assert.match(html,/下次复查/)
    assert.equal((html.match(/scope="row"/g)??[]).length,3)
    assert.equal(new Set([...html.matchAll(/<\/span>(.*?)<\/td>/g)].map(m=>m[1])).size,3)
    let prev=-1
    for(const row of reversed){
      const i=html.indexOf('>'+row.name+' ↗')
      assert(i>prev,row.name)
      prev=i
      assert(html.includes(new URL(row.documentation||row.source).href))
      assert(launchText(item(matches)).includes(row.summary))
    }
  }
})

test('Delivered plan and download share the same four checkpoints, pricing test and saved strategy',()=>{
  const brief=item(caseEvidence.refunds)
  const before=structuredClone(brief)
  for(const content of [launchText(brief),launchPlan(brief)]){
    for(const bit of ['30 天竞品决策书','客服主管','售后复盘会','按复核完成的异常订单','拒绝理由','停止当前方案',
      '真实付费','再次使用','交付成本',...Object.values(brief.report.strategy)])assert(content.includes(bit),bit)
    assert.deepEqual([...content.matchAll(/第 (\d+) 天/g)].map(m=>m[1]),['1','7','14','30'])
    assert.doesNotMatch(content,/PRIVATE-QUESTION|1234567|自动付款|已获得|已成交|Workers AI/)
  }
  assert.deepEqual(brief,before)
})

test('Mixed shortlists stay generic and cannot silently inherit a buyer or fee from one company',()=>{
  const mixed=[caseEvidence.coding[0],caseEvidence.contracts[1],caseEvidence.refunds[2]]
  for(const output of [launchText(item(mixed)),launchPreview(mixed),launchPlan(item(mixed))]){
    assert.match(output,/通用/)
    assert.doesNotMatch(output,/客服主管|按活跃仓库|合同初审|法务经理/)
  }
})

test('Reject incomplete evidence, duplicate names, dangerous source URLs and pending deliveries',()=>{
  const [a,b,c]=caseEvidence.coding
  for(const invalid of [null,{},[a,b],[a,b,c,a],[a,b,null],[a,b,{...c,name:'  CODERABBIT '}],
    [a,b,{...c,summary:' '}],[a,b,{...c,summary:'a'.repeat(641)}],
    ...['javascript:alert()','https://user:secret@test.com','//example.org','https://ex.com/\n','https://ex.com/" onclick="a'].map(source=>[a,b,{...c,source}])]){
    assert.equal(launchPreview(invalid),'')
    assert.equal(launchPlan(item(invalid)),'')
    assert.equal(launchText(item(invalid)),'')
  }
  for(const status of ['waiting','queued','failed','expired']){
    const pending={...item(caseEvidence.contracts),status}
    assert.equal(launchPlan(pending),'')
    assert.equal(launchText(pending),'')
  }
})

test('Treat names and summaries as text, only use safe sources, omit malformed strategy fields',()=>{
  const first={name:'<img src=x>\u202e',summary:'A & B <a> "link"',checked:'<script>',
    documentation:'javascript:bad',source:'https://example.org/?a=1&b=2'}
  const rows=[first,...caseEvidence.coding.slice(1)]
  const brief=item(rows)
  brief.report.strategy.position='<script>evil</script>'
  brief.report.strategy.experiment='z'.repeat(321)
  for(const content of [launchPreview(rows),launchPlan(brief)]){
    assert.match(content,/&lt;img src=x&gt;/)
    assert.match(content,/A &amp; B &lt;a&gt; &quot;link&quot;/)
    assert.match(content,/href="https:\/\/example\.org\/\?a=1&amp;b=2"/)
    assert.doesNotMatch(content,/<script|<img|javascript:|evil|\u202e|z{25}|style=/i)
  }
})
