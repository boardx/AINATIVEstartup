// Six High-Intent Bilingual Vertical Buyer & TCO Hubs (R104-R106):
// Zero-JS, CSP-strict, Schema.org microdata + OG cards + downloadable CSV scorecards.

const origin='https://global-startup.org'
const base='/venturescope/research/'
const checked='2026-12-31'

export const sectorHubSlugs=[
  'open-source-vs-paid-data/',
  'ai-coding-tools/',
  'legal-ai-tools/',
  'customer-support-ai/',
  'voice-clinical-ai/',
  'ai-search-infra/'
] as const
export type SectorHubSlug = typeof sectorHubSlugs[number]

export const sectorTrackKey:Record<SectorHubSlug,string>={
  'open-source-vs-paid-data/':'hub-open-data',
  'ai-coding-tools/':'hub-coding',
  'legal-ai-tools/':'hub-legal',
  'customer-support-ai/':'hub-support',
  'voice-clinical-ai/':'hub-voice-clinical',
  'ai-search-infra/':'hub-search-infra'
}

const esc=(v:string)=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;')

const csvCell=(v:string|number)=>'"'+String(v).replaceAll('"','""')+'"'
const makeCsvHref=(rows:(string|number)[][])=>
  'data:text/csv;charset=utf-8,'+encodeURIComponent('\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n')

type HubSpec={
  slug:SectorHubSlug
  ogCard:string
  csvName:string
  csvRows:(string|number)[][]
  zh:{
    eyebrow:string; title:string; description:string; headline:string; lead:string
    primaryCta:[string,string]; secondaryCta:[string,string]
    highlightTitle:string; highlightBody:string
    cardsTitle:string; cards:[string,string,string,string][]
    stepsEyebrow:string; stepsTitle:string; steps:[string,string][]
    boxTitle:string; boxBody:string; boxCta:[string,string]
  }
  en:{
    eyebrow:string; title:string; description:string; headline:string; lead:string
    primaryCta:[string,string]; secondaryCta:[string,string]
    highlightTitle:string; highlightBody:string
    cardsTitle:string; cards:[string,string,string,string][]
    stepsEyebrow:string; stepsTitle:string; steps:[string,string][]
    boxTitle:string; boxBody:string; boxCta:[string,string]
  }
}

const hubs:Record<SectorHubSlug,HubSpec>={
  'open-source-vs-paid-data/':{
    slug:'open-source-vs-paid-data/',
    ogCard:'benchmarks',
    csvName:'Global-Startup-Data-Stack-TCO-Calculator.csv',
    csvRows:[
      ['Cost & Quality Dimension','DIY Open-Source (yc-oss + Crawl4AI)','Legacy Venture Database ($12k-$60k/yr)','Global Startup Team ($199/mo)','Global Startup Studio ($1,490/mo)'],
      ['Software subscription cost','$0 / mo','$1,000 - $5,000 / mo (annual lock-in)','$199 / mo (cancel anytime)','$1,490 / mo (cancel anytime)'],
      ['Monthly engineering / analyst maintenance','15-25 hrs/mo ($1,500-$2,500 loaded cost)','4-8 hrs/mo manual workflow tagging','< 1 hr/mo (cited 3-vendor briefs)','< 2 hrs/mo across 240 daily runs'],
      ['Homonym & entity collision protection','Manual regex required','Partial (broad industry tags)','Public ID + domain disambiguation','Batch 50-row matcher + daily radar'],
      ['SEC Form D vs closed equity separation','Not separated in raw mirrors','Often merged into headline totals','Explicitly separated with SEC links','Explicitly separated with SEC links'],
      ['Two-week buyer pilot worksheet','None (raw JSON/HTML)','None (company directory only)','Included per workflow brief (CSV)','Included across 240 daily attempts']
    ],
    zh:{
      eyebrow:'数据方案 TCO 对照',
      title:'开源爬虫（yc-oss / Crawl4AI）vs 传统创投年框库 vs Global Startup 总拥有成本对照',
      description:'诚实拆解自建开源爬虫、传统 $12,000-$60,000/年创投数据库与 Global Startup（Team $199/月、Studio $1,490/月）在工程维护工时、同名排雷与采购验收上的真实总成本。',
      headline:'用开源名录自建爬虫、买数万美元年框数据库，还是按月订阅决策简报？',
      lead:'开源社区的 yc-oss 与 Crawl4AI 非常适合一次性拉取名录，但在真实投研与企业软件采购中，真正昂贵的是「清洗同名异构公司」「区分 SEC Form D 已售额与真实融资轮」以及「编写两周买方盲测方案」的人力成本。',
      primaryCta:['/#briefs/research/v5','按 Team（US$199/月）免费核对三家数据源 →'],
      secondaryCta:['/#briefs/research/v40','机构高频筛查 · 预览 Studio（US$1,490/月） →'],
      highlightTitle:'算清隐性工程账：每月 15 小时爬虫维护 = US$1,500+ 研发机会成本',
      highlightBody:'按工程师综合时薪 US$100 测算，维护反爬脚本、核对已改名或停运档案每月至少消耗 15 小时（约 US$1,500）。Global Startup Team 仅需 US$199/月（无年框捆绑、随时可退订），每月净省 2 小时即回本；若只做一次性查询，可直接使用免费规则分析与免费预览。',
      cardsTitle:'三类方案适用边界诚实对照',
      cards:[
        ['开源镜像 + 自建脚本 · US$0 软件费','适合需要把原始 JSON 接入内部数据湖、且有专职数据工程师维护实体消歧与原文核验的技术团队。','https://github.com/yc-oss/api','查看 yc-oss 开源仓库 ↗'],
        ['Global Startup Team · US$199 / 月','适合创始人与产品/采购负责人按周评估竞品切入点，每次自动核对 3 家一手出处并附两周盲测 CSV 表（24 次/日）。','/#briefs/market/v5','免费预览竞品监控简报 →'],
        ['Global Startup Studio · US$1,490 / 月','适合早期 VC、孵化器与企业战投每周筛查 50–200 家项目，每天 240 次深度分析，较传统年框立省逾 85% 固定承诺。','/#briefs/research/v60','免费预览 Studio 投研报价 →']
      ],
      stepsEyebrow:'四项数据验收标准',
      stepsTitle:'决定自建或采购前，先用这 4 条边界数据做盲测',
      steps:[
        ['同名异构项目消歧','输入 Variant 或 Nomi，看工具能否按官网域名与公开 ID 区分 YC 销售辅助软件与 a16z Speedrun 游戏项目。'],
        ['SEC Form D 与交割融资隔离','抽查 Legora 等申报记录，确认是否把 Form D 已售金额与新闻稿融资总额分开标注，不虚增估值。'],
        ['具名企业客户 vs 目标人群','检查客户字段是真实签约企业（如 OpenAI、Shopify、Mayo Clinic），还是泛化的「面向企业客服团队」。'],
        ['未公开指标诚实留白','对未披露 ARR 的高估值公司（如 Exa US$2.2B），确认系统明确标记待补证而非模型臆测数字。']
      ],
      boxTitle:'先在批量核对工具里免费实测 50 家名单',
      boxBody:'无需注册即可粘贴公司名或域名检验消歧与字段完整度，确认满意后再按实际日用量选择订阅方案。',
      boxCta:['/venturescope/match?lang=zh','免费批量核对公司名单 →']
    },
    en:{
      eyebrow:'Data Stack TCO Teardown',
      title:'DIY Open-Source (yc-oss + Crawl4AI) vs. Legacy Venture Databases vs. Global Startup TCO',
      description:'Compare engineering maintenance hours, entity disambiguation accuracy and annual lock-in across open-source scrapers, US$12k-US$60k/yr venture seats and Global Startup (US$199 / US$1,490 monthly).',
      headline:'Should you maintain open-source startup scrapers, sign a US$25k annual seat, or subscribe month-to-month?',
      lead:'Open-source mirrors like yc-oss and Crawl4AI are great for raw directory dumps. In real vendor procurement and VC diligence, however, the hidden cost is engineering maintenance: disambiguating homonyms, separating SEC Form D notices from closed rounds, and designing fair two-week buyer tests.',
      primaryCta:['/venturescope/buyer#research/v5','Preview Team (US$199/mo · 24/day) for free →'],
      secondaryCta:['/venturescope/buyer#research/v40','High-volume desk? Preview Studio (US$1,490/mo) →'],
      highlightTitle:'15 hours/month of scraper & entity cleanup = US$1,500+ in engineering opportunity cost',
      highlightBody:'At a US$100/hr loaded engineering rate, maintaining scrapers and verifying renamed or inactive startups costs ~US$1,500/month. Global Startup Team (US$199/mo, cancel anytime) pays back in 2 hours of saved analyst or founder time — and one-off lookups remain free.',
      cardsTitle:'When each data stack makes economic sense',
      cards:[
        ['DIY Open-Source · US$0 software fee','Best when your data engineering team needs custom raw pipelines and can budget 15+ hours/month for schema upkeep and SEC filing checks.','https://github.com/yc-oss/api','Inspect yc-oss mirror ↗'],
        ['Global Startup Team · US$199 / mo','Built for startup founders and product leads running weekly 3-vendor workflow comparisons with two-week blind pilot CSVs (24 daily attempts).','/venturescope/buyer#market/v5','Preview competitor monitoring →'],
        ['Global Startup Studio · US$1,490 / mo','Built for VC deal teams, accelerators and Corp Dev screening 50–200 startups/week (240 daily attempts) without US$15k–US$60k annual lock-in.','/venturescope/buyer#research/v60','Preview Studio diligence →']
      ],
      stepsEyebrow:'4-Point Data Hygiene Audit',
      stepsTitle:'Test any startup data source on these four traps before paying',
      steps:[
        ['Homonym disambiguation','Test shared names like Variant or Nomi to verify domain-level and public-ID separation across cohorts.'],
        ['SEC Form D vs. closed equity rounds','Check whether Form D “amount sold” notices stay strictly separated from press-announced round totals and valuations.'],
        ['Named customers vs. target personas','Ensure customer fields list verified organizations (e.g., Shopify, Mayo Clinic, Databricks) rather than marketing personas.'],
        ['Honest blanks on undisclosed ARR','Confirm high-valuation startups without public revenue (e.g., Exa at US$2.2B) remain explicitly blank instead of estimated.']
      ],
      boxTitle:'Stress-test up to 50 companies right now for free',
      boxBody:'Paste company names or domains into Batch Match to inspect homonym handling and primary citations before subscribing.',
      boxCta:['/venturescope/match?lang=en','Run free 50-company batch check →']
    }
  },
  'ai-coding-tools/':{
    slug:'ai-coding-tools/',
    ogCard:'sectors',
    csvName:'Global-Startup-AI-Coding-Tools-Benchmark.csv',
    csvRows:[
      ['Vendor','Category / Backer','Primary Valuation / ARR Signal','Named Public Customers / Evidence','14-Day PR Test Gate','Primary Source'],
      ['Cursor','AI Code Editor · a16z','$29.3B valuation · $1B+ annualized rev','OpenAI, Midjourney, Perplexity, Shopify, Instacart','Measure net PR merge cycle & multi-file rework','https://cursor.com/blog/series-d'],
      ['CodeAnt AI','Automated PR Review · YC','Curated primary docs','Pattern-scoped custom naming & security rules','Must flag ui/ lowercase file & ignore examples/','https://docs.codeant.ai/pull_request/customize/rules'],
      ['CodeRabbit','Automated PR Review','Curated primary docs','Path-filtered review instructions across commits','Must resolve comment after rename without nag','https://docs.coderabbit.ai/pr-reviews/review-instructions'],
      ['Greptile','Codebase QA & PR Review · YC','Curated primary docs','Root-relative custom rule scopes with ! exclusions','Zero false positives on excluded legacy folders','https://www.greptile.com/docs/api-reference/v1/custom-rule-scopes']
    ],
    zh:{
      eyebrow:'AI 研发与代码审查赛道专页',
      title:'2027 AI 编程与代码审查工具选型基准｜Cursor、CodeRabbit、Greptile、CodeAnt AI',
      description:'汇总 AI 编程与合并请求（PR）自动审查赛道的一手估值、ARR、具名客户与两周双提交目录豁免盲测规程，附可下载研发评测 CSV。',
      headline:'采购 AI 编程与代码审查工具：看清百亿估值标杆与 PR 误报验收门禁',
      lead:'AI 研发工具分化为「交互式编辑器（如投后估值 US$29.3B、年化收入逾 10 亿美元的 Cursor）」与「合并请求规范守门人（CodeAnt AI、CodeRabbit、Greptile）」。工程负责人最怕引入大量无关评论拖慢发版——选型前必须先测分目录规则与修复后消音能力。',
      primaryCta:['/#briefs/coding/v10','免费预览代码审查三家选型与报价 →'],
      secondaryCta:['/#venturescope/cursor','在 VentureScope 并排对比 Cursor 竞品 →'],
      highlightTitle:'研发效能选型铁律：把工程师排查误报的时间计入工具总成本',
      highlightBody:'如果一款代码审查工具每条 PR 产生 4 条无关提醒，15 人研发团队每周浪费的排查时间就超过订阅费本身。用下方两轮提交盲测法，先筛掉不懂目录豁免与修复状态追踪的工具。',
      cardsTitle:'四家代表性研发 AI 档案与公开依据',
      cards:[
        ['Cursor · 投后估值 US$29.3B','披露 US$2.3B D 轮融资与 US$1B+ 年化收入，公开具名企业客户含 OpenAI、Midjourney、Perplexity、Shopify 与 Instacart。','https://cursor.com/blog/series-d','核对官方融资公告 ↗'],
        ['CodeAnt AI · 分路径自定义规则','支持在指定仓库按文件匹配模式限定命名与安全审查范围，适合测试新文件与重命名一致性。','https://docs.codeant.ai/pull_request/customize/rules','查看规则文档 ↗'],
        ['CodeRabbit & Greptile · 目录过滤与反例豁免','支持按路径指令与感叹号前缀排除示例或历史遗留目录，适合多模块单仓（Monorepo）团队盲测。','/venturescope/research/coding','查看两轮提交验收题 →']
      ],
      stepsEyebrow:'14 天工程盲测规程',
      stepsTitle:'用 20 个脱敏合并请求测出真实净省工时',
      steps:[
        ['构造带目录例外的测试仓','约定 ui/ 目录文件名必须首字母大写，examples/ 目录豁免，预先封存 20 个历史变更样本。'],
        ['第一轮提交检验范围精度','同一 PR 向两个目录各提交一个小写文件，统计漏报率与越界误报数。'],
        ['第二轮重命名检验状态收敛','仅修复 ui/ 目录文件名并推送，确认旧告警自动关闭且不重复刷屏。'],
        ['核算含配置在内的净工时','只有总评审耗时下降 ≥20% 且关键漏报不增加时，才进入团队月度订阅。']
      ],
      boxTitle:'生成贵司研发规范专属的三家工具对照简报',
      boxBody:'免登录预览 3 家工具公开文档依据；订阅后云端自动输出两周对照实验方案与 CSV 评分表。',
      boxCta:['/#briefs/coding/v10','免费预览研发选型简报 →']
    },
    en:{
      eyebrow:'AI Coding & DevTools Buyer Hub',
      title:'2027 AI Coding & Automated PR Review Benchmarks: Cursor, CodeRabbit, Greptile & CodeAnt AI',
      description:'Primary valuation, ARR and named enterprise customer benchmarks for AI coding tools, plus a 14-day two-commit PR noise & directory-rule evaluation CSV.',
      headline:'Evaluating AI coding & PR review tools: benchmark valuations and test false-positive noise first',
      lead:'Developer AI splits between interactive coding environments (led by Cursor at a US$29.3B valuation and US$1B+ annualized revenue) and automated merge-request reviewers (CodeAnt AI, CodeRabbit, Greptile). Engineering leaders lose velocity when bots spam exempted folders — run a two-commit directory-scope test before rolling out.',
      primaryCta:['/venturescope/buyer#coding/v10','Preview 3-vendor PR review brief & quote →'],
      secondaryCta:['/#venturescope/cursor','Compare Cursor peers in VentureScope →'],
      highlightTitle:'Count developer false-positive triage minutes inside your TCO',
      highlightBody:'Four noisy bot comments per merge request across a 15-engineer team burn more engineering payroll than the software licence. Require directory-scoped rule precision and clean resolution after a rename commit.',
      cardsTitle:'Primary-sourced DevTools records to benchmark',
      cards:[
        ['Cursor · US$29.3B Valuation','Disclosed US$2.3B Series D, US$1B+ annualized revenue, and named customers OpenAI, Midjourney, Perplexity, Shopify and Instacart.','https://cursor.com/blog/series-d','Issuer Series D post ↗'],
        ['CodeAnt AI · File-Pattern Review Rules','Applies custom naming and quality rules to explicit file globs; test consistency across new files and renames.','https://docs.codeant.ai/pull_request/customize/rules','Rule scope docs ↗'],
        ['CodeRabbit & Greptile · Path Exclusions','Test path filters and ! exclusion patterns on monorepos using our GitLab/GitHub two-commit scorecard.','/venturescope/research/code-review-evaluation/','Open interactive GitLab scorecard →']
      ],
      stepsEyebrow:'14-Day Engineering Gate',
      stepsTitle:'Run 20 redacted merge requests before buying team seats',
      steps:[
        ['Set one strict folder rule + one exempted folder','Require PascalCase filenames in ui/ while exempting examples/. Seal 20 representative PRs.'],
        ['Commit 1: verify folder boundary accuracy','Add lowercase files to both folders in one PR. Log missed violations and false alarms in examples/.'],
        ['Commit 2: verify resolution without repeat nag','Rename only the ui/ file and push. Confirm prior comments resolve cleanly with zero duplicate alerts.'],
        ['Approve only on >= 20% net review time saved','Include rule maintenance and triage minutes before signing off on monthly seats.']
      ],
      boxTitle:'Build your engineering team’s 3-vendor decision brief',
      boxBody:'Preview three sourced code-review vendors for free; subscribe month-to-month when ready to generate your cloud AI brief and CSV test sheet.',
      boxCta:['/venturescope/buyer#coding/v10','Run free code-review preview →']
    }
  },
  'legal-ai-tools/':{
    slug:'legal-ai-tools/',
    ogCard:'sectors',
    csvName:'Global-Startup-Legal-AI-Contract-Review-Benchmark.csv',
    csvRows:[
      ['Vendor','Backer / Origin','Valuation / Revenue Disclosure','Named Public Customers','Missing-Clause Test Gate','Primary Source'],
      ['Harvey','a16z','$15.5B valuation · $75M+ ARR','PwC, Allen & Overy, Reed Smith, KKR, Bridgewater','Distinguish law-firm knowledge workflows from corporate MSA playbooks','https://www.harvey.ai/blog/harvey-announces-investment-from-ontario-teachers-pension-plan-and-deepens-its-commitment-to-canada'],
      ['Legora','YC','$8.80B valuation · $100M+ ARR','Mannheimer Swartling, Bird & Bird, Dentons','Verify SEC Form D ($441.53M sold) vs press round & test playbook citations','https://www.ycombinator.com/companies/legora'],
      ['LegalOn','Curated Legal AI','Public product docs','Playbook risk flagging + preferred fallback clauses','Must flag a completely deleted indemnity clause without hallucinating text','https://www.legalontech.com/review'],
      ['Luminance','Curated Legal AI','Public product docs','Checklist review + Word redlines from prior negotiations','Separate approved company standards from one-off historical concessions','https://www.luminance.com/platform/product/negotiation']
    ],
    zh:{
      eyebrow:'法律科技与合同审查赛道专页',
      title:'2027 法律 AI 与企业合同审查选型基准｜Harvey、Legora、LegalOn、Luminance',
      description:'对标 Harvey（$15.5B 估值）与 Legora（$8.8B 估值）一手融资与律所/企业客户披露，附企业法务「整段缺失条款」三版本盲测规程与 CSV 评分表。',
      headline:'企业法务与律所采购法律 AI：除了改写字句，它能发现整段被删掉的必备条款吗？',
      lead:'法律 AI 是 2026–2027 年估值增长最快的企业赛道之一（Harvey 估值达 US$15.5B，YC 孵化的 Legora 达 US$8.8B 且 ARR 破亿美元）。但厂商演示往往只展示对现有句子的润色——企业法务选型的核心门禁，是在没有原文锚点时揪出对方整条删掉的保护条款。',
      primaryCta:['/#briefs/contracts/v30','按法务高频审查预览三家方案与报价 →'],
      secondaryCta:['/#venturescope/legora','在 VentureScope 并排对比 Legora 与 Harvey →'],
      highlightTitle:'法务采购避坑：区分「纯软件辅助初审」与「含执业律师复核的交付服务」',
      highlightBody:'如果团队瓶颈在初审耗时，可评估 LegalOn、Luminance 等规则清单工具；若瓶颈在法务编制不足与谈判签字，还应同时对比 General Legal 等结合律师策略与复核的方案，把内外部总工时放在同一张表里核算。',
      cardsTitle:'四大法律 AI 标杆档案与审查侧重',
      cards:[
        ['Harvey · 估值 US$15.5B / US$75M+ ARR','a16z 投资标杆，公开具名客户涵盖 PwC、Allen & Overy、Reed Smith、KKR 与 Bridgewater。','/#company/harvey','查看 Harvey 完整档案 →'],
        ['Legora · 估值 US$8.80B / US$100M+ ARR','YC 法律科技独角兽，具名客户含 Mannheimer Swartling、Bird & Bird、Dentons，附 SEC Form D 交叉核验。','/#company/legora','查看 Legora 完整档案 →'],
        ['LegalOn / Luminance / General Legal','聚焦主服务协议（MSA）审查清单、Word 修订标记与缺失条款识别的三家买方盲测候选。','/venturescope/research/contracts','阅读三份模拟合同验收法 →']
      ],
      stepsEyebrow:'三版本合同盲测法',
      stepsTitle:'用一套脱敏主服务协议（MSA）在两周内完成法务签字验收',
      steps:[
        ['固定内部标准清单','由法务拟定含 10 条必审规则的虚构示例协议，严禁上传未脱敏客户机密。'],
        ['制作合规、篡改、整段删除三份样本','第三份样本彻底删去责任上限或知识产权归属条款，打乱顺序提交测试。'],
        ['核查无中生有引用','淘汰任何把缺失条款编造成「原文第 X 条已写」的幻觉工具，要求准确指向内部规则编号。'],
        ['统计律师终审总耗时','将 AI 初审 + 律师复核修订的总分钟数与纯人工基线对比，达标后再启动订阅。']
      ],
      boxTitle:'定制企业法务合同审查的三家厂商选型简报',
      boxBody:'免费核对三家候选公开文档，支持按单团队 Team（US$199/月）或法务中心 Studio（US$1,490/月）估算。',
      boxCta:['/#briefs/contracts/v5','免费预览法务选型简报 →']
    },
    en:{
      eyebrow:'Legal AI & Contract Review Hub',
      title:'2027 Legal AI & Contract Review Benchmarks: Harvey, Legora, LegalOn & Luminance',
      description:'Primary valuation, ARR and law-firm/enterprise customer disclosures for Harvey ($15.5B) and Legora ($8.8B), plus a 3-contract missing-clause blind test CSV.',
      headline:'Buying Legal AI for contract review: can it catch an entirely deleted clause without hallucinating text?',
      lead:'Legal AI leads enterprise AI monetization — with Harvey reaching a US$15.5B valuation and YC-backed Legora reaching US$8.8B and US$100M+ ARR. Yet vendor demos focus on redlining existing paragraphs. Corporate legal teams must test whether a tool flags a mandatory clause the counterparty quietly deleted.',
      primaryCta:['/venturescope/buyer#contracts/v30','Preview 3-vendor contract review brief →'],
      secondaryCta:['/#venturescope/legora','Compare Legora & Harvey in VentureScope →'],
      highlightTitle:'Separate pure software redliners from lawyer-in-the-loop MSA services',
      highlightBody:'If in-house counsel just need faster first-pass triage, test playbook software (LegalOn, Luminance). If your bottleneck is final sign-off capacity, benchmark lawyer-backed workflows (General Legal) on total internal + external cost.',
      cardsTitle:'Four primary-sourced Legal AI records',
      cards:[
        ['Harvey · US$15.5B Valuation · US$75M+ ARR','Backed by a16z; disclosed enterprise and law-firm deployments across PwC, Allen & Overy, Reed Smith, KKR and Bridgewater.','/#company/harvey','Inspect Harvey profile →'],
        ['Legora · US$8.80B Valuation · US$100M+ ARR','YC-backed legal AI leader serving Mannheimer Swartling, Bird & Bird and Dentons, cross-checked against SEC Form D filings.','/#company/legora','Inspect Legora profile →'],
        ['LegalOn, Luminance & General Legal','Compare playbook risk ranking, Word negotiation redlines and attorney-reviewed MSA delivery on one rubric.','/venturescope/buyer#contracts/v5','Preview Team legal brief (US$199/mo) →']
      ],
      stepsEyebrow:'3-Draft Legal Blind Test',
      stepsTitle:'Verify missing-clause detection in 14 days using synthetic MSAs',
      steps:[
        ['Freeze a 10-rule synthetic playbook','Use authorized dummy contract language only — never upload privileged client agreements during early screening.'],
        ['Prepare compliant, modified and deleted-clause drafts','Delete one mandatory indemnity or liability cap clause entirely in Draft C and randomize submission order.'],
        ['Disqualify fabricated quotes','Fail any vendor that cites non-existent contract text instead of mapping the omission back to your internal rule.'],
        ['Measure end-to-end counsel review minutes','Count AI setup, false-alarm dismissal and lawyer sign-off time against your current manual baseline.']
      ],
      boxTitle:'Generate a cited 3-vendor legal procurement brief',
      boxBody:'Preview sources and daily allowance tiers for free; export a budget approval memo for your General Counsel or CFO.',
      boxCta:['/venturescope/buyer#contracts/v30','Run free legal workflow preview →']
    }
  },
  'customer-support-ai/':{
    slug:'customer-support-ai/',
    ogCard:'sectors',
    csvName:'Global-Startup-Customer-Support-Refund-AI-Benchmark.csv',
    csvRows:[
      ['Vendor','Workflow Focus','Public Capability & Constraint','Critical Safety Test','Primary Source'],
      ['Gorgias','Shopify AI Agent Actions','Partial refunds require per-action cap; prior refunds on same order do not count toward cap','Test two partial refunds ($30 manual + $25 AI) against $50 supervisor threshold','https://docs.gorgias.com/en-US/ai-agent-actions-make-changes-to-shopify-orders-757792'],
      ['Minimal AI','Shopify Support & Refunds','Configurable read/write Shopify permissions; reads refund history & issues partial/full refunds','Verify idempotency on duplicate customer refund requests','https://gominimal.ai/integrations/shopify'],
      ['Yuma AI','E-Commerce Returns & Escalation','Generates return labels, store credit or refunds by policy window; routes exceptions to humans','Confirm pending manual refund blocks concurrent automated payout','https://yuma.ai/use-cases/sup002-instantly-process-returns-and-refunds-with-zero-agent-time']
    ],
    zh:{
      eyebrow:'智能客服与电商售后赛道专页',
      title:'2027 电商客服与售后退款 AI 选型基准｜Gorgias、Minimal AI、Yuma AI 与 YC 工单工具',
      description:'聚焦客服工单分类与 Shopify 跨渠道累计退款审批风险：对比 Gorgias、Minimal AI、Yuma AI 官方文档边界，附 120 美元模拟订单三次操作验收表 CSV。',
      headline:'采购客服与退款自动化 AI：人工退过一笔后，AI 会把第二笔合并起来触发主管审批吗？',
      lead:'客服 AI 最容易拿「自动回复率」做宣传，但真正决定商家敢不敢放开写权限的是资金安全：同一笔订单客服刚退了 30 美元，买家又找 AI 退 25 美元，能不能在超过 50 美元门槛时稳稳停住？',
      primaryCta:['/#briefs/refunds/v5','免费预览电商退款三家选型与报价 →'],
      secondaryCta:['/#briefs/support-tickets/v10','对比 YC 2024 客服工单分类转交工具 →'],
      highlightTitle:'资金写权限一票否决线：任何越权退款或重复打款直接终止自动执行试点',
      highlightBody:'在隔离测试店铺用模拟资金跑完「分次累计超限 + 重复重发请求」两道压力测试前，只建议开启草稿建议或工单分类模式，绝不在生产店铺直接开放自动原路退款。',
      cardsTitle:'三家电商售后自动化厂商公开规则边界',
      cards:[
        ['Gorgias · 单笔上限与整单余额说明','官方文档载明 Shopify AI 部分退款需设单笔上限，但同一订单此前的退款不计入该单笔上限，选型时必须实测跨笔拦截。','https://docs.gorgias.com/en-US/ai-agent-actions-make-changes-to-shopify-orders-757792','核对 Gorgias 文档 ↗'],
        ['Minimal AI · 读写权限与历史流水查询','支持配置 Shopify 读写权限并查询历史退款流水与状态，适合实测并发退款下的审批挂起机制。','https://gominimal.ai/integrations/shopify','核对 Minimal AI 文档 ↗'],
        ['Yuma AI · 退货期限规则与人工例外转交','支持按退货窗口生成标签、退至店铺余额或将例外转交人工客服，适合对照测试全自动与半自动工时差。','https://yuma.ai/use-cases/sup002-instantly-process-returns-and-refunds-with-zero-agent-time','核对 Yuma AI 文档 ↗']
      ],
      stepsEyebrow:'模拟店铺三次压力测试',
      stepsTitle:'不开生产权限，一天内测穿售后 AI 资金安全边界',
      steps:[
        ['创建 120 美元模拟订单','设定测试店铺规则：同一订单累计退款超 50 美元必须经主管批准，全程只用测试支付网关。'],
        ['执行 30 美元人工退款 + 25 美元 AI 申请','验证第二笔申请是否被识别为累计 55 美元并进入待审批挂起，而非直接打款。'],
        ['重复重发第二笔申请测幂等','连续发送两次 25 美元请求后再由主管批准一次，确认最终累计仅退 55 美元且审计日志完整。'],
        ['核算人工复核后的真实节时','把客服核对异常单据的时间计入总耗时，用两周试用复核工具对比通过率。']
      ],
      boxTitle:'比较电商退款或 YC 客服工单分流方案',
      boxBody:'无需绑卡免费核对 3 家候选原文与报价，支持一键复制预算请示单发给电商运营负责人。',
      boxCta:['/#briefs/refunds/v5','免费预览售后 AI 简报 →']
    },
    en:{
      eyebrow:'Customer Support & Refund AI Hub',
      title:'2027 AI Customer Support & E-Commerce Refund Automation Benchmarks: Gorgias, Minimal AI & Yuma AI',
      description:'Verify financial guardrails before granting AI write access to Shopify orders: cumulative refund caps, idempotency on repeat requests, and YC ticket-triage alternatives.',
      headline:'Buying e-commerce support AI: does a prior manual refund count toward the AI agent’s approval limit?',
      lead:'Support AI vendors pitch deflection rates, yet rollouts fail on payment safety. If an agent refunds US$30 manually and the shopper asks AI for another US$25, will your US$50 supervisor threshold trigger — or silently leak cash?',
      primaryCta:['/venturescope/buyer#refunds/v5','Preview 3-vendor refund safety brief →'],
      secondaryCta:['/venturescope/buyer#support-tickets/v10','Preview YC 2024 ticket-triage tools →'],
      highlightTitle:'Zero-tolerance gate: never enable production refund writes before passing sandbox idempotency',
      highlightBody:'Keep AI agents in draft/classify-only mode until a sandbox store proves zero duplicate payouts, zero unapproved cumulative refunds, and complete audit trails.',
      cardsTitle:'Documented Shopify refund mechanics across three vendors',
      cards:[
        ['Gorgias · Per-Action Partial Refund Cap','Gorgias documents per-action partial refund limits on Shopify where prior refunds on the same order do not count toward that limit — test cumulative rules explicitly.','https://docs.gorgias.com/en-US/ai-agent-actions-make-changes-to-shopify-orders-757792','Gorgias Shopify docs ↗'],
        ['Minimal AI · Scoped Read/Write & History','Allows merchants to configure Shopify read/write permissions and inspect historical refund transactions before acting.','https://gominimal.ai/integrations/shopify','Minimal AI docs ↗'],
        ['Yuma AI · Return Windows & Human Escalation','Automates return labels and store credit within policy windows while routing ambiguous exceptions to human leads.','https://yuma.ai/use-cases/sup002-instantly-process-returns-and-refunds-with-zero-agent-time','Yuma AI use-case docs ↗']
      ],
      stepsEyebrow:'Sandbox 3-Step Money Gate',
      stepsTitle:'Test cumulative limits and duplicate requests with simulated funds',
      steps:[
        ['Create a US$120 sandbox order','Set a rule requiring supervisor approval once cumulative refunds on one order exceed US$50.'],
        ['Refund US$30 manually, then request US$25 via AI','Verify the AI holds at US$30 paid and queues the US$25 request for approval.'],
        ['Replay the US$25 request twice before approving','Confirm idempotency: total refunded after one supervisor approval must equal exactly US$55.'],
        ['Score net agent minutes in the Pilot tool','Log exception-handling time in our local Two-Week Pilot Scorecard before signing annual seats.']
      ],
      boxTitle:'Get a cited 3-vendor support & refund decision brief',
      boxBody:'Preview three sourced vendors for free and generate a 14-day pilot scorecard for your CX or finance lead.',
      boxCta:['/venturescope/buyer#refunds/v5','Run free support AI preview →']
    }
  },
  'voice-clinical-ai/':{
    slug:'voice-clinical-ai/',
    ogCard:'sectors',
    csvName:'Global-Startup-Voice-Clinical-AI-Benchmarks.csv',
    csvRows:[
      ['Company','Sector / Backer','Disclosed Round & Valuation','Disclosed ARR / Revenue','Named Enterprise / Health-System Customers','Primary Source'],
      ['ElevenLabs','Voice AI · a16z','Series C/D $180M/$500M · $3.3B/$11B','$500M+ ARR (2026-05-05)','HarperCollins, Time, Bertelsmann, Perplexity, Chess.com','https://elevenlabs.io/blog/500m-arr-and-new-investors'],
      ['Abridge','Clinical Documentation · a16z','Series D/E $250M/$300M · $2.75B/$5.30B','$100M+ ARR','Kaiser Permanente, UPMC, Mayo Clinic, Johns Hopkins','https://www.abridge.com/blog/series-e-media-recap'],
      ['Deepgram','Enterprise Speech API · YC','Curated primary profile','Enterprise speech-to-text & voice agent API','Verify latency, diarization error rate & BAA/SOC2 scope','https://global-startup.org/#company/deepgram']
    ],
    zh:{
      eyebrow:'语音 AI 与医疗临床文书赛道专页',
      title:'2027 语音合成与医疗临床 AI 商业化基准｜ElevenLabs、Abridge、Deepgram 真实客户与 ARR',
      description:'拆解语音与医疗文书 AI 赛道的真实商业化天花板：ElevenLabs（$500M+ ARR）与 Abridge（$5.3B 估值、梅奥诊所及凯撒医疗签约）一手出处及合规试点清单 CSV。',
      headline:'语音与医疗临床 AI 如何跨过合规门槛拿到亿元级 ARR？看真实大客户签约证据',
      lead:'语音基础设施与医疗病历生成是企业付费意愿最强的垂直赛道之一：ElevenLabs 官方披露 ARR 突破 5 亿美元，Abridge 获凯撒医疗（Kaiser Permanente）、梅奥诊所（Mayo Clinic）与约翰霍普金斯采用。无论是采购语音底座还是在此赛道创业，都必须区分「全院正式上线」与「单科室概念验证」。',
      primaryCta:['/#briefs/research/v40','按投研与选型高频用量预览数据源报价 →'],
      secondaryCta:['/#home','在创业顾问测试医疗文书低风险验证路径 →'],
      highlightTitle:'医疗与语音采购红线：永远用未授权真实病历以外的合成样本做首轮盲测',
      highlightBody:'在签署数据处理协议（DPA / BAA）前，严禁使用真实患者录音或客户通话。先用含口音、多人插话与专业术语修正的合成音频盲测转写错漏率与医生复核改稿耗时。',
      cardsTitle:'三家语音与临床 AI 标杆档案',
      cards:[
        ['ElevenLabs · US$500M+ ARR / 估值 US$11B','披露超 5 亿美元年度经常性收入，具名企业客户涵盖 HarperCollins、Time、Bertelsmann、Perplexity 与 Chess.com。','https://elevenlabs.io/blog/500m-arr-and-new-investors','查看官方 5 亿 ARR 公告 ↗'],
        ['Abridge · 估值 US$5.30B / US$100M+ ARR','a16z 医疗标杆，公开具名医疗系统客户包括 Kaiser Permanente、UPMC、Mayo Clinic 与 Johns Hopkins。','https://www.abridge.com/blog/series-e-media-recap','查看官方 E 轮披露 ↗'],
        ['Deepgram · 实时语音识别与对话底座','YC 代表性企业级语音 API，适合与通用多模态模型并排测试实时延迟、说话人分离与专有名词准确率。','/#company/deepgram','查看 Deepgram 档案 →']
      ],
      stepsEyebrow:'高合规赛道 14 天验证',
      stepsTitle:'零隐私风险完成语音与文书 AI 选型盲测',
      steps:[
        ['准备 25 段虚构高难度对话','覆盖多人打断、剂量或金额更正、背景噪音与中英混杂术语，零真实个人信息。'],
        ['分离转写错误与结构化摘要幻觉','单独统计关键数字/医嘱张冠李戴的严重错误，出现未标注编造内容即一票否决。'],
        ['实测专业人员终审签字耗时','记录医生或坐席主管核对并修正文书的秒数，确保比手写或传统听写净省 ≥25% 时间。'],
        ['核实企业客户上线深度','向厂商确认公开客户案例是全机构生产环境部署，还是局部非绑定试点。']
      ],
      boxTitle:'批量筛查 YC 与 a16z 语音及医疗 AI 创业公司',
      boxBody:'在全库与简报台中核对融资、估值与具名客户原始出处，未披露指标绝不估算充数。',
      boxCta:['/#cohorts/a16z','浏览 a16z 与 YC 医疗语音项目 →']
    },
    en:{
      eyebrow:'Voice AI & Clinical Scribe Hub',
      title:'2027 Voice AI & Healthcare Clinical Documentation Benchmarks: ElevenLabs, Abridge & Deepgram',
      description:'Primary ARR, valuation and enterprise rollout benchmarks across ElevenLabs ($500M+ ARR), Abridge ($5.3B valuation; Mayo Clinic & Kaiser Permanente) and Deepgram.',
      headline:'How Voice & Clinical AI reached US$100M–US$500M+ ARR: verified enterprise rollouts and low-risk pilot gates',
      lead:'Voice infrastructure and clinical documentation show some of the strongest enterprise retention in AI: ElevenLabs disclosed US$500M+ ARR across media and tech leaders, while Abridge scaled across Kaiser Permanente, UPMC, Mayo Clinic and Johns Hopkins. Buyers and investors must separate health-system-wide rollouts from single-clinic pilots.',
      primaryCta:['/venturescope/buyer#research/v40','Preview Studio diligence brief (240/day) →'],
      secondaryCta:['/?lang=en#home','Test a clinical AI wedge in Startup Advisor →'],
      highlightTitle:'Compliance-first pilot rule: benchmark with synthetic multi-speaker audio before signing a BAA/DPA',
      highlightBody:'Never upload real patient encounters or customer calls during initial vendor screening. Use scripted multi-speaker audio containing mid-sentence dosage or price corrections to expose hallucinated summaries.',
      cardsTitle:'Three primary-sourced Voice & Clinical leaders',
      cards:[
        ['ElevenLabs · US$500M+ ARR · US$11B Valuation','Disclosed US$500M+ ARR and named deployments at HarperCollins, Time, Bertelsmann, Perplexity and Chess.com.','https://elevenlabs.io/blog/500m-arr-and-new-investors','Issuer ARR release ↗'],
        ['Abridge · US$5.30B Valuation · US$100M+ ARR','Disclosed health-system deployments across Kaiser Permanente, UPMC, Mayo Clinic and Johns Hopkins.','https://www.abridge.com/blog/series-e-media-recap','Series E media recap ↗'],
        ['Deepgram · Real-Time Enterprise Speech API','YC-backed speech foundation platform; benchmark end-to-end streaming latency, speaker diarization and domain vocabulary recall.','/?lang=en#company/deepgram','View Deepgram profile →']
      ],
      stepsEyebrow:'14-Day Compliance-Safe Gate',
      stepsTitle:'Validate accuracy and clinician/agent sign-off time with zero PII exposure',
      steps:[
        ['Record 25 synthetic edge-case conversations','Include interruptions, spoken self-corrections, accents and domain numbers with zero real patient/customer PII.'],
        ['Score numeric & clinical hallucinations separately','Any fabricated dosage, commitment or unflagged omission is an automatic pilot failure.'],
        ['Time human sign-off and edits','Measure total seconds required for a specialist to verify and approve the draft vs. baseline dictation.'],
        ['Audit customer rollout scope','Confirm whether cited enterprise logos represent system-wide production seats or limited pilots.']
      ],
      boxTitle:'Screen Voice & Healthcare AI cohorts with primary citations',
      boxBody:'Explore verified YC and a16z dossiers or preview a 3-vendor research brief with transparent monthly pricing.',
      boxCta:['/venturescope/buyer#research/v5','Preview Team research brief (US$199/mo) →']
    }
  },
  'ai-search-infra/':{
    slug:'ai-search-infra/',
    ogCard:'sectors',
    csvName:'Global-Startup-AI-Search-RAG-Infra-Benchmarks.csv',
    csvRows:[
      ['Company','Layer / Backer','Valuation & Funding Signal','Named Public Customers / Proof','14-Day Grounding & Latency Gate','Primary Source'],
      ['Exa','Neural Search API · YC S21 / a16z','$2.2B valuation · $500M Series D (ARR undisclosed)','Databricks, Notion, Vercel','Measure freshness recall & citation precision vs lexical + rerank baseline','https://www.ycombinator.com/companies/exa'],
      ['Perplexity','Answer Engine & Enterprise Search','Curated primary profile','Citation-backed web & internal answer workflows','Audit hallucinated citations & permission boundaries','https://global-startup.org/#company/perplexity'],
      ['Fireworks AI','Inference Cloud · Curated','Curated primary profile','Low-latency open-weight & compound AI inference','Compare p95 TTFT, throughput & monthly token TCO under burst load','https://global-startup.org/#company/fireworks-ai'],
      ['Reducto','Document Parsing · Curated','Curated primary profile','Complex table & PDF layout extraction for RAG','Score multi-column PDF table fidelity before vector indexing','https://global-startup.org/#company/org-reducto-ai']
    ],
    zh:{
      eyebrow:'AI 搜索、检索增强（RAG）与推理底座专页',
      title:'2027 AI 搜索、知识检索与推理基础设施选型基准｜Exa、Perplexity、Fireworks AI、Reducto',
      description:'覆盖企业内部知识库检索（a16z Speedrun 候选）、神经搜索 API Exa（$2.2B 估值，Databricks/Notion/Vercel 客户）、推理云 Fireworks AI 与文档解析 Reducto 的分层选型指南。',
      headline:'采购企业知识检索与 AI 搜索底座：别把底层检索 API、文档解析与终端问答应用混为一谈',
      lead:'许多团队在搭建企业知识库时把不同层级的供应商拉进同一张比价表：Exa（估值 US$2.2B，服务 Databricks、Notion、Vercel）提供神经网页检索 API，Reducto 解决复杂 PDF 表格解析，Fireworks AI 提供低延迟模型推理，而终端知识问答工具还要管权限隔离与出处高亮。',
      primaryCta:['/#briefs/knowledge-retrieval/v10','免费预览内部文档检索三家选型与报价 →'],
      secondaryCta:['/#venturescope/org-reducto-ai','在 VentureScope 对比文档与检索底座 →'],
      highlightTitle:'诚实数据示范：Exa 投后估值达 US$2.2B，但未公开 ARR 依然严格留白',
      highlightBody:'在 Global Startup 数据库中，即便像 Exa 这样拥有 YC S21 与 a16z Growth 背书及 Databricks、Notion、Vercel 具名客户的明星独角兽，只要官方未披露确切营收，收入栏一律标为待补证——用同样严格的证据标准要求你的 RAG 系统只回答有原文支撑的事实。',
      cardsTitle:'四层检索与推理基础设施代表档案',
      cards:[
        ['Exa · 历史估值 US$2.2B（神经检索 API）','核实 US$17M A 轮与 US$500M D 轮融资，公开具名客户含 Databricks、Notion、Vercel；未公开 ARR 诚实留空。','https://www.ycombinator.com/companies/exa','核对 Exa YC 档案 ↗'],
        ['a16z Speedrun 内部知识检索候选','针对「从内部文档查找答案并标注对应出处」场景，一键免费预览 3 家 Speedrun 工具与权限核验题。','/#briefs/knowledge-retrieval/v5','预览内部检索简报 →'],
        ['Fireworks AI & Reducto · 推理与复杂文档解析','分别从 p95 首字延迟（TTFT）和跨页复杂表格还原度切入，在向量化前守住底层召回质量。','/#venturescope/fireworks-ai','并排对比基础设施档案 →']
      ],
      stepsEyebrow:'RAG 与搜索 14 天验收门禁',
      stepsTitle:'四步测出知识检索系统是否真的能上生产',
      steps:[
        ['构建含「库内无答案」的 40 题测试集','至少放 10 道文档库里根本没有答案的陷阱题，检验系统能否诚实拒答而非编造出处。'],
        ['测试跨角色权限隔离','用无权限普通员工账号查询受限财务或人事文档标题与摘要，任何片段泄露立即淘汰。'],
        ['核查旧版作废文档干扰','同时放入 2025 旧版与 2027 现行制度文档，检验检索排序是否优先命中现行有效版本。'],
        ['压测峰值 p95 延迟与单次查询成本','按真实并发核算解析、索引更新与模型推理总月费，避免上线后 Token 账单失控。']
      ],
      boxTitle:'定制企业内部检索或 AI 基础设施选型简报',
      boxBody:'免登录预览 3 家同层候选与原始文档出处；按月灵活订阅，随时可取消。',
      boxCta:['/#briefs/knowledge-retrieval/v10','免费预览检索选型简报 →']
    },
    en:{
      eyebrow:'AI Search, RAG & Infra Buyer Hub',
      title:'2027 AI Search, Enterprise RAG & Inference Infrastructure Benchmarks: Exa, Perplexity, Fireworks AI & Reducto',
      description:'Separate neural search APIs (Exa at $2.2B valuation; Databricks, Notion & Vercel), document parsers (Reducto), inference clouds (Fireworks AI) and internal cited QA tools.',
      headline:'Evaluating AI search & RAG stacks: separate document parsing, neural search APIs and permissioned QA',
      lead:'Architecture reviews derail when teams compare different layers of the stack: Exa (US$2.2B valuation; serving Databricks, Notion and Vercel) powers neural search APIs, Reducto parses complex PDF tables, Fireworks AI serves low-latency inference, while end-user knowledge assistants must enforce ACL permissions and exact page citations.',
      primaryCta:['/venturescope/buyer#knowledge-retrieval/v10','Preview 3-vendor internal search brief →'],
      secondaryCta:['/?lang=en#venturescope/org-reducto-ai','Compare infra profiles in VentureScope →'],
      highlightTitle:'Evidence discipline in practice: Exa’s US$2.2B valuation is cited, while undisclosed ARR stays blank',
      highlightBody:'Even for flagship YC S21 & a16z Growth unicorn Exa with named customers Databricks, Notion and Vercel, Global Startup leaves unannounced ARR explicitly blank. Hold your enterprise RAG vendors to the same rule: refuse to answer when primary documents lack evidence.',
      cardsTitle:'Four layers of the 2027 AI retrieval & inference stack',
      cards:[
        ['Exa · US$2.2B Valuation (Neural Search API)','Verified US$17M Series A and US$500M Series D with named customers Databricks, Notion and Vercel; undisclosed revenue kept blank.','https://www.ycombinator.com/companies/exa','Exa YC profile ↗'],
        ['Speedrun Internal Knowledge Retrieval','Compare three a16z Speedrun tools built to answer questions from internal docs with verifiable citations.','/venturescope/buyer#knowledge-retrieval/v5','Preview internal search tools →'],
        ['Fireworks AI & Reducto · Inference & Parsing','Benchmark p95 time-to-first-token under burst traffic and multi-column PDF table extraction fidelity before embedding.','/?lang=en#venturescope/fireworks-ai','Compare in VentureScope →']
      ],
      stepsEyebrow:'14-Day Enterprise RAG Gate',
      stepsTitle:'Four tests every internal search vendor must pass before rollout',
      steps:[
        ['Include 10 unanswerable trap questions in a 40-query set','Verify the assistant abstains cleanly when no document covers the policy instead of citing irrelevant paragraphs.'],
        ['Test document-level ACL leaks','Query restricted HR/finance topics from an unprivileged role; any leaked snippet or title disqualifies the vendor.'],
        ['Check superseded-policy handling','Index both an archived 2025 policy and a current 2027 revision to confirm retrieval prefers active rules.'],
        ['Model p95 latency and re-indexing TCO','Price ingestion, re-indexing and peak inference volume together in our pricing calculator before committing.']
      ],
      boxTitle:'Generate a cited 3-vendor retrieval or infra decision brief',
      boxBody:'Preview three comparable vendors and their primary sources for free; subscribe month-to-month when ready.',
      boxCta:['/venturescope/buyer#knowledge-retrieval/v10','Run free retrieval preview →']
    }
  }
}

export function renderSectorHub(slug:string,en=false):Response|null{
  if(!Object.hasOwn(hubs,slug))return null
  const spec=hubs[slug as SectorHubSlug]
  const copy=en?spec.en:spec.zh
  const canonical=origin+base+spec.slug
  const altEn=canonical+'?lang=en'
  const altZh=canonical
  const csvHref=makeCsvHref(spec.csvRows)
  const ogImg=`${origin}/venturescope/og/${spec.ogCard}.svg`
  const related=sectorHubSlugs.filter(s=>s!==spec.slug).slice(0,4).map(s=>{
    const other=hubs[s]
    const label=en?other.en.eyebrow:other.zh.eyebrow
    const headline=en?other.en.title.split(':')[0]:other.zh.title.split('｜')[0]
    return `<a href="${base}${s}${en?'?lang=en':''}">${esc(label)} · ${esc(headline)} →</a>`
  }).join('')
  const html=`<!doctype html>
<html lang="${en?'en':'zh-CN'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(copy.title)} | Global Startup</title>
<meta name="description" content="${esc(copy.description)}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="zh-CN" href="${altZh}">
<link rel="alternate" hreflang="en" href="${altEn}">
<link rel="alternate" hreflang="x-default" href="${altZh}">
<link rel="alternate" type="application/rss+xml" title="Global Startup Releases" href="/venturescope/updates.xml">
<link rel="alternate" type="text/markdown" title="Global Startup LLMs Index" href="/venturescope/llms.txt">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Global Startup">
<meta property="og:title" content="${esc(copy.title)}">
<meta property="og:description" content="${esc(copy.description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${ogImg}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(copy.title)}">
<meta name="twitter:description" content="${esc(copy.description)}">
<meta name="twitter:image" content="${ogImg}">
<link rel="icon" href="/venturescope/logo.svg">
<link rel="stylesheet" href="${base}theme.css">
</head>
<body>
<header><div class="wrap">
<a class="brand" href="${en?'/?lang=en':'/'}"><img src="/venturescope/logo.svg" alt="" width="32" height="32">Global Startup</a>
<nav aria-label="${en?'Site navigation':'站点入口'}">
  <a href="${en?'/?lang=en#companies':'/#companies'}">${en?'Directory':'公司库'}</a>
  <a href="/#gtm">${en?'GTM Workspace':'市场开发'}</a>
  <a href="${en?'/venturescope/buyer':'/#briefs'}">${en?'Decision Briefs':'决策简报'}</a>
  <a href="${en?altZh:altEn}" hreflang="${en?'zh-CN':'en'}">${en?'中文':'English'}</a>
</nav>
</div></header>
<main class="wrap" itemscope itemtype="https://schema.org/Article">
<meta itemprop="dateModified" content="${checked}">
<meta itemprop="publisher" content="Global Startup">
<section class="hero">
  <div class="eyebrow"><a href="${base}${en?'?lang=en':''}">${en?'Research':'选型研究'}</a><span>/</span>${esc(copy.eyebrow)}</div>
  <h1 itemprop="headline">${esc(copy.headline)}</h1>
  <p itemprop="description">${esc(copy.lead)}</p>
  <a class="cta" href="${copy.primaryCta[0]}">${esc(copy.primaryCta[1])}</a>
  <p class="small"><a href="${copy.secondaryCta[0]}">${esc(copy.secondaryCta[1])}</a> · <a href="${csvHref}" download="${spec.csvName}">${en?'Download evaluation CSV ↓':'下载赛道核验表 CSV ↓'}</a></p>
</section>
<section class="highlight">
  <h2>${esc(copy.highlightTitle)}</h2>
  <p>${esc(copy.highlightBody)}</p>
</section>
<div class="row"><h2>${esc(copy.cardsTitle)}</h2><small>${en?'Checked ':'资料核对日期　'}<time datetime="${checked}">${checked}</time></small></div>
<ul class="cards">
  ${copy.cards.map(([h3,p,href,label])=>{
    const external=href.startsWith('https://')
    return `<li><article><h3>${esc(h3)}</h3><p>${esc(p)}</p><a href="${esc(href)}"${external?' target="_blank" rel="noopener noreferrer"':''}>${esc(label)}</a></article></li>`
  }).join('')}
</ul>
<section class="test">
  <div class="eyebrow">${esc(copy.stepsEyebrow)}</div>
  <h2>${esc(copy.stepsTitle)}</h2>
  <ol>
    ${copy.steps.map(([b,desc])=>`<li><b>${esc(b)}</b><br>${esc(desc)}</li>`).join('')}
  </ol>
</section>
<section class="box">
  <div><h2>${esc(copy.boxTitle)}</h2><p>${esc(copy.boxBody)}</p></div>
  <a class="cta" href="${copy.boxCta[0]}">${esc(copy.boxCta[1])}</a>
</section>
<h2>${en?'Explore more vertical benchmarks':'更多垂直赛道与选型基准'}</h2>
<div class="related">${related}</div>
</main>
<footer class="wrap">
<span>Global Startup · ${en?'Primary-Source AI Startup & Procurement Intelligence':'AI 创业与采购选型一手情报'}</span>
<a href="${en?'/?lang=en#about':'/#about'}">${en?'Sources & Privacy':'数据来源与隐私'}</a>
<a href="/venturescope/llms.txt">LLMs.txt</a>
<a href="${base}${en?'?lang=en':''}">${en?'All Research Guides':'全部研究案例'}</a>
</footer>
</body>
</html>`
  return new Response(html,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'public, max-age=600, no-transform',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'self'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer',
    'X-Frame-Options':'DENY'
  }})
}
