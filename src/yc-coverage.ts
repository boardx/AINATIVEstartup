import {domain,nameKey} from './store.ts'
import type {Sector} from './types.ts'

type Identity={id:string,slug:string|null,name:string,website:string|null}
type Profile=Identity & {status:string|null,ai:number,summary:string|null,checked:string}
type Link={kind:string,source:string,externalId?:string,label?:string,batch?:string,year?:number}
type Evidence={
  id:string,name:string,website:string,sector:Sector,externalId:string,batch:string,source:string,
  snapshot:string,zh:string,en:string,check:string,englishCheck:string
}

// Each YC page was read separately. The directory sentence is a guard against
// a changed listing. Only the two shorter, profile-supported descriptions go
// to the buyer. The questions are proposed tests, not observations.
const checked='2026-12-26'
const reviews:Evidence[]=[
  {
    id:'org-agentmail-to',name:'AgentMail',website:'https://agentmail.to/',sector:'infra',
    externalId:'30611',batch:'S25',source:'https://www.ycombinator.com/companies/agentmail',
    snapshot:'为 AI 智能体提供独立邮箱和邮件接口，支持收件、发件及验证流程。',
    zh:'通过 API 为 AI 智能体分配独立电子邮箱。',
    en:'An API gives AI agents individual email inboxes.',
    check:'向两个测试邮箱发送同主题的邮件，两个智能体能否各自只看到自己的邮件？',
    englishCheck:'If two test inboxes receive the same subject line, does each agent see only its own message?'
  },
  {
    id:'org-agentphone-ai',name:'AgentPhone',website:'https://agentphone.ai/',sector:'infra',
    externalId:'31524',batch:'P26',source:'https://www.ycombinator.com/companies/agentphone',
    snapshot:'为智能体提供电话号码及接打电话、收发消息的接口。',
    zh:'给智能体分配专用电话号码，用于电话和消息沟通。',
    en:'Assigns phone numbers to AI agents for calls and messages.',
    check:'用同一测试号码先发消息再接听来电，能否核对两条记录属于同一智能体？',
    englishCheck:'Can a test message and a call on the same number both be traced to the assigned agent?'
  },
  {
    id:'org-airweave-ai',name:'Airweave',website:'https://airweave.ai/',sector:'infra',
    externalId:'30549',batch:'P25',source:'https://www.ycombinator.com/companies/airweave',
    snapshot:'让智能体从企业应用和数据库检索任务相关信息，减少团队重复搭建连接。',
    zh:'将办公工具、邮件和文档库中的内容整理成供智能体检索的知识库。',
    en:'Makes information from workplace tools, mail and file stores searchable by AI agents.',
    check:'撤销对一份源文档的访问权后，智能体再次搜索时还会看到旧副本吗？',
    englishCheck:'If access to a source document is revoked, can an agent still find a cached copy?'
  },
  {
    id:'org-getalai-com',name:'Alai',website:'https://getalai.com/',sector:'creative',
    externalId:'29420',batch:'W24',source:'https://www.ycombinator.com/companies/alai',
    snapshot:'按企业品牌风格生成演示文稿、社交媒体配图和信息图表。',
    zh:'根据提供的材料起草演示文稿，每页可从多种设计中选择。',
    en:'Drafts presentations from supplied material and offers several layouts per slide.',
    check:'把同一张图表换成不同版式后，图例、单位和原始数值是否保持一致？',
    englishCheck:'When switching slide layouts, do chart legends, units and values stay intact?'
  },
  {
    id:'org-asendia-ai',name:'Asendia AI',website:'https://asendia.ai/',sector:'operations',
    externalId:'31528',batch:'P26',source:'https://www.ycombinator.com/companies/asendia-ai',
    snapshot:'为人力资源公司和企业部署招聘助手，自动完成候选人筛选与沟通。',
    zh:'面向招聘机构，通过电话、短信和邮件联系候选人并进行初筛。',
    en:'Helps staffing agencies contact and screen candidates over phone, text and email.',
    check:'模拟应聘者在短信中要求停止联系，后续电话和邮件是否也会暂停？',
    englishCheck:'If a mock candidate opts out by text, do follow-up calls and emails stop too?'
  },
  {
    id:'org-autosana-ai',name:'Autosana',website:'https://autosana.ai/',sector:'coding',
    externalId:'30720',batch:'S25',source:'https://www.ycombinator.com/companies/autosana',
    snapshot:'让视觉语言智能体操作移动和网页应用，自动生成和执行界面测试。',
    zh:'提供云端移动设备，让团队用自然语言编写基于界面图像的应用测试。',
    en:'Provides cloud mobile devices for visual app tests written in natural language.',
    check:'同一测试在两种屏幕尺寸上运行时，能否识别按钮被遮挡的版本？',
    englishCheck:'Can a single test across two screen sizes identify the version with an obscured button?'
  },
  {
    id:'org-getbluejay-ai',name:'Bluejay',website:'https://getbluejay.ai/',sector:'infra',
    externalId:'30451',batch:'P25',source:'https://www.ycombinator.com/companies/bluejay',
    snapshot:'模拟客户来电和文字对话，帮助开发团队测试并监控语音与聊天智能体。',
    zh:'模拟用户与语音或聊天智能体的对话，帮助开发团队评估交互。',
    en:'Simulates customer conversations to evaluate voice and chat agents.',
    check:'用同一来电脚本加入打断和背景噪声，能否找出智能体漏掉的请求？',
    englishCheck:'With interruptions and background noise added to a test call, can it flag a missed request?'
  },
  {
    id:'org-bolna-ai',name:'Bolna AI',website:'https://bolna.ai/',sector:'voice',
    externalId:'30853',batch:'F25',source:'https://www.ycombinator.com/companies/bolna-ai',
    snapshot:'面向印度市场为企业提供 AI 电话助手，支持本地语言的语音服务。',
    zh:'面向印度企业，利用通话转录和常见问题资料搭建语音智能体。',
    en:'Helps businesses in India build voice agents from call transcripts and FAQs.',
    check:'示例通话与新版常见问题的营业时间冲突时，电话助手如何回答？',
    englishCheck:'How does the voice agent respond when a sample call and an updated FAQ give different opening hours?'
  },
  {
    id:'org-browser-use-com',name:'Browser Use',website:'https://browser-use.com/',sector:'infra',
    externalId:'30341',batch:'W25',source:'https://www.ycombinator.com/companies/browser-use',
    snapshot:'为开发者提供可由 AI 智能体操控的云浏览器和网页任务执行服务。',
    zh:'提供开源工具，让 AI 智能体操作网页浏览器。',
    en:'Provides open-source tools that let AI agents operate a web browser.',
    check:'在模拟网页中调整表格列顺序后，智能体能否继续按列名读取目标值？',
    englishCheck:'If columns move on a test page, can the agent still retrieve the intended value by column name?'
  },
  {
    id:'org-oncactus-com',name:'Cactus',website:'https://oncactus.com/',sector:'voice',
    externalId:'30543',batch:'P25',source:'https://www.ycombinator.com/companies/oncactus',
    snapshot:'为家政维修等小企业接听电话、判断服务需求、预约上门并跟进客户。',
    zh:'为暖通、水管维修等服务商接听询价电话、判断需求并预约上门。',
    en:'Handles inbound inquiries, qualifies leads and books jobs for trades such as HVAC and plumbing.',
    check:'同一上门时段已有预约时，模拟来电能否改约而不产生重复派单？',
    englishCheck:'If a requested slot is already booked, can a test caller reschedule without a duplicate job?'
  },
  {
    id:'org-circleback-ai',name:'Circleback',website:'https://circleback.ai/',sector:'operations',
    externalId:'29408',batch:'W24',source:'https://www.ycombinator.com/companies/circleback',
    snapshot:'生成会议纪要和待办事项，支持跨会议搜索并自动跟进任务。',
    zh:'把会议内容整理成纪要和行动项，还能将产品演示中提到的需求转为任务。',
    en:'Turns meetings into notes and action items, including tasks for requests raised in product demos.',
    check:'同一需求在两次演示中重复出现，能否保留两处记录并避免重复派单？',
    englishCheck:'If two demos raise the same request, can both references be kept without duplicating the task?'
  },
  {
    id:'conveo',name:'Conveo',website:'https://conveo.ai/',sector:'research',
    externalId:'29717',batch:'S24',source:'https://www.ycombinator.com/companies/conveo',
    snapshot:'为品牌和产品团队主持 AI 视频访谈，归纳消费者在购买决策与使用体验中的反馈。',
    zh:'由 AI 主持真人访谈，把多次访谈的反馈整理成可查询的资料。',
    en:'Uses AI to interview real participants and makes the collected feedback searchable.',
    check:'同一问题收到相反回答时，能否分别找回两位受访者的原话？',
    englishCheck:'When participants disagree, can you retrieve the original statement from each interview?'
  },
  {
    id:'org-coval-ai',name:'Coval',website:'https://coval.dev/',sector:'infra',
    externalId:'29524',batch:'S24',source:'https://www.ycombinator.com/companies/coval',
    snapshot:'模拟来电和用户对话，帮助团队上线前测试语音智能体。',
    zh:'用模拟对话评估语音与聊天智能体，支持在持续集成流程中检查回归问题。',
    en:'Runs simulated conversations to catch regressions in voice and chat agents during continuous integration.',
    check:'在新版本中故意漏掉确认步骤，能否用相同场景复现并标出版本差异？',
    englishCheck:'If a release skips a confirmation step, can replaying the same scenario expose the regression?'
  },
  {
    id:'org-crustdata-com',name:'Crustdata',website:'https://crustdata.com/',sector:'research',
    externalId:'30076',batch:'F24',source:'https://www.ycombinator.com/companies/crustdata',
    snapshot:'向 AI 智能体提供企业动态和人才数据，支持搜索公司与跟踪销售机会。',
    zh:'通过 API 或整批数据交付，为企业应用提供公司和人员信息。',
    en:'Supplies company and professional data to business applications via API or dataset delivery.',
    check:'两家企业名称相同时，接口和批量文件能否分别按域名对应正确主体？',
    englishCheck:'Can both the API and the dataset distinguish two companies with the same name by domain?'
  },
  {
    id:'org-cua-ai',name:'Cua',website:'https://cua.ai/',sector:'infra',
    externalId:'30420',batch:'P25',source:'https://www.ycombinator.com/companies/cua',
    snapshot:'为团队和智能体提供共享计算环境，让智能体在云端桌面上执行软件任务。',
    zh:'为能操作电脑的 AI 智能体提供云端桌面。',
    en:'Provides cloud desktops for AI agents that interact with computer interfaces.',
    check:'让两个智能体使用各自的测试桌面，能否确认临时文件和会话相互隔离？',
    englishCheck:'When two agents use separate test desktops, are temporary files and sessions isolated?'
  },
  {
    id:'org-distro-app',name:'Distro',website:'https://distro.app/',sector:'sales',
    externalId:'29761',batch:'S24',source:'https://www.ycombinator.com/companies/distro',
    snapshot:'为批发分销商解析询价邮件，匹配商品并生成销售报价。',
    zh:'面向工业品批发商的柜台和内部销售团队，提供销售辅助工具。',
    en:'Provides sales assistance for counter staff and inside sales teams at industrial wholesalers.',
    check:'客户询问已停产的零件时，能否区分原件与替代件并提示销售员复核？',
    englishCheck:'When a requested part is discontinued, can staff distinguish the original item from a proposed replacement?'
  },
  {
    id:'org-eigenpal-com',name:'EigenPal',website:'https://www.eigenpal.com/',sector:'operations',
    externalId:'31149',batch:'W26',source:'https://www.ycombinator.com/companies/eigenpal',
    snapshot:'为后台团队自动提取表单、发票和理赔文件中的信息，并支持人工复核。',
    zh:'为企业处理发票、理赔表等文档，可接收扫描件和手写表格。',
    en:'Automates document workflows for invoices and claims, including scanned and handwritten forms.',
    check:'手写表格中的数字无法辨认时，能否标出原图位置并留待人员确认？',
    englishCheck:'Can an unreadable handwritten number be flagged at its location on the form for review?'
  },
  {
    id:'org-ellipsis-dev',name:'Ellipsis',website:'https://ellipsis.dev/',sector:'coding',
    externalId:'29365',batch:'W24',source:'https://www.ycombinator.com/companies/ellipsis',
    snapshot:'提供托管智能体平台，帮助开发团队运行和管理编程任务。',
    zh:'托管开发团队的云端智能体，可用于代码审查和后台任务，并支持配置模型和工具。',
    en:'Hosts cloud agents for code review and background work, with configurable models and tools.',
    check:'把审查智能体限制为只读后，能否验证整个审查过程中代码未被改动？',
    englishCheck:'With a review agent set to read-only, can you verify that no source files changed during the review?'
  },
  {
    id:'org-fazeshift-com',name:'Fazeshift',website:'https://www.fazeshift.com/',sector:'finance',
    externalId:'29711',batch:'S24',source:'https://www.ycombinator.com/companies/fazeshift',
    snapshot:'为财务团队自动推进应收账款工作，减少开票和追踪回款的手工操作。',
    zh:'整合多个业务系统的数据，用于自动处理应收账款工作。',
    en:'Connects data across business systems to automate accounts receivable workflows.',
    check:'两个系统对同一发票记录了不同的未收金额，能否保留冲突并提交复核？',
    englishCheck:'If two systems disagree on the balance due for one invoice, is the discrepancy held for review?'
  },
  {
    id:'knowlify',name:'Knowlify',website:'https://www.knowlify.com/',sector:'creative',
    externalId:'30721',batch:'S25',source:'https://www.ycombinator.com/companies/knowlify',
    snapshot:'通过 AI 广告制作服务为品牌批量制作适用于脸书和 Instagram 的视频广告。',
    zh:'为投放社交媒体广告的团队策划、编写和制作 AI 视频广告，交付前由人工检查。',
    en:'Plans, scripts and produces AI video ads for paid social campaigns, with human review before delivery.',
    check:'同一广告改成两种时长后，能否逐版确认品牌要求和人工复核记录？',
    englishCheck:'For two cuts of one ad, can the team show the brand checks and human review for each version?'
  },
  {
    id:'org-ledgerup-ai',name:'LedgerUp',website:'https://ledgerup.ai/',sector:'finance',
    externalId:'29702',batch:'S24',source:'https://www.ycombinator.com/companies/ledgerup',
    snapshot:'为财务团队自动处理应收账款，跟踪发票和客户付款进度。',
    zh:'向客户门户提交发票，根据汇款信息匹配未结发票，把无法解决的事项交给团队。',
    en:'Submits invoices to customer portals, matches remittances to open invoices and routes unresolved cases to staff.',
    check:'一笔模拟付款只覆盖两张发票的部分金额时，能否分别保留余额并指出待核项？',
    englishCheck:'If one payment partly covers two invoices, does each balance remain visible with unresolved items flagged?'
  },
  {
    id:'org-lingo-dev',name:'Lingo.dev',website:'https://lingo.dev/',sector:'coding',
    externalId:'30060',batch:'F24',source:'https://www.ycombinator.com/companies/lingodotdev',
    snapshot:'协助软件团队选择适合翻译任务的大模型，衡量和改进多语言本地化质量。',
    zh:'为软件团队提供模型翻译、质量评估和母语审校流程，可配置术语表。',
    en:'Supports glossary-based translation, quality evaluation and review by native speakers.',
    check:'更新产品术语表后，能否找出仍在使用旧译名的界面文本？',
    englishCheck:'After a glossary update, can reviewers find interface strings that still use the old product term?'
  },
  {
    id:'org-magichour-ai',name:'Magic Hour',website:'https://magichour.ai/',sector:'creative',
    externalId:'29461',batch:'W24',source:'https://www.ycombinator.com/companies/magic-hour',
    snapshot:'为内容创作者提供图片和视频生成、编辑及口型同步工具。',
    zh:'提供浏览器工具和 API，用于生成和编辑视频、图片与音频。',
    en:'Offers browser tools and an API for creating and editing video, images and audio.',
    check:'对同一段自制素材执行相同裁剪要求，网页端与接口返回的时长和画幅是否一致？',
    englishCheck:'Do the browser and API produce the same duration and dimensions for identical edits to a test clip?'
  },
  {
    id:'org-mem0-ai',name:'Mem0',website:'https://mem0.ai/',sector:'infra',
    externalId:'29585',batch:'S24',source:'https://www.ycombinator.com/companies/mem0',
    snapshot:'让智能体按用户保留对话中的关键信息，在后续互动中恢复相关背景。',
    zh:'为智能体保存用户偏好，让其在后续对话中使用这些信息。',
    en:'Stores user preferences for AI assistants to use in later conversations.',
    check:'一个用户更改偏好后，新对话是否使用新值，同时不影响另一名测试用户？',
    englishCheck:'When a user changes a preference, do later chats use the update without affecting another test user?'
  },
  {
    id:'org-momentic-ai',name:'Momentic',website:'https://momentic.ai/',sector:'coding',
    externalId:'29256',batch:'W24',source:'https://www.ycombinator.com/companies/momentic',
    snapshot:'让开发团队在产品上线前自动寻找缺陷并重复执行回归测试。',
    zh:'按测试目标探索应用中的缺陷，并提供复现步骤、日志和视频回放。',
    en:'Explores an app against a test goal and reports bugs with reproduction steps, logs and video replays.',
    check:'给出一个已知的间歇性错误，能否凭报告中的步骤与回放在新环境复现？',
    englishCheck:'Can a reviewer reproduce a known intermittent bug in a fresh environment using the report and replay?'
  },
  {
    id:'org-openmart-ai',name:'Openmart',website:'https://www.openmart.com/',sector:'sales',
    externalId:'29424',batch:'W24',source:'https://www.ycombinator.com/companies/openmart',
    snapshot:'帮助销售人员检索本地商户，结合商家网站和评价等信息筛选客户。',
    zh:'整合商户网站、评价和公开备案信息，帮助销售团队研究本地商家。',
    en:'Combines websites, reviews and public filings to help sales teams research local businesses.',
    check:'同名门店位于不同城市时，能否将每家门店的地址和评价正确对应？',
    englishCheck:'For two stores with the same name in different cities, are reviews linked to the correct address?'
  },
  {
    id:'org-phonely-ai',name:'Phonely',website:'https://phonely.ai/',sector:'voice',
    externalId:'29645',batch:'S24',source:'https://www.ycombinator.com/companies/phonely',
    snapshot:'企业可搭建 AI 电话接听助手，持续评估和改进自动应答表现。',
    zh:'利用已有通话录音构建客服接听助手，可对接业务软件或转接来电。',
    en:'Uses existing call recordings to build support agents that answer calls and can transfer them or use connected software.',
    check:'测试来电要求转人工但无人接听时，能否保留请求并明确提示转接失败？',
    englishCheck:'If a test caller asks for a person and nobody picks up, is the failed transfer reported and the request retained?'
  },
  {
    id:'org-promptless-ai',name:'Promptless',website:'https://promptless.ai/',sector:'coding',
    externalId:'30207',batch:'W25',source:'https://www.ycombinator.com/companies/promptless',
    snapshot:'跟踪产品与代码变化，协助软件团队持续维护客户文档和智能体指令。',
    zh:'依据功能发布记录、支持工单和团队讨论，更新面向客户的产品文档。',
    en:'Updates customer documentation using release information, support tickets and internal discussions.',
    check:'当内部讨论涉及尚未发布的功能时，能否避免把它误写为已开放的功能？',
    englishCheck:'Can an unreleased feature mentioned internally be kept out of documentation for the current release?'
  },
  {
    id:'org-reducto-ai',name:'Reducto',website:'https://reducto.ai/',sector:'infra',
    externalId:'29254',batch:'W24',source:'https://www.ycombinator.com/companies/reducto',
    snapshot:'将企业文档中的文字、表格和其他内容提取为 AI 应用可用的结构化数据。',
    zh:'从复杂文档提取内容，转换为语言模型能够处理的输入。',
    en:'Extracts content from complex documents and prepares it for language model workflows.',
    check:'跨页表格重复表头时，能否保留正确列名并避免把表头当作数据行？',
    englishCheck:'If a table header repeats across pages, are the column labels preserved without adding a spurious row?'
  },
  {
    id:'org-sourcebot-dev',name:'Sourcebot',website:'https://www.sourcebot.dev/',sector:'coding',
    externalId:'30946',batch:'F25',source:'https://www.ycombinator.com/companies/sourcebot',
    snapshot:'提供可自行部署的代码检索与问答工具，帮助工程师和智能体理解大型代码库。',
    zh:'提供可自行部署的代码检索工具，支持跨仓库搜索和问答。',
    en:'Provides self-hosted code search and question answering across repositories.',
    check:'同名函数出现在多个仓库时，能否标出实际被调用的定义和所在文件？',
    englishCheck:'When repositories share a function name, can the answer identify the actual definition and file used?'
  },
  {
    id:'org-spurtest-com',name:'Spur',website:'https://www.spurtest.com/',sector:'coding',
    externalId:'29474',batch:'S24',source:'https://www.ycombinator.com/companies/spur',
    snapshot:'让质量团队用 AI 执行网站和移动应用的功能测试，复查关键用户流程。',
    zh:'为软件团队提供网页和原生移动应用测试，覆盖 iOS 和 Android。',
    en:'Supports testing web applications and native mobile apps on iOS and Android.',
    check:'让同一流程只在移动端缺少确认按钮，测试结果能否明确指出受影响的平台？',
    englishCheck:'If a confirmation button is missing only on mobile, do test results identify the affected platform?'
  },
  {
    id:'org-unsiloed-ai',name:'Unsiloed AI',website:'https://www.unsiloed.ai/',sector:'infra',
    externalId:'30894',batch:'F25',source:'https://www.ycombinator.com/companies/unsiloed-ai',
    snapshot:'为智能体提供文档解析接口，从不同格式的非结构化资料中提取信息。',
    zh:'提供文档解析 API，将包含文字、图表和表格的资料转为可查询的结构化数据。',
    en:'Provides an API to parse documents with text, tables and charts into structured data for queries.',
    check:'图表和表格使用不同计量单位时，能否保留每个数值对应的单位和来源？',
    englishCheck:'If a chart and a table use different units, does each extracted value retain its own unit and source?'
  },
  {
    id:'org-upsolve-ai',name:'Upsolve AI',website:'https://upsolve.ai/',sector:'infra',
    externalId:'29182',batch:'W24',source:'https://www.ycombinator.com/companies/upsolve-ai',
    snapshot:'为企业部署数据智能体，让业务人员用自然语言查询和分析数据。',
    zh:'帮助数据团队整理业务背景资料，按自定基准测试、调整和监测数据智能体。',
    en:'Helps data teams curate business context and test, tune and monitor analytics agents against their own benchmarks.',
    check:'指标定义变化后，能否重新运行同一组基准问题并列出受影响的答案？',
    englishCheck:'After a metric definition changes, can the team rerun benchmark questions and identify the affected answers?'
  },
  {
    id:'org-agenticfabriq-com',name:'Agentic Fabriq',website:'https://www.agenticfabriq.com/',sector:'infra',
    externalId:'30906',batch:'W26',source:'https://www.ycombinator.com/companies/agentic-fabriq',
    snapshot:'为企业智能体建立身份与访问控制，限制其可操作的工具和数据。',
    zh:'给企业智能体分配身份，按工具和数据范围设置权限与审批。',
    en:'IT teams assign agents identities, scope access to tools and data and set approval flows.',
    check:'把测试智能体从可编辑改成只读后，原先排队的修改请求能否暂停待审？',
    englishCheck:'If an agent becomes read-only, is its pending edit held for review?'
  },
  {
    id:'org-agnost-ai',name:'Agnost AI',website:'https://agnost.ai/',sector:'infra',
    externalId:'33019',batch:'S26',source:'https://www.ycombinator.com/companies/agnost-ai',
    snapshot:'监测智能体的真实对话，识别用户受挫和任务失败的情形并给出修复建议。',
    zh:'监测线上智能体的对话和调用记录，找出错误回答及工具调用失败。',
    en:'Operations teams review agent conversations and traces for wrong answers and failed tool calls.',
    check:'模拟工具返回成功但回答引用错误数据，能否定位对应的对话和调用记录？',
    englishCheck:'Can reviewers trace a wrong answer back to a tool call that reported success?'
  },
  {
    id:'org-argalabs-com',name:'Arga Labs',website:'https://www.argalabs.com/',sector:'infra',
    externalId:'31413',batch:'P26',source:'https://www.ycombinator.com/companies/arga-labs',
    snapshot:'复制企业软件的运行环境，让开发团队在上线前测试和训练 AI 智能体。',
    zh:'为开发团队提供有状态的应用副本，用于跨应用测试和训练智能体。',
    en:'Engineering teams can train and test agents across stateful replicas of business apps.',
    check:'在一个副本中更新订单后，能否检查另一个副本收到的变化，再恢复测试前状态？',
    englishCheck:'Can a team check an order update across two replica apps and then restore the initial state?'
  },
  {
    id:'org-avoice-co',name:'Avoice',website:'https://avoice.co/',sector:'operations',
    externalId:'31121',batch:'W26',source:'https://www.ycombinator.com/companies/avoice',
    snapshot:'为建筑设计和工程团队统一管理技术规格、图纸审查、项目工时及费用。',
    zh:'建筑事务所可在同一平台管理项目提案、设计规格、施工文件与工时。',
    en:'Architecture practices manage proposals, design specifications, construction documents and timesheets together.',
    check:'一次设计变更引起额外工时，能否在项目中核对变更版本和对应时数？',
    englishCheck:'Can a project lead match additional hours to the correct design revision?'
  },
  {
    id:'org-belvedir-ai',name:'Belvedir',website:'https://belvedir.ai/',sector:'infra',
    externalId:'32133',batch:'S26',source:'https://www.ycombinator.com/companies/belvedir',
    snapshot:'从企业智能体的操作轨迹训练专用模型，支持在客户自有环境评测和部署。',
    zh:'将智能体日志和执行轨迹整理成训练集，训练并部署专用模型。',
    en:'Turns agent logs and traces into training sets and deploys custom models for AI teams.',
    check:'从训练集中剔除一批错误示范后，能否查清部署版本使用了哪一版数据？',
    englishCheck:'After faulty examples are removed, can the team identify which dataset the deployed model used?'
  },
  {
    id:'bloomy',name:'Bloomy',website:'https://bloomylearning.com/',sector:'education',
    externalId:'32551',batch:'S26',source:'https://www.ycombinator.com/companies/bloomy',
    snapshot:'针对中小学课程，先找出学生数学、读写的知识缺口，再通过提问引导学生练习。',
    zh:'为中小学提供课程材料、AI 辅导和学习评估。',
    en:'Schools can combine curriculum materials, AI tutoring and assessments for K–12 learners.',
    check:'学生两次解题都漏掉同一步骤时，教师能否从评估中找到对应知识点？',
    englishCheck:'If a learner skips the same step twice, can a teacher identify the relevant concept in the assessment?'
  },
  {
    id:'org-boat-dev',name:'Boat',website:'https://boat.dev/',sector:'infra',
    externalId:'34928',batch:'F26',source:'https://www.ycombinator.com/companies/boat',
    snapshot:'让开发者为大量智能体分配带浏览器的云端虚拟机。',
    zh:'开发团队可为智能体启动带浏览器、桌面和文件存储的云端虚拟机。',
    en:'Developers can start cloud virtual machines with browsers, desktops and persistent files for agents.',
    check:'重启测试虚拟机后，能否打开上次保存的文件并核实内容未变？',
    englishCheck:'Can an agent reopen a saved file after restarting its test machine and verify that the content is intact?'
  },
  {
    id:'org-buttoncomputer-com',name:'Button Computer',website:'https://buttoncomputer.com/',sector:'voice',
    externalId:'30770',batch:'W26',source:'https://www.ycombinator.com/companies/button-computer',
    snapshot:'通过随身设备的实体按键启动语音 AI，使用户无需打开手机即可交谈和处理任务。',
    zh:'用可夹在衣物上的实体按键启动语音对话，用户通过设备与 AI 交谈。',
    en:'A wearable button lets users start a spoken conversation with an AI assistant.',
    check:'连续按键发起两次不同请求，使用者能否分清每次收音的起止时刻？',
    englishCheck:'With two consecutive button presses, can a user tell when each recording starts and stops?'
  },
  {
    id:'org-getcoach-com',name:'COACH',website:'https://www.getcoach.com/',sector:'sales',
    externalId:'32220',batch:'S26',source:'https://www.ycombinator.com/companies/ai-coach',
    snapshot:'分析外勤销售人员的面谈录音，提炼成交经验并给出培训建议。',
    zh:'分析线下销售对话，为销售人员提供个别辅导并整理团队经验。',
    en:'Sales teams analyze face-to-face conversations to develop coaching notes and shared guidance.',
    check:'两次面谈中客户提出了不同异议，能否把每条辅导建议对应到原对话？',
    englishCheck:'Can a sales lead trace coaching on two different objections to the correct conversations?'
  },
  {
    id:'org-captain-dev',name:'Captain',website:'https://captain.dev/',sector:'infra',
    externalId:'30913',batch:'W26',source:'https://www.ycombinator.com/companies/captain',
    snapshot:'为开发者提供文件检索接口，支持智能体在企业资料中查找回答依据。',
    zh:'同步云盘和对象存储中的文件，为开发团队提供供智能体使用的检索索引。',
    en:'Syncs cloud drives and storage buckets to maintain a file search index for developers building agents.',
    check:'替换云盘里的一份同名文件后，搜索多久才会只返回新版本？',
    englishCheck:'After a file is replaced under the same name, how long until search returns only the new version?'
  },
  {
    id:'org-context-dev',name:'Context.dev',website:'https://context.dev/',sector:'infra',
    externalId:'32227',batch:'S26',source:'https://www.ycombinator.com/companies/contextdev',
    snapshot:'为智能体开发团队提供网页搜索和内容提取接口。',
    zh:'为开发团队提供网页数据接口，让智能体获取结构化网页内容。',
    en:'A web data API supplies structured website content to teams developing agents.',
    check:'测试网页把价格与规格改成两栏展示后，能否继续按商品配对这两个字段？',
    englishCheck:'After a test page moves prices and specifications into separate columns, do they stay paired by product?'
  },
  {
    id:'org-datoric-com',name:'Datoric',website:'https://www.datoric.com/',sector:'infra',
    externalId:'31223',batch:'S26',source:'https://www.ycombinator.com/companies/datoric',
    snapshot:'为机器人和电脑操作模型训练团队提供经授权的行为数据。',
    zh:'为机器人研发团队定制数据集，涵盖采集、核验与生产。',
    en:'Develops custom robotics datasets for research teams, including collection and verification.',
    check:'同一动作由多个场地采集时，能否逐条追溯场地和核验结果？',
    englishCheck:'For a motion captured at several sites, can each example be traced to its site and verification result?'
  },
  {
    id:'org-decawork-ai',name:'Decawork',website:'https://decawork.ai/',sector:'infra',
    externalId:'33047',batch:'S26',source:'https://www.ycombinator.com/companies/decawork',
    snapshot:'依据企业政策和任务背景实时判断智能体操作能否获准执行。',
    zh:'为企业训练专用模型，根据当前任务判断智能体的操作是否应获准执行。',
    en:'Trains company-specific models to evaluate agent actions in the context of the assigned task.',
    check:'同一操作在两项任务中分别被允许和禁止，能否给出不同决定及各自依据？',
    englishCheck:'If the same action is allowed in only one of two tasks, can reviewers see both decisions and the reasons?'
  },
  {
    id:'org-deepmark-me',name:'DeepMark',website:'https://www.deepmark.me/',sector:'voice',
    externalId:'38127',batch:'F26',source:'https://www.ycombinator.com/companies/deepmark',
    snapshot:'为 AI 语音通话嵌入可验证标记，帮助接听方核实语音助手的身份。',
    zh:'在 AI 语音中嵌入机器可读的身份标记，供接收方核对。',
    en:'Embeds a machine-readable identifier in AI speech so recipients can check its origin.',
    check:'给两名测试助手各录一句相同内容，接收方能否分辨各自的身份标记？',
    englishCheck:'Can a recipient distinguish two test agents reading the same sentence using their audio identifiers?'
  },
  {
    id:'org-epsilab-com',name:'Epsilab',website:'https://www.epsilab.com/',sector:'infra',
    externalId:'36974',batch:'F26',source:'https://www.ycombinator.com/companies/epsilab-com',
    snapshot:'为模型训练团队提供基于真实任务的长流程强化学习环境。',
    zh:'根据实际任务搭建长流程仿真环境，供模型团队开展强化学习和评估。',
    en:'Model teams can train and evaluate agents on extended simulations of real work.',
    check:'流程前段漏掉一个步骤，评估结果能否区分最初错误和后续连带失败？',
    englishCheck:'Can an evaluation distinguish a skipped early step from the downstream failures it caused?'
  },
  {
    id:'org-financialdatasets-ai',name:'Financial Datasets',website:'https://financialdatasets.ai/',sector:'finance',
    externalId:'32816',batch:'S26',source:'https://www.ycombinator.com/companies/financial-datasets',
    snapshot:'让研究助手调用可追溯的股票市场数据，支持自动化金融研究。',
    zh:'将公司公告、监管申报和市场数据整理成供研究智能体查询的结构化资料。',
    en:'Structures company disclosures, filings and market data so research agents can search them.',
    check:'同一份申报有修订版时，能否标出查询结果引用的版本和发布日期？',
    englishCheck:'When a filing is amended, can analysts identify the version and publication date behind a search result?'
  },
  {
    id:'org-gatherhq-com',name:'GatherHQ',website:'https://www.gatherhq.com/',sector:'research',
    externalId:'39579',batch:'F26',source:'https://www.ycombinator.com/companies/gatherhq',
    snapshot:'用 AI 访谈实际买家，为企业营销团队测试传播内容和评估客户反应。',
    zh:'由智能体持续访谈实际买家，用访谈内容帮助营销团队制作材料和模拟客户反应。',
    en:'Marketing teams use recurring buyer interviews to create content and simulate customer responses.',
    check:'模拟结果和买家原话同时出现时，能否清楚标明哪些反馈来自真实访谈？',
    englishCheck:'When a report combines simulations and quotes, can the team distinguish actual buyer statements?'
  },
  {
    id:'org-keyframelabs-com',name:'Keyframe Labs',website:'https://keyframelabs.com/',sector:'creative',
    externalId:'31432',batch:'P26',source:'https://www.ycombinator.com/companies/keyframe-labs',
    snapshot:'开发能根据用户语音和画面实时回应的虚拟人及多模态智能体。',
    zh:'为应用开发者提供能够实时回应用户的交互式虚拟人模型。',
    en:'Provides interactive avatar models that respond to users in real time within applications.',
    check:'用户在虚拟人回答中途改问另一个问题，能否停止旧回答并转向新问题？',
    englishCheck:'When a user interrupts with a new question, does the avatar stop its earlier answer and respond to the change?'
  },
  {
    id:'org-lantern-md',name:'Lantern AI',website:'https://lantern.md/',sector:'operations',
    externalId:'35190',batch:'F26',source:'https://www.ycombinator.com/companies/lantern-ai',
    snapshot:'提供招聘管理系统，支持智能体寻找候选人、筛选简历并安排面试。',
    zh:'面向企业招聘团队，支持寻找候选人、审阅申请和开展 AI 面试。',
    en:'Recruiting teams can source candidates, review applications and conduct AI interviews.',
    check:'用虚构简历测试同一候选人投递两个岗位，能否将面试记录正确归入各岗位？',
    englishCheck:'If a mock applicant applies for two jobs, are interview records linked to the right openings?'
  },
  {
    id:'org-lexius-ai',name:'Lexius',website:'https://www.lexius.ai/',sector:'operations',
    externalId:'31094',batch:'W26',source:'https://www.ycombinator.com/companies/lexius',
    snapshot:'结合门店监控画面与收银记录，帮助零售商发现漏扫商品。',
    zh:'把收银通道画面与收银机记录对应起来，帮助零售团队检查漏扫情况。',
    en:'Retail teams compare checkout camera footage with register records to identify missed scans.',
    check:'顾客扫描后又取消一件商品，复核人员能否将撤销记录与漏扫区分开？',
    englishCheck:'Can staff distinguish a scanned item later voided at checkout from an item that was never scanned?'
  },
  {
    id:'org-lightsprint-ai',name:'LightSprint',website:'https://lightsprint.ai/',sector:'coding',
    externalId:'31360',batch:'P26',source:'https://www.ycombinator.com/companies/lightsprint',
    snapshot:'让产品经理和设计师描述界面需求，生成针对现有代码库的改动供工程师审核。',
    zh:'让产品团队以可视化方式规划软件改动，借助云端智能体开发并预览效果。',
    en:'Product teams can plan changes visually, use cloud agents to build them and preview the results.',
    check:'两名同事提出不同界面修改时，能否分别预览每项变更再决定采用哪一项？',
    englishCheck:'Can a team preview two proposed interface changes separately before choosing one?'
  },
  {
    id:'org-limnion-ai',name:'Limnion',website:'https://limnion.ai/',sector:'infra',
    externalId:'33243',batch:'F26',source:'https://www.ycombinator.com/companies/limnion',
    snapshot:'将智能体运行日志与调用记录写入企业自有存储，供工程师查询分析。',
    zh:'为工程团队提供基于开放标准的遥测数据存储，涵盖智能体运行记录。',
    en:'Provides storage based on open telemetry standards for engineering teams tracking agent workflows.',
    check:'一次任务跨越两个服务时，能否按同一追踪编号找回完整的运行记录？',
    englishCheck:'Can engineers recover the full trace for a job spanning two services using one trace identifier?'
  },
  {
    id:'org-markovstudios-com',name:'Markov',website:'https://www.markovstudios.com/',sector:'infra',
    externalId:'32988',batch:'S26',source:'https://www.ycombinator.com/companies/markov',
    snapshot:'将专业人员的工程设计和电脑操作流程制成训练数据集及强化学习环境。',
    zh:'把专业人员的工程及电脑操作记录整理成训练数据集和强化学习环境。',
    en:'Turns expert engineering and computer workflows into datasets and reinforcement learning environments.',
    check:'专家采用两种不同方法完成同一任务时，数据集能否保留两条独立路径？',
    englishCheck:'If experts complete a task in two valid ways, does the dataset preserve both paths?'
  },
  {
    id:'org-ontora-com',name:'Ontora',website:'https://ontora.com/',sector:'operations',
    externalId:'31428',batch:'P26',source:'https://www.ycombinator.com/companies/ontora',
    snapshot:'通过智能体访谈员工，整理企业实际工作流程与自动化机会。',
    zh:'通过访谈员工记录实际工作流程，帮助企业找出阻塞环节。',
    en:'Interviews employees to map actual workflows and identify bottlenecks for operations teams.',
    check:'上下游对交接步骤描述不一致时，能否保留双方说法并标出待核环节？',
    englishCheck:'If teams disagree on a handoff, can a reviewer see both accounts and the step that needs clarification?'
  },
  {
    id:'org-openvector-com',name:'OpenVector',website:'https://openvector.com/',sector:'operations',
    externalId:'31301',batch:'S26',source:'https://www.ycombinator.com/companies/openvector',
    snapshot:'将现有摄像头接入视觉模型，识别指定现场事件并触发业务系统操作。',
    zh:'现场团队可以用文字描述要监测的任务，借助现有摄像头识别生产停滞等事件。',
    en:'Site teams describe what to watch for on existing cameras, such as a production cycle stopping.',
    check:'用模拟录像分别展示计划停机和异常停顿，能否只标出需要跟进的片段？',
    englishCheck:'Can a reviewer distinguish a scheduled pause from an unexpected stoppage in test footage?'
  },
  {
    id:'org-ossus-com',name:'Ossus',website:'https://www.ossus.com/',sector:'education',
    externalId:'31283',batch:'W26',source:'https://www.ycombinator.com/companies/ossus',
    snapshot:'原名 Librar Labs，面向图书馆提供 AI 辅助的馆藏检索和管理软件。',
    zh:'为学校图书馆开发馆务管理系统，辅助图书管理员处理日常事务。',
    en:'Builds a library management system for school librarians handling routine collection work.',
    check:'给同一本书录入两册馆藏，能否分别核对借出和归还状态？',
    englishCheck:'When a library owns two copies of one title, can staff check each copy’s loan and return status separately?'
  },
  {
    id:'org-overshoot-ai',name:'Overshoot',website:'https://overshoot.ai/',sector:'infra',
    externalId:'31171',batch:'W26',source:'https://www.ycombinator.com/companies/overshoot',
    snapshot:'为模型研发和部署团队提供推理性能优化服务。',
    zh:'分析模型在客户硬件上的运行负载，按性能目标和质量约束调整推理部署镜像。',
    en:'Profiles workloads on customer hardware and tunes inference images to meet performance and quality targets.',
    check:'在同一硬件上重放固定请求，团队能否同时比较响应时间和输出质量？',
    englishCheck:'Can engineers replay fixed requests on the same hardware and compare both latency and output quality?'
  },
  {
    id:'org-pantainsure-com',name:'Panta',website:'https://pantainsure.com/',sector:'finance',
    externalId:'31077',batch:'W26',source:'https://www.ycombinator.com/companies/panta',
    snapshot:'为企业提供保险经纪服务，用 AI 整理投保材料并跟进保单。',
    zh:'将 AI 辅助的内部流程与持牌经纪人服务结合，协助企业办理商业保险。',
    en:'Combines AI-assisted internal workflows with licensed brokers to help businesses arrange commercial coverage.',
    check:'模拟投保资料出现两版资产清单时，能否让经纪人核对所用版本再继续？',
    englishCheck:'If two asset lists are submitted in a mock case, can a broker confirm the right version before proceeding?'
  },
  {
    id:'org-payna-com',name:'Payna',website:'https://payna.com/',sector:'legal',
    externalId:'31066',batch:'W26',source:'https://www.ycombinator.com/companies/payna',
    snapshot:'为按揭贷款机构整理各州牌照申请，跟踪续期和持续合规事项。',
    zh:'为受监管企业整理牌照申请、续期、变更和监管机构的后续问询。',
    en:'Helps regulated businesses manage license filings, renewals, amendments and regulator follow-ups.',
    check:'两个地区的续期材料不同，团队能否分别追踪待补文件和回复期限？',
    englishCheck:'Can staff track missing documents and response dates separately for renewals in two jurisdictions?'
  },
  {
    id:'org-perfectly-so',name:'Perfectly',website:'https://www.perfectly.so/',sector:'operations',
    externalId:'31153',batch:'W26',source:'https://www.ycombinator.com/companies/perfectly',
    snapshot:'结合 AI 和招聘顾问，为雇主寻找、筛选并推荐候选人。',
    zh:'帮助招聘团队寻找和联系候选人，开展初筛并推荐可进入面试的人选。',
    en:'Helps recruiters source, contact and screen candidates for interviews.',
    check:'用虚构应聘者撤回申请后，能否将其移出后续联系名单并保留处理记录？',
    englishCheck:'If a mock applicant withdraws, can recruiters verify removal from future outreach and review the record?'
  },
  {
    id:'org-replicas-dev',name:'Replicas',website:'https://replicas.dev/',sector:'coding',
    externalId:'31345',batch:'P26',source:'https://www.ycombinator.com/companies/replicas',
    snapshot:'为研发团队提供可在后台运行的编程智能体，异步完成开发任务。',
    zh:'让研发团队把编程任务交给云端智能体，在隔离的虚拟机中执行。',
    en:'Engineering teams delegate coding tasks to cloud agents working in isolated virtual machines.',
    check:'两个任务同时修改同一文件时，能否分别查看各自的改动并独立决定是否采用？',
    englishCheck:'If two tasks edit the same file, can engineers review and accept their changes independently?'
  },
  {
    id:'revnu',name:'Revnu',website:'https://revnu.com/',sector:'sales',
    externalId:'31527',batch:'P26',source:'https://www.ycombinator.com/companies/revnu',
    snapshot:'帮助创业团队测试客户外联、付费广告和 AI 搜索等获客渠道，复用有效的营销经验。',
    zh:'帮创业团队研究买家、准备外联内容、投放广告和发布搜索内容，并跟踪结果。',
    en:'Helps founders research buyers, prepare outreach, run ads, publish search content and track results.',
    check:'在关闭发布权限的演示中，能否分别检查各渠道草稿和目标受众？',
    englishCheck:'With publishing disabled in a demo, can founders inspect each channel’s draft and intended audience?'
  },
  {
    id:'org-sitefire-ai',name:'Sitefire',website:'https://sitefire.ai/',sector:'sales',
    externalId:'31203',batch:'W26',source:'https://www.ycombinator.com/companies/sitefire',
    snapshot:'追踪品牌在 AI 搜索答案中的展示与引用，帮助网站团队调整内容。',
    zh:'为品牌团队识别影响 AI 搜索可见度的内容，并协助生成相关材料。',
    en:'Helps brand teams identify content that affects visibility in AI responses and create new material.',
    check:'修改页面后重测同一组问题，能否分开记录品牌提及和实际页面引用？',
    englishCheck:'After a page edit, can the team rerun fixed queries and separate brand mentions from page citations?'
  },
  {
    id:'org-sona8-com',name:'Sona8',website:'https://sona8.com/',sector:'research',
    externalId:'36777',batch:'F26',source:'https://www.ycombinator.com/companies/sona8',
    snapshot:'用多语种语音助手访谈员工，整理业务流程图和常见例外情况。',
    zh:'用多语言语音访谈了解员工如何工作，供咨询团队比较不同部门和地点的问题。',
    en:'Consulting teams use multilingual voice interviews to compare workflow issues across sites and departments.',
    check:'两个部门用不同语言描述同一异常时，能否归纳共同问题并保留各自的原话？',
    englishCheck:'When teams describe one exception in two languages, can the shared issue be linked to both original accounts?'
  },
  {
    id:'org-summerengine-com',name:'Summer Engine',website:'https://www.summerengine.com/',sector:'creative',
    externalId:'34497',batch:'F26',source:'https://www.ycombinator.com/companies/summer-engine',
    snapshot:'为创作者提供 AI 游戏开发环境，支持制作二维和三维游戏。',
    zh:'提供创作者与智能体协作制作、体验和销售游戏的环境。',
    en:'Provides an environment where creators work with agents to build, play and sell games.',
    check:'用自制关卡改变一条规则后，能否先试玩新版并保留旧版供比较？',
    englishCheck:'After a rule change in an original level, can a creator play the revision and keep the prior version for comparison?'
  },
  {
    id:'org-superlog-sh',name:'Superlog',website:'https://superlog.sh/',sector:'infra',
    externalId:'31380',batch:'P26',source:'https://www.ycombinator.com/companies/superlog',
    snapshot:'帮助工程团队从线上运行数据中识别常规告警遗漏的问题。',
    zh:'分析现有监控系统的日志，发现异常模式并向工程团队提供问题依据和修复建议。',
    en:'Analyzes monitoring logs for unusual patterns and gives engineers evidence and suggested fixes.',
    check:'向测试日志注入同一故障的多条记录，能否归并为一个问题并回到原始日志？',
    englishCheck:'Can repeated entries for one test failure be grouped into a single finding linked to the original logs?'
  },
  {
    id:'org-absurd-com',name:'Absurd',website:'https://absurd.com/',sector:'creative',
    externalId:'30958',batch:'F25',source:'https://www.ycombinator.com/companies/absurd',
    snapshot:'为影视制作与广告团队提供 AI 协作画布，辅助构思、分镜与视频制作。',
    zh:'为影视制作团队提供在线协作白板，可集中生成、整理和审阅 AI 视频与图片。',
    en:'Film teams use a shared online board to generate, organize and review AI images and videos.',
    check:'同一镜头有两版素材时，审阅者能否把反馈准确关联到对应版本？',
    englishCheck:'With two versions of a shot on the board, can reviewers attach feedback to the correct version?'
  },
  {
    id:'org-dedaluslabs-ai',name:'Dedalus Labs',website:'https://www.dedaluslabs.ai/',sector:'infra',
    externalId:'30605',batch:'S25',source:'https://www.ycombinator.com/companies/dedalus-labs',
    snapshot:'向开发者提供可持续运行的虚拟机，用于部署 AI 智能体。',
    zh:'为智能体提供独立的计算环境，可持续运行软件并保存文件和工作状态。',
    en:'Gives agents isolated computers that can run software and retain files and working state.',
    check:'让测试任务暂停后再继续，团队能否核对文件内容和上次工作进度？',
    englishCheck:'After a test task pauses, can its team verify the retained files and resume from the previous state?'
  },
  {
    id:'org-eloquentai-co',name:'Eloquent AI',website:'https://eloquentai.co/',sector:'finance',
    externalId:'30513',batch:'P25',source:'https://www.ycombinator.com/companies/eloquent-ai',
    snapshot:'帮助金融机构将受监管的业务流程交给智能体执行。',
    zh:'为金融服务团队提供跨聊天、邮件、工单和电话的客服智能体，并连接现有业务系统。',
    en:'Financial service teams can handle chat, email, tickets and calls through agents connected to existing systems.',
    check:'模拟客户先发邮件再来电时，能否关联同一请求并避免重复处理？',
    englishCheck:'When a test customer emails and then calls, can both contacts be linked without processing the request twice?'
  },
  {
    id:'org-flick-art',name:'Flick',website:'https://flick.art/',sector:'creative',
    externalId:'30884',batch:'F25',source:'https://www.ycombinator.com/companies/flick',
    snapshot:'为短片创作者提供从构思、镜头设计到成片的 AI 制作工具。',
    zh:'为创作者提供用 AI 制作完整短片的软件，覆盖多个镜头的创作。',
    en:'Provides filmmaking software for creators producing complete short films with AI.',
    check:'替换自制短片中间的一个镜头后，前后镜头中的道具是否保持一致？',
    englishCheck:'If a creator replaces a middle shot in an original short film, do props remain consistent across adjoining shots?'
  },
  {
    id:'org-video-golpoai-com',name:'Golpo',website:'https://video.golpoai.com/',sector:'creative',
    externalId:'30618',batch:'S25',source:'https://www.ycombinator.com/companies/golpo',
    snapshot:'从文档和文字提示生成带解说的白板视频，用于教学和知识传播。',
    zh:'根据文字提示或文档生成白板讲解视频，供内容团队继续编辑。',
    en:'Turns a prompt or document into a whiteboard explainer video that content teams can edit.',
    check:'源文档修改一个术语后，能否在成片中定位并更正相应的画面和解说？',
    englishCheck:'After a term changes in the source document, can editors locate and correct the corresponding visual and narration?'
  },
  {
    id:'org-helonic-com',name:'Helonic',website:'https://helonic.com/',sector:'operations',
    externalId:'30911',batch:'F25',source:'https://www.ycombinator.com/companies/helonic',
    snapshot:'原名 Articulate，帮助建筑承包商在开工前找出不同设计图纸间的冲突。',
    zh:'根据各专业的 PDF 图纸检查冲突与不一致，供施工团队在开工前复核。',
    en:'Checks PDF drawings from different disciplines for conflicts before construction begins.',
    check:'在模拟图纸中改动一处管线位置，能否标出受影响的两张图纸和对应位置？',
    englishCheck:'When a pipe moves in a mock plan, can the team locate the conflict on both affected drawings?'
  },
  {
    id:'org-humanbehavior-co',name:'Human Behavior',website:'https://www.humanbehavior.co/',sector:'research',
    externalId:'30497',batch:'P25',source:'https://www.ycombinator.com/companies/human-behavior',
    snapshot:'用视觉模型分析用户操作回放，帮助产品团队理解用户遇到的问题。',
    zh:'借助视觉模型分析网站访问过程，让产品团队了解用户的实际操作。',
    en:'Uses vision models to analyze website sessions so product teams can inspect how visitors use a feature.',
    check:'同一页面出现多次往返操作时，能否找回对应会话并确认用户卡在哪一步？',
    englishCheck:'When visitors repeatedly return to a page, can the team locate the relevant session and inspect the sticking point?'
  },
  {
    id:'org-hyperspell-com',name:'Hyperspell',website:'https://hyperspell.com/',sector:'infra',
    externalId:'30854',batch:'F25',source:'https://www.ycombinator.com/companies/hyperspell',
    snapshot:'连接企业已有工具，为智能体建立跨应用的组织知识与记忆。',
    zh:'连接企业工具，把文件和对话整合为按权限访问、可追溯来源的智能体上下文。',
    en:'Connects workplace tools to give agents permission-aware context from documents and conversations with source references.',
    check:'原始文件权限变更后，新回答能否排除受限内容并保留其他可用出处？',
    englishCheck:'After access to one file changes, do new answers exclude its restricted content while retaining other sources?'
  },
  {
    id:'org-leapingai-com',name:'Leaping AI',website:'https://www.leapingai.com/',sector:'voice',
    externalId:'30181',batch:'W25',source:'https://www.ycombinator.com/companies/leaping-ai',
    snapshot:'为呼叫中心补充非营业时段的电话与短信接待，及时跟进潜在客户。',
    zh:'为客服和销售团队部署电话与短信助手，处理客户咨询、线索初筛和预约。',
    en:'Customer service and sales teams deploy voice and text agents to handle inquiries, qualify leads and book appointments.',
    check:'测试客户先电话预约再发短信改期，能否只保留一个有效预约？',
    englishCheck:'If a test customer books by phone and reschedules by text, does only one active appointment remain?'
  },
  {
    id:'org-luminal-com',name:'Luminal',website:'https://luminal.com/',sector:'infra',
    externalId:'30804',batch:'S25',source:'https://www.ycombinator.com/companies/luminal',
    snapshot:'开发 GPU 代码生成与优化框架，加速 AI 模型推理。',
    zh:'为模型工程团队开发生成 GPU 代码的机器学习框架和编译器。',
    en:'Builds a machine learning framework and compiler that generate GPU code for model engineering teams.',
    check:'同一模型编译前后，团队能否用固定输入核对输出差异和运行时间？',
    englishCheck:'Can engineers compare outputs and run times on fixed inputs before and after compiling a model?'
  },
  {
    id:'org-manufact-com',name:'Manufact',website:'https://manufact.com/',sector:'infra',
    externalId:'30710',batch:'S25',source:'https://www.ycombinator.com/companies/manufact',
    snapshot:'为 MCP 工具开发者提供插件部署、跨客户端测试和调用分析。',
    zh:'为开发团队提供云端平台，用于部署 MCP 服务并向智能体客户端提供插件。',
    en:'Gives developers cloud infrastructure for MCP servers and plugins used by AI clients.',
    check:'在两个客户端连接同一测试服务时，能否核对工具参数定义与返回格式？',
    englishCheck:'When two clients connect to one test server, can developers compare tool parameters and response formats?'
  },
  {
    id:'org-mastra-ai',name:'Mastra',website:'https://mastra.ai/',sector:'infra',
    externalId:'30304',batch:'W25',source:'https://www.ycombinator.com/companies/mastra',
    snapshot:'为 TypeScript 工程团队提供智能体开发框架，支持运行和监控长时间任务。',
    zh:'为 TypeScript 团队提供开源智能体开发框架，支持工作流程、知识检索和质量评估。',
    en:'Provides an open-source TypeScript framework for building agents with workflows, retrieval and quality evaluations.',
    check:'替换工作流中的一个检索步骤后，能否用同一组问题比较答案质量？',
    englishCheck:'After replacing one retrieval step, can developers compare answer quality on a fixed set of questions?'
  },
  {
    id:'org-motives-ai',name:'Motives',website:'https://motives.ai/',sector:'research',
    externalId:'30713',batch:'S25',source:'https://www.ycombinator.com/companies/motives',
    snapshot:'为市场研究团队主持消费者视频访谈，分析访谈内容并交付研究结论。',
    zh:'为消费品牌主持和分析视频访谈，帮助团队了解消费者偏好并测试新想法。',
    en:'Runs and analyzes video interviews for consumer brands testing ideas and studying preferences.',
    check:'受访者对两个概念的态度不同，能否分别追溯各自的评价和视频片段？',
    englishCheck:'If a participant reacts differently to two concepts, can the team locate the comments and video for each one?'
  },
  {
    id:'org-orangeslice-ai',name:'Orange Slice',website:'https://orangeslice.ai/',sector:'sales',
    externalId:'30642',batch:'S25',source:'https://www.ycombinator.com/companies/orange-slice',
    snapshot:'为销售团队提供潜在客户数据补全和获客工具，支持智能体共同使用。',
    zh:'让销售团队用对话描述要补充的企业信息，由 AI 在表格中生成并运行对应列。',
    en:'Sales teams describe company data they need in chat, and AI creates and populates spreadsheet columns.',
    check:'两条记录的公司名相同但网址不同，补全后的数据能否按网址核对？',
    englishCheck:'When company names match but websites differ, can sales staff verify enriched values against each website?'
  },
  {
    id:'org-pally-com',name:'Pally',website:'https://pally.com/',sector:'operations',
    externalId:'30755',batch:'S25',source:'https://www.ycombinator.com/companies/pally',
    snapshot:'通过短信提供个人助理服务，整理联系人和待跟进的事项。',
    zh:'用户可通过短信与个人助手交互，连接邮箱、日历、文件和任务。',
    en:'A personal assistant works by text message and connects to inboxes, calendars, files and tasks.',
    check:'日程和邮件中的会议时间冲突时，助手能否列出两个时间并等待确认？',
    englishCheck:'When email and calendar times conflict, can the assistant show both and ask for confirmation?'
  },
  {
    id:'org-sellraze-com',name:'SellRaze',website:'https://sellraze.com/',sector:'sales',
    externalId:'30887',batch:'F25',source:'https://www.ycombinator.com/companies/sellraze',
    snapshot:'为二手卖家识别待售物品、估算市场价格并生成可在多个平台发布的商品信息。',
    zh:'根据商品照片识别物品、估算售价，并为卖家生成面向多个平台的商品信息。',
    en:'Helps sellers identify an item from a photo, estimate its price and draft listings for multiple marketplaces.',
    check:'同款商品新旧程度不同，卖家能否分别复核商品状况和建议价格再发布？',
    englishCheck:'For items in different conditions, can sellers review each description and estimated price before publishing?'
  },
  {
    id:'org-sim-ai',name:'Sim',website:'https://sim.ai/',sector:'infra',
    externalId:'30440',batch:'P25',source:'https://www.ycombinator.com/companies/sim',
    snapshot:'原名 Sim Studios，帮助企业把日常工作流程转成可在后台运行的 AI 智能体。',
    zh:'把团队现有工作流程转为在后台运行的智能体，提供执行记录和集成。',
    en:'Converts team workflows into background agents with integrations and execution monitoring.',
    check:'中途暂停再启动一个多步骤流程，能否检查已完成的步骤没有被重复执行？',
    englishCheck:'After a workflow resumes, can the team verify that completed steps did not run twice?'
  },
  {
    id:'org-slashy-com',name:'Slashy',website:'https://www.slashy.com/',sector:'operations',
    externalId:'30669',batch:'S25',source:'https://www.ycombinator.com/companies/slashy',
    snapshot:'把 AI 助手嵌入邮件与办公工具，整理收件箱、起草回复并协调日程。',
    zh:'为创业和运营团队整理收件箱、按过往邮件风格起草回复、跟踪待办和日程。',
    en:'Organizes inboxes, drafts replies in the sender’s style and tracks follow-ups and calendars for operations teams.',
    check:'同一邮件线程已收到确认回复，后续待办能否及时标为完成？',
    englishCheck:'When confirmation arrives in an email thread, is its pending follow-up marked complete?'
  },
  {
    id:'tegore',name:'Tegore',website:'https://tegore.ai/',sector:'education',
    externalId:'30463',batch:'P25',source:'https://www.ycombinator.com/companies/tegore',
    snapshot:'为六至十二年级学生提供数学辅导，用不同讲解方式帮助学生理解课堂概念。',
    zh:'依据学校课程设计代数等数学辅导内容，通过语音和互动材料讲解。',
    en:'Designs school math lessons, including algebra, with spoken explanations and interactive material.',
    check:'学生第一次做错代数题后，能否得到针对错误步骤的提示并重新作答？',
    englishCheck:'After an incorrect algebra attempt, can a learner receive a hint about the mistaken step and try again?'
  },
  {
    id:'org-promptingcompany-com',name:'The Prompting Company',website:'https://www.promptingcompany.com/',sector:'sales',
    externalId:'30607',batch:'S25',source:'https://www.ycombinator.com/companies/the-prompting-company',
    snapshot:'帮助品牌改善产品信息，使 AI 搜索服务和购物助手能发现、引用和推荐商品。',
    zh:'帮助企业检查产品在 AI 回答中的呈现方式，并测试智能体能否找到所需文档。',
    en:'Helps companies inspect how AI answers describe their products and test whether agents can find the relevant documentation.',
    check:'更新一份产品指南后，能否分别识别只提及产品的回答和引用新版文档的回答？',
    englishCheck:'After a guide changes, can the team separate product mentions from answers citing the revised documentation?'
  },
  {
    id:'org-uplane-com',name:'Uplane',website:'https://uplane.com/',sector:'sales',
    externalId:'30844',batch:'F25',source:'https://www.ycombinator.com/companies/uplane',
    snapshot:'为营销团队生成广告图片、视频和落地页，并协助分配渠道预算。',
    zh:'为营销团队生成广告和配套落地页，并在多个广告渠道之间调整支出。',
    en:'Creates ads and matching landing pages for marketing teams and manages spending across channels.',
    check:'在不投放的模拟计划中，广告文案、落地页和各渠道预算是否能逐一复核？',
    englishCheck:'In a simulation with ads disabled, can a team review each ad, its landing page and its channel budget together?'
  },
  {
    id:'org-upliftai-org',name:'Uplift AI',website:'https://upliftai.org/',sector:'voice',
    externalId:'30806',batch:'S25',source:'https://www.ycombinator.com/companies/uplift-ai',
    snapshot:'开发支持乌尔都语的语音模型和电话智能体，服务本地企业。',
    zh:'向开发者提供乌尔都语、孟加拉语等区域语言的语音模型接口和开发工具。',
    en:'Provides voice models for languages such as Urdu and Bengali through APIs and developer tools.',
    check:'同一组地名在两种语言中读音不同，能否分别试听并记录读错的词？',
    englishCheck:'Can reviewers listen to the same place names in both languages and record pronunciation errors separately?'
  },
  {
    id:'youlearn',name:'YouLearn',website:'https://www.youlearn.ai/',sector:'education',
    externalId:'30442',batch:'P25',source:'https://www.ycombinator.com/companies/youlearn',
    snapshot:'学生上传课件、讲座或视频后，AI 将内容整理成笔记，支持随时提问和测验。',
    zh:'把大学生的学习资料整理为笔记，提供对话式辅导和个性化测验。',
    en:'Turns college course materials into notes, conversational tutoring and personalized tests.',
    check:'给两门课上传含同名术语的讲义，能否分别生成只涉及本课程的测验？',
    englishCheck:'For courses sharing a term, can a student generate quizzes limited to the notes of each course?'
  },
  {
    id:'org-a0-dev',name:'a0.dev',website:'https://a0.dev/',sector:'coding',
    externalId:'30223',batch:'W25',source:'https://www.ycombinator.com/companies/a0-dev',
    snapshot:'让创业者用 AI 编写移动应用，集成支付功能并提交到应用商店。',
    zh:'帮助移动应用开发者用 AI 生成定制的 React Native 项目。',
    en:'Helps mobile developers generate custom React Native projects with AI.',
    check:'按同一需求生成两个平台的应用后，能否在测试设备上复核页面跳转是否一致？',
    englishCheck:'Can developers check that the generated app follows the same navigation flow on test devices for both platforms?'
  }
]

const byId=new Map(reviews.map(p=>[p.id,p]))
const names=new Set(reviews.map(p=>nameKey(p.name)))
const domains=new Set(reviews.map(p=>domain(p.website)))
const seasons:Record<string,string>={W:'Winter',P:'Spring',S:'Summer',F:'Fall'}

// Reserve other uses of a reviewed identity too. A failed match must never
// fall through to generic editorial evidence for that name, host or slug.
export function ycCovered(row:Identity):boolean{
  if(byId.has(row.id)||row.slug&&byId.has(row.slug)||names.has(nameKey(row.name)))return true
  try{return !!row.website&&domains.has(domain(row.website))}catch{return false}
}

export function ycEnglishFor(c:{slug:string,name:string,website:string,summary?:string}):{summary:string,check:string}|undefined{
  const p=byId.get(c.slug)
  if(!p||p.name!==c.name)return
  try{if(domain(p.website)!==domain(c.website))return}catch{return}
  if(c.summary&&c.summary!==p.snapshot&&c.summary!==p.zh)return
  return {summary:p.en,check:'YC '+p.batch+' · '+p.englishCheck}
}

export function ycEnglishSummary(slug:string,name:string):string|undefined{
  const p=byId.get(slug)
  return p&&p.name===name?p.en:undefined
}

export function ycCoverageFor(row:Profile,links:Link[],english:boolean){
  const p=byId.get(row.id)
  if(!p||row.slug!==p.id||row.name!==p.name||row.website!==p.website||row.summary!==p.snapshot||
    row.ai!==1||row.status!=='Active'||!Array.isArray(links))return
  if(!/^20\d\d-\d\d-\d\d$/.test(row.checked)||row.checked<'2026-12-25'||!Number.isFinite(Date.parse(row.checked))||
    new Date(row.checked).toISOString().slice(0,10)!==row.checked)return
  const yc=links.filter(l=>l?.kind==='yc'),core=links.filter(l=>l?.kind==='core')
  if(core.length!==1||core[0].externalId!==p.id||core[0].label!=='精研资料'||yc.length!==1)return
  const [entry]=yc,year=2000+Number(p.batch.slice(1))
  if(entry.externalId!==p.externalId||entry.source!==p.source||entry.batch!==p.batch||entry.year!==year||
    entry.label!=='YC · '+seasons[p.batch[0]]+' '+year)return
  return {source:p.source,checked,sector:p.sector,year,batch:p.batch,summary:english?p.en:p.zh,
    ask:'YC '+p.batch+' · '+(english?p.englishCheck:p.check)}
}
