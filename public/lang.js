// Unified client locale resolution.
// English users (and all non-Chinese browser locales) default to 'en'.
// Chinese browser locales ('zh', 'zh-CN', 'zh-TW', 'zh-HK', 'zh-Hans', 'zh-Hant') default to 'zh'.
const STORAGE_KEY = 'vs-lang'

export function normalizeLang(raw) {
  if (typeof raw !== 'string') return null
  const v = raw.trim().toLowerCase()
  if (v === 'en' || v.startsWith('en-')) return 'en'
  if (v === 'zh' || v.startsWith('zh-')) return 'zh'
  return null
}

export function browserLang(nav = typeof navigator !== 'undefined' ? navigator : null) {
  const list = Array.isArray(nav?.languages) && nav.languages.length
    ? nav.languages
    : nav?.language ? [nav.language] : []
  for (const item of list) {
    if (typeof item !== 'string') continue
    const tag = item.trim().toLowerCase()
    if (!tag || !/^[a-z]{2,3}(?:-[a-z0-9]+)*$/.test(tag)) continue
    return tag === 'zh' || tag.startsWith('zh-') ? 'zh' : 'en'
  }
  return 'en'
}

export function queryLang(search = typeof location !== 'undefined' ? location.search : '') {
  try {
    return normalizeLang(new URLSearchParams(search).get('lang'))
  } catch {
    return null
  }
}

// Zero-storage language check for privacy-isolated standalone worksheets (pilot, match, etc.).
export function pageEnglish(nav, search) {
  const q = queryLang(search)
  return q ? q === 'en' : browserLang(nav) === 'en'
}

function readSavedLang() {
  try {
    return typeof localStorage !== 'undefined' ? normalizeLang(localStorage.getItem(STORAGE_KEY)) : null
  } catch {
    return null
  }
}

function writeSavedLang(lang) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, lang)
  } catch { /* storage blocked or disabled */ }
}

function resolveInitialAppLang() {
  const fromUrl = queryLang()
  if (fromUrl) {
    writeSavedLang(fromUrl)
    return fromUrl
  }
  const saved = readSavedLang()
  if (saved) return saved
  return browserLang()
}

let currentLang = resolveInitialAppLang()
const listeners = new Set()
const channel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('gs-lang') : null

export function getLang() {
  return currentLang
}

export function isEnglish() {
  return currentLang === 'en'
}

export function t(zh, en) {
  return currentLang === 'en' ? en : zh
}

export function htmlLang(lang = currentLang) {
  return lang === 'en' ? 'en' : 'zh-CN'
}

export function numberLocale(lang = currentLang) {
  return lang === 'en' ? 'en-US' : 'zh-CN'
}

export function setLang(next, { persist = true, broadcast = true, cleanUrl = true } = {}) {
  const normalized = normalizeLang(next)
  if (!normalized) return currentLang
  const changed = normalized !== currentLang
  currentLang = normalized
  if (persist) writeSavedLang(normalized)
  if (typeof document !== 'undefined') {
    document.documentElement.lang = htmlLang(normalized)
  }
  if (cleanUrl && typeof window !== 'undefined' && location.search.includes('lang=')) {
    try {
      const url = new URL(location.href)
      if (url.searchParams.has('lang')) {
        url.searchParams.delete('lang')
        window.history.replaceState(null, '', url.pathname + url.search + url.hash)
      }
    } catch { /* ignore */ }
  }
  if (broadcast) channel?.postMessage(normalized)
  if (changed) {
    for (const fn of listeners) fn(normalized)
  }
  return currentLang
}

export function toggleLang() {
  return setLang(currentLang === 'en' ? 'zh' : 'en')
}

export function onLangChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

channel?.addEventListener('message', event => {
  const next = normalizeLang(event?.data)
  if (next && next !== currentLang) setLang(next, { persist: false, broadcast: false, cleanUrl: false })
})

const REGIONS_EN = {
  '中东与北非': 'Middle East & North Africa',
  '亚洲': 'Asia',
  '北美': 'North America',
  '大洋洲': 'Oceania',
  '拉丁美洲': 'Latin America',
  '欧洲': 'Europe',
  '跨地区': 'Cross-regional',
  '非洲': 'Africa',
  '全球': 'Global',
  '中国': 'China',
  '美国': 'United States'
}

export function formatRegion(region, en = isEnglish()) {
  if (!region || !en) return region || ''
  return REGIONS_EN[region] || region
}

export function formatRound(round, en = isEnglish()) {
  if (!en) return round || '未注明轮次'
  if (!round) return 'Round undisclosed'
  const exact = {
    '轮次未披露': 'Round undisclosed',
    '融资轮次未披露': 'Round undisclosed',
    '未注明轮次': 'Round undisclosed',
    '种子前轮': 'Pre-seed',
    '种子轮': 'Seed',
    'A 轮': 'Series A',
    'B 轮': 'Series B',
    'C 轮': 'Series C'
  }[round]
  if (exact) return exact
  if (!/[\u4e00-\u9fff]/.test(round)) return round
  if (/^Pre-seed\b/i.test(round)) return 'Pre-seed'
  if (/^Seed\b/i.test(round)) return 'Seed'
  const series = /^([A-F])\s*轮/.exec(round)
  if (series) return 'Series ' + series[1]
  if (round.startsWith('种子前轮')) return 'Pre-seed'
  if (round.startsWith('种子轮')) return 'Seed'
  if (round.startsWith('早期融资')) return 'Early-stage round'
  return 'Round undisclosed'
}

const PEER_TOPICS_EN = {
  'AI搜索可见度': 'AI search visibility',
  '三维场景生成': '3D scene generation',
  '三维建模': '3D modeling',
  '业务排班': 'Workforce scheduling',
  '个人可穿戴助手': 'Wearable AI assistant',
  '临床文书': 'Clinical documentation',
  '临床试验': 'Clinical trials',
  '交互场景生成': 'Interactive world generation',
  '人才招聘': 'Talent recruiting',
  '仓库自动化': 'Warehouse automation',
  '付费转化优化': 'Paid conversion optimization',
  '代码审查': 'Code review',
  '研发编程辅助': 'Coding assistance',
  '任务上下文与记忆': 'Task context & memory',
  '智能体记忆管理': 'Agent memory management',
  '企业知识检索': 'Enterprise knowledge search',
  '企业软件实施': 'Enterprise software rollout',
  '会计结账': 'Accounting close',
  '会议整理': 'Meeting notes & summaries',
  '住宅物业管理': 'Residential property management',
  '作物种植': 'Crop cultivation',
  '保险与医保理赔': 'Insurance & medical claims',
  '保险理赔': 'Insurance claims',
  '信贷与风控': 'Credit & risk underwriting',
  '公司与投融资情报': 'Company & funding intelligence',
  '私募与公司情报': 'Private market intelligence',
  '写作辅助': 'Writing assistance',
  '农业自动化': 'Agricultural automation',
  '加速计算硬件': 'Accelerated compute hardware',
  '模型硬件加速': 'Model hardware acceleration',
  '医学影像': 'Medical imaging',
  '医学证据检索': 'Medical evidence retrieval',
  '医疗编码': 'Medical coding',
  '医疗记录生成': 'Clinical record generation',
  '卫星遥感分析': 'Satellite imagery analysis',
  '合同处理': 'Contract workflows',
  '律所工作台': 'Law firm workspace',
  '合同审查': 'Contract review',
  '品牌与创作者合作': 'Brand & creator partnerships',
  '商业地产评估': 'Commercial real estate valuation',
  '商品客服': 'Merchant product support',
  '商品推荐': 'Product recommendations',
  '回款与催收': 'Collections & receivables',
  '图像设计': 'Image design',
  '短片制作': 'Short-form video production',
  '视频制作': 'Video production',
  '图文识别与提取': 'Document OCR & extraction',
  '多模态文档解析': 'Multimodal document parsing',
  '学术检索': 'Academic literature search',
  '安全运营': 'Security operations',
  '安全防护': 'Cybersecurity protection',
  '安防': 'Physical security',
  '审计核查': 'Audit verification',
  '客服自动化': 'Customer support automation',
  '电话接待': 'Phone reception',
  '客服通话': 'Customer support calls',
  '工业安全': 'Industrial safety',
  '工业设备维护': 'Industrial equipment maintenance',
  '工业质检': 'Industrial quality inspection',
  '工单处理': 'Support ticket triage',
  '工厂生产优化': 'Factory production optimization',
  '工程模拟': 'Engineering simulation',
  '工程设计与图纸审查': 'Engineering design & drawing review',
  '市场调研': 'Market research',
  '用户研究与产品测试': 'User research & product testing',
  '并购交易': 'M&A workflows',
  '广告营销': 'Advertising & performance marketing',
  '线索开发': 'Lead generation',
  '应用安全审查': 'Application security review',
  '应用构建': 'App building',
  '建筑工程管理': 'Construction management',
  '开发文档': 'Developer documentation',
  '开发测试': 'Software testing',
  '界面自动化测试': 'Automated UI testing',
  '强化学习与仿真': 'Reinforcement learning & simulation',
  '训练数据生产': 'Training data generation',
  '心理健康': 'Mental health',
  '患者沟通': 'Patient communication',
  '电话或前台接待': 'Front-desk & phone reception',
  '患者联络': 'Patient outreach',
  '投资尽调': 'Investment due diligence',
  '投资研究': 'Investment research',
  '招聘与面试': 'Recruiting & interviews',
  '推理与部署': 'Model inference & deployment',
  '故障排查': 'Incident troubleshooting',
  '教学辅助': 'Teaching assistance',
  '数据分析问答': 'Data analytics Q&A',
  '文档编写': 'Document authoring',
  '无人机作业': 'Drone operations',
  '智能体云端运行': 'Cloud agent runtime',
  '智能体安全': 'Agent security',
  '智能体开发': 'Agent development',
  '智能体行为分析': 'Agent behavior analytics',
  '智能体接入工具': 'Agent tool integrations',
  '智能体权限控制': 'Agent access control',
  '智能体测试': 'Agent testing',
  '智能体编排': 'Agent orchestration',
  '智能体连接企业系统': 'Enterprise system connectors',
  '机器人训练': 'Robotics training',
  '机械臂与操作': 'Robotic manipulation',
  '材料研发': 'Materials discovery',
  '模型端侧训练': 'On-device model training',
  '端侧模型部署': 'On-device model deployment',
  '模型训练': 'Model training',
  '模型评估': 'Model evaluation',
  '气象预测': 'Weather forecasting',
  '浏览器操作': 'Browser actions',
  '浏览器自动化': 'Browser automation',
  '消费者反应模拟': 'Consumer response simulation',
  '游戏创作': 'Game creation',
  '游戏开发': 'Game development',
  '演示文档制作': 'Slide & deck creation',
  '牙科诊疗': 'Dental care workflows',
  '电商服务': 'E-commerce support',
  '电网调度': 'Grid dispatch',
  '矿业勘探': 'Mineral exploration',
  '社交关系推荐': 'Social graph recommendations',
  '社交好友推荐': 'Social matching',
  '社交媒体营销': 'Social media marketing',
  '神经信号分析': 'Neural signal analysis',
  '票据处理': 'Invoice & receipt processing',
  '租房匹配': 'Rental matching',
  '竞品监测': 'Competitor monitoring',
  '销售跟进': 'Sales follow-ups',
  '编程辅助': 'Coding assistant',
  '网站与应用生成': 'Web & app generation',
  '网站与移动应用生成': 'Web & mobile app generation',
  '翻译与本地化': 'Translation & localization',
  '股票研究': 'Equity research',
  '肿瘤诊疗': 'Oncology workflows',
  '自动驾驶': 'Autonomous driving',
  '药物研发': 'Drug discovery',
  '营养管理': 'Nutrition management',
  '营销素材制作': 'Marketing creative production',
  '虚拟角色互动': 'Virtual character interaction',
  '虚拟陪伴': 'AI companionship',
  '蛋白质设计': 'Protein design',
  '融资跟踪': 'Funding tracking',
  '表格研究': 'Spreadsheet research',
  '视频编辑': 'Video editing',
  '计算资源优化': 'Compute optimization',
  '订阅与用量计费': 'Usage & subscription billing',
  '评测与监控': 'Evaluation & observability',
  '诉讼与判例': 'Litigation & case law',
  '语言学习': 'Language learning',
  '语音交互测试': 'Voice agent testing',
  '语音合成': 'Speech synthesis',
  '音频制作': 'Audio production',
  '语音智能体': 'Voice agents',
  '语音识别': 'Speech recognition',
  '语音通话接口': 'Voice telephony APIs',
  '货运调度': 'Freight dispatch',
  '通话质检': 'Call QA',
  '邮件处理': 'Email triage & workflows',
  '采购管理': 'Procurement management',
  '金融合规': 'Financial compliance',
  '金融后台自动化': 'Financial back-office automation',
  '销售报价': 'Sales quoting',
  '音乐制作': 'Music generation',
  '领域模型后训练': 'Domain post-training'
}

export function formatPeerTopic(topic, en = isEnglish()) {
  if (!topic || !en) return topic || ''
  const parts = String(topic).split('、').map(p => {
    const clean = p.trim()
    return PEER_TOPICS_EN[clean] || (/[\u4e00-\u9fff]/.test(clean) ? 'Shared workflow' : clean)
  }).filter(Boolean)
  return [...new Set(parts)].join(' · ')
}

const KR_LOCATIONS_EN = {
  '韩国 · 首尔': 'Seoul, South Korea',
  '韩国 · 京畿道': 'Gyeonggi-do, South Korea',
  '韩国 · 釜山': 'Busan, South Korea',
  '韩国 · 仁川': 'Incheon, South Korea',
  '韩国 · 大田': 'Daejeon, South Korea',
  '韩国 · 大邱': 'Daegu, South Korea',
  '韩国 · 光州': 'Gwangju, South Korea',
  '韩国 · 蔚山': 'Ulsan, South Korea',
  '韩国 · 世宗': 'Sejong, South Korea',
  '韩国 · 江原特别自治道': 'Gangwon, South Korea',
  '韩国 · 忠清北道': 'Chungbuk, South Korea',
  '韩国 · 忠清南道': 'Chungnam, South Korea',
  '韩国 · 全北特别自治道': 'Jeonbuk, South Korea',
  '韩国 · 全罗南道': 'Jeonnam, South Korea',
  '韩国 · 庆尚北道': 'Gyeongbuk, South Korea',
  '韩国 · 庆尚南道': 'Gyeongnam, South Korea',
  '韩国 · 济州特别自治道': 'Jeju, South Korea'
}

export function formatLocation(loc, en = isEnglish()) {
  if (!loc || !en) return loc || ''
  if (KR_LOCATIONS_EN[loc]) return KR_LOCATIONS_EN[loc]
  if (!/[\u4e00-\u9fff]/.test(loc)) return loc
  if (loc.startsWith('韩国')) return 'South Korea'
  return REGIONS_EN[loc] || ''
}

export function formatProgram(program, en = isEnglish()) {
  if (!program || !en || !/[\u4e00-\u9fff]/.test(program)) return program || ''
  const stripped = program.replace(/\s*[\u4e00-\u9fff·]+/g, '').replace(/\s+/g, ' ').trim()
  return stripped || 'Accelerator Program'
}

const FEATURED_SUMMARIES_EN = {
  legora: 'Collaborative legal AI workspace where law firm and in-house lawyers run agentic research, drafting and review workflows together.',
  harvey: 'Legal AI platform for law firms and enterprise legal teams applying institutional knowledge across research, drafting and analysis.',
  legalon: 'AI contract review platform for in-house legal teams that flags risky clauses against playbook standards and suggests redlines.',
  luminance: 'Legal AI platform assisting enterprise counsel with drafting, reviewing and negotiating contracts as well as post-signature analysis.',
  cursor: 'AI code editor for software engineers supporting codebase Q&A, multi-file generation and project-wide refactoring.',
  'org-reducto-ai': 'Document parsing engine that extracts text, tables and layout structures from enterprise files into AI-ready structured data.',
  fini: 'Enterprise customer support AI handling chat, email and voice tickets while escalating complex cases to human agents.',
  'org-corgi-insure': 'AI-assisted commercial insurance provider for startups offering online quotes and tailored policy coverage.',
  deepgram: 'Voice AI platform providing real-time speech recognition, text-to-speech synthesis and conversational audio APIs.',
  greptile: 'Codebase-aware AI code review platform inspecting pull requests against full repository context.',
  'org-unsloth-ai': 'Open-source fine-tuning and local inference toolkit accelerating LLM training and developer workflows.',
  'fireworks-ai': 'High-throughput generative AI inference and fine-tuning cloud for production model workloads.',
  'org-odyssey-systems': 'World-model research lab developing interactive spatial video and 3D environment generation.',
  'org-bolna-ai': 'Voice AI agent platform for building, configuring and monitoring automated phone workflows.',
  elevenlabs: 'AI audio platform for multilingual speech synthesis, voice cloning and conversational voice agents.',
  'org-artificialanalysis-ai': 'Independent AI benchmarking organization evaluating frontier models and inference providers across quality, speed and cost.',
  'org-flora-ai': 'Node-based creative AI canvas connecting multimodal models and enterprise design tools.',
  'org-joinsitch-com': 'AI matchmaking and relationship introduction service.',
  lovable: 'Conversational full-stack web and mobile app builder turning natural-language prompts into deployable software.',
  synthesia: 'Enterprise AI video communications platform creating multilingual avatar videos from scripts.',
  replit: 'Cloud development environment and software agent for building, reviewing and deploying applications.',
  perplexity: 'Conversational AI answer engine delivering real-time web research with inline source citations.',
  n8n: 'Fair-code workflow automation and AI agent orchestration platform with native system integrations.',
  langchain: 'Developer framework and observability suite for building, testing and monitoring LLM and agent applications.',
  sierra: 'Enterprise customer experience AI platform resolving support and transactional inquiries across voice and digital channels.',
  gorgias: 'E-commerce helpdesk and customer support automation platform for online merchants.',
  'minimal-ai': 'E-commerce post-purchase and customer support automation for online brands.',
  'yuma-ai': 'Automated customer support agent for Shopify and e-commerce helpdesks.',
  'codeant-ai': 'Automated pull request code review, quality and security scanning platform.',
  coderabbit: 'AI pull request reviewer delivering line-by-line feedback and test suggestions.',
  harmonic: 'Startup and founder discovery database tracking company formation and team signals.',
  crunchbase: 'Private and public company intelligence platform tracking funding rounds, investors and market activity.',
  dealroom: 'Global startup, venture capital and innovation ecosystem database.',
  tracxn: 'Private market intelligence platform profiling startups, sectors and funding transactions.',
  trissino: 'AI workflow assistant for enterprise operations.',
  'extruct-ai': 'AI table research platform enriching company lists with structured web evidence.',
  conveo: 'AI-moderated video interview platform for qualitative customer and market research.',
  'org-decisionslab-io': 'Pre-launch buyer simulation platform testing product positioning and objections.',
  'org-feedbackintelligence-ai': 'Conversational usage analytics identifying user needs and failure modes in LLM products.'
}

const SUMMARY_THEMES_EN = [
  [/合同(?:审查|审核|评审|起草|谈判)/, 'contract review & redlining'],
  [/法务|律所|律师|法律|诉讼/, 'legal research & workflows'],
  [/退货|退款|售后/, 'post-purchase returns & refunds'],
  [/电商|网店|店铺|Shopify/i, 'e-commerce merchant operations'],
  [/工单|客服|客户(?:支持|服务)/, 'customer support automation'],
  [/代码(?:审查|评审|审核)|合并请求|拉取请求/, 'code review'],
  [/编程|代码|开发者|软件开发|IDE/i, 'software development'],
  [/软件测试|自动化测试|单元测试/, 'automated software testing'],
  [/建站|创建应用|移动应用|低代码|无代码/, 'application generation'],
  [/病历|临床|门诊|医生|医院|诊所/, 'clinical documentation & healthcare workflows'],
  [/医疗编码|医保|医院结算/, 'medical coding & revenue cycle'],
  [/药物|蛋白质|分子|生物/, 'drug discovery & biomolecular modeling'],
  [/医学影像|放射/, 'medical imaging analysis'],
  [/发票|票据|应付账款|报销/, 'invoice & accounts-payable automation'],
  [/会计|对账|总账|财务|财税/, 'accounting & financial reconciliation'],
  [/保险|理赔/, 'insurance underwriting & claims'],
  [/信贷|风控|反欺诈/, 'credit & risk analysis'],
  [/语音合成|配音|声音克隆/, 'speech synthesis & voice generation'],
  [/语音识别|转写|转录/, 'speech recognition & transcription'],
  [/来电|呼叫中心|电话|语音智能体/, 'voice AI & phone automation'],
  [/销售|线索|拓客|获客|外联/, 'sales prospecting & outreach'],
  [/广告|营销|社媒/, 'marketing & campaign automation'],
  [/竞品|公司数据|投融资|创投/, 'company & market intelligence'],
  [/知识库|内部资料|企业(?:内部)?搜索|文档/, 'enterprise document & knowledge retrieval'],
  [/用户访谈|市场调研|用户研究/, 'user & market research'],
  [/推理|模型部署|编译器|算力/, 'model inference & infrastructure'],
  [/模型训练|微调|强化学习/, 'model training & fine-tuning'],
  [/评测|监控|可观测/, 'AI evaluation & observability'],
  [/网络安全|安全防护|权限/, 'cybersecurity & access governance'],
  [/视频|短片|数字人/, 'AI video production'],
  [/图像|图片|三维|3D|设计/, 'visual & 3D design generation'],
  [/招聘|面试|人才/, 'recruiting & candidate workflows'],
  [/供应链|物流|仓储|采购|报价/, 'supply chain & industrial quoting'],
  [/机器人|具身智能|无人机|自动驾驶/, 'robotics & autonomous systems'],
  [/语言学习|口语|教学|教育|作业/, 'education & learning workflows'],
  [/智能体/, 'AI agent workflows']
]

const SECTOR_NAMES_EN = {
  coding: 'Developer Tools',
  legal: 'LegalTech',
  support: 'Customer Support',
  health: 'Healthcare AI',
  sales: 'Sales & GTM',
  voice: 'Voice AI',
  infra: 'AI Infrastructure',
  research: 'Search & Research',
  finance: 'Fintech & Finance',
  creative: 'Creative AI',
  operations: 'Enterprise Operations',
  education: 'EdTech',
  other: 'AI Software'
}

const CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/

function hostFromUrl(url) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return ''
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

export function formatCompanySummary(c, en = isEnglish()) {
  if (!c) return ''
  if (!en) return c.summary || ''
  if (c.slug && FEATURED_SUMMARIES_EN[c.slug]) return FEATURED_SUMMARIES_EN[c.slug]
  const raw = String(c.summary || '').trim()
  if (raw && !CJK_RE.test(raw)) return raw
  const themes = []
  for (const [re, label] of SUMMARY_THEMES_EN) {
    if (re.test(raw) && !themes.includes(label)) themes.push(label)
    if (themes.length >= 2) break
  }
  if (!themes.length && Array.isArray(c.peers)) {
    for (const p of c.peers) {
      const t = PEER_TOPICS_EN[p?.topic]
      if (t && !themes.includes(t.toLowerCase())) themes.push(t.toLowerCase())
      if (themes.length >= 2) break
    }
  }
  const sectorLabel = SECTOR_NAMES_EN[c.sector] || 'AI Software'
  const host = hostFromUrl(c.website)
  if (themes.length) {
    return `${sectorLabel} company focused on ${themes.join(' and ')}${host ? ` (${host})` : ''}.`
  }
  return `${c.origin === 'curated' ? 'Curated' : 'Open-directory'} ${sectorLabel} profile${host ? ` (${host})` : ''}. Verify current product scope via the linked source.`
}

const FEATURED_EVENTS_EN = {
  'deepgram|2026-12-23': 'Added mid-call speech-rate controls across 41 non-English languages in Flux text-to-speech.',
  'greptile|2026-12-23': 'Began rolling out Greptile v6 code review to select customers alongside open benchmark datasets, scoring tools and reproduction scripts.',
  'org-unsloth-ai|2026-12-23': 'Added built-in Git actions to the chat workspace so developers can inspect diffs, stage files and draft commit messages with local models.',
  'fireworks-ai|2026-12-22': 'Launched Flex and Spot inference tiers tailored for background agents with configurable latency and retry budgets.',
  'org-odyssey-systems|2026-12-22': 'Published Atlas spatial-memory research generating synchronized first-person views and top-down maps of explored environments.',
  'org-bolna-ai|2026-12-21': 'Released Claude and ChatGPT plugins for building voice agents, reviewing call logs and updating configurations conversationally.',
  'elevenlabs|2026-12-21': 'Confirmed completion of its acquisition of Japanese voice AI startup Kotoba on December 17.',
  'org-artificialanalysis-ai|2026-12-18': 'Released Intelligence Index v5.1 comparing frontier AI models across nine evaluation benchmarks.',
  'org-flora-ai|2026-12-18': 'Added Slack, Unity and Unreal Engine connectors to the macOS release of Ivy.',
  'harvey|2026-12-17': 'Published Legal Agent Benchmark 2.0 evaluating multi-step legal agent outputs against practicing lawyer preferences.',
  'org-joinsitch-com|2026-12-17': 'Trade press reported plans for Sitch to wind down operations at the end of December 2026.',
  'lovable|2026-12-17': 'Introduced native mobile app generation enabling conversational iOS and Android builds with preview and app-store submission.',
  'synthesia|2026-12-17': 'Launched a Synthesia home experience inside ChatGPT for remixing, downloading and sharing recent Syren videos.',
  'replit|2026-12-16': 'Added GitHub pull-request code review to Replit Cloud Agents with automated follow-up fixes on agent-authored commits.',
  'legora|2026-12-09': 'Released an Excel add-in allowing legal teams to query matter documents and legal research directly across spreadsheets.'
}

export function formatEventText(event, company, en = isEnglish()) {
  if (!event) return ''
  const raw = String(event.text || '').trim()
  if (!en || !CJK_RE.test(raw)) return raw
  const key = `${company?.slug || ''}|${event.date || ''}`
  if (FEATURED_EVENTS_EN[key]) return FEATURED_EVENTS_EN[key]
  const kind = /收购|并购/.test(raw) ? 'M&A / acquisition announcement'
    : /停止运营|停止服务|停运|关停|终止运营/.test(raw) ? 'Operations wind-down update'
    : /评测|基准|Benchmark|Index/i.test(raw) ? 'Benchmark & evaluation release'
    : /插件|连接器|加载项|集成/.test(raw) ? 'Integration & connector release'
    : /开源/.test(raw) ? 'Open-source release'
    : /融资/.test(raw) ? 'Financing update'
    : 'Product & operating milestone'
  return `${kind} published on ${event.date || 'source date'}. Open the source link for the full announcement.`
}

export function formatFactDetail(detail, en = isEnglish()) {
  if (!detail || !en) return detail || ''
  const raw = String(detail).trim()
  if (!CJK_RE.test(raw)) return raw
  const exact = {
    '当轮公告披露估值': 'Valuation disclosed in round announcement',
    '融资轮次未披露': 'Round undisclosed',
    '轮次未披露': 'Round undisclosed',
    '种子前轮': 'Pre-seed',
    '种子轮': 'Seed',
    '种子轮（媒体披露日）': 'Seed (press disclosure date)',
    '种子轮公告所列职务': 'Role listed in Seed announcement',
    '报道时担任首席执行官。': 'Served as CEO at time of report.',
    '报道时担任首席执行官': 'Served as CEO at time of report',
    'Wikidata 创办人条目，待复核': 'Wikidata founder entry (unverified)'
  }[raw]
  if (exact) return exact
  const valMatch = /^([A-F]\d?)\s*轮(?:公告|披露|投后)?估值(?:[，,]\s*据\s*(.+))?/.exec(raw)
  if (valMatch) return `Series ${valMatch[1]} disclosed valuation${valMatch[2] && !CJK_RE.test(valMatch[2]) ? ` (per ${valMatch[2]})` : ''}`
  const roleMatch = /^([A-F]\d?)\s*轮公告所列职务$/.exec(raw)
  if (roleMatch) return `Role listed in Series ${roleMatch[1]} announcement`
  const teamMatch = /^(.+?)\s*参加\s*([A-Za-z0-9 -]+)\s*时的团队$/.exec(raw)
  if (teamMatch && !CJK_RE.test(teamMatch[1])) return `${teamMatch[1]} team during ${teamMatch[2].trim()}`
  const yearTeam = /^(20\d\d)\s*年创始团队$/.exec(raw)
  if (yearTeam) return `Founding team (${yearTeam[1]})`
  const yearGrad = /^(20\d\d)\s*届结业公告所列职务$/.exec(raw)
  if (yearGrad) return `Role listed in ${yearGrad[1]} cohort graduation notice`
  const leadSeries = /^(?:([A-F]\d?)\s*轮|种子前轮|种子轮)[，,]\s*(?:由\s*)?([A-Za-z0-9 .&'/-]+?)\s*(?:共同)?领投/.exec(raw)
  if (leadSeries) {
    const stage = leadSeries[1] ? `Series ${leadSeries[1]}` : raw.startsWith('种子前轮') ? 'Pre-seed' : 'Seed'
    return `${stage}, led by ${leadSeries[2].trim()}.`
  }
  const simpleSeries = /^([A-F]\d?)\s*轮$/.exec(raw)
  if (simpleSeries) return `Series ${simpleSeries[1]}`
  return 'Public disclosure note (see linked source)'
}

export function formatReviewNote(review, en = isEnglish()) {
  if (!review?.note || !en || !CJK_RE.test(review.note)) return review?.note || ''
  const progs = Array.isArray(review.programs) ? review.programs.map(p => formatProgram(p, true)).filter(Boolean) : []
  if (review.result === 'found' && progs.length) {
    return `Verified cohort enrollments linked to ${progs.join(', ')}${review.checked ? ` (checked ${review.checked})` : ''}.`
  }
  const byResult = {
    'no-list': 'Reviewed official pages; public 2024–2026 cohort roster or verifiable AI startup evidence is insufficient.',
    inactive: 'Historical or inactive program with no verifiable 2024–2026 cohort admissions.',
    other: 'Operates as a fund, community, workspace or event series rather than a cohort-based accelerator with a public roster.',
    unresolved: 'Entity identity or official program domain could not be conclusively verified from public records.'
  }
  return byResult[review.result] || 'See linked review sources for verification details.'
}

export function formatDirectoryTags(tags, en = isEnglish()) {
  const arr = Array.isArray(tags) ? tags : []
  if (!en) return arr
  return arr.map(tag => {
    const s = String(tag || '').trim()
    if (!s) return ''
    if (!CJK_RE.test(s)) return s
    if (s.startsWith('曾用名 ')) {
      const former = s.slice(4).trim()
      return CJK_RE.test(former) ? '' : `Formerly ${former}`
    }
    return PEER_TOPICS_EN[s] || ''
  }).filter(Boolean)
}

export function formatDirectoryBasis(basis, en = isEnglish()) {
  if (!basis || !en || !CJK_RE.test(basis)) return basis || ''
  const parts = String(basis).split('·').map(s => s.trim()).filter(Boolean)
  const out = []
  for (const p of parts) {
    if (!CJK_RE.test(p)) {
      const clean = p.replace(/^tag:/, 'Directory tag: ').replace(/^product-keyword$/, 'Product description keyword')
      if (!out.includes(clean)) out.push(clean)
      continue
    }
    const mapped = p === '精研资料' ? 'Curated profile'
      : p === 'AI 相关业务' ? 'Verified AI workflow'
      : p === '产品资料关键词' ? 'Product keyword'
      : p === '产品资料' ? 'Product documentation'
      : p === '企业产品页面' ? 'Official product page'
      : p === '机构行业标签' ? 'Program sector tag'
      : p === '既有产品资料' ? 'Verified product record'
      : p === '公司名和域名匹配' ? 'Name & domain match'
      : p === '已复核入营身份' ? 'Verified cohort identity'
      : p.startsWith('主产品字段') ? 'Venture registry AI classification'
      : PEER_TOPICS_EN[p] || ''
    if (mapped && !out.includes(mapped)) out.push(mapped)
  }
  return out.join(' · ') || 'Source directory classification'
}

export function formatDirectorySummary(c, core, en = isEnglish()) {
  if (!c) return ''
  const raw = String(c.summary || '').trim()
  if (!en) return raw
  if (c.productReview?.summary && !CJK_RE.test(c.productReview.summary)) return c.productReview.summary
  if (core) return formatCompanySummary(core, true)
  if (raw && !CJK_RE.test(raw)) return raw
  const themes = []
  for (const [re, label] of SUMMARY_THEMES_EN) {
    if (re.test(raw) && !themes.includes(label)) themes.push(label)
    if (themes.length >= 2) break
  }
  const enTags = formatDirectoryTags(c.tags, true).filter(t => !t.startsWith('Formerly ') && t !== 'AI startup funding')
  if (themes.length) return `Focuses on ${themes.join(' and ')}.`
  if (enTags.length) return enTags.slice(0, 4).join(' · ')
  return ''
}

