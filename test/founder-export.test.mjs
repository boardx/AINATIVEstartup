import test from 'node:test'
import assert from 'node:assert/strict'
import {founderText} from '../public/founder-export.js'

// Synthetic report in app.js format. No customer, live catalogue or inference call.
const titles = {service:'试做交付', partner:'联合销售', product:'独立产品'}
const ids = Object.keys(titles)
function sample() {
  const paths = ids.map((id,i) => ({
    id, title:titles[id], offer:'样例交付'+i, why:'选择理由'+i, tradeoff:'具体代价'+i,
    stop:'切换条件'+i, moveTo:ids[(i+1)%3], trendId:'t'+(i%2),
    milestones:[1,2,3].map(j=>({period:'第'+j+'阶段',action:'执行'+i+j,gate:'通过标准'+i+j}))
  }))
  const choices = ['fit','revenue','control','reach'].map((key,i)=>({
    key,label:'偏好'+i,why:'排序依据'+i,condition:'适用条件'+i,
    order:[ids[i%3],ids[(i+2)%3],ids[(i+1)%3]]
  }))
  const trends = [0,1].map(i=>({
    id:'t'+i,title:'技术趋势'+i,publisher:'发布方'+i,date:'2026-01-0'+(i+1),
    url:'https://source.example/trend/'+i,observation:'已知事实'+i,scenario:'可能情景'+i,
    implication:'假设的影响'+i,watch:'需要跟踪'+i,sectors:['support']
  }))
  const company = {
    name:'样例甲',summary:'单据自动核验',source:'https://source.example/company',
    website:'https://example.org/',checked:'2026-02-01',round:'A 轮',funding:1234567,
    fundingUrl:'https://source.example/round',announced:'2025-11-15',
    cohorts:[{program:'示例项目',year:2025,batch:'S25',source:'https://source.example/company',proof:'https://source.example/proof'}]
  }
  return {
    time:'2026-12-26T02:55:32.000Z',engine:'rules',fallback:'quota',count:123,scope:'示例项目',
    query:'两人团队如何给小商户做核验？\n'+'预算有限。'.repeat(100)+'能先收费吗？',subject:'样例目标',
    matches:[
      {company,kind:'direct',reason:'同一任务'},
      {company:{name:'样例乙',summary:'提取收据',source:'https://source.example/other',funding:null},kind:'adjacent',reason:'相关任务'}
    ],
    strategy:{position:'先做核验',workflow:'核验并留痕',experiment:'随机分组测试',pivot:'缩窄至单据提取'},
    founder:{
      version:1,headline:'先观察一批',conclusion:'先用人工比对',unknown:'是否有真实需求？',aiUsed:false,
      context:{task:'核验',buyer:'小商户',buyerKnown:true,stage:'pilot',ready:true,
        signals:[{key:'small',label:'团队约束',quote:'两人团队'}],questions:['谁来复核？']},
      market:{revision:'rev-2026-02',checked:'2026-02-02',scope:'示例项目 · 财务',pool:52,comparable:6,knownFunding:1,
        summary:'样本中的竞争观察',limitation:'缺失不等于零',signals:[
          {title:'样例甲 · 产品资料核对',detail:company.summary,url:company.source,date:company.checked},
          {title:'业务动态',detail:'新增税号字段',url:'https://source.example/news',date:'2025-10-09'}
        ]},
      paths,choices,trends,
      design:{input:'授权记录',ai:'抽取并比对',approval:'财务确认',feedback:'记录误差'},
      economics:{unit:'每份合格交付',formula:'到账减履约成本',metric:'核验分钟数',counter:'漏报件数'}
    }
  }
}
function includesAll(result, items) {
  for (const item of items) assert.ok(result.includes(item), 'missing '+item)
}

test('unsupported and legacy snapshots defer to the original exporter',()=>{
  for (const value of [null,undefined,{}, {founder:null},{founder:{}},{founder:{version:1}}, {founder:{...sample().founder,version:2}}]) {
    assert.equal(founderText(value),'')
  }
})

test('exports the complete saved decision, every preference and gate, and only the referenced URLs once',t=>{
  const network=t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected request'))
  const r=sample(), f=r.founder, original=structuredClone(r)
  const out=founderText(r)
  assert.equal(out,founderText(r))
  assert.deepEqual(r,original)
  assert.equal(network.mock.callCount(),0)
  includesAll(out,[r.time,r.query,r.subject,f.headline,f.conclusion,f.unknown,'目标客户　小商户','试点','团队约束　两人团队','谁来复核？',
    f.market.revision,f.market.checked,f.market.scope,f.market.summary,f.market.limitation,'123 家','52 家','6 家','1 家',
    '规则分析','模型额度已用完','样例甲','直接竞品候选','同一任务','样例乙','相邻产品','相关任务','提取收据','S25',
    '$1,234,567','A 轮','2025-11-15','历史单轮','美元','负责人 ____','下次复盘日期 ____','实际结果 ____','停止门槛 ____',
    ...Object.values(f.design),...Object.values(f.economics),...Object.values(r.strategy)])
  for (const signal of f.market.signals) includesAll(out,Object.values(signal))
  for (const {id,sectors,...fields} of f.trends) includesAll(out,Object.values(fields))
  for (const p of f.paths) {
    includesAll(out,[p.title,p.offer,p.why,p.tradeoff,p.stop,'触发后转向　'+titles[p.moveTo],
      '相关趋势　'+f.trends.find(t=>t.id===p.trendId).title])
    for (const s of p.milestones) includesAll(out,[s.period+'　'+s.action,s.gate])
  }
  for (const c of f.choices) includesAll(out,[c.label+'　'+c.order.map(id=>titles[id]).join(' → '),c.why,c.condition])
  assert.equal(out.split('单据自动核验').length,2)
  const urls=out.match(/https:\/\/\S+/g)
  assert.equal(urls.length,8)
  assert.equal(new Set(urls).size,urls.length)
  includesAll(out,['[1] https://source.example/company','https://source.example/round','https://source.example/proof'])
  assert.doesNotMatch(out,/undefined|null|NaN|\[object Object\]|Workers AI|\$0\b/)
})

test('model participation is separate for route notes and strategy, and untrusted references stay out',()=>{
  const r=sample()
  r.founder.paths[0].aiNote='如果能取得授权，再抽查。'
  r.matches[1].company.documentation='javascript:alert(1)'
  r.matches[1].company.website='https://secret@example.org/private'
  r.matches[1].company.fundingUrl='https://example.org/unpriced'
  r.engine='@cf/meta/example'
  r.fallback=''
  const strategy=founderText(r)
  assert.match(strategy,/竞品排序与验证建议　Workers AI/)
  assert.doesNotMatch(strategy,/如果能取得授权|javascript:|secret@|unpriced/)
  r.engine='rules'
  r.fallback='unavailable'
  r.founder.aiUsed=true
  const notes=founderText(r)
  includesAll(notes,['模型暂不可用','Workers AI 补充判断　如果能取得授权，再抽查。'])
})

test('unclear questions disclose assumptions and unavailable snapshots without creating candidates or paths',()=>{
  const r=sample(), f=r.founder
  Object.assign(f,{paths:[],choices:[],trends:[],headline:'先补充目标客户',conclusion:'信息不足，请补充具体任务。'})
  Object.assign(f.context,{buyerKnown:false,stage:'unknown',ready:false})
  Object.assign(f.market,{signals:[],pool:0,comparable:0,knownFunding:0,revision:'',checked:''})
  r.matches=[]
  const out=founderText(r)
  includesAll(out,['假设客户　小商户','谁来复核？','数据版本　未提供','资料核对日期　未提供','信息不足','0 家','不足以确定竞品'])
  assert.doesNotMatch(out,/触发后转向|决策偏好排序|【引用链接】|单位经济性|AI 技术流程|\$0|undefined|NaN/)
})

test('the advisory API shape exports in current preference order, with historical funding distinct from directory coverage', async()=>{
  const {advise}=await import('../src/advisor.ts')
  const {founderResearch}=await import('../src/founder.ts')
  const query='已有两家客户，可使用脱敏合同样本，想为小型律所做合同审查。'
  const pool=[{name:'测试产品甲',slug:'demo',sector:'legal',website:'https://example.org/',
    origin:'curated',source:'https://example.org/info',checked:'2025-01-20',summary:'提供合同审查、合同风险分析。'}]
  const db={prepare:()=>({bind:()=>({all:async()=>({results:[{revision:'test-snapshot',checked:'2026-01-01'}]})})})}
  const brief=advise(query,pool)
  const founder=await founderResearch(db,query,brief,pool,'')
  const report={...brief,query,founder,engine:'rules',fallback:'local',count:pool.length,time:'2026-12-26T04:00:00.000Z'}
  const copy=structuredClone(report), out=founderText(report)
  assert.deepEqual(report,copy)
  assert.equal(founder.paths.length,3)
  const preferred=founder.paths.find(p=>p.id===founder.choices[0].order[0])
  includesAll(out,['test-snapshot','1. '+preferred.title,founder.market.summary,founder.market.limitation,
    founder.choices[0].why,...preferred.milestones.map(m=>m.action)])
  assert(!out.includes(brief.strategy.position),'avoid suggesting a second conflicting experiment')
  assert.equal(out.split(founder.choices[0].why).length,2)
  assert.equal(out.match(/  继续条件　/g)?.length,9)
})
