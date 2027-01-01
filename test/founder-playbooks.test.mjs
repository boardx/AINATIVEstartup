import test from 'node:test'
import assert from 'node:assert/strict'
import {sectors} from '../src/types.ts'
import {advise} from '../src/advisor.ts'
import {founderPlaybook} from '../src/founder-playbooks.ts'

const fields='job deliverable input ai approval feedback partner asset metric counter costUnit'.split(' ').sort()
const base=[
  ['coding','AI 编程助手','补丁'],['legal','合同审查','条款'],['support','客服工单分流','工单'],
  ['health','门诊病历整理','病历'],['sales','销售跟进线索','跟进'],['voice','AI 电话预约助手','预约'],
  ['infra','模型推理平台','版本对照'],['research','竞品监测','竞品'],['finance','会计对账','平账'],
  ['creative','营销文案','文案'],['operations','流程自动化','交接'],['education','批改作业','练习'],['other','做点新东西','试做']
]
const cases=[
  ['coding','代码审查','审查清单','PR review'],['coding','自动生成单元测试','测试包','unit tests'],
  ['support','跨境电商售后','退款建议单','Shopify returns'],['support','接听电话的 AI 客服','转接单','voice support'],
  ['voice','语音转写','转写稿','speech-to-text'],['voice','语音合成','配音','text-to-speech'],
  ['voice','餐厅语音点餐','待确认订单','restaurant voice assistant'],
  ['finance','自动处理供应商发票','三单差异','invoice processing'],['finance','保险理赔','补件','insurance claims'],
  ['finance','信贷审核','差异清单','loan application'],['legal','诉讼卷宗','事件表','litigation'],
  ['health','医疗编码','编码疑点','medical coding'],['health','门诊改约','预约','patient scheduling'],
  ['research','企业内部知识检索','答复草稿','enterprise search'],['research','追踪融资','融资事件','funding data'],
  ['research','用创业公司数据库和融资情报为创始人提供战略指导','商业战略简报','strategic guidance for founders using startup funding data'],
  ['research','跟踪融资动态，帮创始人分析竞品','每周竞品与融资变动简报','track competitors and funding for founders'],
  ['other','停车场无人值守，用 AI 识别车辆','车辆核验单','vehicle recognition for unattended parking'],
  ['research','用户访谈','需求表','customer interviews'],['other','用户模拟测试','访谈提纲','synthetic users'],
  ['other','工业询价转报价','报价草单','industrial quotes'],['operations','仓库拣货','异常清单','order picking'],
  ['operations','招聘面试','追问提纲','hiring'],['creative','视频剪辑','粗剪样片','video editing'],
  ['education','英语口语','口语练习卡','speaking practice']
]

test('each sector and task has concise, distinct delivery, integration and product details',()=>{
  assert.deepEqual(base.map(([sector])=>sector),sectors)
  const books=[...base,...cases].map(([sector,query,expected,english])=>{
    const book=founderPlaybook(sector,query)
    assert.deepEqual(Object.keys(book).sort(),fields)
    assert.ok(book.deliverable.includes(expected),query)
    if(english)assert.deepEqual(founderPlaybook(sector,english),book,english)
    for(const [field,text] of Object.entries(book)){
      assert.equal(typeof text,'string')
      assert.ok(text.length>=4&&text.length<=38,query+' '+field)
      assert.doesNotMatch(text,/^\s|[\p{P}\s]$|[\r\n<>]|保证|必然|稳赚|利润增长|\d+%/u)
    }
    assert.match(book.partner,/商$/)
    assert.match(book.costUnit,/^每/)
    assert.notEqual(book.metric,book.counter)
    return book
  })
  for(const field of ['job','deliverable','asset'])assert.equal(new Set(books.map(b=>b[field])).size,books.length)
})
test('advisor classifications reach the intended pilot without echoing founder inputs',()=>{
  for(const [sector,q,expected] of cases){
    const selected=advise(q,[]).sector
    const book=founderPlaybook(selected,q+' ＰＲＩＶＡＴＥ－１２３')
    assert.ok(book.deliverable.includes(expected),q+' → '+selected+' → '+book.deliverable)
    assert.doesNotMatch(JSON.stringify(book),/private|ＰＲＩＶＡＴＥ/i)
    assert.deepEqual(book,founderPlaybook(sector,q))
  }
})
test('neighboring workflows keep distinct evidence requirements and approval boundaries',()=>{
  const review=founderPlaybook('coding','review code')
  assert.match(review.input,/差异/)
  assert.match(review.approval,/维护者.*合并/)
  assert.match(review.feedback,/误报.*漏报/)
  assert.match(founderPlaybook('support','客服处理发票咨询工单').deliverable,/工单/)
  assert.match(founderPlaybook('finance','供应商发票').approval,/付款另行审批/)
  assert.match(founderPlaybook('support','电商退款').approval,/主管.*退款金额/)
  for(const sector of ['operations','support','research','infra']){
    const b=founderPlaybook(sector,'企业知识库')
    assert.match(b.ai,/先按权限.*引用原文/)
    assert.match(b.counter,/越权/)
  }
  assert.match(founderPlaybook('health','医疗编码').approval,/医生/)
  assert.match(founderPlaybook('operations','招聘').ai,/不给人选排名/)
  assert.match(founderPlaybook('voice','预约来电').approval,/确认.*锁定/)
  assert.match(founderPlaybook('other','用户模拟').counter,/真实反馈/)
})
test('unknown work stays exploratory and each invocation is independent',()=>{
  const a=founderPlaybook('other','一个想法')
  assert.match(a.approval,/只用样例/)
  assert.deepEqual(founderPlaybook('unmapped',''),a)
  a.approval='changed'
  assert.notEqual(founderPlaybook('other','').approval,a.approval)
  assert.deepEqual(founderPlaybook('coding','ＰＲ　ＲＥＶＩＥＷ'),founderPlaybook('coding','代码评审'))
  assert.match(founderPlaybook('support','我们不做电商退款，只做客服工单分派').deliverable,/工单/)
  assert.match(founderPlaybook('coding','unit tests, not code review').deliverable,/测试包/)
  assert.deepEqual(founderPlaybook('coding','不做代码审查'),founderPlaybook('other',''))
})
test('explicit strategic work takes priority over financing and competitor monitoring',()=>{
  for(const q of ['做创业公司数据库，帮创业者选择商业路径','创业情报和战略路径','投融资与战略指导',
    '分析全球初创公司的融资历史，为创始人制定战略规划','funding intelligence for strategic planning',
    '跟踪竞品和融资动态，帮创业团队比较商业化路径']){
    const b=founderPlaybook('research',q)
    assert.match(b.deliverable,/原始出处.*商业战略/)
    assert.match(b.ai,/获客.*定价.*交付.*事实与假设/)
    assert.match(b.feedback,/试单/)
    assert.match(b.counter,/缺少出处/)
  }
  assert.match(founderPlaybook('research','为研究员追踪创业公司融资轮次').deliverable,/融资事件/)
  assert.match(founderPlaybook('research','创始人希望检索企业内部知识库').deliverable,/答复草稿/)
})
test('a founder audience alone does not turn a weekly intelligence product into strategy advice',()=>{
  const query='想做一个 AI 创业公司数据库，跟踪融资动态，帮创始人分析竞品。该从哪里切入？'
  const b=founderPlaybook(advise(query,[]).sector,query)
  assert.equal(b.deliverable,'带出处的每周竞品与融资变动简报')
  assert.match(b.ai,/产品变更.*融资轮次.*引用原文/)
  assert.match(b.counter,/重复计入/)
  assert.match(b.costUnit,/周报/)
  assert.deepEqual(founderPlaybook('research',query.replace('创始人','研究员')),b)
  for(const q of ['为创业者跟踪融资轮次','startup intelligence and funding data for founders','funding intelligence for entrepreneurs'])
    assert.match(founderPlaybook('research',q).deliverable,/融资事件表/)
  assert.match(founderPlaybook('research','创业公司数据库，帮创始人分析竞品').deliverable,/竞品变更简报/)
  assert.match(founderPlaybook('research','企业知识库检索产品有哪些竞品').deliverable,/答复草稿/)
})
test('unattended parking uses vehicle evidence and keeps gate control separate from recognition',()=>{
  const query='我们手上有两家商场客户，做停车场无人值守，需要 AI 识别车辆，现有授权数据和销售渠道，如何切入？'
  const {sector}=advise(query,[])
  assert.ok(['operations','other'].includes(sector))
  assert.match(founderPlaybook(sector,query).deliverable,/车辆核验单/)
  for(const sector of ['operations','other']){
    const b=founderPlaybook(sector,query)
    assert.match(b.ai,/识别车辆/)
    assert.match(b.approval,/门禁规则.*异常.*复核/)
    assert.match(b.partner,/道闸/)
    assert.match(b.counter,/错误放行/)
    assert.match(b.asset,/脱敏/)
  }
  assert.doesNotMatch(founderPlaybook('operations','车辆零件的仓库拣货').job,/停车场/)
})
