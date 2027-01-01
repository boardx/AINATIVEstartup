import test from 'node:test'
import assert from 'node:assert/strict'
import {researchDiff} from '../public/decision-diff.js'

const company=slug=>({company:{slug,name:slug,website:'https://'+slug+'.example/',
  summary:'核对退款申请',source:'https://'+slug+'.example/source',checked:'2026-10-01',
  funding:2000000,round:'A 轮',announced:'2025-08-01',fundingUrl:'https://'+slug+'.example/a'}})
function report(){
  return {query:'为跨境电商复核退款，如何收费？',scope:'YC / 2025',sector:'support',subject:null,count:240,
    time:'2026-12-01T10:00:00Z',engine:'rules',matches:[company('one'),company('two')],
    founder:{version:1,context:{task:'订单退款',buyer:'跨境电商',buyerKnown:true,ready:true},
      market:{scope:'YC / 2025 · 客户服务',revision:'old',checked:'2026-11-30',pool:20,comparable:3,knownFunding:1,
        signals:[{title:'业务动态',url:'https://one.example/news',detail:'上架退款助手',date:'2026-09-08'}]},
      choices:[{key:'fit',order:['service','product']}],
      paths:[{id:'service',title:'先卖交付',offer:'退款建议单',stop:'未能复购',milestones:[{period:'首月',gate:'一笔验收单'}]},
        {id:'product',title:'试做产品',offer:'人工审核工具'}],
      trends:[{id:'tools',title:'工具调用',publisher:'机构',date:'2026-10-02',url:'https://source.example/tools',
        observation:'工具调用要求授权',scenario:'测试假设'}]}}
}
function freeze(value){
  if(value&&typeof value==='object')Object.values(Object.freeze(value)).forEach(freeze)
  return value
}
const find=(r,re)=>r.items.find(i=>re.test(i.title))

test('Rejects missing, ambiguous and unlike snapshots before assessing changes',()=>{
  const a=report()
  for(const edit of [b=>{b.query+='另一个行业'},b=>{b.scope='YC / 2024'},b=>{b.subject='Another'},
    b=>{b.sector='finance'},b=>{b.founder.market.scope='全球'},b=>{b.founder.context.task='发票处理'},
    b=>{b.founder.context.buyer='诊所'},b=>{b.founder.context.ready=false},b=>{b.founder.version=2},
    b=>{b.founder=null},b=>{b.scope=undefined},b=>{b.matches=null},b=>{b.matches.push(b.matches[0])},
    b=>{b.matches=[{company:{name:'同名'}}]}]){
    const b=report()
    edit(b)
    const out=researchDiff(a,b)
    assert.equal(out.comparable,false,edit.toString())
    assert.ok(out.summary)
    assert.deepEqual(out.items,[])
  }
  assert.equal(researchDiff(null,a).comparable,false)
})

test('Frozen reports do not change, and time, model, recommendations wording and candidate order are not evidence',()=>{
  const a=report(),b=report()
  b.time='2026-12-24T10:00:00Z'
  b.engine='@cf/example'
  b.query='  '+a.query+'\n'
  b.matches.reverse()
  b.matches[0].reason='模型的另一种表述'
  b.founder.market.revision='new'
  b.founder.paths[0].aiNote='补充判断'
  b.founder.trends[0].scenario='不同情景'
  const original=structuredClone(a)
  const out=researchDiff(freeze(a),freeze(b))
  assert.deepEqual(a,original)
  assert.equal(out.comparable,true)
  assert.deepEqual(out.items,[])
  assert.match(out.summary,/未见/)
})

test('Stable IDs separate namesakes. A legacy record can use a unique website host',()=>{
  const a=report(),b=report()
  delete a.matches[0].company.slug
  delete b.matches[0].company.slug
  b.matches[0].company.website='https://www.one.example/'
  b.matches[1]=company('three')
  b.matches[1].company.name='two'
  const result=researchDiff(a,b)
  assert.equal(result.comparable,true)
  assert.equal(find(result,/本次入选/).url,'https://three.example/source')
  assert.equal(find(result,/本次未入选/).url,'https://two.example/source')
  assert.match(result.summary,/1 家新入选.*1 家未再入选.*不能说明.*不能证明市场增长/)
  assert.ok(!find(result,/融资记录/))
})

test('Financing compares recorded rounds, preserves nulls and original links, and keeps company edits separate',()=>{
  const a=report(),b=report()
  Object.assign(b.matches[0].company,{funding:3500000,round:'B 轮',announced:'2026-11-25',
    fundingUrl:'https://one.example/b?ref=announcement#funding',checked:'2026-12-02',summary:'支持多次部分退款'})
  b.matches[1].company.funding=null
  const out=researchDiff(a,b)
  const raised=find(out,/one.*历史融资/)
  assert.equal(raised.url,b.matches[0].company.fundingUrl)
  assert.match(raised.detail,/2025-08-01.*2,000,000.*2026-11-25.*3,500,000.*历史单轮/)
  const missing=find(out,/two.*历史融资/)
  assert.match(missing.detail,/未列金额.*不代表零融资/)
  assert.equal(missing.url,a.matches[1].company.fundingUrl)
  assert.match(find(out,/one.*资料/).detail,/多次部分退款.*2026-12-02/)
  assert.equal(find(out,/one.*资料/).url,b.matches[0].company.source)
})

test('At most eight examples cover different categories and retain the full counts',()=>{
  const a=report(),b=report()
  b.matches.pop()
  b.matches.push(...['three','four','five','six','seven'].map(company))
  b.matches[0].company.funding=6000000
  b.matches[0].validation={label:'部分匹配',url:'https://docs.one.example/approval',check:'复核审批权限'}
  b.founder.market.pool=25
  b.founder.market.partial=5
  b.founder.market.signals[0].detail='增加退货标签'
  b.founder.choices[0].order.reverse()
  b.founder.paths[0].milestones[0].gate='两笔验收单'
  b.founder.trends[0].observation='工具权限有新约束'
  const out=researchDiff(a,b)
  assert.equal(out.items.length,8)
  assert.match(out.summary,/5 家新入选.*共 13 项/)
  assert.match(find(out,/样本变化/).detail,/20 → 25/)
  assert.doesNotMatch(find(out,/样本变化/).detail,/部分匹配/)
  assert.equal(find(out,/资料变动/).url,'https://docs.one.example/approval')
  assert.equal(find(out,/技术观察/).url,'https://source.example/tools')
  assert.match(find(out,/排序/).detail,/先卖交付 → 试做产品.*试做产品 → 先卖交付/)
  assert.equal(find(out,/市场资料/).url,'https://one.example/news')
  assert.match(find(researchDiff(a,{...a,founder:{...a.founder,paths:b.founder.paths}}),/路径条件/).detail,/两笔验收单/)
})

test('Unsafe references stay non-clickable without losing the description or disclosing the user question',()=>{
  for(const bad of ['javascript:alert(1)','data:text/html,o','http://example.org/plain','https://user:x@example.org/',
    'https://127.0.0.1/a','https://localhost/x','https://example.org\\@evil.org/','https://evil.example/\ntext',
    'https://example.org/" onload="x','https://example.org:8080/path','https://x.example/a\u202eb']){
    const a=report(),b=report()
    b.matches.push(company('unsafe'))
    b.matches[2].company.source=bad
    b.founder.trends[0].url=bad
    b.founder.market.signals[0].url=bad
    b.matches[1].company.fundingUrl=bad
    const out=researchDiff(a,b)
    assert.equal(out.items.length,4)
    assert.ok(out.items.every(s=>!Object.hasOwn(s,'url')&&s.title&&s.detail))
    assert.ok(!JSON.stringify(out).includes(a.query))
  }
})
