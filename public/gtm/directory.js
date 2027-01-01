// The index is a discovery aid only. Search locally; send only a public ID
// when opening a record. No profile, keyword or form answers in the URL.
import {esc,reference} from './radar.js'
import {safeLink} from './engine.js'

const clean=(s,n=200)=>typeof s==='string'&&s.length<=n&&s.trim()&&!/[@<>\p{Cc}\p{Cf}]|https?:\/\//iu.test(s)
const idOK=s=>typeof s==='string'&&/^[\w:-]{1,142}$/.test(s)&&!s.startsWith('new-')
const norm=v=>v.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
const labels={yc:'YC',speedrun:'a16z Speedrun',portfolio:'a16z 投资组合',funding:'融资报道',profile:'YC 公司页',announcements:'公开披露与申报',market:'第三方融资目录'}
const allowed={
  yc:/^https:\/\/www\.ycombinator\.com\/companies\/[-a-z0-9]+$/,
  speedrun:/^https:\/\/speedrun\.a16z\.com\/companies\/[-a-z0-9]+$/,
  portfolio:/^https:\/\/a16z\.com\/portfolio\/$/
}
const eligible=(x,n)=>Number.isSafeInteger(x)&&x>0&&x<=n&&n-x<25*3600
const eligibleSecondary=(feed,x,n)=>Number.isSafeInteger(x)&&x>0&&x<=n&&n-x<(['profile','announcements'].includes(feed)?22*86400:25*3600)
const tracked=['yc','speedrun','portfolio']
const indexed=/^(?:工作场景|产品标签|目标用户|YC 细分行业|Speedrun 赛道|发展阶段|YC 批次|Speedrun 批次|投资组合分类|YC 状态|a16z 组合|披露融资额（待核）|披露估值（待核）|披露指标（待核）|公司自述客户（待核）|第三方融资区间（非估值）|YC Top Companies 官方入选门槛|(?:公开客户案例|订阅用户|投后估值|年化收入|收入年化运行率|当时月收入|年度经常性收入 ARR|承诺资本|[A-H] 轮|种子轮|天使轮|战略轮) · \d{4}-\d\d-\d\d|SEC (?:Form D 已售额|Form D 申报营收区间|10-K 年营收|披露公众流通市值) · \d{4}-\d\d-\d\d|公开(?:财报\/Wikidata 营收记录|市值\/估值记录) · \d{4}-\d\d-\d\d|报道(?:金额|轮次|领投方|历史估值|营收指标) · \d{4}-\d\d-\d\d) · /
const date=x=>new Date(x*1000).toISOString().slice(0,10)
const topics=[['市场研究','市场调研','market research'],['用户研究','用户访谈','user research'],['搜索','检索','search'],['客服','customer support','customer service'],['销售','sales'],['开发者','developer tools'],['融资','funding','series'],['估值','valuation','unicorn'],['营收','收入','arr','mrr']]
const futureBatch=(s,year)=>{
 const match=/^YC 批次 · .*?(20\d\d)$/.exec(s)
 return match&&Number(match[1])>year
}
export function directoryIndex(data,year=new Date().getUTCFullYear()){
 if(!data?.revision||!Array.isArray(data.rows))throw Error('index')
 const byId=new Map()
 for(const row of data.rows){
  if(!Array.isArray(row))continue
  const [id,name,site,ai,flags,lines,pending]=row
  if(!idOK(id)||!clean(name,120)||ai!==1||pending!==false||!(flags&7)||!Array.isArray(lines))continue
  const item=byId.get(id)||{id,name,lines:new Set(),sites:new Set(),conflict:false}
  if(norm(item.name)!==norm(name))item.conflict=true
  for(const t of lines)if(clean(t,250)&&indexed.test(t))item.lines.add(t)
  if(safeLink(site))item.sites.add(new URL(site).hostname)
  byId.set(id,item)
 }
 const records=[]
 for(const item of byId.values()){
  const {id,name,lines,sites,conflict}=item
  if(conflict||lines.has('YC 状态 · 非活跃'))continue
  const values=[...lines]
  if(values.some(x=>futureBatch(x,year)))continue
  const badges=values.filter(x=>/^(?:YC 批次|Speedrun 批次|a16z 组合) · /.test(x))
   .map(x=>x.startsWith('a16z')?labels.portfolio:x.replace('YC 批次 · ','YC ').replace('Speedrun 批次 · ','a16z Speedrun '))
  if(!badges.length)continue
  records.push({id,name,group:badges.join(' / '),tags:values.filter(v=>/^(产品标签|Speedrun 赛道|工作场景) · /.test(v)).map(v=>v.split(' · ')[1]).join(' · '),
   domain:[...sites][0]||'',text:norm([name,...sites,...values,...badges].join(' ')).slice(0,1800)})
 }
 return {revision:data.revision,records}
}
export function findDirectory(index,query){
 const q=norm(query).slice(0,150)
 if(!q)return []
 const keys=q.split(/[\s,，、;；]+/).filter(x=>x.length>1).slice(0,16)
 const terms=keys.map(k=>topics.find(list=>list.includes(k))||[k])
 return index.records.flatMap(x=>{
    const name=norm(x.name)
    const weight=name===q||x.domain===q?10000:name.startsWith(q)?1000:name.includes(q)?500:
      terms.reduce((s,list)=>s+(list.some(t=>x.text.includes(t))?1:0),0)
    return weight?[{...x,weight}]:[]
 }).sort((a,b)=>b.weight-a.weight||a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
}

const permitted=/^(工作场景|产品标签|YC 细分行业|Speedrun 赛道|目标用户|公司自述客户（待核）|公开客户案例 · \d{4}-\d\d-\d\d|订阅用户 · \d{4}-\d\d-\d\d|目录团队规模|YC 页面创始人|项目页团队|公开创始人|YC 状态|YC 批次|Speedrun 批次|投资组合分类|发展阶段|招聘|招聘线索|产品发布|YC 标注成立年份|a16z 组合|收购方标注（待核）|股票代码标注|披露融资额（待核）|披露指标（待核）|披露估值（待核）|第三方融资区间（非估值）|YC Top Companies 官方入选门槛|YC 所列报道 · [A-Za-z0-9, -]{6,20}|SEC (?:Form D 已售额|Form D 申报营收区间|10-K 年营收|披露公众流通市值) · \d{4}-\d\d-\d\d|公开(?:财报\/Wikidata 营收记录|市值\/估值记录) · \d{4}-\d\d-\d\d|(?:[A-H] 轮|种子轮|天使轮|战略轮|承诺资本|投后估值|年化收入|收入年化运行率|当时月收入|年度经常性收入 ARR|公司规模) · \d{4}-\d\d-\d\d|报道(?:金额|轮次|领投方|历史估值|营收指标) · \d{4}-\d\d-\d\d)$/
const dims=['业务','客户','团队','现状','融资','估值','收入']
function claims(card){
 return Array.isArray(card.fields)?card.fields.filter(f=>Array.isArray(f)&&f.length===4&&dims.includes(f[0])&&
   typeof f[1]==='string'&&permitted.test(f[1])&&clean(f[2])&&['文本线索','目录记录','公司自报线索','第三方报道','公司公告','监管申报'].includes(f[3])):[]
}
export function directoryDetail(row,response,revision,now=Math.floor(Date.now()/1000)){
 if(!row||!idOK(row.id)||!revision||response?.revision!==revision||response.id!==row.id||!Array.isArray(response.sources))return null
 const current=response.sources.filter(x=>x&&typeof x==='object').filter(({feed,card:c,status,checked})=>c&&c.id===row.id&&c.ai===true&&c.pending===false&&
   clean(c.name,120)&&norm(c.name)===norm(row.name)&&status==='current'&&safeLink(c.url)&&
   (tracked.includes(feed)?eligible(checked,now)&&allowed[feed].test(c.url):['profile','funding','announcements','market'].includes(feed)&&eligibleSecondary(feed,checked,now)))
 const primary=tracked.flatMap(feed=>current.filter(x=>x.feed===feed&&claims(x.card).some(([k])=>['业务','客户','团队','现状'].includes(k))))
 if(!primary.length||current.some(({card})=>claims(card).some(([,k,v])=>
    k==='YC 状态'&&v==='非活跃'||futureBatch(k+' · '+v,new Date(now*1000).getUTCFullYear()))))return null
 const one=primary[0]
 const hostSite=s=>safeLink(s)?new URL(s).hostname.toLowerCase().replace(/^www\./,''):''
 const sameSite=x=>!x.card.site||primary.some(y=>hostSite(y.card.site)&&hostSite(y.card.site)===hostSite(x.card.site))||primary.every(y=>!y.card.site)
 const evidence=[...primary,
    ...current.filter(x=>x.feed==='profile'&&primary.some(y=>y.feed==='yc'&&x.card.url===y.card.url&&x.card.key===y.card.key)),
    ...current.filter(x=>x.feed==='announcements'&&sameSite(x)),
    ...current.filter(x=>x.feed==='funding'&&sameSite(x)),
    ...current.filter(x=>x.feed==='market'&&sameSite(x))]
 const sources=evidence.map(({feed,card,checked})=>({label:labels[feed],url:card.url,checked,fields:claims(card)})).filter(x=>x.fields.length)
 if(!sources.length||sources[0].url!==one.card.url)return null
 const facts=sources[0].fields
 const valid=new Set(sources.flatMap(x=>x.fields.map(y=>y[0])))
 const missing=dims.filter(x=>!valid.has(x))
 const peers=[]
 for(const {card} of evidence)for(const entry of Array.isArray(card.peers)?card.peers:[]){
   if(!Array.isArray(entry))continue
   const [id,name,why]=entry
   if(idOK(id)&&id!==row.id&&clean(name,120)&&clean(why,100)&&peers.length<3&&!peers.some(x=>x.id===id))peers.push({id,name,why})
 }
 // A comparison baseline always comes from one dated primary source.
 const summary=facts.filter(x=>['业务','客户','团队','现状'].includes(x[0])).slice(0,6)
   .map(x=>x[1]+(x[3]==='文本线索'?'线索':'')+' · '+x[2]).join('。').slice(0,420)
 if(!summary)return null
 const batch=facts.find(f=>f[1]==='YC 批次'||f[1]==='Speedrun 批次')
 const group=labels[one.feed]+(batch?' '+batch[2]:'')
 const candidate={name:row.name,slug:row.id,group,summary,observed:date(one.checked),source:one.card.url,publicDirectory:true}
 return {sources,candidate,missing,peers,until:Math.min(...primary.map(x=>x.checked))+25*3600}
}
// A conditional decision aid, never a statement that anyone bought a product.
export function nextTest(sources){
 const extract=k=>sources.flatMap(s=>s.fields).find(f=>f[1]===k)?.[2]
 const buyer=extract('目标用户')
 const task=extract('工作场景')||extract('产品标签')||extract('Speedrun 赛道')
 const phrase=norm(task||'')
 let experiment='请同一位潜在买方用同一份输入分别完成任务，记录哪份结果能进入下一步，以及还要补多少工作。'
 if(/market research|user research|市场调研|用户研究|用户访谈/.test(phrase))
   experiment='让买方用同一个新市场问题，分别选出首批客户和进入理由。对比能回查的依据、被排除的人群和能否推进下一次访谈。'
 else if(/网站与数据采集|\bsearch\b|检索|搜索/.test(phrase))
   experiment='给两边同一份公司名单，比较能找到多少条有日期的原始出处、多少条需要人工纠错。若对方只提供检索结果，先评估它能否做数据源。'
 else if(/销售|\bsales\b/.test(phrase))
   experiment='让销售负责人用同一批线索挑出本周优先跟进的三家，比较筛选理由和核对时间。先确认双方是否争取同一笔销售工具预算。'
 else if(!task)experiment='先查产品原文和演示，写下谁用什么输入得到什么输出。资料不足时先保留观察，不改定位。'
 return {prompt:buyer?'先向「'+buyer+'」核实购买任务':'先确认谁会为这项任务付费',experiment}
}
// Source-bound editorial notes for the 10x expanded YC & a16z AI cohort (148 products).
const notes=[
 ["yc-32682", "LATO", "lato", "投资团队与战略负责人", "用市场研究和行为模拟检验商业假设。", "给出同一条进入新市场的假设。分别列出模拟结果和可由真实访谈推翻的前提，检查哪些结论会改变进入顺序。", "yc"],
 ["conveo", "Conveo", "conveo", "品牌与产品研究团队", "用 AI 主持真人访谈，把回答整理成可以继续提问的研究资料。", "给两边同一个流失问题，检查能否从每条结论回到受访者原话。访谈样本和公开公司资料回答的问题不同。", "yc"],
 ["yc-28864", "Outset", "outset", "客户研究负责人", "结合真人访谈与基于人类数据的客户行为模拟。", "分别标记真实回答与模拟回答，再看哪条证据能推翻定价假设。模拟偏好不能当作付款。", "yc"],
 ["yc-27774", "Versive", "versive", "用户研究团队", "用 AI 主持研究，并把访谈记录整理成可分享的发现。", "用同一个产品问题比较访谈结论、反例和原话定位。若只需整理访谈，优先评估研究工具。", "yc"],
 ["yc-24893", "Exa", "exa", "AI 应用开发团队", "用复杂搜索条件检索网页，向 AI 应用提供结果。", "用同一批公司查询近期公告，比较原始出处、遗漏和纠错时间。若要的是取数接口，按数据供应商评估。", "yc"],
 ["org-context-dev", "Context.dev", "contextdev", "开发者与数据工程团队", "通过 API 为智能体提取结构化网页数据。", "用相同网页核对目标字段、缺失值和原始出处。把采集质量与下游战略分析分开验收。", "yc"],
 ["yc-30476", "Nomi", "nomi", "销售负责人", "结合销售通话转录与团队话术，在通话中实时提示如何回应。", "用一段虚构的价格异议对话，检查建议是否符合销售规则。同名的 Speedrun 项目做游戏，不争夺这项销售预算。", "yc"],
 ["speedrun-sr:SR003:nomi", "NoMi", "nomi", "个人用户", "把年轻人的生活场景做成可玩的个人成长游戏。", "先核对使用者和交付物。若采购目标是销售通话辅助，排除这条同名记录。", "sr"],
 ["yc-30822", "Lapis", "lapis", "电商品牌与软件营销团队", "生成广告文案、图片及配套落地页，并管理广告投放。", "用同一份虚构简报对比素材和落地页的一致性。只看草案，另核实谁有权发布与调预算。", "yc"],
 ["sprites", "Sprites", "sprites", "广告运营团队", "制作视频等广告素材，支持多渠道投放和变更审批。", "给出相同目标和预算上限，比较素材、审批步骤和撤回方式。演练期间不投放。", "yc"],
 ["yc-30339", "Ergo", "ergo", "B2B 销售管理团队", "从沟通记录生成商机健康度、销售预测和跟进草案。", "给出三段互相矛盾的模拟沟通记录，检查风险判断能否回查原文。另行核对实时话术需求。", "yc"],
 ["yc-31327", "Korso", "korso", "销售运营团队", "把潜客资料补全、信号整理和多渠道开发放在同一套系统中。", "用虚构线索检查去重、来源和更新日期。信息补全与实际约到会议应分开计量。", "yc"],
 ["yc-30484", "throxy", "throxy", "面向传统行业的软件销售团队", "由 AI 与人工销售开发人员协同，提供预约商务会议的服务。", "先核对是否接受人工参与，再区分线索名单、已预约和合格到会三种交付。", "yc"],
 ["org-trytruli-com", "Truli", "truli", "消费品合规与品牌团队", "围绕食品、饮料与补充剂审查包装及营销材料，并跟踪规则变化。", "用同一份虚构包装稿检查存疑表述、出处和复核流程。广告创作和内容审查应分别评估。", "sr"],
 ["yc-22091", "Supabase", "supabase", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Supabase的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["greptile", "Greptile", "greptile", "软件研发与工程效能团队", "围绕代码仓库提供自动化代码审查、缺陷定位或研发测试工作流辅助。", "针对Greptile准备含三处已知边界缺陷的模拟提交，核对定位准确率、误报噪音及合并前的人工审批拦截。", "yc"],
 ["legora", "Legora", "legora", "企业法务与合规审查团队", "围绕合同条款、合规规则或专利文件提供结构化审阅与风险提示。", "用同一份植入缺失免责条款的虚构协议测试Legora，核对风险提示能否精确回到条款原文及内部准则。", "yc"],
 ["yc-1616", "Flock Safety", "flock-safety", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Flock Safety设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["replit", "Replit", "replit", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Replit的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["vapi", "Vapi", "vapi", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Vapi设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-reducto-ai", "Reducto", "reducto", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Reducto的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["mintlify", "Mintlify", "mintlify", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Mintlify设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1294", "Scale AI", "scale-ai", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Scale AI的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["org-browser-use-com", "Browser Use", "browser-use", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Browser Use的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["yc-12064", "Deel", "deel", "人才招聘与组织运营团队", "围绕岗位筛选、候选人沟通或结构化面试记录提供流程协同工具。", "用多份合成简历与标准岗位要求测试Deel，检查筛选依据可解释性、合规边界与人工复核机制。", "yc"],
 ["yc-13312", "PostHog", "posthog", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为PostHog设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1781", "Vanta", "vanta", "企业法务与合规审查团队", "围绕合同条款、合规规则或专利文件提供结构化审阅与风险提示。", "用同一份植入缺失免责条款的虚构协议测试Vanta，核对风险提示能否精确回到条款原文及内部准则。", "yc"],
 ["yc-662", "Checkr", "checkr", "企业法务与合规审查团队", "围绕合同条款、合规规则或专利文件提供结构化审阅与风险提示。", "用同一份植入缺失免责条款的虚构协议测试Checkr，核对风险提示能否精确回到条款原文及内部准则。", "yc"],
 ["org-agentmail-to", "AgentMail", "agentmail", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为AgentMail设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-gumloop-com", "Gumloop", "gumloop", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Gumloop设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-momentic-ai", "Momentic", "momentic", "软件研发与工程效能团队", "围绕代码仓库提供自动化代码审查、缺陷定位或研发测试工作流辅助。", "针对Momentic准备含三处已知边界缺陷的模拟提交，核对定位准确率、误报噪音及合并前的人工审批拦截。", "yc"],
 ["yc-1042", "Podium", "podium", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Podium设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1543", "Faire", "faire", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Faire设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1556", "Brex", "brex", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Brex设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-24", "Gusto", "gusto", "企业财务与采购运营团队", "协助财务或采购团队提取单据字段、核对账实差异并流转审批。", "向Gusto输入混有数量不符与重复单号的模拟单据，检查异常拦截、原始凭证回查及入账前的复核门禁。", "yc"],
 ["yc-28804", "Bland AI", "bland-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Bland AI设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-arva-ai", "Arva AI", "arva-ai", "企业法务与合规审查团队", "围绕合同条款、合规规则或专利文件提供结构化审阅与风险提示。", "用同一份植入缺失免责条款的虚构协议测试Arva AI，核对风险提示能否精确回到条款原文及内部准则。", "yc"],
 ["org-emergent-sh", "Emergent", "emergent", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Emergent设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-modelml-com", "Model ML", "model-ml", "企业财务与采购运营团队", "协助财务或采购团队提取单据字段、核对账实差异并流转审批。", "向Model ML输入混有数量不符与重复单号的模拟单据，检查异常拦截、原始凭证回查及入账前的复核门禁。", "yc"],
 ["org-raindrop-ai", "Raindrop", "raindrop", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Raindrop设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-alike-dev", "Alike", "alike", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Alike设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-forgepoint-ai", "Forgepoint", "forgepoint", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Forgepoint设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-safeworld-ai", "SafeWorld", "safeworld", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为SafeWorld设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-syncere-com", "Syncere", "syncere", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Syncere设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-verra-com", "Verra", "verra", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Verra设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-triomics-com", "Triomics", "triomics", "医疗健康机构与临床运营团队", "围绕临床文书、患者沟通或医疗行政流程提供结构化整理与辅助核对。", "仅用合成病历或模拟行政表单测试Triomics，核对术语准确性、缺失信息留白及专业人员最终签字机制。", "yc"],
 ["yc-1079", "Sendbird", "sendbird", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Sendbird设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-13549", "Airbyte", "airbyte", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Airbyte的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["yc-21769", "Roboflow", "roboflow", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Roboflow设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-25561", "LanceDB", "lancedb", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对LanceDB的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["yc-26800", "Juicebox", "juicebox", "人才招聘与组织运营团队", "围绕岗位筛选、候选人沟通或结构化面试记录提供流程协同工具。", "用多份合成简历与标准岗位要求测试Juicebox，检查筛选依据可解释性、合规边界与人工复核机制。", "yc"],
 ["org-freebuff-com", "Freebuff", "freebuff", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Freebuff设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-furtherai-com", "FurtherAI", "furtherai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为FurtherAI设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-halluminate-ai", "Halluminate", "halluminate", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Halluminate的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["org-lightsprint-ai", "LightSprint", "lightsprint", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为LightSprint设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-luminal-com", "Luminal", "luminal", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Luminal设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-mem0-ai", "Mem0", "mem0", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Mem0设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-oncactus-com", "Cactus", "oncactus", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Cactus设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["hedra", "Hedra", "hedra", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Hedra设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-delightfullabs-ai", "Delightful AI", "delightful-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Delightful AI设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-fearn-ai", "Fearn", "fearn", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Fearn设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-flora-ai", "FLORA", "flora", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为FLORA设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-getkanu-com", "Kanu AI", "kanu-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Kanu AI设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-joinsitch-com", "Sitch", "sitch", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Sitch设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-nex-ad", "Nexad", "nexad", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Nexad设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-nexxa-ai", "Nexxa.ai", "nexxaai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Nexxa.ai设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-othello-ai", "Othello", "othello", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Othello设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-smart-bricks-com", "Smart Bricks", "smart-bricks", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Smart Bricks设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-zerodrift-com", "ZeroDrift", "zerodrift", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为ZeroDrift设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["deepgram", "Deepgram", "deepgram", "语音交互与外呼接待运营团队", "提供实时语音对话、电话接听或业务语音流程的自动化执行。", "在隔离测试线路对Deepgram模拟打断、口音与规则外追问，分别计量延迟、转人工衔接与通话记录准确度。", "yc"],
 ["happyrobot", "HappyRobot", "happyrobot", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为HappyRobot设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-termii-com", "Termii", "termii", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Termii设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["speak", "Speak", "speak", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Speak设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1030", "Opentrons", "opentrons", "医疗健康机构与临床运营团队", "围绕临床文书、患者沟通或医疗行政流程提供结构化整理与辅助核对。", "仅用合成病历或模拟行政表单测试Opentrons，核对术语准确性、缺失信息留白及专业人员最终签字机制。", "yc"],
 ["yc-12871", "Wonderly", "wonderly", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Wonderly设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1778", "Nuvocargo", "nuvocargo", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Nuvocargo设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1840", "Memora Health", "memora-health", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Memora Health设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1946", "Easol", "easol", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Easol设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1979", "Canary Technologies", "canary-technologies", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Canary Technologies设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-22241", "Warmly,", "warmly", "B2B 销售与营收运营团队", "围绕商机跟进、潜客信号整理或销售沟通提供结构化辅助与流程执行。", "用十条虚构线索检验Warmly,的字段出处、去重规则与跟进草案，把资料整理质量与实际成单分开计量。", "yc"],
 ["yc-22884", "Rinsed", "rinsed", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Rinsed设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-23017", "Tractian", "tractian", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Tractian设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-24291", "DigiBuild Resilience", "digibuild-resilience", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对DigiBuild Resilience的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["yc-24573", "Telmai", "telmai", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Telmai的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["yc-24725", "ContraForce", "contraforce", "企业信息安全与风控团队", "面向应用与基础设施提供安全检测、权限核查或欺诈风险识别。", "在隔离靶场用已知漏洞与正常变更同时测试ContraForce，对比漏报、误报处理工时与修复建议的可执行度。", "yc"],
 ["yc-25691", "voize", "voize", "语音交互与外呼接待运营团队", "提供实时语音对话、电话接听或业务语音流程的自动化执行。", "在隔离测试线路对voize模拟打断、口音与规则外追问，分别计量延迟、转人工衔接与通话记录准确度。", "yc"],
 ["yc-26742", "Boostly", "boostly", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Boostly设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-27735", "Numeral", "numeral", "企业财务与采购运营团队", "协助财务或采购团队提取单据字段、核对账实差异并流转审批。", "向Numeral输入混有数量不符与重复单号的模拟单据，检查异常拦截、原始凭证回查及入账前的复核门禁。", "yc"],
 ["yc-767", "GrubMarket", "grubmarket", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为GrubMarket设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["artisan", "Artisan", "artisan", "B2B 销售与营收运营团队", "围绕商机跟进、潜客信号整理或销售沟通提供结构化辅助与流程执行。", "用十条虚构线索检验Artisan的字段出处、去重规则与跟进草案，把资料整理质量与实际成单分开计量。", "yc"],
 ["codeant-ai", "CodeAnt AI", "codeant-ai", "企业信息安全与风控团队", "面向应用与基础设施提供安全检测、权限核查或欺诈风险识别。", "在隔离靶场用已知漏洞与正常变更同时测试CodeAnt AI，对比漏报、误报处理工时与修复建议的可执行度。", "yc"],
 ["gojiberry-ai", "Gojiberry AI", "gojiberry-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Gojiberry AI设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-agentphone-ai", "AgentPhone", "agentphone", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为AgentPhone设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-argon-ai-com", "Argon AI, Inc.", "argon-ai-inc", "医疗健康机构与临床运营团队", "围绕临床文书、患者沟通或医疗行政流程提供结构化整理与辅助核对。", "仅用合成病历或模拟行政表单测试Argon AI, Inc.，核对术语准确性、缺失信息留白及专业人员最终签字机制。", "yc"],
 ["org-bolna-ai", "Bolna AI", "bolna-ai", "语音交互与外呼接待运营团队", "提供实时语音对话、电话接听或业务语音流程的自动化执行。", "在隔离测试线路对Bolna AI模拟打断、口音与规则外追问，分别计量延迟、转人工衔接与通话记录准确度。", "yc"],
 ["org-dedaluslabs-ai", "Dedalus Labs", "dedalus-labs", "软件研发与工程效能团队", "围绕代码仓库提供自动化代码审查、缺陷定位或研发测试工作流辅助。", "针对Dedalus Labs准备含三处已知边界缺陷的模拟提交，核对定位准确率、误报噪音及合并前的人工审批拦截。", "yc"],
 ["org-eloquentai-co", "Eloquent AI", "eloquent-ai", "客户支持与服务运营团队", "面向客服工单或客户咨询提供自动分类、知识回复草案与升级转接。", "使用二十条脱敏历史服务请求测试Eloquent AI，核对越权承诺拦截、转人工触发条件及回复溯源能力。", "yc"],
 ["org-fazeshift-com", "Fazeshift", "fazeshift", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Fazeshift设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-getbluejay-ai", "Bluejay", "bluejay", "语音交互与外呼接待运营团队", "提供实时语音对话、电话接听或业务语音流程的自动化执行。", "在隔离测试线路对Bluejay模拟打断、口音与规则外追问，分别计量延迟、转人工衔接与通话记录准确度。", "yc"],
 ["org-humanarchive-ai", "Human Archive", "human-archive", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Human Archive设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-humanbehavior-co", "Human Behavior", "human-behavior", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Human Behavior的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["org-magichour-ai", "Magic Hour", "magic-hour", "数字内容创作与互动媒体团队", "提供视觉、音视频、三维资产或互动场景的生成与编辑工作流。", "用同一份创意脚本测试Magic Hour的可控修改能力、版本回退及商用版权归属说明，评估实际返工耗时。", "yc"],
 ["org-parahelp-com", "Parahelp", "parahelp", "客户支持与服务运营团队", "面向客服工单或客户咨询提供自动分类、知识回复草案与升级转接。", "使用二十条脱敏历史服务请求测试Parahelp，核对越权承诺拦截、转人工触发条件及回复溯源能力。", "yc"],
 ["org-pipeshift-com", "Pipeshift", "pipeshift", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Pipeshift设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-promptingcompany-com", "The Prompting Company", "the-prompting-company", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为The Prompting Company设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-sygaldry-com", "Sygaldry Technologies", "sygaldry-technologies", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Sygaldry Technologies设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-tamarind-bio", "Tamarind Bio", "tamarind-bio", "医疗健康机构与临床运营团队", "围绕临床文书、患者沟通或医疗行政流程提供结构化整理与辅助核对。", "仅用合成病历或模拟行政表单测试Tamarind Bio，核对术语准确性、缺失信息留白及专业人员最终签字机制。", "yc"],
 ["org-toma-com", "Toma", "toma", "客户支持与服务运营团队", "面向客服工单或客户咨询提供自动分类、知识回复草案与升级转接。", "使用二十条脱敏历史服务请求测试Toma，核对越权承诺拦截、转人工触发条件及回复溯源能力。", "yc"],
 ["org-veritus-com", "Veritus", "veritus", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Veritus设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["org-zalos-ai", "Zalos", "zalos", "企业财务与采购运营团队", "协助财务或采购团队提取单据字段、核对账实差异并流转审批。", "向Zalos输入混有数量不符与重复单号的模拟单据，检查异常拦截、原始凭证回查及入账前的复核门禁。", "yc"],
 ["revnu", "Revnu", "revnu", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Revnu设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-29731", "Zoa Research", "zoa-research", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对Zoa Research的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["org-anchr-tech", "Anchr", "anchr", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Anchr设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-athena-lawyer", "Athena", "athena", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Athena设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-echochunk-com", "Echo Chunk", "echo-chunk", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Echo Chunk设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-exialabs-com", "Exia Labs", "exia-labs", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Exia Labs设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-generalmagic-inc", "General Magic", "general-magic", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为General Magic设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-getartifact-com", "Artifact AI", "artifact-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Artifact AI设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-idilio-tv", "Idilio", "idilio", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Idilio设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-intangible-ai", "Intangible", "intangible", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Intangible设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-limy-ai", "Limy AI", "limy-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Limy AI设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-loopsai-com", "Loops AI", "loops-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Loops AI设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-meetdex-ai", "Dex", "dex", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Dex设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-meetquinn-ai", "Quinn", "quinn", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Quinn设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-modernindustrials-com", "Modern Industrials", "modern-industrials", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Modern Industrials设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-orbital-inc", "Orbital", "orbital", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Orbital设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-rork-com", "Rork", "rork", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Rork设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-runhoid-com", "Hoid", "hoid", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Hoid设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-schemata-com", "Schemata", "schemata", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Schemata设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-sentra-app", "Sentra", "sentra", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Sentra设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-snagsublets-com", "snag", "snag", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为snag设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["speedrun-sr:SR003:clouted", "Clouted", "clouted", "数字内容创作与互动媒体团队", "提供视觉、音视频、三维资产或互动场景的生成与编辑工作流。", "用同一份创意脚本测试Clouted的可控修改能力、版本回退及商用版权归属说明，评估实际返工耗时。", "sr"],
 ["speedrun-sr:SR005:jooba", "Jooba", "jooba", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Jooba设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "sr"],
 ["org-realitydefender-com", "Reality Defender", "reality-defender", "企业信息安全与风控团队", "面向应用与基础设施提供安全检测、权限核查或欺诈风险识别。", "在隔离靶场用已知漏洞与正常变更同时测试Reality Defender，对比漏报、误报处理工时与修复建议的可执行度。", "yc"],
 ["tennr", "Tennr", "tennr", "医疗健康机构与临床运营团队", "围绕临床文书、患者沟通或医疗行政流程提供结构化整理与辅助核对。", "仅用合成病历或模拟行政表单测试Tennr，核对术语准确性、缺失信息留白及专业人员最终签字机制。", "yc"],
 ["yc-12821", "Hightouch", "hightouch", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Hightouch设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-13098", "MindsDB", "mindsdb", "数据工程与智能体开发团队", "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。", "拿五份版式复杂的公开样本核对MindsDB的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。", "yc"],
 ["yc-13101", "Segmed", "segmed", "医疗健康机构与临床运营团队", "围绕临床文书、患者沟通或医疗行政流程提供结构化整理与辅助核对。", "仅用合成病历或模拟行政表单测试Segmed，核对术语准确性、缺失信息留白及专业人员最终签字机制。", "yc"],
 ["yc-13265", "Kinter", "kinter", "企业财务与采购运营团队", "协助财务或采购团队提取单据字段、核对账实差异并流转审批。", "向Kinter输入混有数量不符与重复单号的模拟单据，检查异常拦截、原始凭证回查及入账前的复核门禁。", "yc"],
 ["yc-13307", "Photoroom", "photoroom", "数字内容创作与互动媒体团队", "提供视觉、音视频、三维资产或互动场景的生成与编辑工作流。", "用同一份创意脚本测试Photoroom的可控修改能力、版本回退及商用版权归属说明，评估实际返工耗时。", "yc"],
 ["yc-13415", "Angle Health", "angle-health", "医疗健康机构与临床运营团队", "围绕临床文书、患者沟通或医疗行政流程提供结构化整理与辅助核对。", "仅用合成病历或模拟行政表单测试Angle Health，核对术语准确性、缺失信息留白及专业人员最终签字机制。", "yc"],
 ["yc-13519", "Recall.ai", "recall-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Recall.ai设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1734", "Jasper.ai", "jasper-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Jasper.ai设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1744", "Fondo", "fondo", "企业财务与采购运营团队", "协助财务或采购团队提取单据字段、核对账实差异并流转审批。", "向Fondo输入混有数量不符与重复单号的模拟单据，检查异常拦截、原始凭证回查及入账前的复核门禁。", "yc"],
 ["yc-1752", "Simetrik", "simetrik", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Simetrik设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-1998", "Nestor", "nestor", "人才招聘与组织运营团队", "围绕岗位筛选、候选人沟通或结构化面试记录提供流程协同工具。", "用多份合成简历与标准岗位要求测试Nestor，检查筛选依据可解释性、合规边界与人工复核机制。", "yc"],
 ["yc-21767", "Command AI", "command-ai", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Command AI设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"],
 ["yc-221", "Optimizely", "optimizely", "企业业务自动化与产品团队", "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。", "为Optimizely设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。", "yc"]
]
export const reviewedTasks=notes.map(([id,name,slug,buyer,output,trial,kind])=>({id,name,buyer,output,trial,reviewed:'2026-12-30',
 url:(kind==='sr'||id.startsWith('speedrun-')||id==='org-trytruli-com'?'https://speedrun.a16z.com/companies/':'https://www.ycombinator.com/companies/')+slug}))
export function taskReview(item,day=date(Math.floor(Date.now()/1000))){
 const c=item?.candidate
 return c&&reviewedTasks.find(t=>t.id===c.slug&&t.name===c.name&&t.url===c.source&&t.reviewed<=day&&day<'2027-01-30'&&
   item.sources.some(s=>s.url===t.url&&date(s.checked)>=t.reviewed))
}
function advice(item){
 const t=taskReview(item)
 if(t)return `<div class="testpath"><small>产品自述摘要 · ${t.reviewed} UTC　${reference(t.url,'查原文')}</small><strong>${esc(t.output)}</strong>
 <p>可能的使用者　${esc(t.buyer)}</p><p><b>建议验证</b>　${esc(t.trial)}</p></div>`
 const test=nextTest(item.sources)
 return `<div class="testpath"><small>验证是否值得跟进</small><strong>${esc(test.prompt)}</strong><p>${esc(test.experiment)}</p></div>`
}

export function directoryPanel(state,selected,watch){
 const {results,loaded,limit,busy,error,index}=state
 if(!index)return '<p aria-live="polite">'+(busy?'正在读取公开目录，搜索词留在浏览器。':'目录读取失败。可重试，也可以继续搜索深度样本。')+'</p>'
 const hint=results.length?'匹配 '+results.length.toLocaleString('en-US')+' 家，按名称和任务相关性排序。':'没有匹配的名称或任务。试试其他产品名或“市场调研”。'
 return `<div class="dirscope"><p aria-live="polite">${hint} 索引仅供定位，打开后核对当前记录。</p>
 ${results.slice(0,limit).map((row,i)=>{
   const proof=loaded.get(row.id)
   const item=proof?.until*1000>Date.now()?proof:null
   const chosen=selected.some(c=>c.slug===row.id)
   const watched=watch.some(w=>w.id===row.id)
   const dateHint=item?'收起资料':busy===row.id?'正在核对…':error===row.id?'重新核对':'查看证据'
   return `<article class="dirresult">
    <div class="row split"><div><b>${esc(row.name)}</b> <small>${esc(row.domain)}</small></div>
    <button type="button" class="quiet" data-do="inspect-${i}" aria-expanded="${!!item}" ${busy?'disabled':''}>${dateHint}</button></div>
    <small class="info">${esc(row.group)}</small>${row.tags?`<p>${esc(row.tags)}</p>`:''}
    ${error===row.id?'<p class="risk">暂时无法核实最新同源资料。未加入对比或关注。</p>':''}
    ${item?`<div class="dirfacts">
     ${advice(item)}
     <div class="row">${chosen?'<small>已加入对比</small>':`<button type="button" class="primary" data-do="comparefield-${i}">加入对比</button>`}
      <button type="button" data-do="watchfield-${i}">${watched?'取消关注':'关注变化'}</button></div>
     ${item.sources.map(s=>`<section><div class="row split">${reference(s.url,s.label)}<small>${date(s.checked)} 核对 · UTC</small></div>
      <dl>${s.fields.map(([,k,v,kind])=>`<dt>${esc(k)}</dt><dd>${esc(v)} <small>${esc(kind)}</small></dd>`).join('')}</dl></section>`).join('')}
     ${item.missing.length?`<p><b>待补证</b>　${esc(item.missing.join('、'))}</p>`:''}
     ${item.peers.length?`<p>相近任务候选 · 需核实是否争夺同一预算</p>${item.peers.map((p,j)=>`<button type="button" class="link" data-do="peerfield-${i}-${j}" ${busy?'disabled':''}>${esc(p.name)} · ${esc(p.why)}</button>`).join('')}`:''}
     <p>目标用户只代表可能服务的人群，已披露客户均标明来源口径与待核状态。对比采用首个来源的摘要，云端持续关注需要另行授权。</p>
    </div>`:''}</article>`
 }).join('')}
 ${results.length>limit?'<button type="button" class="wide" data-do="nextfield">显示更多公司</button>':''}</div>`
}
