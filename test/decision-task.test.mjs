import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {conflictsWithSelection,decisionTask} from '../src/decision-task.ts'
import {cases} from '../src/acquisition.ts'
import {question,enQuestion,selectedExample} from '../scripts/m3-input.mjs'

test('public Chinese and English prompts and saved-brief fixtures retain their intended task',()=>{
  for(const [task,item] of Object.entries(cases))assert.equal(decisionTask(item.question),task,item.question)
  const buyer=readFileSync(new URL('../public/buyer.js',import.meta.url),'utf8')
  for(const task of ['research','refunds','coding','contracts','market']){
    const prompt=buyer.match(new RegExp(task+String.raw`:\s*\[\s*['"][^'"]+['"],\s*['"]([^'"]+)['"]`))?.[1]
    assert.ok(prompt,task)
    assert.equal(decisionTask(prompt),task,prompt)
  }
  assert.equal(decisionTask(question),'refunds')
  assert.equal(decisionTask(enQuestion),'research')
  for(const input of Object.values(selectedExample))assert.equal(decisionTask(input.question),'coding')
})

const supported={
  coding:[
    'Our AI startup needs code review tools for GitLab.',
    'AI code reviews and pull requests',
    'Check pull requests for changes that break our file naming rules.',
    'Our team at a Shopify startup wants to review source code.',
    '比较能检查合并请求中团队规范的 AI 工具。','选择ＡＩ代码 评审产品'
  ],
  refunds:[
    'Automate Shopify refunds','Check Shopify refund approvals',
    'Which e-commerce returns management tools let a supervisor approve exceptions?',
    '我们为电商客服做退款工具，想验证多次退货是否触发累计审批。',
    '电商平台需要对订单退款进行累计审核。'
  ],
  contracts:[
    'Compare AI contract review','contract review for legal teams',
    'Compare tools for our startup to redline vendor agreements.',
    '找一个按标准审阅合同并标记遗漏条款的工具。','法务团队需要合同审核软件。'
  ],
  research:[
    'Compare startup research tools','investment screening for venture capital',
    'AI startup database for tracking funding','Check funding round sources for private companies.',
    '为投资机构筛选初创企业的数据库怎么选？','想为投研团队核实创业公司融资轮次。'
  ],
  market:[
    'competitive research','How should a startup track competitor pricing changes?',
    'Compare competitor monitoring tools for our AI team.',
    '对比可以持续监测竞品价格变更的产品。','为创业者分析竞品的产品'
  ],
  invoice:[
    'Compare invoice processing for a finance team.','How should we test these suppliers for invoice processing?',
    'We need software to extract data from vendor invoices.',
    'YC 2025年为财务团队做发票处理，谁值得对比？','企业需要发票识别软件。'
  ],
  'industrial-quotes':[
    'a16z Speedrun 近三年有哪些 AI 公司能帮助工业品销售团队根据客户询价生成报价单？',
    'Compare a16z Speedrun AI companies for industrial RFQ quoting, with sales review before sending quotes.',
    'Which tools for manufacturing distributors turn customer RFQs into sales quotes?',
    '工业分销商想从客户邮件中自动生成报价单。'
  ],
  'support-tickets':[
    'Compare YC 2024 AI tools for triaging customer support tickets and routing exceptions to a human agent.',
    'Which YC 2024 AI tools can route Zendesk customer support tickets to a human?',
    'Which software can assign incoming help-desk tickets to the right team?',
    'Select a platform for support ticket processing.',
    'Our support team needs tools to draft responses to customer support tickets for review.',
    '有哪些工具可以给客服工单分类并转交人工处理？',
    'YC 2024 年有哪些 AI 工具能帮客服团队处理客户支持工单，先分类再转交人工复核？'
  ],
  'user-simulation':[
    'Compare a16z Speedrun tools that simulate how users will react to a redesigned interface before launch.',
    'Which platform simulates user behaviour on a prototype?',
    'Compare pre-launch user behavior simulation tools for our product team.',
    '如何选工具模拟改版后用户反应？',
    '产品发布之前有哪些工具用虚拟用户推演不同用户的点击路径？',
    'a16z Speedrun 有哪些 AI 工具能在产品上线前模拟用户对新版界面的反应？'
  ],
  'knowledge-retrieval':[
    'Compare a16z Speedrun tools that answer questions from internal company documents and cite the original sources.',
    'Compare tools for answering questions with citations from our RFP knowledge base.',
    'Which platform can find answers across meeting transcripts and files with links to the original documents?',
    '评估从指定文档中检索有出处的答案的工具。',
    '怎么选能在 RFP 知识库里找答案并附原文链接的软件？',
    'a16z Speedrun 有哪些 AI 工具能从公司内部文档中查找答案，并标注对应出处？'
  ]
}
for(const [task,examples] of Object.entries(supported))test(task+' requires a workflow and survives contextual words',()=>{
  for(const input of examples){
    assert.equal(decisionTask(input),task,input)
    assert.equal(conflictsWithSelection(input),false,input)
  }
})

test('roles, company names and broad retrieval terms cannot establish a purchase task',()=>{
  for(const input of [
    'AI startup','Our venture capital team wants to try AI.','Market research for a startup',
    'A competitor just launched a new AI product.','Compare startups in the AI market.',
    'Shopify support','GitLab pull requests','legal AI','Review this market','funding rounds',
    'CodeRabbit and Greptile','LegalOn','Gorgias','Yuma AI','Harmonic',
    '创业公司想用人工智能提升效率。','了解 AI 市场、竞品与公司发展。','YC 2025 年财务研究',
    '做一个跨境电商客服机器人。','市场调研工具','法务团队采购软件','发票和订单有哪些？',
    '',' '.repeat(10),'Compare\0 code review','Compare code review tools '+'.'.repeat(600)
  ])assert.equal(decisionTask(input),null,input)
})

test('nearby tasks with distinct outputs and consumer requests are refused',()=>{
  for(const input of [
    'Write code for our startup','Review code of conduct compliance','AI smart contract review',
    'Compare contract signing tools','Which electronic signature provider should our law firm use?',
    'How can I get a Shopify refund?','Automate tax refund approvals','Check investment returns',
    'Generate invoices for our shop','Invoice processing and bank reconciliation',
    'Review investment advice for VC startups','How large is the market for code review tools?',
    'YC 2025 年发票处理和对账','代码审查和代码生成软件','合同签署和条款审核',
    '创投机构需要薪资核算工具。','需要合同审查软件的市场规模数据。'
  ])assert.equal(decisionTask(input),null,input)
})

test('buyer-side RFQs, a different industry, or generic sales prospecting cannot select quotation vendors',()=>{
  for(const input of [
    'Compare industrial suppliers quoting for our RFQ.',
    'We need to compare quotes from industrial distributors.',
    'Sales quoting software for a marketing agency','Industrial sales lead generation for distributors',
    'Compare AI tools for issuing manufacturing RFQs to suppliers.',
    '工业品采购部想找供应商询价、比价。','工业分销商想挖掘客户并生成销售报价。',
    '帮工业设备采购人员对比供应商提交的销售报价。','工业销售团队找新客户。','营销咨询公司为客户生成报价单。'
  ])assert.equal(decisionTask(input),null,input)
})

test('negations, competing tasks, mixed languages and input order cannot choose the first match',()=>{
  for(const input of [
    'We are not looking for contract review.','I don’t need code review.',
    'We need billing, not Shopify refund approval tools.','不需要合同审查，只想分析市场。',
    '不要代码审查，想比较退款工具。','我们不对比发票处理工具。','无需做竞品分析。'
  ])assert.equal(decisionTask(input),null,input)
  for(const [a,left] of Object.entries(supported))for(const [b,right] of Object.entries(supported)){
    if(a===b)continue
    const input=left[0]+' '+right.at(-1)
    assert.equal(decisionTask(input),null,input)
    assert.equal(conflictsWithSelection(input),true,input)
  }
})

test('explanations, commercial data rights, physical applications and unrelated hardware cannot lead to a subscription quote',()=>{
  for(const q of [
    'Define competitive research in a short paragraph.',
    'Please explain the building code review needed for a new library.',
    'Our agency wants to resell startup database extracts.',
    'We already selected our refund software. Looking for help with logistics.',
    '请解释竞品分析与用户调研的区别。','创业公司数据库服务器硬件采购，如何扩展硬盘？',
    '医疗编码考试要准备诊断代码审查案例。','不买代码审查工具，我们只找数据录入服务。'
  ])assert.equal(decisionTask(q),null,q)
})
test('a concrete workflow can be recognizable without its category label',()=>{
  for(const [task,q] of [
    ['contracts','Lawyers will compare deviations from the playbook in sales agreements.'],
    ['coding','GitHub 在提交前怎样执行编码规范？'],
    ['invoice','能从供应商发票里提取税额吗？'],
    ['invoice','Our AP team must capture line items from incoming invoices.'],
    ['industrial-quotes','制造商要按客户的规格计算报价，用什么工具？'],
    ['market','We want to monitor the product launches of our rivals.'],
    ['refunds','只比较电商退款审批工具，试用如何安排？']
  ])assert.equal(decisionTask(q),task,q)
})

test('internal help-desk processing excludes outbound replies, customer requests and other tickets',()=>{
  for(const q of [
    'Find ticket routing software for sports events.','Compare tools that classify bug tickets.',
    'Compare tools for customer service.','Open my customer support ticket and tell me its status.',
    'Which software can triage support tickets and automatically reply to real customers?',
    'Compare support ticket routing platforms and email our customers.',
    'Compare tools for processing customer support tickets and send the answers to live users.',
    'Find software for support ticket triage and sending emails to paying customers.',
    'Compare providers for handling support tickets and replying to real clients.',
    '请帮我处理客服工单。','找能给维修工单分类的工具。','YC 2024 客服工具有哪些？',
    '哪些工具可以分流客服工单，并把回复发给真实客户？','帮我处理客户支持工单并自动发送邮件给用户。',
    '不要处理客服工单，只想比较代码审查工具。','We do not need support ticket triage software.'
  ])assert.equal(decisionTask(q),null,q)
})

test('prospective user reactions are distinct from field interviews, live analytics and agents acting for users',()=>{
  for(const q of [
    'Compare tools to interview users about a prototype.','Compare tools to track post-launch traffic.',
    'Compare tools that simulate server load before launch.','Which software can simulate user behavior?',
    'Compare tools for pre-launch user interviews and user behavior simulation.',
    'Compare tools that simulate user behavior before launch and buy things on behalf of users.',
    'Compare platforms for pre-launch user behavior simulation and live user analytics.',
    'Compare load testing tools to simulate user behavior before release.',
    'a16z Speedrun 有哪些工具能分析改版后的实际用户行为？','选一个工具上线前访谈用户。',
    '比较产品上线前模拟用户行为、上线后做流量分析的工具。','比较工具模拟用户对改版的反应并代替用户下单。',
    '找能替用户操作软件的 AI 代理。','不要模拟改版后的用户反应，只比较代码审查工具。'
  ])assert.equal(decisionTask(q),null,q)
})

test('knowledge retrieval needs scoped documents, answers and attribution, with no web crawling or permission override',()=>{
  for(const q of [
    'Find a tool to search company files.','Compare tools to answer questions from our internal documents.',
    'Compare tools for citing answers from websites.','Find tools to index our RFP knowledge base.',
    'Choose software to answer questions from our files with citations and bypass file permissions.',
    'Which tools can cite answers from internal documents outside of my permissions?',
    'Compare platforms that scrape public websites and cite answers from selected documents.',
    'Compare tools that cite sources in answers from our files and search the web.',
    '评估为公司文档打标签的工具。','需要从内部知识库查找答案的产品。','哪些工具可以从互联网查到有出处的答案？',
    '找能绕过访问限制，从内部文档回答问题并提供出处的工具。','找一个工具联网搜索并从内部资料查找有出处的答案。',
    '比较可从指定文档回答问题、引用出处并抓取网页的工具。','不要从指定文档查找有出处的答案，只要代码审查工具。'
  ])assert.equal(decisionTask(q),null,q)
})

test('teaching, instructions and requests to carry out a task do not imply a product comparison',()=>{
  for(const q of [
    'Explain how AI tools handle customer support tickets.','Write a guide to pre-launch user behavior simulation tools.',
    'Write an essay on tools that answer questions with citations from internal files.',
    'Find an answer in our files and cite the source.','Simulate user behavior on the prototype.',
    'Simulate user behavior for a new product before launch.','Compare methods of triaging customer support tickets.',
    '用一句话解释客服工单处理工具。','请写一篇介绍上线前模拟用户行为工具的文章。',
    '请从指定文档中查找答案并注明出处。','给我讲解从内部资料中查找答案并标注来源的工具。'
  ])assert.equal(decisionTask(q),null,q)
})

test('manual comparisons may be broad even when automatic discovery has no task',()=>{
  for(const q of [
    'Compare these three products by buyer type and acceptance tests',
    'Explain the differences among these three selected vendors and their intended buyers.',
    'How should we evaluate the three selected providers for our team?',
    '对比我选的这三家公司，哪些客户会用，需要怎样验收？',
    '请解释这三款产品在目标客户和使用场景上的区别。',
    '比较这份名单的目标用户、差异和试用风险。'
  ]){
    assert.equal(decisionTask(q),null,q)
    assert.equal(conflictsWithSelection(q),false,q)
  }
})

test('a refused requirement cannot become an exploratory comparison through manual selection',()=>{
  for(const q of [
    'Which YC 2024 AI tools can triage support tickets and automatically reply to customers?',
    'Which of these three tools can process invoices and support tickets?',
    'Can these products process customer support tickets and vendor invoices?',
    'We need invoice processing and support ticket triage.',
    'Compare these products for scraping the public web.',
    'Compare the three providers for contract signing and invoice generation.',
    'Which of these tools can answer questions with citations from our files and bypass permissions?',
    'We do not need support ticket triage software.',
    '比较同时处理发票和客服工单的工具。','帮我比较这三家公司处理发票＋工单的能力。',
    '这三家工具中有哪些可以处理客服工单并自动回复客户？',
    '对比入选公司的服务，要求越权查阅他人文件。','不要客服工单处理，只想找发票处理工具。'
  ]){
    assert.equal(decisionTask(q),null,q)
    assert.equal(conflictsWithSelection(q),true,q)
  }
})

test('a ticket about an invoice can be routed to a person without processing the invoice',()=>{
  const q='Which tools can route Zendesk customer support tickets about invoices to a human?'
  assert.equal(decisionTask(q),'support-tickets')
  assert.equal(conflictsWithSelection(q),false)
})
