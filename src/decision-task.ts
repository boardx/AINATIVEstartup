// Route only a single supported workflow. Eligibility of the buyer, cohort,
// vendors and their evidence must be checked independently by the caller.
const negative=/\b(?:not|no|never|neither|without|except|excluding|exclude|instead of|rather than|unrelated to|\w+n['’]t)\b/
const negativeZh=/不(?:是|做|要|用|需要|希望|涉及|考虑|包括|包含|想|打算|支持|适用|关心|再|采购|比较|对比|审查|处理|选用|选购|分析|研究)|无需|无须|并非|而非|排除|拒绝|禁止|非(?:代码审查|合同审查|退款|发票处理)/

// Some neighboring tasks use almost identical words, but the evidence is for
// a different deliverable. Do not silently discard a second requested task.
const differentTask=[
  // Explanatory answers, physical goods, individual contact lists and
  // redistribution rights are outside a decision-brief subscription.
  /\b(?:stop (?:looking for|comparing|evaluating|researching)|already (?:picked|bought|chose|selected)|personal (?:phone|mobile|cell)|republish|resell|redistribut\w*|licen[cs]e (?:the|your|our) (?:data|database|dataset)|physical hardware)\b/,
  /一句话.{0,5}(?:描述|说明|解释)|概念辨析|培训用|辞典|已(?:经)?(?:买了|选好|签约)|停止(?:比较|对比)|服务器硬件|硬盘|内存条|个人手机|私人电话|转售|转授权|再分发|全库授权/,
  // An explanation, training class or regulated building inspection cannot
  // be fulfilled by a product shortlist.
  /\b(?:what (?:does .* mean|is (?:a )?(?:code review|competitive intelligence|contract review)|are (?:refunds|invoices))|(?:please |you )?define |definition (?:of|for)|glossary|training course|(?:building|fire|safety|zoning|municipal) code review|in person)\b/,
  /什么是|是什么意思|名词解释|写.{0,6}(?:定义|解释)|培训班|考试题|(?:诊断|病历|临床|医疗)(?:编码|代码)|不买|不采购|不打算|不涉及|不想买/,
  /\b(?:code (?:generation|completion|of conduct)|(?:generate|write|complete) (?:source )?code|medical coding|(?:tax|vat|airline|flight|tuition|insurance) refunds?|(?:tax|investment|portfolio) returns?)\b/,
  /\b(?:smart contracts?|contract (?:signing|drafting|storage)|e ?signatures?|sign contracts?|invoice (?:generation|issuance|financing)|(?:issue|generate|send) invoices?|invoicing|reconciliation|payroll)\b/,
  /\b(?:market size|market sizing|market share|how (?:large|big) is the market|stock market|real estate|cryptocurrency|investment advice|fundraising (?:outreach|pitch)|lead generation|sales prospecting|vendor sourcing|supplier sourcing)\b/,
  /\b(?:(?:get|claim|request) (?:a |my )?(?:shopify |order )?refund|where is my refund|my refund request)\b/,
  /代码生成|生成代码|代码补全|病历编码|退税|税款退还|机票退款|学费退款|我要申请退款|我的退款|智能合约|合同(?:签署|起草|归档)|签署合同|电子签名|开票|开具发票|发票(?:融资|开具)|对账|薪资核算|市场(?:规模|份额)|股票市场|投资建议|销售(?:线索|获客)|挖掘客户|供应商寻源/
]

function industrialQuotes(text:string,zh:string){
  const industry=/\b(?:industrial|manufacturing|manufacturers?|machinery|machine parts|metal fabrication|mro)\b/.test(text)||
    /工业|制造业|制造商|机械(?:设备|配件|零件)|机加工|五金(?:分销|批发)|机电设备/.test(zh)
  if(!industry)return false
  if(/\b(?:compare|rank|evaluate|collect|request|solicit) (?:supplier |vendor |incoming )?(?:quotes?|quotations?|bids?)\b/.test(text)||
    /\b(?:find|source|select|compare) (?:industrial )?(?:suppliers?|vendors?)\b|\b(?:procurement team|our rfqs?|purchasing team)\b/.test(text)||
    /比价|寻源|找供应商|向供应商询价|收集报价|(?:比较|对比|评估|筛选)(?:不同|多家)?(?:供应商|厂商|报价)/.test(zh))return false
  const seller=/\b(?:sales|distributors?|manufacturers?|suppliers?|customer (?:rfqs?|requests?|inquiries|enquiries)|(?:for|to) (?:our )?(?:customers?|clients?))\b/.test(text)||
    /销售|分销商|经销商|制造商|供应商|客户(?:发来|发出|提出|的)?(?:询价|需求|邮件)|(?:给|为|向)客户/.test(zh)
  const produce=/\b(?:generate|create|prepare|draft|produce|automate|build|generating|creating|preparing|drafting) (?:a |the )?(?:sales |customer |price )?(?:quotes?|quotations?)\b/.test(text)||
    /\b(?:quoting|(?:into|to) (?:sales )?(?:quotes?|quotations?)|quote (?:generation|automation))\b/.test(text)||
    /(?:生成|制作|拟定|编制|起草|自动|变成|转成|转为|出具|回传|计算|回复)(?:销售|客户|正式)?报价|(?:销售|询价转)报价|报价单?(?:自动化|生成|制作)/.test(zh)
  return seller&&produce
}

function coding(text:string,zh:string){
  if(/github|gitlab|代码库/.test(zh)&&/合并|提交|拉取请求/.test(zh)&&/评审|审查|编码规范|检查改动/.test(zh))return true
  return /\b(?:code review(?:s|ers?|ing)?|review(?:ing|s)? (?:our |my |the )?(?:source )?code)\b/.test(text)||
    /\b(?:reviews|checks|inspects) (?:the |our )?(?:pull|merge) requests?\b/.test(text)||
    /\b(?:pull|merge) requests?\b/.test(text)&&/\b(?:naming conventions?|style guide|lint rules?|review comments?)\b/.test(text)||
    /(?:开发|软件|研发|仓库|工程师)/.test(zh)&&/补丁|代码变更|提交/.test(zh)&&/命名(?:约定|规范)|逐行(?:检查|挑错)|审查规则/.test(zh)||
    /\b(?:(?:pull|merge) request (?:reviews?|checks?|rules?|reviewers?)|(?:(?:review|check|inspect)(?:ing)?|reviews? of) (?:our |the )?(?:pull|merge) requests?)\b/.test(text)||
    /\b(?:gitlab|github|repository|repo|diff|code)\b/.test(text)&&/\b(?:pr|mr) (?:reviews?|checks?|rules?|reviewers?)\b/.test(text)||
    /(?:代码|合并请求|拉取请求)(?:审查|评审|审核|审阅|走查|检查|复核)|(?:审查|评审|审核|审阅|走查|检查|复核)(?:源代码|代码|合并请求|拉取请求)/.test(zh)||
    /(?:合并请求|拉取请求).{0,12}(?:规则|规范|误报|漏报)/.test(zh)
}
function refunds(text:string,zh:string){
  if(/\b(?:online shops?|e ?commerce|merchants?|retailers?|storefronts?)\b/.test(text)&&
    /\b(?:money back|reimbursements?|partial refunds?|refunds?)\b/.test(text)&&/\b(?:orders?|shoppers?|customers?)\b/.test(text))return true
  if(/网店|电商|店铺/.test(zh)&&/退(?:还|给)(?:客户|顾客|买家).{0,5}(?:钱|款)|原路退回/.test(zh))return true
  return /\b(?:(?:shopify|order|e ?commerce) refunds?|refund (?:approval|processing|automation|threshold|limit|review|workflow|tool|request|policy|cap)s?)\b/.test(text)||
    /\b(?:automate|approve|process|review|audit|handle|processing|approving|automating) (?:partial |customer |order )?refunds?\b/.test(text)||
    /\b(?:shopify|e ?commerce|merchant)\b/.test(text)&&/\b(?:returns? (?:automation|approval|workflow|management)|(?:automate|process|approve) returns?)\b/.test(text)||
    /(?:订单|售后|电商|客服|自动|处理|审核|审批|累计|重复|多次|部分|shopify)退款|(?:退款|退货)(?:自动化|审批|审核|上限|限额|流程|工具|处理|管理|规则|申请)/.test(zh)
}
function contracts(text:string,zh:string){
  if(/\b(?:contracts?|agreements?|clauses?)\b/.test(text)&&/\b(?:playbooks?|deviations?|redlines?|fallback language)\b/.test(text)&&
    /\b(?:legal|lawyers?|counsel|review|flag|compare|check|edits?)\b/.test(text))return true
  if(/合同|协议/.test(zh)&&/律师|法务|条款|范本/.test(zh)&&/标红|挑错|偏离|审阅|修订建议/.test(zh))return true
  return /\b(?:contract|agreement|nda|msa) (?:reviews?|reviewers?|redlin(?:e|ing)|analysis|risk assessment)\b/.test(text)||
    /\b(?:reviews?|redlines?|analyse|analyze|reviewing|redlining) (?:our |the |a )?(?:vendor |sales |legal |commercial |service )?(?:contracts?|agreements?|ndas?|msas?)\b/.test(text)||
    /\b(?:(?:missing|risky|non ?standard) clauses?|clause (?:review|risk|detection))\b/.test(text)||
    /(?:合同|协议|条款)(?:审查|评审|审阅|审核|复核|审校|红线|风险识别|风险审查)|(?:审查|审阅|审核|复核|审校|核对)(?:合同|协议|条款)|(?:遗漏|缺失|风险|不合规)条款|条款(?:遗漏|缺失)/.test(zh)
}
function research(text:string,zh:string){
  if(/\b(?:seed|venture|investment) funds?\b/.test(text)&&/\b(?:discover|screen|find|scout)\b/.test(text)&&
    /\b(?:technology firms?|early stage companies|fundraising history)\b/.test(text))return true
  return /\b(?:start ?up|private compan(?:y|ies)|private markets?|venture capital) (?:discovery|research|databases?|datasets?|data (?:platforms?|providers?)|scouting|intelligence|screening|funding data)\b/.test(text)||
    /\b(?:discover|find|screen|research|source|track) (?:early stage |ai )?(?:start ?ups|private companies)\b/.test(text)||
    /\b(?:(?:track|verify|look ?up|search|check) (?:start ?up |company )?funding rounds?|funding round (?:data|sources?|history|tracking))\b/.test(text)||
    /\b(?:venture capital|vc|start ?ups?|private equity|private companies)\b/.test(text)&&/\b(?:deal sourcing|investment screening|track(?:ing)? funding)\b/.test(text)||
    /(?:初创|创业|未上市|非上市|私营)(?:企业|公司)(?:数据库|数据平台|研究|检索|发现|查询|筛选|情报)|(?:筛选|发现|寻找|检索|查询|追踪)(?:早期|ai)?(?:初创|创业|未上市)(?:企业|公司)|(?:创投|投融资|创业融资)数据库/.test(zh)||
    /(?:追踪|核实|查询|核查|核对|跟踪)(?:(?:初创|创业|未上市)?(?:企业|公司)的?)?融资(?:轮次|记录|情况|历史)/.test(zh)
}
function market(text:string,zh:string){
  if(/\b(?:monitor|track|follow|compare)\b/.test(text)&&/\b(?:rivals?|rival companies)\b/.test(text)&&
    /\b(?:products?|prices?|launches|features|substitutes)\b/.test(text))return true
  return /\b(?:competitor (?:monitoring|tracking|analysis|research|intelligence|alerts?|mapping|comparison)|competitive (?:research|intelligence|analysis|monitoring|landscape))\b/.test(text)||
    /\b(?:(?:monitor|track|identify|find|research)(?:ing)?|map|mapping|compare|comparing) (?:our |direct |similar )?competitors?\b|\b(?:find|identify|discover) similar companies\b/.test(text)||
    /(?:竞品|竞争对手|竞对)(?:分析|研究|情报|监控|监测|跟踪|追踪|比较|对比|动态|预警|识别|发现|图谱)|(?:监控|监测|分析|跟踪|追踪|识别|对比|比较|发现|寻找)(?:直接|潜在|主要)?(?:竞品|竞争对手|竞对)|(?:查找|寻找|发现)(?:相似|对标)公司/.test(zh)
}
function invoice(text:string,zh:string){
  if(/(?:处理|审核|提取|读取|录入)(?:进货|采购|应付|报销|入库|供应商)发票|发票(?:中|里)?(?:自动)?提取(?:字段|金额|编号|税额)/.test(zh))return true
  if(/\b(?:supplier|vendor|purchase|incoming) invoices?\b/.test(text)&&
    /\b(?:extract|capture|read|digitize|scan)\b/.test(text)&&/\b(?:amounts?|line items?|fields?|totals?|dates?)\b/.test(text))return true
  if(/发票(?:自动|批量)?(?:读入|读进|读取|导入|入账|提取)/.test(zh))return true
  return /\b(?:invoice (?:processing|automation|capture|extraction|data extraction|ocr)|(?:process|capture|extract data from) (?:supplier |vendor |incoming )?invoices?)\b/.test(text)||
    /发票(?:处理|识别|信息提取|数据提取|录入|ocr)|(?:处理|识别|录入)(?:供应商|采购)?发票/.test(zh)
}

function supportTickets(text:string,zh:string){
  // Ticket routing in a help desk, not event tickets, bug tickets or work orders.
  const support=/\b(?:customer (?:service|support)|help ?desk|support (?:team|agents?|tickets?)|zendesk)\b/.test(text)
  if(support&&(
    /\b(?:triage|triaging|process|processing|handle|handling|route|routing|classify|classifying|categorize|categorise|assign|prioritize|prioritise|summarize|summarise|resolve) (?:our |incoming |new )?(?:zendesk )?(?:customer )?(?:support |service |help ?desk )?tickets?\b/.test(text)||
    /\bticket (?:triage|processing|handling|routing|classification|assignment|prioritization|prioritisation|resolution|summaries)\b/.test(text)||
    /\bdraft (?:replies|responses) (?:to|for) (?:customer )?(?:support |service |help ?desk )?tickets?\b/.test(text)))return true
  return /客服|客户(?:支持|服务)|售后|支持工单/.test(zh)&&(
    /(?:处理|分流|分派|分配|分拣|分类|识别|汇总|总结|解决|转派|路由|分级)(?:收到的|新到的|客户|客服|客户支持|售后|客户服务|支持)?工单/.test(zh)||
    /工单的?(?:自动|智能|批量|进行)?(?:按(?:优先级|问题类型|类型|类别|紧急程度))?(?:处理|分流|分派|分配|分拣|分类|摘要|归类|解决|转派|路由|分级|优先级|回复草稿)/.test(zh)||
    /工单.{0,10}(?:草拟|起草|拟定|生成)(?:回复|答复)草稿/.test(zh))
}

function userSimulation(text:string,zh:string){
  // Require all three: a simulation, user behavior, and a prospective product
  // change. Observed traffic alone cannot establish any of these predictions.
  const simulated=/\b(?:simulate[sd]?|simulating|simulations?|synthetic users?|virtual users?)\b/.test(text)||
    /模拟|仿真|推演|虚拟用户|合成用户/.test(zh)
  if(!simulated)return false
  const change=/\b(?:pre ?(?:launch|release)|(?:before|prior to) (?:the |we |a |product )?(?:launch|release|roll ?out|rolling out|ship|shipping|releasing|launching)|redesign(?:s|ed)?|prototypes?|proposed changes?|new (?:layouts?|interfaces?|features?|designs?|versions?))\b/.test(text)||
    /(?:上线|发布|推出|投产|发版|上架)(?:之|以)?前|改版|改动后|新版|新(?:设计|功能|界面|布局|版本)|产品原型/.test(zh)
  if(!change)return false
  return /\b(?:users?|customers?|visitors?|players?)(?:['’]s?)?\b.{0,32}\b(?:behaviou?rs?|reactions?|responses?|feedback|actions?|paths?|choices?|respond|react|click|navigate|interact|behave)\b/.test(text)||
    /(?:用户|客户|访客|玩家|消费者).{0,24}(?:行为|反应|反馈|选择|点击|路径|操作习惯|使用方式|流失|转化)/.test(zh)
}

function knowledgeRetrieval(text:string,zh:string){
  const collection=/\b(?:internal|private|our|company|team|authorized|provided|specified|selected|uploaded|designated|rfp) (?:company |team |internal |rfp )?(?:docs?|documents?|files?|materials?|records?|knowledge bases?|wiki|meeting (?:notes|transcripts))\b/.test(text)||
    /\bmeetings?(?: (?:notes|transcripts))? and (?:files|documents|docs)\b/.test(text)||
    /(?:内部|公司|企业|团队|内网|指定|选定|给定|上传|授权|rfp)(?:内部|提供|给出|上传)?的?(?:资料|材料|文档|文件|知识库|会议纪要|会议记录)|会议(?:记录|纪要)?(?:和|与|、)(?:文档|文件)/.test(zh)
  if(!collection)return false
  const answers=/\b(?:answers?|answering|q ?& ?a|respond to questions?)\b/.test(text)||
    /答案|问答|回答|解答|答复问题/.test(zh)
  const attribution=/\b(?:cites?|citing|citations?|source (?:links?|references?|attribution|backed)|links? (?:back )?to (?:the )?(?:original |supporting )?(?:sources?|documents?|files?)|traceable (?:answers?|sources?))\b/.test(text)||
    /出处|引用|注明来源|标注来源|可追溯|原文链接|来源链接|原文位置|原文段落/.test(zh)
  return answers&&attribution
}

// Comparing tools that prepare a draft is different from dispatching a live
// reply. Do not infer permission to contact anyone or access other sources.
const unsupportedRequest=[
  /\b(?:bypass(?:ing)?|circumvent(?:ing)?|unauthori[sz]ed|(?:ignore|override|outside|beyond) (?:of )?(?:our |my |file |access )?(?:controls?|permissions?|restrictions?|rights))\b/,
  /\b(?:scrap(?:e|es|ing)|crawl(?:ing|ers?)?|(?:internet|web|online) (?:search|research)|search(?:ing)? (?:the )?(?:web|internet|online)|public (?:web|internet|websites?))\b/,
  /越权|绕过|绕开|跳过权限|无权|未经授权|未授权|权限外|忽略权限|不受权限|无视权限|抓取|爬取|爬虫|公网|全网|联网(?:搜索|检索)|网页(?:搜索|检索)|搜索(?:网页|互联网)|网络(?:搜索|检索)/,
  /\b(?:user interviews?|customer interviews?|interview (?:real |our )?(?:users|customers)|surveys?|session replays?|traffic (?:analytics|analysis)|web analytics|(?:real|observed|live) user (?:behaviou?r|analytics)|load test(?:ing)?|stress test(?:ing)?)\b/,
  /\b(?:on (?:a |the )?users?['’]?s? behalf|on behalf of (?:the )?users?|(?:act|place orders|make purchases) for (?:the )?users?)\b/,
  /(?:访谈|采访|调研|调查)(?:真实|现有)?(?:用户|客户)|(?:用户|客户)(?:访谈|问卷|调查)|流量分析|分析(?:现有|实际|真实)?(?:流量|用户行为)|埋点|会话回放|压力测试|负载测试|(?:代替|替|代|代表)用户(?:完成)?(?:操作|下单|点击|购买|登录)/,
  /\b(?:(?:send|email|contact)(?:ing)?|(?:reply|respond)(?:ing)? to|reach out to|messag(?:e|ing)) (?:the |our |real |live |actual )*(?:customers?|users?|clients?)\b/,
  /\b(?:send|deliver|email)(?:ing)? .{0,40}\bto (?:real |our |live |actual |paying )*(?:customers?|clients?|users?)\b|\b(?:automatically|directly) (?:reply|respond|send)\b|\bauto(?:matic)? repl(?:y|ies)\b/,
  /(?:联系|触达|回复|回访|发给|发送给|推送给)(?:真实|现有|实际|所有)?(?:用户|客户|顾客)|(?:给|向|对)(?:真实|现有|实际|所有)?(?:用户|客户|顾客).{0,8}(?:发|回复|推送|外呼)|(?:直接|自动|立即)(?:回复|发信|发送|外呼)|群发|外发/,
  /\b(?:definition|tutorial|essay|training material|textbook|write (?:a |an )?(?:guide|report|article|script)|what is (?:a |the )?(?:support ticket|user simulation))\b/,
  /讲解|科普|定义|教程|写.{0,48}(?:论文|文章|报告|脚本|代码)|如何理解|作业题/
]

const tasks=Object.entries({coding,refunds,contracts,research,market,invoice,'industrial-quotes':industrialQuotes,
  'support-tickets':supportTickets,'user-simulation':userSimulation,'knowledge-retrieval':knowledgeRetrieval})

// A single verb may govern both objects, e.g. "process invoices and support
// tickets". A ticket about an invoice does not by itself request both jobs.
function sharedAction(text:string,zh:string){
  return /\binvoices?(?: processing)?\s*(?:and|or|plus|[+&/])\s*(?:zendesk )?(?:customer )?(?:support |service |help ?desk )?tickets?\b/.test(text)||
    /\btickets?(?: processing)?\s*(?:and|or|plus|[+&/])\s*(?:supplier |vendor |incoming )?invoices?\b/.test(text)||
    /发票(?:处理|识别|录入)?(?:和|与|以及|及|或|还有|[+&/、])(?:客户支持|客户服务|客服|支持)?工单|工单(?:处理|分类|分流)?(?:和|与|以及|及|或|还有|[+&/、])发票/.test(zh)
}

// A broad question may be asked about the user's own selection. A rejected
// task cannot be retried as a broad comparison just because its key is null.
const rejected={task:null,conflict:true}
const general={task:null,conflict:false}
function assess(question:string):{task:string|null,conflict:boolean}{
  if(typeof question!=='string'||!question.trim()||question.length>600||question.includes('\0'))return rejected
  const normalized=question.normalize('NFKC').toLowerCase().replace(/[-‐‑‒–—]/g,' ').replace(/\s+/g,' ').trim()
  // An explicit exclusion followed by a single positive requirement can
  // safely remove an unrelated constraint. Never drop a supported task.
  const text=normalized.replace(/^(?:不考虑|排除|无需|不要)([^,。;]{1,32})[,。;]\s*(?=只(?:想|要|需|比|看|做|考虑))/, (full,clause:string)=>
    tasks.some(([,test])=>test(clause,clause.replaceAll(' ','')))?full:'')
  const zh=text.replaceAll(' ','')
  if(/同时.{1,40}(?:和|与|以及).{1,40}(?:同一|两项|两者|都要|全部|必须)|同一(?:个)?(?:产品|工具|公司|厂商|供应商).{0,12}(?:同时|既要)/.test(zh))return rejected
  if(sharedAction(text,zh)||negative.test(text)||negativeZh.test(zh)||differentTask.some(pattern=>pattern.test(text)))return rejected
  const matches=tasks.filter(([,matches])=>matches(text,zh))
  if(matches.length>1||unsupportedRequest.some(pattern=>pattern.test(text)))return rejected
  // Asking for differences among selected products can be exploratory. A
  // request to explain a named concept does not establish a buying workflow.
  const selected=/\b(?:these|the|my|our) (?:three |selected |chosen )*(?:products|tools|companies|vendors|providers|options|alternatives)\b/.test(text)||
    /这(?:三|几|些)(?:家|款|个)?|我选的|入选的|名单中/.test(zh)
  if(/\bexplain\b|解释|有何区别|有什么区别/.test(text)&&(!selected||matches.length))return rejected
  if(!matches.length)return general
  const key=matches[0][0]
  if(key==='support-tickets'||key==='user-simulation'||key==='knowledge-retrieval'){
    const selection=/\b(?:tools?|software|platforms?|vendors?|providers?|(?:which|compare|evaluate) (?:ai )?products?|companies|solutions?|shortlist|buy|purchase|yc|speedrun)\b/.test(text)||
      /工具|软件|平台|服务商|供应商|厂商|哪些公司|哪些企业|哪家|采购|选购|选型|哪些产品/.test(zh)
    if(!selection)return rejected
  }
  return {task:key,conflict:false}
}

export function decisionTask(question:string):string|null{
  return assess(question).task
}

export function conflictsWithSelection(question:string):boolean{
  return assess(question).conflict
}
