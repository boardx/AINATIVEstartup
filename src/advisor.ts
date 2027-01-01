import type { Company, Sector } from './types.ts'
import {audienceIdea,audienceTask,audiencePeer,comparison} from './audience.ts'

type Theme = readonly [label: string, pattern: RegExp]
type Domain = {
  label: string
  general?: RegExp
  themes: Theme[]
  // Broad categories require an actual task in common when the query specifies one.
  requireTask?: boolean
}

const discovery:Theme=[audienceTask,audiencePeer]
const domains: Record<Sector, Domain> = {
  support: {
    label: '客户服务', general: /客服|售后|在线答疑|客户(?:服务|支持|咨询|体验)|工单|\b(?:customer (?:support|service|care|experience)|help ?desk|support agents?|support tickets?)\b/i,
    themes: [
      ['电商服务', /电商|网店|店铺|退货|退款|\b(?:shopify|e-?commerce|online (?:shops?|stores?)|returns?|refunds?)\b/i],
      ['工单处理', /工单|\b(?:ticket(?:s|ing)?|help ?desk)\b/i],
      ['客服通话', /来电|接听|呼叫中心|电话客服|语音客服|\b(?:call cent(?:er|re)s?|inbound calls?|voice support)\b/i],
    ],
  },
  legal: {
    label: '法律服务', general: /法务|法律|律[师所]|合同|合约审查|\b(?:legal(?:tech)?|law firms?|lawyers?|attorneys?|contracts?)\b/i,
    themes: [
      ['合同审查', /合同(?:审查|审核|评审|检查)|审查(?:和谈判)?合同|审查.{0,6}条款|\bcontract review\b/i],
      ['合同处理', /合同|合约|条款|\b(?:contracts?|clm|nda|redlining)\b/i],
      ['诉讼与判例', /诉讼|判例|案例检索|\b(?:litigation|case law|e-discovery)\b/i],
    ],
  },
  health: {
    label: '医疗健康', requireTask: true, general: /医疗|医学|病历|医患|临床|医生|医院|诊所|门诊|患者|健康|\b(?:medic(?:al|ine)|health(?:care)?|clinical|clinics?|hospitals?|patients?|physicians?|doctors?)\b/i,
    themes: [
      ['患者联络', /随访|转诊|预约安排|诊所.{0,8}预约|挂号|\b(?:patient engagement|patient communication|patient scheduling|patient referral)\b/i],
      ['临床文书', /病历|(?:临床|医疗)(?:文书|记录)|医患对话|诊室对话|\b(?:(?:medical|clinical) (?:documentation|records?|notes?|scribes?)|ehr|scribes?)\b/i],
      ['医疗编码', /医疗编码|医保报销|医院结算|\b(?:medical (?:coding|billing)|revenue cycle)\b/i],
      ['药物研发', /制药|药物|新药|\b(?:drug discovery|pharma\w*|biotech\w*)\b/i],
      ['医学影像', /医学影像|放射科|\b(?:radiology|medical imaging)\b/i],
      ['心理健康', /心理|\b(?:mental health|psychotherap\w*)\b/i],
    ],
  },
  coding: {
    label: '软件开发', general: /编程|写代码|代码|程序员|开发者工具|软件开发|应用开发|\b(?:developers? tools?|code|coding|programming|devtools?|software (?:engineering|development)|ide)\b/i,
    themes: [
      ['开发文档', /接口文档|技术文档|编写文档|开发文档|\b(?:api|technical|developer) documentation\b/i],
      ['编程辅助', /代码编辑|写代码|代码生成|生成代码|编程智能体|编程助手|编码助手|\b(?:ide|code (?:generation|editors?|completion)|generat(?:e|ing) (?:and reviewing )?(?:application )?code|coding (?:assistants?|agents?))\b/i],
      ['代码审查', /代码.{0,4}(?:审查|评审|审核|review)|审查代码|合并请求|代码合并前|\b(?:code review|review(?:ing)? code|pull requests?|pr reviews?)\b/i],
      ['开发测试', /软件测试|单元测试|测试用例|生成测试|\b(?:software testing|unit tests?|test automation)\b/i],
      ['应用构建', /建站|搭建网站|软件原型|创建应用|无代码|低代码|\b(?:app builders?|website builders?|no-code|low-code|vibe coding)\b/i],
    ],
  },
  sales: {
    label: '销售与获客', requireTask: true, general: /销售|拓客|获客|潜客|客户开发|营销|商机|\b(?:sales|sdrs?|marketing|crm|prospecting|outreach)\b/i,
    themes: [
      ['线索开发', /潜在客户|潜客|获客|销售线索|跟进线索|客户开发|拓客|\b(?:sdrs?|lead(?:s| generation)?|prospecting|outreach)\b/i],
      ['销售跟进', /跟进|开发邮件|客户触达|外联|\b(?:cold (?:emails?|calling)|follow[- ]?ups?|outbound sales)\b/i],
      ['广告营销', /广告|投放|社媒|\b(?:advertis\w*|ad campaigns?|social media|seo)\b/i],
    ],
  },
  voice: {
    label: '语音交互', requireTask: true, general: /语音|声音克隆|音频转写|电话|呼叫中心|\b(?:voice|speech|phone|telephony|call cent(?:er|re)s?)\b/i,
    themes: [
      ['电话接待', /来电|接听|呼叫中心|前台接待|电话(?:中|助手|接待|预约|预订|客服|语音|坐席|代理|机器人|智能体)|\b(?:phone|telephony|inbound calls?|receptionists?|answering service|call cent(?:er|re)s?)\b/i],
      ['语音合成', /语音(?:合成|生成)|声音克隆|配音|\b(?:tts|text[- ]to[- ]speech|speech synthesis|voice (?:cloning|generation))\b/i],
      ['语音识别', /语音(?:转写|识别|转文字)|音频转写|\b(?:speech recognition|asr|transcription|speech[- ]to[- ]text)\b/i],
      ['语音智能体', /语音\s*(?:AI\s*)?(?:智能体|助手|代理|agent)|\bvoice[- ](?:AI )?(?:agents?|assistants?)\b/i],
    ],
  },
  research: {
    label: '信息检索与研究', general: /调研|情报|搜索|检索|知识库|知识管理|深度研究|商业研究|\b(?:search|retrieval|market research|business intelligence|knowledge base|deep research)\b/i,
    themes: [
      ['公司与投融资情报', /可比公司|公司(?:数据|信息|情报|研究|追踪)|企业(?:数据[库集]|情报|名录)|(?:创业公司|初创公司|创业项目|创业企业|初创企业|初创团队|投资机构|startup)(?:的|\s)*(?:库|数据库|追踪|跟踪|发现|筛选|搜索)|(?:追踪|跟踪|发现|筛选|搜索|搜集|收集).{0,10}(?:创业公司|初创公司|创业项目|创业企业|初创企业|创新企业)|创投|投融资|融资(?:情况|信息|数据|追踪|动态)|追踪融资|跟踪融资|竞品(?:监控|数据|情报|追踪)|\b(?:(?:startups?|compan(?:y|ies)|funding|investment|competitive|venture) (?:data(?:base)?|intelligence|tracking|discovery|research)|track(?:ing)? (?:startups|funding)|deal sourcing|venture capital)\b/i],
      ['融资跟踪', /公司融资|融资(?:情况|信息|数据|追踪|动态)|(?:追踪|跟踪)融资|\b(?:funding (?:tracking|data)|track(?:ing)? funding)\b/i],
      ['融资与投资人匹配', /融资材料|匹配投资人|匹配投资机构|寻找投资人|投资人匹配|投资机构匹配|\binvestor matching\b/i],
      ['竞品监测', /调研公司|跟踪竞品|筛选竞品|竞品(?:动态|监控|监测|追踪|情报)|(?:给|帮助?|为).{0,8}(?:创业者|创始人|创业团队).{0,8}分析竞品|\b(?:identify|track|discover) competitors\b|\bstartup competitor analysis\b|\bcompetit(?:or tracking|or monitoring|ive intelligence)\b/i],
      ['企业知识检索', /知识库|企业(?:内部)?(?:搜索|信息检索|知识)|内部(?:资料|搜索)|组织知识|\b(?:enterprise (?:ai )?search|knowledge (?:base|management)|rag)\b/i],
      ['网页搜索', /网络信息|网页搜索|联网搜索|互联网搜索|\b(?:web search|search engine)\b/i],
      ['学术检索', /论文|学术|科研|\b(?:academic search|scientific literature|literature review|research papers?)\b/i],
      ['市场调研', /用户访谈|行业专家|受访者|视频访谈|市场调研|市场调查|研究访谈|\b(?:market research|customer interviews?|focus groups?)\b/i],
      ['基础模型', /大语言模型|基础模型|\b(?:llms?|large language models?|foundation models?)\b/i],
    ],
    requireTask: true,
  },
  finance: {
    label: '金融财务', general: /财务|金融|会计|银行|财税|\b(?:financ\w*|fintech|banking|accountants?)\b/i,
    themes: [
      ['会计结账', /会计|对账|记账|结账|做账|总账|\b(?:accounting|bookkeeping|financial close|reconciliation)\b/i],
      ['票据处理', /发票|报销|应付账款|\b(?:invoices?|invoicing|accounts payable|expenses?)\b/i],
      ['保险理赔', /保险|理赔|\b(?:insurance|insurtech|claims processing)\b/i],
      ['信贷与风控', /信贷|风控|反欺诈|\b(?:credit|lending|fraud)\b/i],
      ['投资研究', /投研|投资研究|证券分析|\b(?:equity research|investment research|stock analysis)\b/i],
    ],
    requireTask: true,
  },
  infra: {
    label: 'AI 基础设施', general: /基础设施|算力|云计算|\b(?:infrastructure|gpu[s]?|cloud computing|compute)\b/i,
    themes: [
      ['推理与部署', /推理(?:服务|加速|平台|优化)|模型(?:推理|部署|托管)|\b(?:inference|model (?:hosting|deployment|serving))\b/i],
      ['模型训练', /模型训练|模型微调|云端训练|定制模型|\b(?:model training|fine[- ]?tuning)\b/i],
      ['评测与监控', /评测模型|可观测|模型评估|模型评测|模型监控|评测智能体|智能体评测|\b(?:observability|model evaluation|model monitoring)\b/i],
      ['智能体开发', /智能体(?:框架|开发|编排)|构建.{0,12}智能体|(?:开发|搭建)智能体的|\b(?:agent frameworks?|agent orchestration)\b/i],
      ['安全防护', /网络安全|数据安全|\b(?:cybersecurity|data security)\b/i],
    ],
    requireTask: true,
  },
  creative: {
    label: '内容创作', general: /创意工具|内容创作|生成式设计|\b(?:content creation|creative tools?)\b/i,
    themes: [
      ['视频制作', /视频|数字人|影片|\b(?:videos?|avatars?|filmmaking)\b/i],
      ['图像设计', /图片|图像生成|绘画|海报|平面设计|\b(?:image generation|photo editing|graphic design|text[- ]to[- ]image)\b/i],
      ['写作辅助', /写作|文案|\b(?:copywriting|writing)\b/i],
      ['音乐制作', /音乐|作曲|\bmusic\b/i],
    ],
    requireTask: true,
  },
  education: {
    label: '教育学习', requireTask: true, general: /教育|学习助手|学生|教师|老师|教学|\b(?:education\w*|teachers?|students?|edtech|tutoring)\b/i,
    themes: [
      ['语言学习', /口语|学英语|语言学习|英语(?:学习|教育|教学|辅导)|\b(?:language learning|english tutor\w*)\b/i],
      ['教学辅助', /备课|作业|辅导|批改|课件|测验|数学|复习|考生|\b(?:lesson planning|homework|grading|tutor\w*)\b/i],
    ],
  },
  operations: {
    label: '企业运营', general: /运营管理|办公自动化|流程自动化|\b(?:business operations|workflow automation)\b/i,
    themes: [
      ['流程自动化', /(?:工作)?流程自动化|自动化工作流|\b(?:workflow automation|business process automation)\b/i],
      ['安防', /监控视频|安保|门禁|\b(?:physical security|security camera|video surveillance)\b/i],
      ['企业知识检索', /企业知识|内部资料|\benterprise (?:ai )?search\b/i],
      ['人才招聘', /招聘|面试|人才筛选|\b(?:recruit\w*|interviews?|hiring)\b/i],
      ['供应链与物流', /供应链|物流|仓储|\b(?:supply chain|logistics|warehous\w*)\b/i],
      ['采购管理', /采购|\bprocurement\b/i],
      ['会议记录', /会议(?:记录|纪要|助手)|\bmeeting (?:notes?|summaries|assistants?)\b/i],
      ['机器人', /(?:具身智能|工业机器人|服务机器人|人形机器人)|\brobotics?\b/i],
      ['房地产业务', /房地产|房产|\breal estate\b/i],
    ],
    requireTask: true,
  },
  other: { label: '待明确方向', themes: [] },
}

type Strategy = { position: string; workflow: string; experiment: string; pivot: string }
type Match = { company: Company; reason: string; kind: 'direct' | 'adjacent' }
type Analysis = { sector: Sector; matches: Match[]; strategy: Strategy; subject: string | null }

function subjectFor(query: string, companies: Company[], focus?: string) {
  if (focus) return companies.find(c => c.slug === focus)
  const q = query.toLowerCase()
  const exact = companies.find(c => c.name.toLowerCase() === q)
  if (exact || !/竞品|竞争对手|对标|替代|类似|同行|一样的|同类|\b(?:competitors?|alternatives?|like|rivals?)\b/i.test(q)) return exact
  // Restrict inferred names to whole tokens. Never build regexps from catalog or user text.
  const tokens = ' ' + q.replace(/[^a-z0-9.]+/g, ' ') + ' '
  let best: Company | undefined
  for (const c of companies) {
    const name = c.name.toLowerCase()
    if ((name === 'open' && /\bopen (?:source|data|ai)\b/i.test(q)) || (name.length < 4 && !/\d/.test(name)) || name.length <= (best?.name.length ?? 0)) continue
    if (tokens.includes(' ' + name + ' ') || (/[\u4e00-\u9fff]/.test(name) && q.includes(name))) best = c
  }
  return best
}

function activeThemes(domain: Domain, text: string) {
  if(domain===domains.research&&audienceIdea(text))return [discovery]
  // Documentation consumed by coding assistants is not necessarily an assistant itself.
  const topics = domain.themes.filter(([, re]) => re.test(text))
  return topics.some(([topic]) => topic === '开发文档')
    ? topics.filter(([topic]) => topic !== '编程辅助')
    : topics
}

function classify(text: string, target?: Company) {
  if(!target&&audienceIdea(text))return {sector:'research' as const,domain:domains.research,tasks:[discovery]}
  let sector: Sector = target?.sector ?? 'other'
  let best = 0
  if (sector === 'other') {
    for (const [key, d] of Object.entries(domains)) {
      // A founder's route to market does not define the workflow being built.
      const broad = d.general?.test(key==='sales'?text.replace(/(?:销售|营销)渠道|\b(?:sales|marketing) channels?\b/gi,''):text)
      const labels = activeThemes(d, text).map(([label]) => label)
      let score = (broad ? 3 : 0) + labels.length * 2
      // A vertical modifier (e.g. ecommerce) alone is not evidence of a support workflow.
      if (key === 'support' && !broad && !/来电|接听|退款|退货|refunds?/i.test(text)) score = 0
      if (key === 'coding' && /医疗编码|medical coding/i.test(text)) score = 0
      if (key === 'voice' && /(?:电话|语音)客服|\b(?:voice|phone) support\b/i.test(text)) score += 3
      if (labels.includes('公司与投融资情报')) score += 4
      if (labels.includes('开发文档') && labels.length === 1) score += 2
      if (score > best) {
        best = score
        sector = key as Sector
      }
    }
  }
  const domain = domains[sector]
  return { sector, domain, tasks: activeThemes(domain, text) }
}

// Only closely related workflows can be adjacent alternatives when their tasks differ.
const related: [string, string][] = [
  ['编程辅助', '代码审查'],
  ['编程辅助', '应用构建'],
  ['学术检索', '网页搜索'],
  ['企业知识检索', '网页搜索'],
  ['公司与投融资情报', '融资与投资人匹配'],
  ['公司与投融资情报', '竞品监测'],
  ['评测与监控', '智能体开发'],
]

const verticals: Theme[] = [
  ['餐饮', /餐饮|饭店|餐厅|订餐|点餐|\brestaurants?\b/i],
  ['预约', /订位|预约|预订|改约|\b(?:reservations?|bookings?|appointments?)\b/i],
  ['电话触达', /电话销售|销售电话|电话联系|\boutbound (?:phone )?calls?\b/i],
  ['多语言', /多语(?:种|言)|\bmultilingual\b/i],
  ['数字人', /数字人|\bavatars?\b/i],
  ['诊所', /诊所|门诊|\bclinics?\b/i],
  ['律所', /律所|律师事务所|\blaw firms?\b/i],
]

export function advise(query: string, companies: Company[], focus?: string): Analysis {
  const text = query.normalize('NFKC').trim()
  const target = subjectFor(text, companies, focus)
  const description = target?.summary ?? text
  const { sector, domain, tasks } = classify(description, target)
  const context = verticals.filter(([, re]) => re.test(description))
  const neighbors = related.flatMap(([one, two]) => {
    if (tasks.some(([topic]) => topic === one)) return [two]
    if (tasks.some(([topic]) => topic === two)) return [one]
    return []
  })
  const ranked: (Match & { score: number })[] = []
  const hasCursor = companies.some(c => c.slug === 'cursor')
  if (sector !== 'other' && (!target || tasks.length || !domain.requireTask)) {
    for (const company of companies) {
      if (target && (company.slug === target.slug || company.name.toLowerCase() === target.name.toLowerCase())) continue
      // Avoid treating a product and its vendor as rivals when both have profiles.
      if (hasCursor && /^Anysphere(,|$)/i.test(company.name)) continue
      if (target?.name.startsWith('Anysphere') && company.slug === 'cursor') continue
      const same = company.sector === sector
      const candidate = company.origin === 'directory' || company.origin === 'wikidata' || company.slug.startsWith('wd-')
      // Semantic topics appended by discovery can be too broad (e.g. industry labels).
      const activity = candidate && company.origin !== 'directory' ? company.summary.split(' · ')[0] : company.summary
      if(tasks[0]===discovery){
        if(same&&company.origin==='curated'&&!company.inactiveListing&&!company.currentListing&&discovery[1].test(activity)){
          const score=/潜在买家|受访者/.test(activity)?8:/视频访谈/.test(activity)?7:/使用记录/.test(activity)?6:5
          ranked.push({company,kind:'adjacent',score,reason:comparison(activity)})
        }
        continue
      }
      if (!same && !tasks.length) continue
      if(sector==='support' && tasks.some(([key])=>key==='电商服务') && /电动车|充电网络|航班|酒店|医疗|诊所/.test(activity) && !/电商/.test(activity))continue
      const broad = domain.general?.test(activity) ?? false
      if (!same && !broad) continue
      const topics = activeThemes(domain, activity)
      const shared = tasks.filter(t => topics.includes(t))
      if (!same && !shared.length) continue
      let adjacent: Theme | undefined
      if (!shared.length) {
        if (candidate && (tasks.length || domain.requireTask)) continue
        adjacent = topics.find(([name]) => neighbors.includes(name))
        if (tasks.length && !adjacent && (!broad || domain.requireTask || topics.length)) continue
        if (!tasks.length && !broad && !topics.length) continue
      }
      const contextual = context.filter(([, re]) => re.test(activity))
      const direct = same && (shared.length > 0 || !tasks.length)
      const missing = tasks.filter(t => !shared.includes(t)).map(([label]) => label)
      if (missing.length === 0) missing.push(...context.filter(t => !contextual.includes(t)).map(([label]) => label))
      const detail = missing.length ? '，仍需核实是否适合' + missing.join('、') + '场景。' : '，建议对比目标客户和交付方式。'
      const overlap = [shared.map(([label]) => label).join('、') || domain.label, ...contextual.map(([label]) => label)].join('、')
      const reason = direct
        ? '业务重合点为' + overlap + detail
        : !same
          ? '涉及' + overlap + '，需核实它是替代产品还是上游工具。'
          : adjacent
            ? '主要涉及' + adjacent[0] + '，与' + tasks[0][0] + '相邻，需核实能否替代。'
            : '同属' + domain.label + '，资料未明确覆盖' + tasks[0][0] + '。'
      ranked.push({
        company,
        kind: direct && company.origin !== 'directory' ? 'direct' : 'adjacent',
        reason: candidate ? reason + ' 开放数据线索，待核实。' : reason,
        score: Number(same) * 5 + Number(direct) * 3 + shared.length * 5 + Number(broad) - Number(candidate) * 5 + contextual.length * 5,
      })
    }
  }
  // A focus report may use the offline task index only within the eligible pool.
  // Preserve stronger contextual matches, never promote a suggestion to confirmed rivalry.
  for(const [i,peer] of (target?.peers||[]).entries()) {
    const company=companies.find(c=>c.slug===peer.slug)
    if(!company||company.slug===target?.slug)continue
    const present=ranked.find(m=>m.company.slug===peer.slug)
    const reason='共同任务为'+peer.topic+'。请核实付费客户、交付方式与替代成本。'
    if(present){
      present.score+=10-i
      if(!tasks.length)present.reason=reason
    }else ranked.push({company,reason,kind:'adjacent',score:12-i})
  }
  const matches: Match[] = []
  let adjacentCount = 0
  for (const { company, reason, kind } of ranked.sort((a, b) =>
    Number(b.kind === 'direct') - Number(a.kind === 'direct') ||
    b.score - a.score || a.company.slug.localeCompare(b.company.slug))) {
    if (kind === 'adjacent' && ++adjacentCount > (tasks[0]===discovery?6:3)) continue
    matches.push({ company, reason, kind })
    if (matches.length === 6) break
  }
  return { sector, matches, subject: target?.name ?? null, strategy: plan(sector, tasks, matches) }
}

// These are proposed experiments and decision thresholds, never reported industry benchmarks.
type Playbook = [position: string, workflow: string, experiment: string, pivot: string]
const playbooks: Record<Sector, Playbook> = {
  support: [
    '先服务一个渠道的售后团队，把试点范围限定为处理量最大的单一工单类型。',
    '读取订单和政策，给出带依据的回复草稿。退款、改址和例外请求交给人工确认，把改写记录用于回归测试。',
    '用 100 张脱敏工单盲测，对比人工处理时长和七天重开率。第一轮目标是用时下降 30%，重开率不升。',
    '如果速度提高但重开率上升，先做坐席辅助和知识库纠错，暂停自动回复。',
  ],
  legal: [
    '从小型律所反复处理的一类合同切入，按律师确认的审阅件数测试报价。',
    '将原文与律所规则逐条对照，标记风险和出处，律师逐条确认后生成修订稿。把漏项加入下轮测试。',
    '用 30 份经授权、脱敏的历史合同做双人复核，目标是高风险项零漏检、律师用时下降 25%。',
    '若仍漏检高风险项，缩小到条款定位和版本比对，保留律师最终判断。',
  ],
  coding: [
    '从一类代码库里高频的小改动切入，例如依赖升级后修复失败测试，按合并成功的改动验证价值。',
    '读取失败日志与相关代码，在隔离环境生成补丁并执行测试，展示变更和失败原因，由维护者审核合并。',
    '选取 20 个已修复的问题回放，隐藏原答案。目标是至少 12 个补丁通过测试，审阅时间下降 20%。',
    '若补丁通过率不足，先交付可复现的失败用例和根因定位，记录维护者的最终修复。',
  ],
  health: [
    '先挑一个科室和一种文书，验证能否减少重复录入，同时保留专业人员复核。',
    '只使用获授权的脱敏样本，逐项关联原始记录，缺失信息留空。医生核准后再导出，禁止模型自行诊断。',
    '离线回放 30 份样本，由两名专业人员独立复核。试验目标是关键字段无误且校对时间缩短 20%。',
    '出现关键遗漏就停止自动填充，先转向字段缺失提示和出处定位。',
  ],
  sales: [
    '先服务一个垂直行业的销售团队，在已有意向的客户中验证跟进提醒能否增加有效会谈。',
    '读取获授权的客户记录，提取需求与待办，起草有依据的下一步消息。销售确认后发送，结果写回客户管理系统。',
    '将 60 条合规线索随机分组，比较两周内有效会谈数、每条跟进用时和退订率。目标是节时 30% 且退订率不升。',
    '若节省时间却没有更多有效会谈，改测线索排序与商机资格核验，控制触达频次。',
  ],
  voice: [
    '从一种来电任务切入，例如门店改约。以一次准确完成的任务核算语音、推理和人工接管成本。',
    '获取来电者同意，识别意图后查询可用时段，复述并确认再写入日历。遇到歧义转人工，按失败原因补样本。',
    '用 50 次授权模拟来电覆盖噪声和口音，目标是至少 40 次正确完成任务且无误预约。',
    '若理解准确却常在执行时失败，先交付通话摘要和待确认预约单，核实系统权限。',
  ],
  research: [
    '选择每周重复一项研究任务的团队，先交付一页能追溯原文的决策简报。',
    '检索许可范围内的资料，按实体去重，逐条标明出处与日期。让用户标记无效引用和遗漏，用于下一轮排序。',
    '请 5 位分析师分别核对 10 条结论，以可追溯率达到 95%、核验耗时下降 30% 为试点目标。',
    '若来源准确却无人复用，改为监控用户指定主题的变化，只推送需要采取行动的差异。',
  ],
  infra: [
    '固定一种模型和一类线上请求，以每千次合格输出成本测试替代价值。',
    '用脱敏流量回放，按延迟和质量预算选择推理路径，异常切回原服务，保留失败样本持续评测。',
    '回放 1,000 次请求，比较每千次合格输出成本、错误率和 P95 延迟。目标是成本下降 20% 且质量不降。',
    '若成本优势被接入维护抵消，先提供只读性能诊断和异常定位，缩短部署周期。',
  ],
  finance: [
    '面向小型财务团队，从每月最耗时的一类对账差异切入，按完成核验的单据测试定价。',
    '只读提取授权凭据，与账目逐笔匹配并附原件。差异由财务人员确认，保留审计记录，不自动付款。',
    '离线回放 100 笔脱敏样本，目标是错误匹配为零，人工核对总时长减少 25%。',
    '若误配较多，限定一种单据模板，先提供差异清单和凭据索引。',
  ],
  creative: [
    '聚焦需要批量制作同系列素材的团队，以一次通过品牌审核的成品为计价单位。',
    '导入有使用权的素材与风格规范，生成少量变体，检查禁用项并交给编辑审核，记录退稿原因。',
    '用 20 份相同简报对照原有流程，目标是首轮过稿率不降、单份制作时间减少 30%。',
    '若修改成本过高，先做合规检查、素材检索和格式适配，收集可复用的审核标准。',
  ],
  education: [
    '从一个学习目标切入，例如让初学者能完成一次外语点餐，以独立完成任务衡量进步。',
    '依据获授权的练习记录识别薄弱点，生成分级练习并说明纠错依据，由教师校准难度与反馈。',
    '邀请 20 位自愿参与的学习者做两周前后测，目标是同难度新题正确率提高 10 个百分点。',
    '若使用频繁却无学习提升，先改做教师可编辑的错题归因和练习推荐。',
  ],
  operations: [
    '锁定一个部门每天重复交接的任务，让负责人按一次完整交付估算现有人力成本。',
    '从授权材料提取要求，按业务规则检查缺项，生成带来源的待办并由负责人确认。记录返工原因。',
    '在 30 次同类任务上并行试跑，目标是处理时间下降 25%、返工率不升、没有越权写入。',
    '若跨系统执行容易失败，先交付待办清单与例外报告，集中解决最常见的交接错误。',
  ],
  other: [
    '先补充谁付费、哪项任务最耗时、今天用什么替代方案。缺少这些信息时，无法可靠判断竞争关系。',
    '选一个可逆步骤，记录输入、人工处理结果和验收标准，让 AI 先生成草稿，人确认后再执行。',
    '访谈 5 位目标用户，收集 20 个授权样本做对照。先测试能否节省 30% 时间且没有新增关键错误。',
    '若用户不愿提供样本或为节省的时间付费，换一个已有预算、每周重复发生的任务再验证。',
  ],
}

const companyIntelligence: Playbook = [
  '先为正在验证方向的创始团队提供每周竞品简报，按团队测试订阅意愿，优先回答本周该调整什么。',
  '从获授权的公司资料与融资公告提取业务、轮次和日期，按域名合并并附原文。让创始人确认直接竞品，记录误报。',
  '选 5 个创业团队各标注 10 家竞品。试点目标是前五名平均命中 4 家、每个融资数字均有出处，至少 2 队愿付费续看。',
  '若发现新公司有用但建议无人采纳，先提供自选名单的融资和产品变动提醒，再用反馈改进建议。',
]

const taskPlans: Record<string, Playbook> = {
  [audienceTask]:['先帮助团队从两个候选人群中选出优先访谈的一组。','从授权材料提取触发事件、替代成本和反例，区分模拟预测与真实行为。','记录创始人原排序，独立推荐访谈对象，比较实际启动试点的比例。','若推荐没有改善访谈结果，先缩小行业和决策场景。'],
  公司与投融资情报: companyIntelligence,
  竞品监测: companyIntelligence,
  代码审查: [
    '先专注团队过去最容易漏掉的一类缺陷，按每次审查实际发现并被采纳的问题测试定价。',
    '读取变更和项目规范，用测试验证疑点后再提出意见。由维护者标记误报和漏报，更新回归样本。',
    '回放 40 次历史合并请求，遮住原评审记录。目标是找回 80% 的已知缺陷，每次提交平均误报少于一条。',
    '若评论过多而采纳率不足 30%，只保留可自动复现的缺陷和对应测试。',
  ],
  应用构建: [
    '从一个业务角色每周都要更新的小工具切入，例如销售主管的线索看板。',
    '将自然语言要求转成可确认的验收清单，用模拟数据生成原型并测试，负责人核准权限后再上线。',
    '给 10 位业务用户相同的搭建任务，目标是至少 7 位能在半小时内独立做出可用原型。',
    '若多数人卡在数据接入，先提供一个授权连接器和三种固定模板，减少自由配置。',
  ],
  语音合成: [
    '先服务反复更新课程旁白的团队，按审核通过的音频分钟数核算成本。',
    '只用已获授权的声音和脚本，生成旁白后逐句核对读音，由编辑确认再交付。把纠音记录写入词典。',
    '用 30 段含专业名词的短稿盲测，目标是至少 24 段一次通过，编辑耗时减少 30%。',
    '若读音不稳定，先缩小到一种语言和一套术语表，优先解决重复返工。',
  ],
  语音识别: [
    '聚焦专业术语多、整理耗时长的一种会议，以每小时录音节省的校对时间验证需求。',
    '经参与者同意后转写录音，给低置信词标记时间戳，由记录员确认并更新术语词典。',
    '用 20 段有人工转写的授权录音对照，目标是关键术语正确率达到 95%，校对时间减少 30%。',
    '若多人重叠讲话仍难分辨，先交付可定位原音的检索工具，保留人工确认。',
  ],
  诉讼与判例: [
    '先帮助办案团队减少整理历史材料的时间，从一份带出处的案件时间线切入。',
    '仅处理授权材料，逐条标注事件、日期和原文页码，冲突信息并列展示，律师复核后导出。',
    '试用 20 份脱敏卷宗，目标是每条事实均可回查，律师复核总时长降低 25%。',
    '一旦关键事件缺少出处，退回到证据索引和原文定位，暂停自动生成时间线。',
  ],
  患者联络: [
    '聚焦单个门诊的非诊疗行政任务，先看减少几次人工往返能办好一次预约。',
    '使用经授权的脱敏预约样本，只校验缺失字段并拟写提醒，工作人员确认后再联系。诊疗问题移交专业人员。',
    '离线回放 50 个预约请求，目标是关键资料零误填，人工处理时间下降 20%。',
    '如出现错误对象或日期，暂停生成提醒，只提供缺失字段清单。',
  ],
}

function plan(sector: Sector, tasks: Theme[], matches: Match[]): Strategy {
  const template = tasks.map(([label]) => taskPlans[label]).find(Boolean) ?? playbooks[sector]
  const [position, workflow, experiment, pivot] = template
  const peer = matches.find(({ kind, company }) =>
    kind === 'direct' && company.origin !== 'wikidata' && company.origin !== 'directory' && !company.slug.startsWith('wd-'))
  const intro = peer ? '可先与 ' + peer.company.name + ' 做同任务对照。'
    : matches.length ? '先核实候选产品能否完成同一任务。'
    : sector !== 'other' ? '库内缺少可靠对照，建议先验证需求。' : ''
  return { position: intro + position, workflow, experiment, pivot }
}

// Shared with the offline comparison index. Only exact task-level matches
// are retained, so a broad industry match by itself never produces a peer.
export function sharedTasks(sector:Sector,text:string) {
  return activeThemes(domains[sector],text).map(([name])=>name)
}
