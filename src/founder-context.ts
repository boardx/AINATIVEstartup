import {sharedTasks,type advise} from './advisor.ts'
import {founderPlaybook} from './founder-playbooks.ts'
import type {Sector} from './types.ts'

export type FounderContext={
  task:string,buyer:string,buyerKnown:boolean,
  stage:'idea'|'pilot'|'selling'|'scale'|'unknown',
  signals:{key:string,label:string,quote:string}[],
  questions:string[],ready:boolean
}

// A sector supplies a hypothesis only. Never use a competitor's customers as the founder's.
const defaults:Record<Sector,[string,string]>={
  support:['客户服务','客服或售后负责人'],legal:['法律服务','法务负责人或律所合伙人'],
  health:['医疗健康','医疗机构业务负责人'],coding:['软件开发','工程团队负责人'],
  sales:['销售与获客','销售或增长负责人'],voice:['语音交互','电话业务负责人'],
  research:['信息检索与研究','调研或情报团队负责人'],finance:['金融财务','财务负责人'],
  infra:['AI 基础设施','AI 平台负责人'],creative:['内容创作','内容制作负责人'],
  education:['教育学习','教学负责人'],operations:['企业运营','运营负责人'],
  other:['待明确方向','为这项工作负责且有预算的人']
}
// Combine only fixed, locally authored expressions. matchAll starts from the first
// source occurrence, so a quote never depends on rule or translation order.
function alternatives(...rules:RegExp[]){
  return new RegExp(rules.map(r=>r.source).join('|'),'gi')
}
// Preserve the whole audience when explicitly targeted. Mentioning a startup
// team elsewhere (our own team, a peer or a list of options) is not evidence.
const startupAudience=/(?:AI\s*|人工智能\s*)(?:创业者|创始人)|(?:(?:AI|人工智能)\s*(?:原生\s*)?)?(?:创业|初创)(?:团队|公司|企业)(?:的?(?:联合)?创始人)?|\b(?:(?:AI\s+)?start-?up\s+(?:co-?)?founders?|(?:co-?)?founders?\s+(?:of|at)\s+(?:AI\s+)?start-?ups?|AI founders?)\b/i
const customerType=alternatives(
  startupAudience,
  /(?:小型|中小型?|大型|独立|跨境|本地|连锁|垂直|国内|海外|外贸|一线|社区|民营|公立|基层|工业品|制造业|制造|宠物|牙科|口腔|县城|独立站)?(?:电商(?:商家|卖家|客服团队|店主|平台|团队)?|网店(?:店主|商家)?|零售商|经销商|分销商|卖家|商家|律所|律师事务所|律师|法务(?:部门|团队|负责人)?|诊所|医院|医生|医护人员|牙医|药店|患者|餐厅|餐馆|餐饮店|宠物店|服装店|奶茶店|商场|购物中心|园区|养殖场|养殖户|健身房|物业|酒店|门店|房产中介|银行|保险公司|企业(?:财务团队|法务|主)?|工厂|制造商|农场主?|学校|培训机构|老师|教师|学生|家长|会计师事务所|会计师?|(?:会计|财务|销售|客服|售后|招聘|人事|采购|运营|开发|产品|研发|工程|投资|设计|市场)(?:人员|团队|负责人|部门|主管|总监|经理)|工程师|设计师|开发者|程序员|创作者|自媒体人|创业者|创始人|投资机构|投研团队|基金经理|投资人|投资者|货主|物流公司|物业公司)/,
  /\b(?:(?:small|mid-sized|independent|enterprise|local|online|industrial|cross-border|B2B|SMB|software|Shopify|e-?commerce|dental|medical)\s+){0,2}(?:law firms?|lawyers?|attorneys?|clinics?|hospitals?|doctors?|patients?|dentists?|restaurants?|hotels?|retailers?|merchants?|sellers?|distributors?|manufacturers?|factories|farmers?|farms?|tenants?|landlords?|property managers?|(?:food processing |industrial )?plants?|teachers?|students?|schools?|parents?|accountants?|accounting firms?|SMBs?|SMEs?|businesses|enterprises|founders?|investors?|VCs?|recruiters?|developers?|engineers?|designers?|creators?|(?:customer support|sales|finance|legal|marketing|engineering|product|accounting|support|procurement|research|operations|compliance|investment|HR|IT) (?:teams?|managers?|leaders?|departments?|directors?|agents?|reps?)|(?:store|shop|business) owners?|shops?|stores?)\b/
)
const targetPrefix=/(?:给|帮(?:助)?|服务于?|面向|专为|为|针对|卖给|让|(?:目标客户|客户群|买家|付费方|使用者)(?:是|为|[:：])?|\b(?:for|help(?:ing)?|serve|serving|target(?:ing)?|sell to|buyers? are|customers? are))\s*(?:[0-9一二两三四五六七八九十]+\s*[个家名支]?\s*)?$/i
const negativePrefix=/(?:不(?:再|是|会|能|想|需要|用)?|不必|无需|没办法|并非|没(?:有)?|未曾|未|尚未|从未|缺少|无法|不要|无|\b(?:no|not|never|without|cannot|can['’]t|don['’]t|doesn['’]t|haven['’]t|isn['’]t|aren['’]t|won['’]t))\s*$/i
const hypothetical=/(?:计划|希望|想(?:要)?|准备|预计|目标(?:是)?|如果|打算|假如|争取|需要|正在找|尝试|即将|将(?:会)?|还要|\b(?:plan(?:ning)? to|want to|hoping to|hope to|need to|looking for|would|might|will|if we|aim to|expect to|target(?:ing)?))\s*$/i
function buyerIn(query:string){
  let first=''
  for(const match of query.matchAll(customerType)){
    const prefix=query.slice(0,match.index).slice(-32)
    if(/(?:我是一名|我是一位|作为一名|我们是一家|我是个)\s*$/.test(prefix))continue
    if(negativePrefix.test(prefix.replace(targetPrefix,''))||/(?:我是|我们是|一家|我在|我曾是|\b(?:I am|we are|I['’]m) (?:a |an )?)\s*$/i.test(prefix))continue
    if(targetPrefix.test(prefix))return match[0]
    if(startupAudience.test(match[0])||/(?:比较|对比|权衡|选哪个|考虑选择|\b(?:compar(?:e|ing)|choos(?:e|ing) between|weigh(?:ing)?))[^。；，,;.!?？\n]*$/i.test(prefix))continue
    if(!first&&!/^(?:创始人|创业者|投资人|开发者|程序员|企业|founders?|developers?|investors?)$/i.test(match[0]))first=match[0]
  }
  if(first)return first
  // A named audience outside the sector vocabulary can still be explicit.
  const audience=/(?:目标(?:付费)?客户|目标买家|付费方|客户群体|买家)(?:是|为|[:：])\s*([\p{L}\p{N} -]{2,23})(?=[，。；,;.!?？\n]|$)/iu.exec(query)
    ??/\b(?:buyers?|target audience|target customers?) (?:are|is) ([a-z][a-z -]{2,36})(?=[,;.!?\n]|$)/i.exec(query)
    ??/(?:给|专为|帮助|面向|针对|卖给)([\p{L}\d]{1,13}(?:团队|商户|机构|厂商|工作室|店主|公司|从业者|负责人|师傅|俱乐部|农户|馆|店|厂|商|员|师|场|站|园|社|中心|市场|车主|租户|协会|部门))(?=做|开发|提供|使用|解决|的|自动|提升|管理|处理|[,，。；])/u.exec(query)
  if(!audience||negativePrefix.test(query.slice(0,audience.index)))return
  const specific=audience[1].trim()
  if(specific&&!/不明确|不确定|不知道|待定|还没有|暂无|未知|不清楚|未定|未明确|所有人|unknown|unsure|everyone|^not\b|undecided|tbd/i.test(specific))return specific
}

// Match the original string. Normalization, rewriting or translated examples would break quotes.
type Assertion=boolean|'requirement'|'team'
function excerpt(query:string,re:RegExp,assertion:Assertion=false){
  for(const m of query.matchAll(re.global?re:new RegExp(re.source,'gi'))){
    const before=query.slice(0,m.index).slice(-40)
    if(assertion&&negativePrefix.test(before))continue
    if(assertion==='team'&&targetPrefix.test(before))continue
    if((assertion===true||assertion==='team')&&(hypothetical.test(before)||
      /(?:计划|预计|目标|希望|想(?:找|获得|拿到|获取|拥有)|如果|需要|打算|争取|假设|准备|尚未|还没|将要|不具备|尝试|至少要|如何|怎么)[^。；，、,;!?？\n]{0,12}$|\b(?:want|need|plan|planning|aim|will|would|if|without|no|expect|not|never|looking for|targeting|hope|trying to|how to|how (?:do|can) (?:we|I))\b[^.,;!?\n]{0,22}$/i.test(before)))continue
    return m[0].slice(0,60)
  }
}
const missingCustomers=alternatives(
  /(?:还没(?:有)?|没(?:有)?|尚未|尚无|暂无|未)(?:已|可|能)?(?:确认|核实)(?:到|的)?(?:任何|一个|一家)?(?:付费|签约)客户(?!数据|资料|信息|授权|样本|名单|反馈)/,
  /\b(?:no|zero|0|without|(?:do not|don['’]t) have(?: any)?) (?:confirmed|verified) (?:paying|paid) (?:customers?|clients?)\b(?! (?:data|records?|feedback|support))/,
  /(?:没(?:有|拿到|有任何)?|还没(?:有|有任何)?|尚无|暂无|没有任何|无|零|(?<!\d)0\s*[个家名]?)(?:任何|一个|一家|首批|现有|存量|种子|试点|真实|实际|付费|付钱的|签约|试用|老){0,3}客户(?!数据|资料|信息|授权|样本|名单|资源库|反馈|隐私|权限|服务)/,
  /(?:尚未|还没|未)(?:获得|找到|拿到|签下)(?:首个|任何|付费)?客户|(?:没有|尚无|还没拿到)首单/,
  /\b(?:no|zero|0|without|not a single|(?:do not|don['’]t|haven['’]t|not) (?:yet )?(?:have|got)(?: any)?)\s+(?:(?:current|existing|pilot|paying|paid|real|active|signed|first|beta) ){0,2}(?:customers?|clients?)\b(?!\s+(?:data|records?|files?|consent|permission|access|support|feedback))/
)
const hasCustomers=alternatives(
  /(?:现有|已有|已经有|手上有|手里有|有|服务着?|积累了?|签下了?|拿下了?|在手)\s*(?:了|着)?\s*(?:[0-9一二两三四五六七八九十百千多几]+\s*[个家名位]?\s*)?(?:付费|付钱的|试点|种子|真实|签约|试用|老|存量)?(?:商场|购物中心|餐厅|企业|诊所|医院|律所|物业|行业|工厂|学校|电商|品牌|商户|门店|零售|物流|制造业|B2B|B端|银行|保险|酒店)?客户(?!数据|资料|授权|名单|服务|信息|隐私|权限)/,
  /(?:[1-9]\d*|[一二两三四五六七八九十几]+)\s*[个家名位]\s*(?:付费|试点|种子|真实|签约|试用|老)?客户(?!数据|资料|授权|名单|服务|信息)/,
  /(?:已经?|正在|目前)(?:为|服务|签约了?|有)\s*[0-9一二两三四五六七八九十几]+\s*家(?:律所|诊所|医院|工厂|门店|企业|商家|学校|餐厅)(?:试用|试点|付费|在用|使用|签约|合作|在试用)?/,
  /\b(?:our|current|existing|signed|(?:we |I )?(?:already )?(?:have|serve|signed|work with|support)(?: got)?|[1-9]\d*|one|two|three|four|five|six|ten|several)\s+(?:[1-9]\d*\s+)?(?:(?:existing|paying|paid|pilot|beta|active|current) ){0,2}(?:customers?|clients?)\b(?!\s+(?:data|support|records?|feedback|service|files?|permission|consent))/
)
const missingData=alternatives(
  /(?:拒绝|不准|不同意|不予|不肯|无法|不能|暂未|还没)(?:提供|给予|获得|取得|开放)?(?:数据|访问|使用)?授权/,
  /\b(?:not allowed|not authorized|forbidden) to (?:access|use) (?:customer |client |internal )?(?:records?|data)\b/,
  /(?:不具备|还没|没有|无|暂无|尚无|没|拿不到|缺少|缺乏|无法获取|无法访问|不能访问|无权(?:访问|使用)?|未获(?:得)?|未拿到|没拿到|没有拿到|不能用|不能接入)(?:任何|访问|使用|可用的?|真实的?|历史|内部|业务|客户|客户的|企业|对方的|原始|训练|脱敏|足够的?|标注|获得|一手|相关|的){0,4}(?:数据(?:权限|授权|访问权|使用权|集)?|访问权限|授权|工单数据|工单|样本|语料|病例|病历|合同样本)/,
  /(?:客户|数据|用户|甲方)(?:还|暂时|目前)?(?:没有|不愿|未|不肯|没|不能|不允许)(?:提供数据|开放数据|授权|提供权限|给权限|给数据)|(?:数据|样本|权限|授权)(?:还|暂时)?(?:拿不到|不可用|未授权|没拿到)/,
  /\b(?:no|without|lack(?:ing)?|cannot|can['’]t|(?:do not|don['’]t|not) have(?: any)?) (?:(?:paying )?(?:customers?|clients?) (?:or|and) )?(?:access to |access |permission to (?:use|access) )?(?:(?:the|our|real|labeled|training|customer|historical|private|client|internal|usable|any|production) ){0,4}(?:data(?:sets?)?|records?|tickets?|samples?|consent|permission|access)(?: access)?\b/
)
const hasData=alternatives(
  /(?:经|获|取得|已获)(?:客户|用户|甲方|企业|医院)(?:同意|授权)(?:的)?(?:脱敏|历史|交易|订单|内部){0,2}(?:数据|记录|工单|合同)?/,
  /(?:和|及|、|还有|拥有|已有|有)(?:自己(?:的)?|独家|自有|独有|经授权的?|获授权的?|合法授权的?)(?:历史|客户|订单|行业|用户|交易|内部|训练){0,2}(?:数据(?:集)?|样本|语料)/,
  /(?:已获(?:得)?|已收到|拿到|拥有|掌握|有权(?:访问|使用)?|已积累|积累了|可(?:以)?(?:拿到|获取|访问|使用)|能(?:拿到|获取|访问|使用)|现有|已经有|已有|有|提供了|允许使用|获准(?:访问|使用)?)(?:了|的)?\s*(?:[0-9一二两三四五六七八九十百千万多年条份张个]+)?(?:已脱敏|脱敏|授权|历史|原始|真实|内部|自有|客户|客户的|用户|匿名|业务|标注|训练|订单|工单|合同|访问|使用|的|可用){0,4}(?:数据(?:集|权限|授权|访问权|使用权)?|工单|合同样本|样本|语料|病例|病历|发票|访问权限|授权)/,
  /(?:数据|客户|用户)(?:已经?|已获)(?:同意|授权|开放)/,
  /\b(?:have|has|own|collected|given|granted|can use|can access|authorized to use|authorized access to|access to) (?:access to |permission to use )?(?:[0-9,.]+[kKmM]?\s+)?(?:(?:the|our|licensed|anonymized|labeled|training|real|customer|historical|client|private|internal|production|support|past) ){0,4}(?:data(?:sets?)?|tickets?|records?|invoices?|samples?|permission|consent)\b/
)

const distribution=alternatives(
  /(?:现有|已有|拥有|具备|有)[^,;，；。！？\n]{1,12}(?:和|及|、)(?:销售|获客|分销|推广)渠道|(?:销售|获客|分销|推广)?渠道(?:来自|是|为)[\u4e00-\u9fa5]{2,12}/,
  /(?:已有|现有|有|现成的?|自有|掌握|通过|依靠|能接触到|可以触达|能触达|能接触|拥有|认识|合作的?)\s*(?:[0-9一二两三四五六七八九十百千万]{1,9}[个家名位]?|行业|垂直|线下|线上|获客|销售|经销|客户|微信|本地|私域|稳定的?|现成的?|合作){0,3}(?:渠道|门店|经销商|代理商|行业协会|协会|社区|社群|群聊|微信群|粉丝|订阅者|合作伙伴|厂长|店主|小红书|抖音|公众号|应用商店)/,
  /\b(?:can reach|can contact|reach|through|via|partners? with|existing|own|have) (?:a |our |[0-9,k.]+ )?(?:reseller |distribution |industry |sales |partner |email |marketing )?(?:channels?|network|community|newsletter|audience|partners?|followers?|subscribers?|merchants?|clinics?|stores?|LinkedIn|Shopify App Store)\b/
)
const cashPressure=alternatives(
  /(?:现金流?|资金|预算|账上|跑道)(?:只|仅|最多|还)?(?:剩下?|有限|有|够(?:支撑|维持|撑)?|能撑|支持|可撑|不到|不多|紧张|吃紧|告急|压力|优先|限制|为)\s*[0-9一二两三四五六七八九十百千万,.元块美元周个月天]*/,
  /(?:尽快|短期|快速|急需|需要|必须|要|[0-9一二两三四五六七八九十百]+\s*(?:个?月|天|周)内)(?:能|有|要|实现|看到|拿到|获得|签下|开始|必须|产生|正向?|首笔|第一笔|正的|赚到){0,4}(?:回款|变现|现金流|收入|首单|盈利|赚钱|收款|收费)/,
  /\b(?:(?:only |under )?(?:\d+|one|two|three|six) (?:weeks?|months?|days?) (?:of )?(?:cash|runway)|(?:runway|budget) (?:is |of )?[$\d.,]+[km]?(?: months?| weeks?)?|(?:first |need |need to |generate |positive )?(?:cash flow|revenue|get paid|break even|first sale|first payment|paying customers?) (?:within|in|by) [\w-]+(?: days?| weeks?| months?)?|cash[- ](?:strapped|constrained)|limited budget|tight budget)\b/
)
const smallTeam=alternatives(
  /(?:只有|仅有|只有我们|团队(?:只有|仅有|仅|共|有|就)?|我们(?:就|只有|共)?|就我们|一共|总共)\s*[1-5一二两三四五]\s*个?(?:人|开发者|工程师|创始人)/,
  /(?<![\d一二三四五六七八九十])[1-5一二两三四五]\s*人(?:的)?(?:小)?(?:团队|创业|公司|开发)|(?:我是|作为|我们是)?(?:独立开发者|个人开发者|独立创业者|一个人创业|单人创业|单打独斗|(?:就|我|只有我)一个人|小团队)/,
  /\b(?:solo (?:founder|developer|entrepreneur)|solopreneur|one[- ]person (?:startup|team|company)|small team|team of (?:[1-5]|one|two|three|four|five)|(?:[1-5]|one|two|three|four|five)[- ](?:person (?:team|startup|company)|co-?founders?|engineers?|developers?|people))\b/
)
const integration=alternatives(
  /(?:对接|接入|集成|连接|打通|嵌入|导入|兼容|同步)(?:公司|客户|企业)?(?:现有的?|客户的?|已有的?|内部的?|企业的?|多个|外部|到)?\s*(?:[A-Za-z0-9._-]{2,22}|企业微信|钉钉|飞书|微信|工单系统|供应链系统|业务系统|财务系统|内部系统|知识库|数据库|传感器|接口|系统)/,
  /(?:[\w.-]{2,18}|系统|数据|软件)(?:的)?(?:对接|集成|接入)/,
  /\b(?:integrat(?:e|es|ing|ion)|connect|sync) (?:with |to |into )?(?:our |their |existing )?(?:[a-z][\w.-]{1,20})\b/,
  /\b(?:CRM|ERP|Salesforce|Shopify|Slack|Zendesk|API) integrations?\b/
)
const trust=alternatives(
  /数据不(?:能)?(?:出境|出域|外传|离开|上云|出厂)|不(?:能|允许|得|可)(?:自动|直接)?(?:外发|发给客户|上云|出域|出境|外传|发送|上传)|不能泄露|人工(?:审核|复核|确认|审批|把关|审查|校验)|本地(?:化)?部署|私有(?:化)?部署|合规|隐私|审计|留痕|保密|脱敏/,
  /敏感数据|数据安全|权限隔离/,
  /\b(?:HIPAA|GDPR|SOC ?2|PII|privacy|compliance|confidentiality|audit (?:trails?|logs?)|on[- ]prem(?:ises?)?|human (?:approval|review|oversight)|human[- ]in[- ]the[- ]loop|data residency|sensitive data|cannot leave (?:our|the) network)\b/
)
const scaleStage=alternatives(
  /(?:正在|进入|已经?|处于|开始)(?:规模化|快速扩张|扩大销售|批量复制|扩张期|增长期)|规模化阶段|\b(?:we(?: are|['’]re) (?:now )?scaling|scale[- ]up stage|growth stage|already scaling)\b/
)
const sellingStage=alternatives(
  /(?:已有|已经?|开始|正在|目前|在)(?:对外)?(?:收费|付费客户|拿到首单|产生收入|有营收|盈利|有收入|签单|有订单|回款|销售产品)|(?:[1-9]\d*|[一二两三四五六七八九十]+)\s*[个家名位]?\s*(?:付费客户|付费用户|家在付费)/,
  /(?:已有|已经实现|有)(?:每月|每年)?\s*[$￥¥]?[1-9]\d*\s*(?:万|亿|千)?(?:美元|元|美金)?(?:收入|营收)|(?:月收入|月营收|年营收|月流水|MRR|ARR)\s*(?:为|达到|是|of|is)?\s*[$¥￥]?[1-9]\d*/,
  /\b(?:already selling|we (?:are selling|charge|have revenue|started charging|sold)|(?:have|our|with|[1-9]\d*|one|two|three|four|five|six|ten) (?:paying|paid) (?:clients?|customers?)|generating revenue|first sale closed)\b/
)
const pilotStage=alternatives(
  /(?:目前|已有|正在|现有|已在)\s*[1-9一二两三四五六七八九十][0-9十]*\s*[家公司个名户]+\s*(?:在|正在|参与|进行)?(?:试点|试用|内测)/,
  /(?:已(?:经)?(?:有|做出|推出|上线|完成)?|有了|正在|开始|处于|进入|在|目前|已有\d+家在?)\s*(?:小范围|免费|封闭|内部|做|跑)?\s*(?:试点|试用|试运行|测试|内测|验证|公测|试运营|原型|MVP|POC)/,
  /(?:MVP|内测|试点|原型|试用|验证)(?:阶段|期|中|已上线)|(?:试点|试用)客户/,
  /\b(?:in (?:a |the )?(?:pilot|beta|trial|testing|prototype) (?:stage|phase)|in (?:pilot|beta|trials?)|(?:running|started|launched|have|built) (?:an? |our |the |[1-9]\d* )?(?:MVP|prototype|pilots?|beta|trials?)|piloting|pilot customers?)\b/
)
// A shipped product establishes that it can be tested, never that it has sold.
const launched=alternatives(
  /(?<!竞品|对手|对方|他们|其|对手的|竞品的|他们的)(?:产品|平台|工具|应用|网站|服务|项目|我们)(?:现已|已经?|刚刚?)(?:正式|对外)?上线(?!时间|日期|计划|后|时|了?[吗么])/,
  /\b(?:our (?:product|platform|tool|app|site|service) is|we(?: are|['’]re)) (?:already |now |just )?live\b(?! (?:in|chat|support|streaming)\b)/,
  /\b(?:our (?:product|platform|tool|app|site|service) (?:has )?|we(?: have|['’]ve)? )(?:already |just )?launched\b/
)
const ideaStage=alternatives(
  /(?:想|打算|准备|计划)(?:为|帮|给|做|建|开发|推出|打造|创业)|只有想法|只有一个想法|想法阶段|构思阶段|点子阶段|有个(?:创业)?(?:想法|点子)|尚未开发|还没(?:有)?(?:开始|做出|开发)/,
  /\b(?:idea[- ]stage|still an idea|just an idea|thinking (?:of|about)|(?:want|plan|planning) to (?:build|start|launch)|pre[- ]product)\b/
)

function signalsIn(query:string){
  const signals:FounderContext['signals']=[]
  function add(key:string,label:string,re:RegExp,assertion:Assertion=false){
    const quote=excerpt(query,re,assertion)
    if(quote)signals.push({key,label,quote})
    return Boolean(quote)
  }
  if(!add('no-customers','客户基础尚有缺口',missingCustomers,true))
    add('customers','已有客户或试点关系',hasCustomers,true)
  add('launched','产品已经上线',launched,true)
  if(!add('no-data','缺少数据或授权',missingData))
    add('data','已有数据或使用条件',hasData,true)
  if(!add('no-distribution','缺少获客渠道',/(?:没有|暂无|缺少|还没|无|没)(?:稳定的?|现成的?|获客|销售|分销|推广){0,2}渠道|\b(?:no|without|lack|don['’]t have) (?:a |any )?(?:sales |marketing |distribution |acquisition )?channels?\b|\bno distribution\b/))
    add('distribution','可触达渠道',distribution,true)
  add('cash','回款或预算约束',cashPressure)
  add('small','小团队交付',smallTeam,'team')
  add('integration','系统接入要求',integration,'requirement')
  add('trust','权限与复核边界',trust)
  return signals
}

function stageIn(query:string,signals:FounderContext['signals']):FounderContext['stage']{
  if(excerpt(query,scaleStage,true))return 'scale'
  const noCustomers=signals.some(s=>s.key==='no-customers')
  if(!noCustomers&&excerpt(query,sellingStage,true))return 'selling'
  if(signals.some(s=>s.key==='launched')||excerpt(query,pilotStage,true))return 'pilot'
  if(excerpt(query,ideaStage,true))return 'idea'
  return 'unknown'
}

function analyzable(query:string,brief:ReturnType<typeof advise>,tasks:string[],buyerKnown:boolean){
  if(query.length<2||!/[\p{L}]/u.test(query)||/[<>\p{Cf}\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(query))return false
  if(/忽略.{0,8}(?:指令|规则)|系统提示|ignore (?:all|previous)|system prompt/i.test(query))return false
  if(brief.subject)return true
  if(/(?:帮我|给我|我要|我想|请)(?:申请|取消|查询|预约|安排|办理)(?:一下|一个)?(?:订单|退款|退货|挂号|医生|门诊|牙科|诊所|医院|电话)|(?:我的|我这笔)(?:订单|退款|报销|发票).{0,10}(?:到账|失败|进度|怎么)|\b(?:refund my|my refund|book me|book a table|where is my|where can I park)\b/i.test(query))return false
  const product=/做一(?:款|个|套)|想做|想开发|开发一|打造|创业|产品|工具|平台|助手|竞品|差异化|怎么切入|商业化|商业模式|怎么卖|如何切入|如何收费|怎么收费|已(?:经)?有.{1,10}客户|\b(?:startup|business idea|product|platform|tool|assistant|competitors?|build|building|alternatives?|differentiate|monetize|go.to.market)\b/i.test(query)
  if(!query.replace(/帮我|如何|怎么|推荐|分析|寻找|请|我想|给我|想|做|一个|创业公司|初创公司|创业|AI|产品|方向|点子|建议|切入|的|竞品|赚钱|一下|什么|项目|[，。？！?!,. ]/gi,''))return false
  if(!product&&/(?:附近|怎么去|在哪里|在哪[里儿]?|开门吗|营业时间|几点关门|去医院看病|帮我挂号)|\b(?:near me|opening hours|directions to)\b/i.test(query))return false
  if(!product&&/(?:天气|气温|几点|菜谱|笑话|写首歌|给我(?:写|画|讲|做|生成)|教我|帮我(?:写|翻译|计算|批改|解答|做|生成)|请(?:写|翻译|计算|回答)|是什么|怎么读|什么意思|解方程|数学题|作文|作业答案)|\b(?:weather|what time|recipe|tell me a joke|write (?:a|me)|write code|my homework|solve|translate|what is|how do i)\b/i.test(query))return false
  if(tasks.length)return true
  // Some concrete workflows have a pilot playbook before they have indexed peers.
  // This admits the problem for analysis without assigning it a different sector.
  if(founderPlaybook(brief.sector,query).job!==founderPlaybook(brief.sector,'').job)return true
  if(/\b[A-Za-z][A-Za-z0-9.-]{2,}\s*(?:的|有(?:哪些|什么))?(?:竞品|竞争对手)/.test(query))return true
  if(brief.sector!=='other'&&(product||/客服|编程|客户服务|电话接待|\b(?:customer support|customer service|coding assistant)\b/i.test(query)))return true
  if(/(?:[\p{Script=Han}]{2,10}|[a-z][a-z0-9.-]{2,})\s*(?:的|有(?:哪些|什么))?(?:竞品|竞争对手)|\b(?:alternatives? to|competitors? (?:of|for)) [a-z][\w.-]{2,}/iu.test(query)
    &&!/(?:如何|创业|产品|帮我|分析|研究|哪些|什么|AI|查询|查看|推荐|我的|寻找)(?:的)?竞品/i.test(query))return true
  const outcome=/(?:自动|优化|节约|降低|提高|减少|管理|预测|检测|识别|匹配|安排|排班|节省|批量|提醒|处理|追踪|监测|报价|生成|诊断|筛选|检查|分拣|质检|计费|预订|预约|协助|登记|预警|维修|租赁|调度|规划|估算|回收)[\p{L}\p{N} ]{1,30}|排班|报价|质检|寄养|预约|点餐|预警|调度|节水|浇水|灌溉|库存盘点|路线规划|检测|识别|自动化|无人(?:值守|配送|零售)|分拣|巡检|监测|抄表|防盗|查验|核算|分配|配货|派单|报修|\b(?:automat\w*|optimiz\w*|reduce|save|track|detect|analyze|predict|manage|generat\w*|schedule|match|route|monitor) [\p{L}\p{N} -]{2,40}/iu.test(query)
  if(outcome&&(product||buyerKnown||/(?:帮助|面向|帮|为|让).{2,12}(?:减少|降低|自动|提高|控制|节约)|\b(?:help|for) (?:[a-z]+ ){1,4}/i.test(query)))return true
  // A new business can describe a physical offer with no matching software task.
  const offer=/(?:做|开发|推出|提供|卖|打造)(?:一款|一个|一套)?([\p{L}\p{N} -]{2,30})(?:玩具|硬件|设备|应用|软件|游戏|电器|服务|工具|平台|门店|小程序|APP)/iu.exec(query)?.[1]
  if(offer&&offer.replace(/ai|saas|智能体|智能|商业|工具|软件|产品|平台|创新|通用|应用|创业|新|一款|一个|的|\s/gi,'').length>=2)return true
  return /\b(?:build|launch|sell|start) (?:an? )?(?:[a-z-]+ ){1,4}(?:devices?|toys?|hardware|marketplace|subscription service|robots?|appliances?)\b/i.test(query)
}

export function founderContext(query:string,brief:ReturnType<typeof advise>):FounderContext{
  const text=query.trim().slice(0,650)
  const tasks=sharedTasks(brief.sector,text.normalize('NFKC'))
  const [sector,hypothesis]=defaults[brief.sector]
  const ticketWorkflow=/工单(?:处理|分流|分类|回复|分配)|(?:处理|分流|分类|回复|分配)工单|support tickets?|ticket (?:triage|routing)/i.test(text)
    &&!/退款|退货|refund/i.test(text)
  const task=ticketWorkflow&&tasks.includes('工单处理')?'工单处理':tasks.includes('竞品监测')?'竞品监测':tasks[0]??sector
  const explicit=buyerIn(text)
  const buyerKnown=Boolean(explicit)
  const buyer=explicit||hypothesis
  const ready=analyzable(text,brief,tasks,buyerKnown)
  const signals=ready?signalsIn(text):[]
  const stage=ready?stageIn(text,signals):'unknown'
  const has=(key:string)=>signals.some(s=>s.key===key)
  const questions:string[]=[]
  if(!buyerKnown)questions.push('谁最常遇到这个问题，谁有权批准预算？')
  if(!tasks.length)questions.push('请举一个最近的例子，从收到什么输入到交付什么结果？')
  if(ready){
    if(has('no-data'))questions.push('暂时没有数据或授权，能否先用自制样本演示，再确认授权范围？')
    if(has('cash'))questions.push(/(?:\d+|[一二两三四五六七八九十]+)\s*(?:个?月|天|周)内/.test(text)?'谁能批准试点，验收和付款各要多久，能否赶上回款期限？':'最晚何时需要回款，哪项最小交付能在此前验收？')
    if(has('no-customers')||!has('customers'))questions.push('第一位愿意演示真实工作流程的买家会从哪里来？')
    else if(stage==='selling'||stage==='scale')questions.push('哪类客户已重复购买，扣除交付和支持成本后还剩多少？')
    else questions.push('现有客户愿意用哪项结果验收试点，谁决定是否付费？')
  }else if(!questions.length)questions.push('你想为哪类客户解决什么具体问题？')
  return {task,buyer,buyerKnown,stage,signals,questions:questions.slice(0,3),ready}
}
