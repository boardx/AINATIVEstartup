import {applySupportInterviews,supportInterviews} from './support-interviews.ts'
import type {Founder,Path} from './founder-contract.ts'
import type {FounderPlaybook} from './founder-playbooks.ts'
import type {Company} from './types.ts'

export const audienceTask='找到最值得先验证的用户和场景'
export const audiencePeer=/模拟(?:不同群体|潜在买家|消费者反应|用户反应|受访者)|预测用户反应|视频访谈.{0,12}消费者|使用记录.{0,18}发现用户需求|synthetic respondents?|simulate buyer behavior/i
type Basis='observed'|'synthetic'|'starting'|'unknown'
export type Discovery={scenario?:'support-interviews',basis:Basis,example:string,decision:string,experiment:string,gate:string,previewQuestion?:string,
  checks:{name:string,source:string,summary:string,angle:string}[]}

export function audienceIdea(raw:string){
  const q=raw.normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
  if(/^(?:请解释|什么是|如何定义|what (?:is|are))|(?:不做|不要|排除|不需要|不涉及|并非|不用|not |excluding ).{0,12}(?:用户画像|人群细分|用户分群|personas?)/i.test(q))return false
  const people=/用户画像|客户画像|用户分群|人群细分|用户细分|客户细分|合成用户|虚拟用户|种子用户|滩头市场|目标人群|首批用户|理想客户|(?:user|customer|buyer) (?:personas?|profiles?|segments?)|synthetic users?|\bicp\b/.test(q)
  const goal=/突破口|切入(?:点|市场|场景)|首个市场|场景|产品定位|市场定位|需求验证|验证需求|产品市场匹配|目标(?:客户|用户|人群)|种子用户|细分市场|痛点|use cases?|beachhead|market fit|first market|target audience/.test(q)
  const discovery=/(?:发现|挑选|选择|筛选|找到|寻找|定位|确定|验证|识别|找出).{0,15}(?:客户|用户|人群).{0,9}(?:场景|需求|痛点)|(?:场景|需求).{0,8}(?:匹配|找到|定位).{0,6}(?:用户|客户)/.test(q)
  const intent=people&&goal&&/画像|用户分群|细分|合成用户|虚拟用户|滩头市场|(?:找到|寻找|挑选|定位|选出|验证|识别|发现|锁定|确定).{0,6}(?:种子用户|首批用户|目标人群|理想客户)|personas?|profiles?|segments?|synthetic users?|\bicp\b/i.test(q)
  return (intent||discovery)&&/创业|初创|创始|调研|立项|产品|验证|市场|定位|团队|startup|start-up|founders?|product|market/.test(q)
}

export const audienceBook:FounderPlaybook={
  job:audienceTask,deliverable:'一份首批用户选择建议和能推翻它的访谈计划',
  input:'团队要做的决定、备选人群、经授权的脱敏访谈或行为记录',
  ai:'按触发事件、现有替代办法和付费信号分组，给出下一批该访谈谁、为什么和最强反例',
  approval:'由创始人核对来源并用真人访谈或付费行为验证。模拟回答不得计入用户数量或支付意愿',
  feedback:'回填真实试用和付费结果，比较推荐名单与创始人原判断，记录误判原因',
  partner:'孵化器或产品工作室',asset:'经真人核验的人群与场景对照集',
  metric:'每十次访谈中愿意启动试点的团队数',counter:'有意向却未实际启动的团队数',costUnit:'每次客户选择决策'
}

export function inferredBasis(query:string,choice?:unknown):Basis{
  if(choice==='observed'||choice==='synthetic'||choice==='starting')return choice
  // The advisor appends the current choice to the editable brief. It describes
  // the proposed method, not permission to read any records.
  const saved=/。画像来源补充为(有授权行为数据|AI 模拟画像|暂无数据)。$/.exec(query.trim())?.[1]
  if(saved==='有授权行为数据')return 'observed'
  if(saved==='AI 模拟画像')return 'synthetic'
  if(saved==='暂无数据')return 'starting'
  const savedEn=/\s*Basis:\s*(consented behavioral data|AI synthetic personas|starting from scratch|starting with no data)\.$/i.exec(query.trim())?.[1]?.toLowerCase()
  if(savedEn==='consented behavioral data')return 'observed'
  if(savedEn==='ai synthetic personas')return 'synthetic'
  if(savedEn==='starting from scratch'||savedEn==='starting with no data')return 'starting'
  // A double negative is not evidence of usable data or permission.
  if(/(?:并非|不是|不代表|不等于)(?:完全)?(?:没有|无|未获)(?:任何|获得|得到)?(?:数据|样本|授权)/.test(query))return 'unknown'
  if(/(?:没有得到|没有获得|未获(?:得)?|未经|尚未取得)授权/.test(query))return 'starting'
  if(/暂无数据|没有(?:任何|可用的?)?(?:样本|数据|授权)|还没(?:有)?数据|从零开始|no data/i.test(query))return 'starting'
  if(/(?:合成|模拟|虚拟)(?:的)?(?:用户|画像)|AI\s*生成(?:的)?(?:用户|画像)|模拟生成|synthetic (?:users?|personas?)/i.test(query))return 'synthetic'
  if(/(?:已有|已获|已经获得|有).{0,8}授权.{0,10}(?:访谈|行为|真实|数据)|consented (?:interviews?|data)/i.test(query))return 'observed'
  return 'unknown'
}

export function comparison(summary:string){
  if(/访谈|受访者/.test(summary)&&!/(?:模拟|合成)/.test(summary))return '真人访谈能获得一手反馈。你的产品能否在访谈前先选对人？'
  if(/使用记录|行为数据|历史用户行为/.test(summary))return '行为记录可帮助复盘。用没参与分析的真实结果检查推荐是否可靠。'
  if(/上线前|发布软件|界面/.test(summary))return '可以对照产品方案的反应。再验证它能否帮助团队决定先服务谁。'
  return '可以用来提出假设。比较谁能给出可追溯的理由和能推翻判断的真人实验。'
}

// Use one sourced example per approach. Do not fill an empty slot with a duplicate.
export function audienceChecks<T extends Company>(companies:T[]){
  const evidence=companies.filter(c=>c.origin==='curated'&&c.source?.startsWith('https://')&&!c.inactiveListing&&!c.currentListing&&audiencePeer.test(c.summary))
  return evidence.filter((c,i,a)=>a.findIndex(p=>comparison(p.summary)===comparison(c.summary))===i).slice(0,3)
}

export function refineAudience(f:Founder,query:string,companies:Company[],selection:unknown){
  const basis=inferredBasis(query,selection)
  const startup=/创业|初创|创始|start-?up|founders?/i.test(f.context.buyer)
  const segment=startup?'已有原型、试用后却很少有人付费的创业团队':f.context.buyerKnown?f.context.buyer+'中正在挑选第一批试点对象的团队':'正在挑选第一批试点对象的产品团队'
  const million=/百万|100\s*万|1,?000,?000|million/i.test(query)
  const example='假设客户在做 AI 客服。比起想减少重复咨询的店主，先访谈每周都要处理高额退款的售后主管，因为可以用审批工时核算收益。如果主管无权试用、店主已在付费外包，就调换顺序。'
  const scenario={
    unknown:{
      headline:'帮创始人选出下周该访谈的第一批人',
      why:'这些团队已经看到了试用和付费之间的落差。拿他们原来的访谈名单做对照，就能检查新推荐能否带来更多付费试点。',
      action:'找 3 位创始人，各自写下最想访谈的两类人和原排序。只看产品介绍和已有证据，独立推荐一组人，写清什么情况会让你改变判断。'},
    observed:{
      headline:'先用已知结果做盲测，验证画像能否选对人',
      why:'已有授权样本时，最便宜的检验是隐藏后来的付费结果，看系统能否比创始人的原判断更早识别高意愿人群。',
      action:'按时间切分授权样本，隐藏后一批的试用和付款结果。对同一批候选人，比较模型和创始人各自选出的前十名中有几人实际启动试点。'},
    synthetic:{
      headline:'先用模拟画像找反例，再让真人决定取舍',
      why:'模拟用户可能给出高度一致却错误的回答。用不同画像生成互相冲突的预测，才能知道下一场真人访谈该问什么。',
      action:'为两类用户各写一个触发事件和反对购买的理由。先封存预测，再各找 5 名真实用户复盘上一次经历。模拟回答单独存放。'},
    starting:{
      headline:'先做一次选人实验，暂缓扩充画像库',
      why:'没有真实样本时，先确认哪些行为能区分有兴趣和愿意付费的人。这样可以知道以后应当采集哪些字段。',
      action:'请 3 位创始人各带来一次选错用户的经历。用匿名记录整理触发事件、现有替代成本与预算人，手工推荐下一位应访谈的对象。'}
  }[basis]
  const gate='两周内，3 家团队中至少 2 家按建议完成访谈，且 1 家为下一轮实际付款。只有口头认可，就先收窄场景。'
  const experiment=scenario.action
  const decision='从两组候选人中推荐一组，说明什么场景会促使他们付费，以及什么证据会推翻推荐。'
  const checks=audienceChecks(companies).map(c=>({name:c.name,source:c.source,summary:c.summary,angle:comparison(c.summary)}))
  f.discovery={basis,example,decision,experiment,gate,checks}
  const support=supportInterviews(query,basis)
  if(support){
    f.context.questions=[]
    return applySupportInterviews(f,f.discovery,support)
  }
  f.headline=startup?scenario.headline:scenario.headline.replace('创始人','产品团队')
  f.conclusion='先服务'+segment+'。'+decision
  f.unknown=(million?'“百万”是设想规模，不能据此推断你已有百万真实用户。':'')+'样本授权和代表性仍需核实。以下数字是实验目标。'
  f.context.questions=[]
  const fit=f.choices.find(x=>x.key==='fit')!
  const path=(id:Path['id'])=>f.paths.find(x=>x.id===id)!
  const service=path('service'),partner=path('partner'),product=path('product')
  Object.assign(service,{title:'按次交付首批用户研究',offer:'交付两组候选用户的取舍、访谈名单筛选条件和一张验证表，按次收费。',
    why:scenario.why,tradeoff:'最早能看到客户会不会为决定付款，但访谈整理耗时，难以同时服务很多团队。'})
  service.milestones[0]={period:'第 1–14 天',action:experiment,gate}
  service.milestones[1]={period:'第 15–45 天',action:'把首轮的推荐与真实试点结果逐一比对，记录漏掉的高意愿用户和误判原因。',gate:'第二家团队能复用同一套筛选字段，并同意按次付款。'}
  Object.assign(partner,{title:'与孵化器做一批项目的验证',offer:'让孵化器为同一批创业团队采购用户定位工作坊，每个项目带走一项可验证的决策。',
    why:'如果你能进入同一批项目，就可以观察相同方法能否跨团队复用。先确认谁能批准项目预算。',tradeoff:'接触团队更快，但孵化器的采购周期和创业者的真实使用频率可能不一致。'})
  partner.milestones[0]={period:'第 1–14 天',action:'请一位孵化器负责人挑选 3 个正在犹豫先做哪类用户的项目，逐个记录原选择。',gate:'确认预算负责人和付费条件，每个项目愿意回填一次验证结果。'}
  Object.assign(product,{title:'把持续选人做成自助订阅',offer:'让产品团队导入获准使用的脱敏证据，自动比较候选人群，在每轮验证后更新排序。',
    why:'频繁试验的团队才有持续订阅的理由。先证明第二次使用会改变决策，再开发大规模模拟。',tradeoff:'自动化可以降低单次成本，但缺少真实结果回填时，系统很难发现偏差。'})
  product.milestones[0]={period:'第 1–14 天',action:'用同一套原型让两支团队独立完成选人、记录证据、复盘结果。',gate:'至少一支团队在没有提醒的情况下再次使用，并能解释排序变化。'}
  const first=path(fit.order[0])
  fit.why=first.why
  fit.condition=first.milestones[0].gate
  if(first.id!=='service')f.headline=first.title
  return f
}
