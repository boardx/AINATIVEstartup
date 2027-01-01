import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {caseEvidence} from '../src/acquisition.ts'
import {advise} from '../src/advisor.ts'
import {competitorCheck} from '../src/founder-competitors.ts'
import {selectPool} from '../src/scope.ts'
import {catalog} from '../src/store.ts'

const refunds='我们是两人创业团队，想为跨境电商做 AI 客服，协助核对退货与退款。还没有客户，希望三个月内拿到首单。先做产品还是服务？'
const startup='想做一个 AI 创业公司数据库，跟踪融资动态。该从哪里切入？'
const gorgias={slug:'gorgias',name:'Gorgias',origin:'curated',website:'https://www.gorgias.com',sector:'support',
  source:'https://www.gorgias.com/about-us',summary:'为电商客服提供工单处理。'}

test('Company identity, source type and explicit refund intent must agree before showing refund documents',()=>{
  const brief=advise(refunds,[gorgias])
  const check=patch=>competitorCheck(refunds,brief,{...gorgias,...patch})
  assert.equal(check({}).url,caseEvidence.refunds[0].source)
  for(const patch of [{slug:'unrelated'},{name:'Other'},{website:'https://gorgias.com.example'},
    {website:'https://x@gorgias.com/'},{source:'javascript:bad'},{currentListing:{name:'Changed'}},
    {inactiveListing:{status:'Inactive'}}]){
    assert.equal(check(patch).label,'待核实')
    assert.equal(check(patch).url,undefined)
  }
  for(const [origin,label] of [['wikidata','开放线索'],['directory','目录线索']]){
    const result=check({origin})
    assert.equal(result.label,label)
    assert.equal(result.url,undefined)
  }
  for(const text of ['只做电商客服工单','只做客服，不涉及退款','做电商客服，不处理退货和退款','合同审查']){
    const result=competitorCheck(text,advise(text,[gorgias]),gorgias)
    assert.equal(result.url,undefined)
    assert.doesNotMatch(result.check,/30 美元|25 美元/)
  }
})

const path=new URL('../exports/venturescope.sqlite',import.meta.url)
test('Both founder samples separate complete task overlap, partial coverage, adjacent products and unreviewed leads',{
  skip:!existsSync(path)&&process.env.GS_MATCH_SNAPSHOT!=='1'
},async t=>{
  const db=new DatabaseSync(path,{readOnly:true})
  t.after(()=>db.close())
  const rows=await catalog({prepare:sql=>({all:async()=>({results:db.prepare(sql).all()})})})
  function check(query){
    const brief=advise(query,selectPool(query,rows).pool)
    const results=brief.matches.map(({company:c})=>[c.name,competitorCheck(query,brief,c)])
    assert.equal(new Set(results.map(([,r])=>r.check)).size,results.length)
    return Object.fromEntries(results)
  }
  const startups=check(startup)
  assert.deepEqual(Object.fromEntries(Object.entries(startups).map(([name,r])=>[name,r.label])),{
    Dealroom:'同任务候选',Tracxn:'同任务候选',Crunchbase:'部分匹配',Harmonic:'部分匹配',
    Trissino:'相邻产品','Extruct AI':'相邻产品'
  })
  for(const [name,result] of Object.entries(startups)){
    const c=rows.find(p=>p.name===name)
    assert.equal(result.url,c.source)
    assert.match(result.check,/10 家公司/)
    assert.equal(competitorCheck(startup,advise(startup,[c]),{...c,source:'https://elsewhere.example/'}).url,undefined)
  }
  assert.match(startups.Tracxn.check,/单轮.*累计/)
  assert.match(startups.Harmonic.check,/买家.*工作流程/)
  const support=check(refunds)
  assert.equal(support['REP AI'].label,'开放线索')
  assert.equal(support.Decagon.label,'相邻产品')
  for(const [group,results] of [['refunds',support],['coding',check('自动代码审查')],['contracts',check('企业法务做合同审查')]]){
    for(const {name,summary,source} of caseEvidence[group]){
      const result=results[name]
      assert.equal(result.label,'同任务候选',name)
      assert.equal(result.url,source)
      assert.ok(result.check.startsWith(summary))
      assert.ok(result.check.endsWith('？'))
      if(group==='refunds')assert.match(result.check,/模拟订单.*50 美元.*30 美元.*25 美元/)
    }
  }
})
