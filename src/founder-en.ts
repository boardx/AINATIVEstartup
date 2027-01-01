import { sharedTasks, type advise } from './advisor.ts'
import { audienceTask } from './audience.ts'
import { reviewed } from './buyer.ts'
import type { Choice, Founder, Path, RouteId } from './founder-contract.ts'
import { founderPlaybook, type FounderPlaybook } from './founder-playbooks.ts'
import { productGroups } from './reviewed-products.ts'
import { speedrunEnglishFor } from './speedrun-coverage.ts'
import { domain } from './store.ts'
import type { Company, Sector } from './types.ts'
import { ycEnglishFor } from './yc-coverage.ts'

type Brief = ReturnType<typeof advise>
type Alternative = { name: string; job: string; url: string; comparison: string; checked: string }

const SECTOR_LABELS_EN: Record<Sector, string> = {
  support: 'Customer Support',
  legal: 'Legal Services',
  health: 'Healthcare',
  coding: 'Software Development',
  sales: 'Sales & GTM',
  voice: 'Voice AI',
  research: 'Search & Research',
  finance: 'Finance & Accounting',
  infra: 'AI Infrastructure',
  creative: 'Creative Tools',
  education: 'Education',
  operations: 'Enterprise Operations',
  other: 'Emerging Workflow'
}

const DEFAULT_BUYERS_EN: Record<Sector, string> = {
  support: 'Customer support or post-purchase lead',
  legal: 'General counsel or law firm partner',
  health: 'Clinic or healthcare operations lead',
  coding: 'Engineering team lead',
  sales: 'Sales or growth lead',
  voice: 'Voice operations lead',
  research: 'Research or competitive intelligence lead',
  finance: 'Finance or accounting lead',
  infra: 'AI platform engineering lead',
  creative: 'Content production lead',
  education: 'Instructional or academic lead',
  operations: 'Operations lead',
  other: 'Budget owner accountable for this workflow'
}

const THEME_LABELS_EN: Record<string, string> = {
  [audienceTask]: 'Identify the highest-priority user segment and workflow to validate first',
  电商服务: 'e-commerce support & refunds',
  工单处理: 'support ticket triage',
  客服通话: 'customer support calls',
  合同审查: 'contract review',
  合同处理: 'contract workflows',
  诉讼与判例: 'litigation & case law',
  患者联络: 'patient scheduling & outreach',
  临床文书: 'clinical documentation',
  医疗编码: 'medical coding & billing',
  药物研发: 'drug discovery',
  医学影像: 'medical imaging',
  心理健康: 'mental health',
  开发文档: 'developer documentation',
  编程辅助: 'coding assistance',
  代码审查: 'code review',
  开发测试: 'software testing',
  应用构建: 'app & prototype building',
  线索开发: 'lead generation & prospecting',
  销售跟进: 'sales follow-ups',
  广告营销: 'advertising & growth marketing',
  电话接待: 'inbound phone reception',
  语音合成: 'speech synthesis (TTS)',
  语音识别: 'speech recognition & transcription',
  语音智能体: 'voice AI agents',
  公司与投融资情报: 'startup & funding intelligence',
  融资跟踪: 'funding round tracking',
  融资与投资人匹配: 'investor matching',
  竞品监测: 'competitor monitoring',
  企业知识检索: 'enterprise knowledge search',
  网页搜索: 'web search',
  学术检索: 'academic literature search',
  市场调研: 'market & user research',
  基础模型: 'foundation models',
  会计结账: 'accounting & reconciliation',
  票据处理: 'invoice & expense processing',
  保险理赔: 'insurance claims processing',
  信贷与风控: 'credit & risk review',
  投资研究: 'investment research',
  推理与部署: 'model inference & serving',
  模型训练: 'model training & fine-tuning',
  评测与监控: 'evaluation & observability',
  智能体开发: 'AI agent orchestration',
  安全防护: 'cybersecurity & data protection',
  视频制作: 'video production',
  图像设计: 'image generation & design',
  写作辅助: 'writing & copywriting',
  音乐制作: 'music generation',
  语言学习: 'language learning',
  教学辅助: 'tutoring & lesson assistance',
  流程自动化: 'workflow automation',
  安防: 'physical security & video analytics',
  人才招聘: 'recruiting & candidate screening',
  供应链与物流: 'supply chain & warehousing',
  采购管理: 'procurement',
  会议记录: 'meeting notes & summaries',
  机器人: 'robotics',
  房地产业务: 'real estate operations'
}

const SIGNAL_LABELS_EN: Record<string, string> = {
  'no-customers': 'No paying customers yet',
  customers: 'Existing customers or pilot access',
  launched: 'Product already live',
  'no-data': 'No authorized data or samples yet',
  data: 'Authorized data or samples available',
  'no-distribution': 'No established distribution channel',
  distribution: 'Reachable distribution channel',
  cash: 'Near-term revenue or runway constraint',
  small: 'Small-team delivery constraint',
  integration: 'System integration requirement',
  trust: 'Compliance & human-review boundary'
}

const REVIEWED_DOMAINS: Record<string, string> = {
  Gorgias: 'gorgias.com',
  'Minimal AI': 'gominimal.ai',
  'Yuma AI': 'yuma.ai',
  LegalOn: 'legalontech.com',
  Luminance: 'luminance.com',
  'General Legal': 'general.legal',
  'CodeAnt AI': 'codeant.ai',
  CodeRabbit: 'coderabbit.ai',
  Greptile: 'greptile.com',
  Harmonic: 'harmonic.ai',
  Crunchbase: 'crunchbase.com',
  Dealroom: 'dealroom.co',
  Tracxn: 'tracxn.com',
  Trissino: 'hiresteve.ai',
  'Extruct AI': 'extruct.ai'
}

const TRIAL_METHODS_EN: Record<string, [string, string]> = {
  'org-decisionslab-io': [
    'Simulates potential buyers for pre-launch product research.',
    'Use simulated objections to draft interview questions; count only real user actions as evidence.'
  ],
  conveo: [
    'Runs AI video interviews about purchase decisions and product experiences.',
    'Ask volunteers to reconstruct the last task they attempted and verify conclusions against observed actions.'
  ],
  'org-feedbackintelligence-ai': [
    'Analyzes usage records from language-model products to identify user needs and assistant errors.',
    'Where permitted, compare observed session steps against interview claims and separate missing events.'
  ]
}

function hostOf(url: string): string {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' ? u.hostname.replace(/^www\./, '').toLowerCase() : ''
  } catch {
    return ''
  }
}

function translateRound(round: string | null): string | null {
  if (!round || !/\p{Script=Han}/u.test(round)) return round
  if (round.includes('未披露') || round.includes('未注明')) return 'Round undisclosed'
  if (round.startsWith('种子前轮')) return 'Pre-seed'
  if (round.startsWith('种子轮')) return 'Seed'
  const series = /^([A-F])\s*轮/.exec(round)
  if (series) return 'Series ' + series[1]
  return 'Early-stage round'
}

export function englishScope(scope: string): string {
  if (!scope) return ''
  return scope
    .replaceAll('孵化器与加速器', 'Accelerators & Incubators')
    .replaceAll('奇绩创坛', 'MiraclePlus')
    .replaceAll('中东与北非', 'Middle East & North Africa')
    .replaceAll('拉丁美洲', 'Latin America')
    .replaceAll('大洋洲', 'Oceania')
    .replaceAll('跨地区', 'Cross-regional')
    .replaceAll('北美', 'North America')
    .replaceAll('欧洲', 'Europe')
    .replaceAll('亚洲', 'Asia')
    .replaceAll('非洲', 'Africa')
    .replaceAll('全球', 'Global')
    .replaceAll('中国', 'China')
    .replaceAll('美国', 'United States')
}

export function englishCompanyProfile(c: Company): { summary: string; check?: string; url?: string } {
  const site = hostOf(c.website)
  if (Object.hasOwn(REVIEWED_DOMAINS, c.name) && site === REVIEWED_DOMAINS[c.name] && Object.hasOwn(reviewed, c.name)) {
    return { summary: reviewed[c.name][0], check: reviewed[c.name][1] }
  }
  if (Object.hasOwn(TRIAL_METHODS_EN, c.slug)) {
    const [summary, check] = TRIAL_METHODS_EN[c.slug]
    return { summary, check }
  }
  for (const g of productGroups) {
    const p = g.companies.find(item => item.id === c.slug && item.name === c.name)
    if (p) return { summary: p.englishSummary, check: p.englishCheck, url: p.source }
  }
  const yc = ycEnglishFor(c)
  if (yc) return yc
  const sr = speedrunEnglishFor(c)
  if (sr) return sr
  if (!/\p{Script=Han}/u.test(c.summary || '')) return { summary: c.summary }
  const tasks = sharedTasks(c.sector, c.summary).map(t => THEME_LABELS_EN[t] || t).filter(t => !/\p{Script=Han}/u.test(t))
  const sectorLabel = SECTOR_LABELS_EN[c.sector] || 'AI Software'
  const cohortText = c.cohorts?.length
    ? ` (${c.cohorts.slice(0, 2).map(m => [m.program, m.batch].filter(Boolean).join(' ')).join('; ')})`
    : ''
  const hostText = site ? ` · ${site}` : ''
  const focusText = tasks.length
    ? `focusing on ${tasks.join(' and ')}`
    : `listed under ${sectorLabel}`
  return {
    summary: `${c.origin === 'curated' ? 'Curated' : 'Open-directory'} ${sectorLabel} profile ${focusText}${cohortText}${hostText}. Check the linked source for current product scope.`
  }
}

const ADVISOR_STRATEGIES_EN: Record<Sector, [string, string, string, string]> = {
  support: [
    'Start with one post-purchase channel and restrict the pilot to the single highest-volume ticket type.',
    'Read order records and store policy to draft cited replies; route refunds, address changes and exceptions to a human reviewer and log edits as regression cases.',
    'Run a blind test on 100 redacted tickets comparing handle time and 7-day reopen rate, targeting 30% faster triage with zero increase in reopens.',
    'If speed improves while reopens rise, pause automated replies and focus on agent assist and policy gap detection.'
  ],
  legal: [
    'Start with one recurring agreement type at small law firms or in-house teams, pricing per lawyer-reviewed contract.',
    'Compare incoming text clause by clause against approved playbook templates, flag omissions with page citations, and require lawyer sign-off before sending redlines.',
    'Dual-review 30 authorized, redacted historical contracts, targeting zero missed high-risk clauses and a 25% reduction in lawyer review time.',
    'If any high-risk clause is missed, narrow scope to clause location and version diffing while keeping final legal judgment human-led.'
  ],
  coding: [
    'Target one high-frequency repository change — such as fixing broken tests or checking directory-scoped review rules — priced on accepted merges.',
    'Inspect diffs, logs and project conventions inside an isolated sandbox, run tests before commenting, and let maintainers approve or dismiss findings.',
    'Replay 20 historical pull requests with original comments hidden, targeting at least 12 clean passes and 20% faster maintainer review.',
    'If false alarms slow reviews down, narrow output to reproducible failures and root-cause localization.'
  ],
  health: [
    'Focus on one specialty and one documentation template to reduce duplicate clerical entry while preserving clinician sign-off.',
    'Process only consented, de-identified encounter records, link every field to verbatim source notes, leave missing fields blank and prohibit autonomous diagnosis.',
    'Replay 30 de-identified cases offline with two independent clinicians, targeting zero critical field errors and 20% faster chart sign-off.',
    'Stop auto-filling immediately on any critical omission and pivot to missing-field prompts with source pointers.'
  ],
  sales: [
    'Serve one vertical sales team and test whether cited follow-up prompts increase qualified meetings among opted-in prospects.',
    'Read consented CRM notes, extract stated requirements and open action items, and require rep approval before sending any outreach.',
    'Randomize 60 compliant leads over two weeks to compare qualified meetings, prep minutes per lead and opt-out rates (target 30% time saved without higher opt-outs).',
    'If time drops without lifting qualified meetings, pivot to deal qualification and account prioritization instead of outbound drafting.'
  ],
  voice: [
    'Pick a single inbound phone workflow such as appointment rescheduling and measure unit cost per accurately completed call.',
    'Obtain caller consent, check live availability, read back details before locking the calendar slot, and transfer ambiguous requests to staff.',
    'Test 50 consented simulated calls across noise and accent variations, targeting at least 40 accurate completions and zero wrong bookings.',
    'If intent recognition works but calendar writes fail, deliver structured call summaries and pending booking slips first.'
  ],
  research: [
    'Target teams repeating a weekly research decision and deliver a one-page brief where every claim links to a dated primary source.',
    'Retrieve licensed or public records, deduplicate entities by domain, cite dates and sources inline, and log user-flagged omissions for ranking updates.',
    'Have 5 analysts audit 10 conclusions each, targeting 95% source traceability and 30% faster verification.',
    'If accuracy holds yet repeat usage lags, shift to change alerts on user-selected watchlists triggered only by actionable shifts.'
  ],
  infra: [
    'Fix one production model workload and benchmark replacement value by cost per 1,000 accepted outputs.',
    'Replay sanitized traffic under explicit latency and quality budgets, fail over automatically on anomalies, and retain failures in a regression suite.',
    'Replay 1,000 requests comparing cost per 1,000 valid outputs, error rate and P95 latency (target 20% lower cost at equal quality).',
    'If integration maintenance offsets savings, ship read-only latency and failure diagnostics first.'
  ],
  finance: [
    'Start with the most time-consuming monthly reconciliation discrepancy for lean finance teams, pricing per verified batch.',
    'Extract authorized vouchers read-only, match line by line against ledger entries with source links, and require accountant approval without auto-paying.',
    'Replay 100 sanitized transactions offline, targeting zero false matches and 25% less manual reconciliation time.',
    'If mismatch noise is high, constrain to one document format and deliver an exception index first.'
  ],
  creative: [
    'Focus on teams producing recurring campaign variants and price per brand-approved asset.',
    'Ingest licensed brand assets and style rules, generate a bounded set of variants, screen prohibited claims and log editorial rejection reasons.',
    'Compare 20 identical creative briefs against the current workflow, targeting equal first-pass approval and 30% faster turnaround.',
    'If revision loops erase time savings, narrow to brand compliance checks and asset adaptation.'
  ],
  education: [
    'Anchor on one measurable learning outcome and evaluate progress by independent task completion.',
    'Analyze consented practice attempts to spot recurring error patterns, draft graded exercises with explanations, and let instructors calibrate feedback.',
    'Run a two-week pre/post test with 20 voluntary learners, targeting a 10-percentage-point gain on unseen items of equal difficulty.',
    'If engagement rises without learning gains, pivot to instructor-editable error diagnosis and worksheet prep.'
  ],
  operations: [
    'Lock onto one daily cross-team handoff and baseline the current labor cost per completed packet.',
    'Extract required fields from authorized submissions, flag missing items against policy, and require owner confirmation before routing.',
    'Run 30 parallel handoffs targeting 25% faster turnaround, no rise in rework and zero unauthorized writes.',
    'If cross-system writes are brittle, deliver pre-flight checklists and exception digests first.'
  ],
  other: [
    'Clarify who holds budget, which recurring step takes the most effort, and what workaround they pay for today.',
    'Pick one reversible workflow step, log inputs and acceptance rules, let AI draft the output, and require human sign-off before execution.',
    'Interview 5 target users and benchmark 20 authorized samples to test for 30% time savings with zero new critical errors.',
    'If users decline to share samples or pay for time saved, switch to a weekly workflow with an existing budget owner.'
  ]
}

type EnPlaybook = FounderPlaybook
const PLAYBOOKS_EN: Record<string, EnPlaybook> = {
  [audienceTask]: {
    job: 'Select the highest-priority user segment and workflow to validate first',
    deliverable: 'A ranked first-user recommendation and a falsifiable two-week interview plan',
    input: 'The decision at stake, two candidate segments, and consented de-identified interviews or usage logs',
    ai: 'Cluster candidates by trigger event, current workaround cost and payment authority, proposing who to interview next and the strongest counterexample',
    approval: 'Founders verify sources and confirm with live interviews or paid pilots; synthetic responses never count as demand or willingness to pay',
    feedback: 'Compare actual pilot starts and payments against the founder’s initial ranking and log false positives',
    partner: 'Startup accelerators or product studios',
    asset: 'Human-verified segment-to-workflow benchmark set',
    metric: 'Teams starting a paid pilot per 10 completed interviews',
    counter: 'Verbal-interest teams that fail to start an actual pilot',
    costUnit: 'Per customer-segment decision'
  },
  '验证开源智能体的首个付费场景': {
    job: 'Validate the first paid workflow for an open-source AI agent',
    deliverable: 'One reproducible deployment and a verified acceptance log',
    input: 'A recurring task chosen by voluntary trial teams, permission boundaries and sanitized failure logs',
    ai: 'Reconstruct first-run steps per task to separate setup friction, output errors and lack of repeat need',
    approval: 'Team leads approve permissions and outputs; collect zero usage telemetry without explicit consent',
    feedback: 'Track first-run completion, 7-day independent reuse and paid deployment conversion by user cohort',
    partner: 'Developer tool platforms and registries',
    asset: 'Task-scoped configuration templates and acceptance fixtures',
    metric: '7-day independent reuse rate after first completed task',
    counter: 'Unauthorized data access attempts',
    costUnit: 'Per team completing acceptance'
  },
  '为创始人比较可试行的商业化路径': {
    job: 'Compare testable commercialization paths for startup founders',
    deliverable: 'A cited commercial strategy brief with 90-day validation gates',
    input: 'Public company profiles, funding disclosures, pricing pages and founder resource constraints',
    ai: 'Cite primary product and funding sources to compare service, partner and product routes while separating facts from hypotheses',
    approval: 'Founders verify citations, budget and stop rules before launching any pilot',
    feedback: 'Test each route’s assumptions against live customer interviews and paid trial orders',
    partner: 'Startup accelerators and venture studios',
    asset: 'Stage- and sector-indexed commercialization validation cases',
    metric: 'Research hours per verified strategy brief',
    counter: 'Uncited claims or conflation of facts with assumptions',
    costUnit: 'Per reviewed strategy brief'
  },
  '每周跟踪竞品的产品与融资变化': {
    job: 'Track weekly competitor product and funding changes',
    deliverable: 'A source-linked weekly competitor & funding change digest',
    input: 'Target watchlist, historical product-page snapshots and public funding announcements',
    ai: 'Diff product claims per company, verify funding rounds, merge duplicate press coverage and link primary sources',
    approval: 'Analysts confirm legal entity identity, event dates and primary URLs before publishing',
    feedback: 'Add reader-flagged entity mismatches and missed updates to next week’s verification checklist',
    partner: 'Venture intelligence platforms',
    asset: 'Entity- and date-deduplicated product & financing event ledger',
    metric: 'Verification hours per weekly digest',
    counter: 'Misattributed entities, double-counted rounds or uncited items',
    costUnit: 'Per verified weekly digest'
  },
  '复核电商售后退款申请': {
    job: 'Review e-commerce post-purchase refund requests',
    deliverable: 'An order-cited refund recommendation slip for supervisor sign-off',
    input: 'Redacted order history, store return policy and prior support tickets',
    ai: 'Sum prior refunds on the same order, cite applicable policy clauses and flag items requiring manual approval',
    approval: 'A support lead approves the refund amount before any payout executes',
    feedback: 'Turn supervisor overrides into regression test orders',
    partner: 'Helpdesk and e-commerce system integrators',
    asset: 'Return-reason exception benchmark set',
    metric: 'Manual review minutes per refund request',
    counter: 'Incorrect refunds or unauthorized payouts',
    costUnit: 'Per reviewed refund slip'
  },
  '比对合同与公司条款范本': {
    job: 'Compare incoming contracts against company playbook clauses',
    deliverable: 'A page-cited clause deviation schedule',
    input: 'Redacted contracts, approved clause templates and fallback rules',
    ai: 'Check clauses line by line against approved standards, flagging missing provisions, deviations and page locations',
    approval: 'Legal counsel reviews and approves redlines before external circulation',
    feedback: 'Log counsel overrides by clause category',
    partner: 'Contract lifecycle management (CLM) integrators',
    asset: 'Clause-indexed deviation and fallback library',
    metric: 'First-pass review minutes per contract',
    counter: 'Missed high-risk clauses caught during counsel review',
    costUnit: 'Per counsel-reviewed contract'
  },
  '复核合并请求中的代码变更': {
    job: 'Review pull request code changes against team rules',
    deliverable: 'A line-cited review checklist with reproduction steps',
    input: 'Code diffs, repository conventions and existing CI test output',
    ai: 'Match diff hunks against directory-scoped rules, cite exact lines and suggest missing test cases',
    approval: 'Repository maintainers verify findings before merging',
    feedback: 'Convert false positives and missed bugs into repository regression fixtures',
    partner: 'Git hosting and CI/CD platform integrators',
    asset: 'Rule-scoped defect and false-positive benchmark suite',
    metric: 'Maintainer review minutes per merge request',
    counter: 'Post-merge escaped defects or reopened threads',
    costUnit: 'Per reviewed merge request'
  },
  '核对供应商发票与采购入库记录': {
    job: 'Match supplier invoices against purchase orders and receipts',
    deliverable: 'A three-way discrepancy schedule linked to invoice lines',
    input: 'Redacted invoices, purchase orders and receiving logs',
    ai: 'Extract invoice numbers and line items, checking quantities, unit prices and duplicate billing signals',
    approval: 'AP accountants confirm discrepancies before ledger posting; payments require separate approval',
    feedback: 'Log field extraction fixes by vendor template',
    partner: 'ERP and accounting software implementers',
    asset: 'Template-indexed three-way match exception set',
    metric: 'Verification minutes per invoice',
    counter: 'Duplicate postings or missed line discrepancies',
    costUnit: 'Per verified invoice'
  },
  '整理门诊记录供接诊医生核对': {
    job: 'Draft clinical encounter notes for physician verification',
    deliverable: 'A source-linked clinical note draft',
    input: 'Consented, de-identified encounter transcripts and specialty note templates',
    ai: 'Map verbatim statements to template sections, flag omissions or contradictions, and never infer diagnoses',
    approval: 'Attending physicians verify and sign every section before filing',
    feedback: 'Retest only on consented, de-identified physician edits',
    partner: 'EHR system integrators',
    asset: 'De-identified clinical field-omission test set',
    metric: 'Charting and review minutes per encounter',
    counter: 'Unsupported claims or omitted critical clinical fields',
    costUnit: 'Per physician-verified draft'
  },
  '把需求拆成可验收的代码改动': {
    job: 'Turn engineering specs into verifiable code changes',
    deliverable: 'A draft patch with reproducible test steps',
    input: 'Redacted specifications, affected interfaces and existing test suite',
    ai: 'Locate affected interfaces and draft minimal diffs with verification commands',
    approval: 'Maintainers verify passing tests before merging',
    feedback: 'Convert rejected patches into regression test cases',
    partner: 'Developer tool integrators',
    asset: 'Interface-indexed failure regression suite',
    metric: 'Human review minutes per patch',
    counter: 'Post-merge rollbacks',
    costUnit: 'Per accepted patch'
  },
  '给客服工单分类并分派处理队列': {
    job: 'Triage support tickets and route them to owning queues',
    deliverable: 'A routed ticket with rationale and draft reply',
    input: 'Redacted tickets, queue ownership rules and SLA targets',
    ai: 'Extract customer intent, suggest priority and queue, and flag SLA risk',
    approval: 'Support agents confirm routing; supervisors handle disputed tickets',
    feedback: 'Use manual reassignments to refine routing rules',
    partner: 'Helpdesk system integrators',
    asset: 'Misroute-labeled ticket evaluation set',
    metric: 'Minutes to first confirmed queue assignment',
    counter: 'Misrouted or unescalated tickets',
    costUnit: 'Per confirmed routed ticket'
  },
  '整理已获联系许可的销售线索': {
    job: 'Prepare opted-in sales leads with sourced follow-ups',
    deliverable: 'A prioritized follow-up brief with buyer requirement citations',
    input: 'Authorized call notes, deal stages and opt-out records',
    ai: 'Exclude opted-out contacts, extract stated needs and draft follow-up questions',
    approval: 'Sales reps verify contact permission and message copy before sending',
    feedback: 'Calibrate qualification rules against meeting outcomes',
    partner: 'CRM implementation partners',
    asset: 'Outcome-labeled opportunity evidence library',
    metric: 'Prep minutes per qualified lead',
    counter: 'Unwanted or duplicate outreach touches',
    costUnit: 'Per verified lead brief'
  },
  '接听预约来电并核对可用时段': {
    job: 'Handle inbound booking calls and verify open slots',
    deliverable: 'A draft booking slip with caller confirmation points',
    input: 'Consented inbound calls, business hours and live slot inventory',
    ai: 'Capture requested service and time, read back open slots and transfer conflicts to staff',
    approval: 'Commit bookings only after caller confirmation and calendar lock',
    feedback: 'Add de-identified rescheduling failures to the call test suite',
    partner: 'Telephony and scheduling system integrators',
    asset: 'Time-ambiguity and handoff call evaluation set',
    metric: 'Staff handling seconds per booking',
    counter: 'Wrong or duplicate bookings',
    costUnit: 'Per confirmed booking'
  },
  '核对模型升级对线上任务的影响': {
    job: 'Evaluate model upgrades against production task baselines',
    deliverable: 'A version comparison report with failure cases',
    input: 'Redacted request samples, reference answers and latency SLAs',
    ai: 'Replay identical requests offline to compare errors, latency and token usage',
    approval: 'Platform leads verify rollback plans before switching versions',
    feedback: 'Add newly discovered failure modes to pre-release gates',
    partner: 'Model hosting and MLOps platform providers',
    asset: 'Task-and-version regression benchmark suite',
    metric: 'Inference cost per 1,000 passing requests',
    counter: 'Critical task failures or SLA timeouts',
    costUnit: 'Per 1,000 passing requests'
  },
  '追踪竞品的产品与价格变化': {
    job: 'Track competitor product and pricing changes',
    deliverable: 'A before-and-after cited competitor change brief',
    input: 'Authorized product pages, pricing pages and historical snapshots',
    ai: 'Diff page versions to extract concrete feature or plan changes and effective dates',
    approval: 'Analysts verify primary URLs and plan tiers before publishing',
    feedback: 'Mark cosmetic redesigns and temporary promos as exclusions',
    partner: 'Market intelligence platform providers',
    asset: 'Product-and-date indexed verifiable change archive',
    metric: 'Verification minutes per reported change',
    counter: 'False-positive or missed material changes',
    costUnit: 'Per verified product change'
  },
  '核对银行流水和总账差异': {
    job: 'Reconcile bank statements against general ledger entries',
    deliverable: 'An unmatched discrepancy schedule citing both voucher IDs',
    input: 'Redacted bank statements, ledger lines and matching rules',
    ai: 'Match amounts, dates and vouchers while flagging one-to-many and unmatched items',
    approval: 'Accountants inspect source vouchers before posting adjustments',
    feedback: 'Label false matches by adjustment reason',
    partner: 'Accounting software implementation partners',
    asset: 'Split-payment and cross-period discrepancy benchmark',
    metric: 'Reconciliation minutes per statement batch',
    counter: 'Incorrectly cleared entries',
    costUnit: 'Per reconciled transaction'
  },
  '按品牌规范制作渠道内容初稿': {
    job: 'Draft channel content variants against brand guidelines',
    deliverable: 'Multi-channel copy drafts with asset citations',
    input: 'Licensed assets, product fact sheets and channel rules',
    ai: 'Adapt copy per channel while citing claim sources and evidence gaps',
    approval: 'Brand editors verify asset rights and claims before publishing',
    feedback: 'Record rejection reasons and final approved phrasing',
    partner: 'Digital asset management (DAM) platform providers',
    asset: 'Approved phrasing and rejection benchmark library',
    metric: 'Revision rounds per approved asset',
    counter: 'Unlicensed assets or unsubstantiated claims',
    costUnit: 'Per approved content asset'
  },
  '核对跨部门流程的交接材料': {
    job: 'Verify cross-team workflow handoff packets',
    deliverable: 'A handoff slip naming missing items and next owner',
    input: 'Redacted request forms, process checklists and role permissions',
    ai: 'Check required fields, flag missing or duplicate items and identify the receiving role',
    approval: 'Receiving owners confirm completeness before advancing the workflow',
    feedback: 'Add rejection reasons to the next checklist revision',
    partner: 'Workflow management software implementers',
    asset: 'Stage-indexed handoff rejection benchmark',
    metric: 'Verification minutes per handoff',
    counter: 'Incomplete approvals or unauthorized transitions',
    costUnit: 'Per accepted handoff packet'
  },
  '根据作业错因准备分层练习': {
    job: 'Prepare leveled practice sheets from student error patterns',
    deliverable: 'A practice worksheet with error explanations',
    input: 'Anonymized homework samples, syllabus goals and grading rubrics',
    ai: 'Cluster recurring misconceptions and draft targeted exercises with hints',
    approval: 'Teachers verify problems and answer keys before assigning to students',
    feedback: 'Update the item bank from teacher edits and retest results',
    partner: 'Learning platform service providers',
    asset: 'Concept-and-misconception aligned exercise bank',
    metric: 'Teacher prep minutes per practice sheet',
    counter: 'Answer-key errors or off-syllabus items',
    costUnit: 'Per teacher-approved worksheet'
  },
  '确认一个反复出现且有人验收的任务': {
    job: 'Confirm one recurring workflow task with an explicit reviewer',
    deliverable: 'A trial worksheet specifying inputs, acceptance criteria and exceptions',
    input: 'Authorized redacted samples and owner acceptance notes',
    ai: 'Organize repeatable steps and flag missing inputs or unverified assumptions',
    approval: 'Run on synthetic/redacted samples only until the owner confirms task boundaries',
    feedback: 'Log rejection reasons and unresolved conditions item by item',
    partner: 'Vertical service providers already inside the workflow',
    asset: 'Owner-verified acceptance sample set',
    metric: 'Manual minutes per trial run',
    counter: 'Omitted acceptance requirements',
    costUnit: 'Per confirmed trial deliverable'
  },
  '为接口变更补齐自动化测试': {
    job: 'Generate automated regression tests for API changes',
    deliverable: 'A runnable test bundle with expected results and logs',
    input: 'API contracts, redacted payloads and coverage records',
    ai: 'List uncovered edge cases and execute generated tests inside an isolated sandbox',
    approval: 'QA leads verify expected assertions before adding to CI',
    feedback: 'Turn escaped regressions into permanent reproduction fixtures',
    partner: 'Software testing platform integrators',
    asset: 'API-versioned boundary test library',
    metric: 'Authoring minutes per accepted test case',
    counter: 'False test failures or escaped regressions',
    costUnit: 'Per accepted test case'
  },
  '核对保险理赔申请的材料完整性': {
    job: 'Verify completeness of insurance claim packets',
    deliverable: 'A source-cited missing-document checklist',
    input: 'Redacted claim submissions, policy versions and document rules',
    ai: 'Check submissions against policy requirements and flag missing files or date conflicts without deciding coverage',
    approval: 'Claims specialists verify missing items before notifying claimants',
    feedback: 'Track false missing-doc requests and repeat follow-ups',
    partner: 'Insurance claims system implementers',
    asset: 'Policy-versioned missing-document benchmark',
    metric: 'Initial review minutes per claim packet',
    counter: 'Erroneous document requests or missed items',
    costUnit: 'Per verified claim submission'
  },
  '核查信贷申请材料中的字段差异': {
    job: 'Cross-check lending application fields against supporting records',
    deliverable: 'A voucher-cited field discrepancy checklist',
    input: 'Redacted application forms, authorized supporting statements and field rules',
    ai: 'Compare amounts and dates across documents without making underwriting decisions',
    approval: 'Authorized underwriters verify discrepancies and conduct independent credit review',
    feedback: 'Log field-level false alarms and missed mismatches',
    partner: 'Loan origination system implementers',
    asset: 'Document-typed field verification benchmark',
    metric: 'Document verification minutes per application',
    counter: 'Misaligned or missed critical field discrepancies',
    costUnit: 'Per verified application packet'
  },
  '为诉讼团队梳理案件证据时间线': {
    job: 'Build source-cited case chronologies for litigation teams',
    deliverable: 'An event table citing dossier page numbers and disputed claims',
    input: 'Authorized redacted case files, exhibit indexes and matter IDs',
    ai: 'Extract dated events while preserving conflicting accounts and exact citations',
    approval: 'Handling counsel verifies original exhibits before citing any event',
    feedback: 'Add mis-citations and timeline conflicts to the dossier benchmark',
    partner: 'Legal matter management implementers',
    asset: 'Exhibit-typed citation accuracy test set',
    metric: 'Preparation minutes per case dossier',
    counter: 'Mis-cited exhibits or omitted contradictions',
    costUnit: 'Per counsel-verified chronology'
  },
  '按员工权限检索企业内部资料': {
    job: 'Retrieve internal documents strictly within employee permissions',
    deliverable: 'A draft answer citing source passages and document versions',
    input: 'Authorized indexed documents, access-control lists and version manifests',
    ai: 'Filter by user ACLs first, cite verbatim passages and escalate conflicting versions',
    approval: 'Document owners resolve conflicts; unauthorized files are never surfaced',
    feedback: 'Add redacted mis-citations and abstention cases to retrieval benchmarks',
    partner: 'Enterprise document platform integrators',
    asset: 'Role-and-version stratified Q&A evaluation set',
    metric: 'Lookup minutes per cited answer',
    counter: 'ACL leaks or citations to superseded versions',
    costUnit: 'Per permission-verified cited answer'
  },
  '将授权录音整理成可回听的文字记录': {
    job: 'Transcribe consented recordings into time-linked transcripts',
    deliverable: 'A timestamped transcript flagging uncertain terms',
    input: 'Consented audio recordings, domain glossaries and speaker labels',
    ai: 'Segment speech by speaker while flagging overlapping audio and uncertain numbers',
    approval: 'Proofreaders replay critical clips and redact sensitive details before sharing',
    feedback: 'Turn permitted proofreading fixes into glossary benchmarks',
    partner: 'Meeting and recording platform integrators',
    asset: 'Noise-and-jargon stratified transcription test set',
    metric: 'Proofreading minutes per audio hour',
    counter: 'Mis-transcribed critical numbers or proper nouns',
    costUnit: 'Per proofread audio hour'
  },
  '受理客服来电并转交负责队列': {
    job: 'Triage inbound support calls and hand off to owning queues',
    deliverable: 'A handoff note summarizing caller intent and open items',
    input: 'Consented inbound calls, service scope and escalation rules',
    ai: 'Read back caller intent, summarize steps already tried and escalate disputes to agents',
    approval: 'Live agents verify caller identity before disclosing account details',
    feedback: 'Use de-identified handoff errors to refine intent routing',
    partner: 'Contact-center system integrators',
    asset: 'Cross-queue transfer and ambiguous-call test set',
    metric: 'Human wrap-up seconds per call',
    counter: 'Wrong-queue transfers or unauthorized disclosures',
    costUnit: 'Per completed call handoff'
  },
  '将获批脚本制作成多语种配音': {
    job: 'Produce multilingual voiceovers from approved scripts',
    deliverable: 'A line-aligned dubbing proof with voice license records',
    input: 'Approved scripts, licensed voice profiles and pronunciation lexicons',
    ai: 'Synthesize audio sentence by sentence while flagging proper-noun pronunciation and timing drift',
    approval: 'Producers verify voice-license scope and line-by-line audio before release',
    feedback: 'Write retake reasons and approved pronunciations back into the lexicon',
    partner: 'Media production platform providers',
    asset: 'Multilingual proper-noun pronunciation benchmark',
    metric: 'Proofing minutes per finished audio minute',
    counter: 'Mispronounced or out-of-license audio segments',
    costUnit: 'Per approved audio minute'
  },
  '核对餐厅来电点餐内容': {
    job: 'Verify inbound restaurant phone orders',
    deliverable: 'A pending order ticket listing items, quantities and notes',
    input: 'Consented phone calls, daily menus and sold-out lists',
    ai: 'Match menu items and modifiers, read back the order and transfer allergy or out-of-stock requests to staff',
    approval: 'Submit orders only after caller confirmation and staff review of special requests',
    feedback: 'Turn de-identified order corrections into multi-turn ordering tests',
    partner: 'Restaurant POS system integrators',
    asset: 'Menu-ambiguity and order-modification test set',
    metric: 'Staff phone seconds per order',
    counter: 'Wrong orders or missed allergy/special requests',
    costUnit: 'Per verified restaurant order'
  },
  '复核病历与结算编码的一致性': {
    job: 'Audit consistency between clinical charts and billing codes',
    deliverable: 'A chart-cited coding query table',
    input: 'Consented de-identified charts, assigned codes and coding rule versions',
    ai: 'Locate supporting chart text and flag evidence gaps or rule-version mismatches',
    approval: 'Certified coders verify findings and physicians confirm clinical questions before submission',
    feedback: 'Archive de-identified recoding rationales by rule version',
    partner: 'Hospital billing system implementers',
    asset: 'Rule-versioned coding discrepancy benchmark',
    metric: 'Review minutes per coded encounter',
    counter: 'Unsupported codes or missed discrepancies',
    costUnit: 'Per verified coded record'
  },
  '核对门诊预约和改约请求': {
    job: 'Verify outpatient appointment bookings and reschedule requests',
    deliverable: 'A pending appointment slip with open time options',
    input: 'Authorized scheduling requests, clinic rosters and rescheduling rules',
    ai: 'Match open slots, flag schedule conflicts and route medical questions to clinical staff',
    approval: 'Scheduling coordinators verify patient identity and confirmation before changing slots',
    feedback: 'Update slot-matching rules from de-identified rescheduling fixes',
    partner: 'Clinic scheduling system implementers',
    asset: 'Conflict-typed rescheduling benchmark set',
    metric: 'Handling minutes per appointment request',
    counter: 'Misbookings or patient-privacy disclosures',
    costUnit: 'Per confirmed appointment'
  },
  '核对创业公司的融资轮次': {
    job: 'Verify startup funding round disclosures',
    deliverable: 'A dated funding event ledger linked to primary announcements',
    input: 'Public funding press releases, company identifiers and verified prior rounds',
    ai: 'Match legal entities, separate single rounds from cumulative totals and flag conflicts',
    approval: 'Analysts verify entity identity, currency and primary announcement before publishing',
    feedback: 'Add homonym collisions and duplicate coverage to verification fixtures',
    partner: 'Venture data platform providers',
    asset: 'Entity-and-round deduplicated announcement index',
    metric: 'Verification minutes per funding round',
    counter: 'Misattributed entities or double-counted rounds',
    costUnit: 'Per verified funding event'
  },
  '将用户访谈整理成可追溯的需求证据': {
    job: 'Synthesize user interviews into traceable requirement evidence',
    deliverable: 'A requirement matrix citing verbatim quotes and counterexamples',
    input: 'Consented de-identified interview transcripts and research questions',
    ai: 'Cluster verbatim quotes by workflow task while flagging dissenting views and evidence gaps',
    approval: 'Research leads inspect original transcripts before recording product conclusions',
    feedback: 'Log misclassifications and missed counterexamples from human review',
    partner: 'User research platform providers',
    asset: 'Consented requirement-tag and counterexample set',
    metric: 'Synthesis minutes per interview',
    counter: 'Out-of-context or unsupported conclusions',
    costUnit: 'Per verified interview synthesis'
  },
  '在用户访谈前演练产品使用情境': {
    job: 'Rehearse product usage scenarios ahead of live user interviews',
    deliverable: 'An interview guide separating simulated hypotheses from live evidence',
    input: 'Product prototypes, task instructions and user assumptions to test',
    ai: 'Walk through task steps under stated assumptions to surface confusing steps and follow-up probes',
    approval: 'Researchers validate conclusions only after gathering live interview evidence',
    feedback: 'Compare simulated expectations against live observations to log bias',
    partner: 'Prototyping and user-research platform providers',
    asset: 'Live-verified usage scenario benchmark',
    metric: 'Prep minutes per live interview',
    counter: 'Instances where simulated outputs are cited as real feedback',
    costUnit: 'Per approved interview guide'
  },
  '把工业询价单整理成可审批的报价': {
    job: 'Turn industrial RFQs into review-ready sales quotes',
    deliverable: 'A draft quote citing part numbers, stock levels and price sheets',
    input: 'Customer RFQs, authorized price books and inventory snapshots',
    ai: 'Match SKUs and units, check stock against requested quantities and flag custom-quote lines',
    approval: 'Sales managers approve discounts and lead times before sending quotes',
    feedback: 'Refine SKU matching from manual substitutions and price overrides',
    partner: 'Industrial distribution quoting integrators',
    asset: 'Part-alias and unit-conversion exception library',
    metric: 'Prep minutes per RFQ quote',
    counter: 'Mispriced or wrong-lead-time line items',
    costUnit: 'Per approved sales quote'
  },
  '核验停车场进出车辆并分流放行异常': {
    job: 'Verify parking-lot vehicle entries and triage gate exceptions',
    deliverable: 'A vehicle verification log with timestamps and exception reasons',
    input: 'Authorized anonymized vehicle captures, gate logs and access rules',
    ai: 'Match vehicle entries/exits and flag occlusions, plate conflicts or duplicate entries',
    approval: 'Existing gate rules govern barrier release while remote operators verify exceptions',
    feedback: 'Retest on anonymized misreads and operator overrides',
    partner: 'Parking gate and access-control integrators',
    asset: 'Lighting-and-occlusion stratified vehicle recognition benchmark',
    metric: 'Operator intervention minutes per 100 passages',
    counter: 'Erroneous releases or false blocks',
    costUnit: 'Per verified vehicle passage'
  },
  '排查仓库拣货与发运差异': {
    job: 'Audit warehouse order-picking and shipping discrepancies',
    deliverable: 'An exception manifest citing bin locations and scan logs',
    input: 'Redacted order lines, pick-scan logs and inventory snapshots',
    ai: 'Compare SKUs and quantities line by line to locate short picks, double picks and misplacements',
    approval: 'Warehouse leads recount flagged items before releasing shipments',
    feedback: 'Calibrate exception categories from physical recount results',
    partner: 'Warehouse management system (WMS) integrators',
    asset: 'Bin-and-error indexed recount benchmark',
    metric: 'Recount minutes per outbound batch',
    counter: 'Mis-shipped or short-shipped orders',
    costUnit: 'Per verified outbound batch'
  },
  '整理面试记录中需要追问的事实': {
    job: 'Extract factual follow-up questions from recruiting notes',
    deliverable: 'A source-cited follow-up interview guide',
    input: 'Consented redacted interview notes and role task descriptions',
    ai: 'Map stated experience to job tasks and flag missing evidence without ranking candidates',
    approval: 'Hiring managers verify notes and make all hiring progression decisions independently',
    feedback: 'Update follow-up templates from interviewer corrections',
    partner: 'Applicant tracking system (ATS) implementers',
    asset: 'Task-aligned factual follow-up question bank',
    metric: 'Prep minutes per candidate debrief',
    counter: 'Unsupported inferences or improper use of sensitive attributes',
    costUnit: 'Per approved follow-up guide'
  },
  '将长视频剪成适配渠道的短片': {
    job: 'Cut long-form footage into channel-ready short clips',
    deliverable: 'A rough-cut clip citing source timecodes with synced captions',
    input: 'Licensed source footage, brand rules and channel duration caps',
    ai: 'Locate target segments, assemble shots by timecode and align captions',
    approval: 'Producers verify rights, context fidelity and captions before publishing',
    feedback: 'Log trimmed segments and rework causes',
    partner: 'Video editing platform integrators',
    asset: 'Shot-and-channel indexed editing benchmark set',
    metric: 'Editing hours per finished video minute',
    counter: 'Misaligned captions or out-of-context cuts',
    costUnit: 'Per approved finished video minute'
  },
  '给口语练习准备针对性反馈': {
    job: 'Prepare targeted feedback cards for spoken-language practice',
    deliverable: 'A speaking practice card linked to replay clips',
    input: 'Consented practice recordings, model sentences and learning objectives',
    ai: 'Align recordings against model phrases, flag segments to replay and generate shadowing drills',
    approval: 'Instructors verify pronunciation tips before sending to learners',
    feedback: 'Add teacher-corrected misjudgments to the speaking evaluation set',
    partner: 'Language learning platform providers',
    asset: 'Phoneme-and-difficulty indexed shadowing drill bank',
    metric: 'Teacher prep minutes per feedback card',
    counter: 'Incorrect pronunciation correction prompts',
    costUnit: 'Per instructor-approved practice card'
  }
}

function playbookEnFor(sector: Sector, zhBook: FounderPlaybook): EnPlaybook {
  if (Object.hasOwn(PLAYBOOKS_EN, zhBook.job)) return PLAYBOOKS_EN[zhBook.job]
  const sectorLabel = SECTOR_LABELS_EN[sector] || 'target workflow'
  return {
    job: `Deliver a verifiable ${sectorLabel.toLowerCase()} workflow step`,
    deliverable: `A source-cited ${sectorLabel.toLowerCase()} review packet with clear acceptance criteria`,
    input: 'Authorized, de-identified workflow samples and buyer acceptance rules',
    ai: 'Extract structured fields, cite primary records and flag exceptions before execution',
    approval: 'A qualified human owner verifies exceptions and approves high-impact actions',
    feedback: 'Convert human corrections and rejected outputs into regression test cases',
    partner: `${sectorLabel} workflow integrators and service partners`,
    asset: `Verified ${sectorLabel.toLowerCase()} exception benchmark set`,
    metric: 'Human review minutes per accepted deliverable',
    counter: 'Missed exceptions or unauthorized actions',
    costUnit: 'Per verified deliverable'
  }
}

const TRENDS_EN: Record<string, { title: string; observation: string; scenario: string; implication: string; watch: string }> = {
  'agent-discovery': {
    title: 'Does listing in an agent directory drive repeat usage?',
    observation: 'The Model Context Protocol project launched an MCP Registry preview offering a public server directory and client discovery API.',
    scenario: 'Over the next 12–24 months, public registries may lower discovery friction while first-task completion still stalls on auth and configuration.',
    implication: 'If your product exposes an MCP server, compare cohorts arriving from a registry versus your docs on the exact same task and check 7-day reuse.',
    watch: 'Track first-task completion, 7-day independent reuse and support hours per channel. Fix onboarding before scaling directory listings if installs do not reuse.'
  },
  'voice-translation': {
    title: 'Which step of cross-language calls should you test first?',
    observation: 'OpenAI introduced GPT-Realtime-Translate listing 70+ input languages and 13 output languages.',
    scenario: 'Over the next 12–24 months, cross-border support teams may use live translation to triage inbound calls on supported language pairs.',
    implication: 'Pick one language pair, test call classification on consented redacted recordings, and route order numbers, payouts or reschedules to human verification.',
    watch: 'Measure misrouting rate and repeat explanation time after handoff per language pair; show live captions to agents only if total handle time rises.'
  },
  'on-device': {
    title: 'Can field capture finish when connectivity drops?',
    observation: 'Google introduced Gemma 4 E2B and E4B for mobile devices with image and audio input running offline on-device.',
    scenario: 'Over the next 12–24 months, offline multimodal capture on standard phones could become a standalone paid workflow for field teams.',
    implication: 'Test airplane-mode capture on a customer’s baseline phone using one photo and one voice note, comparing total time against their current form.',
    watch: 'Compare completion time, missing fields and battery drain per record; stick to offline capture + synced review if field staff must re-enter data.'
  },
  'work-trials': {
    title: 'Which tasks are missing from self-selected pilots?',
    observation: 'METR’s developer uplift update reported that participants skipped tasks they disliked doing without AI, limiting speedup estimates.',
    scenario: 'Over the next 12–24 months, buyers measuring whole-team ROI will discount cherry-picked demos at renewal.',
    implication: 'Register a full week of incoming team tasks before the pilot, stratify by difficulty, and log skipped, abandoned and reworked items.',
    watch: 'Audit task inclusion rate and total accepted hours per cohort; narrow your pricing claim if time savings only hold on self-selected tasks.'
  },
  'tool-interop': {
    title: 'How long does the second customer integration take?',
    observation: 'The MCP tool specification standardizes listing and invoking tools and recommends preserving human denial of tool calls without mandating UI.',
    scenario: 'Over the next 12–24 months, standardized tool protocols may shift integration cost toward schema differences and permission boundaries.',
    implication: 'Run the same assistant across two sandbox systems to test read-only accounts, human rejection and duplicate submission handling.',
    watch: 'Log engineering hours and custom fields on the second integration; halt write access immediately if a rejected call still mutates state.'
  },
  repeatability: {
    title: 'Does a single demo pass repeat reliably every run?',
    observation: 'Anthropic’s agent evaluation guide distinguishes pass-at-least-once across attempts from succeeding consistently on every run.',
    scenario: 'Over the next 12–24 months, teams delegating recurring workflows will reject tools that only pass occasional live demos.',
    implication: 'Lock acceptance rules with the buyer, reset the sandbox on held-out tasks, and run each case three independent times checking side effects.',
    watch: 'Track pass@1 versus 3-of-3 consistency; keep human review in place and isolate flaky steps whenever the gap widens.'
  },
  'small-model-cost': {
    title: 'Can smaller models cut unit delivery cost without missed exceptions?',
    observation: 'GPT-5.4 nano launched at US$0.20 per million input tokens and US$1.25 per million output tokens.',
    scenario: 'Over the next 12–24 months, cheaper small models for routine steps will erode pricing power for thin generation wrappers.',
    implication: 'Benchmark an all-frontier pipeline against a small-model-first pipeline that escalates hard cases on the exact same redacted test set.',
    watch: 'Divide total cost (including retries, failures and human review) by accepted units; hold off switching if miss rates rise.'
  }
}

const IMPLICATIONS_EN: Record<string, string> = {
  'agent-discovery': ' Scale channel partnerships only after directory listings produce repeatable first runs; otherwise narrow to one high-frequency task.',
  repeatability: ' Bake deterministic repeatability and exception review directly into your acceptance SLA.',
  'work-trials': ' Include hard and abandoned tasks in your pilot baseline when buyers judge renewal on whole-team hours saved.',
  'voice-translation': ' Validate one language pair with a channel partner before expanding multilingual call coverage.',
  'tool-interop': ' Standard protocols make distribution access and feedback rights the real moat — secure both before building custom connectors.',
  'on-device': ' Trial offline field capture first if baseline devices run reliably; defer multi-device ports while cloud review is still required.',
  'small-model-cost': ' As raw token costs fall, compound defensibility through reusable acceptance rules and verified edge-case libraries.'
}

export function englishCompetitorCheck(query: string, brief: Brief, c: Company): { label: string; check: string; url?: string } {
  const site = hostOf(c.website)
  if (!site || !hostOf(c.source) || c.currentListing || c.inactiveListing) {
    return { label: 'Unverified', check: 'Verify the company website, active product and source date before comparing.' }
  }
  if (c.origin === 'wikidata' || c.slug.startsWith('wd-')) {
    return {
      label: 'Open-data lead',
      check: `Locate primary product documentation on ${site} and verify whether the same test input produces an auditable output.`
    }
  }
  if (c.origin === 'directory') {
    return {
      label: 'Directory lead',
      check: `Confirm active product scope on ${site} from its cohort profile, then test permissions and output on one shared sample.`
    }
  }
  const tasks = sharedTasks(brief.sector, query.normalize('NFKC'))
  const found = sharedTasks(brief.sector, c.summary)
  const overlap = tasks.filter(t => found.includes(t))
  const same = c.sector === brief.sector
  const label = same && tasks.length > 0 && overlap.length === tasks.length
    ? 'Same-task peer'
    : same && overlap.length
      ? 'Partial overlap'
      : 'Adjacent product'
  const profile = englishCompanyProfile(c)
  if (profile.check) {
    return { label, check: profile.check, ...(profile.url ? { url: profile.url } : {}) }
  }
  const needed = (tasks.filter(t => !found.includes(t)).map(t => THEME_LABELS_EN[t] || t).join(', ')
    || tasks.map(t => THEME_LABELS_EN[t] || t).join(', ')
    || 'the target workflow')
  const checks = [
    'measure end-to-end turnaround time and manual interventions.',
    'omit one required input field to verify whether it holds and requests missing data.',
    'submit the exact same request twice to check idempotency and duplicate charges.',
    'switch to a read-only account to confirm it halts cleanly with a clear permission notice.',
    'trigger an exception rule to inspect what evidence transfers to the human reviewer.',
    'have a second operator rerun the sample independently to measure rework.'
  ]
  const idx = Math.max(brief.matches.findIndex(m => m.company.slug === c.slug), 0)
  return { label, check: `Test ${site} on a shared sample for ${needed} and ${checks[idx % checks.length]}` }
}

export function englishBrief(query: string, brief: Brief): Brief {
  const [pos, wf, exp, piv] = ADVISOR_STRATEGIES_EN[brief.sector] || ADVISOR_STRATEGIES_EN.other
  const directPeer = brief.matches.find(({ kind, company }) =>
    kind === 'direct' && company.origin === 'curated' && !company.slug.startsWith('wd-'))
  const intro = directPeer
    ? `Benchmark against ${directPeer.company.name} on the same task first. `
    : brief.matches.length
      ? 'First verify whether candidate tools complete the exact same workflow. '
      : brief.sector !== 'other'
        ? 'Comparable catalog evidence is thin; validate buyer demand directly first. '
        : ''
  const qTasks = sharedTasks(brief.sector, query.normalize('NFKC'))
  const matches = brief.matches.map(m => {
    const prof = englishCompanyProfile(m.company)
    const cTasks = sharedTasks(m.company.sector, m.company.summary)
    const shared = qTasks.filter(t => cTasks.includes(t)).map(t => THEME_LABELS_EN[t] || t)
    const missing = qTasks.filter(t => !cTasks.includes(t)).map(t => THEME_LABELS_EN[t] || t)
    const sectorName = SECTOR_LABELS_EN[m.company.sector] || 'this sector'
    let reason = prof.check || ''
    if (!reason) {
      if (m.kind === 'direct') {
        reason = `Overlaps on ${shared.join(', ') || sectorName.toLowerCase()}`
          + (missing.length ? `; verify fit for ${missing.join(', ')}.` : '; compare target buyer and delivery model.')
      } else {
        reason = `Adjacent ${sectorName.toLowerCase()} profile${shared.length ? ` (${shared.join(', ')})` : ''}; verify whether buyers treat it as a direct substitute.`
      }
      if (m.company.origin !== 'curated') reason += ' Open-data lead — verify primary source.'
    }
    return {
      ...m,
      reason,
      company: { ...m.company, summary: prof.summary, round: translateRound(m.company.round) }
    }
  })
  return {
    ...brief,
    matches,
    strategy: { position: intro + pos, workflow: wf, experiment: exp, pivot: piv }
  }
}

export function englishFounderReport(query: string, brief: Brief, f: Founder, scope: string): Founder {
  const zhBook = founderPlaybook(brief.sector, query)
  const b = playbookEnFor(brief.sector, zhBook)
  const c = f.context
  const buyer = !c.buyerKnown || /\p{Script=Han}/u.test(c.buyer)
    ? DEFAULT_BUYERS_EN[brief.sector]
    : c.buyer
  const taskTitle = c.ready
    ? b.job
    : (THEME_LABELS_EN[c.task] || SECTOR_LABELS_EN[brief.sector] || 'Clarify workflow scope')
  const signals = c.signals.map(s => ({
    ...s,
    label: SIGNAL_LABELS_EN[s.key] || ' Stated constraint'
  }))
  const has = (k: string) => signals.some(s => s.key === k)
  const qTasks = sharedTasks(brief.sector, query.normalize('NFKC'))
  const questions: string[] = []
  if (!c.buyerKnown) questions.push('Who encounters this bottleneck most often, and who holds budget authority to approve a pilot?')
  if (!qTasks.length) questions.push('Walk through one recent example: what exact input arrives, and what accepted output must be delivered?')
  if (c.ready) {
    if (has('no-data')) questions.push('Without authorized customer records yet, can you demo on synthetic samples first and define data-permission terms?')
    if (has('cash')) questions.push('Who can sign off on a paid pilot, and how long do acceptance review and invoicing take relative to your runway target?')
    if (has('no-customers') || !has('customers')) questions.push('Where will you recruit the first buyer willing to walk through their live workflow?')
    else if (c.stage === 'selling' || c.stage === 'scale') questions.push('Which customer segment has renewed or bought twice, and what unit margin remains after delivery and support?')
    else questions.push('Which concrete outcome will current pilot users accept as proof to convert to paid?')
  } else if (!questions.length) {
    questions.push('Which specific customer role and recurring workflow do you want to solve?')
  }
  const context = { ...c, task: taskTitle, buyer, signals, questions: questions.slice(0, 3) }

  // Market translation
  const m = f.market
  const cleanScope = englishScope(scope)
  const sectorLabel = SECTOR_LABELS_EN[brief.sector]
  const scopeLabel = [cleanScope, sectorLabel, 'Curated profiles', brief.subject ? 'Excluding target company' : ''].filter(Boolean).join(' · ')
  const taskNames = qTasks.map(t => THEME_LABELS_EN[t] || t)
  const marketSummary = !qTasks.length
    ? 'Specify the target buyer and workflow task to compute comparable profile coverage and funding disclosure rates.'
    : !m.comparable
      ? `Across ${m.pool} curated ${sectorLabel.toLowerCase()} profiles in scope, 0 match all required workflow tags (${taskNames.join(', ')}).`
      : c.task === audienceTask
        ? `Across ${m.pool} curated ${sectorLabel.toLowerCase()} profiles, ${m.comparable} cover buyer simulation, user interviews or behavioral analytics, and ${m.knownFunding} disclose a verifiable funding round. Workflow adjacency does not imply direct substitutability.`
        : `Across ${m.pool} curated ${sectorLabel.toLowerCase()} profiles, ${m.comparable} match ${taskNames.join(' + ')}. ${m.knownFunding} disclose a traceable single funding round (${Number((m.knownFunding / m.comparable * 100).toFixed(1))}% sample disclosure rate).`
          + (m.partial != null ? ` Another ${m.partial} profiles match a subset of tasks.` : '')
  const marketLimitation = (m.checked ? 'Deduplicated historical snapshot by company domain. ' : 'Directory snapshot unavailable; deduplicated against curated profiles only. ')
    + (scope ? 'Companies filtered by cohort scope; operating events span all dates. ' : '')
    + 'Shared workflow tags do not prove direct substitutability. Cohort admission is not funding proof, and missing rounds do not imply zero funding.'
  const marketSignals = m.signals.map(s => {
    const companyName = s.title.split(' · ')[0]
    if (s.title.endsWith('融资披露')) {
      const amount = s.detail.match(/([\d,]+)\s*美元/)?.[1]
      return { ...s, title: `${companyName} · Funding disclosure`, detail: amount ? `Publicly disclosed single-round financing of US$${amount}.` : 'Publicly disclosed financing round.' }
    }
    if (s.title.endsWith('机构档案核对')) {
      const batch = s.detail.match(/(YC|a16z Speedrun)\s+([A-Z0-9]+)/)
      return { ...s, title: `${companyName} · Cohort profile check`, detail: `${batch ? `${batch[1]} ${batch[2]} listing.` : 'Verified cohort profile.'} Date reflects directory verification.` }
    }
    const stub = brief.matches.find(x => x.company.name === companyName)?.company
    const detailEn = stub ? englishCompanyProfile(stub).summary : (!/\p{Script=Han}/u.test(s.detail) ? s.detail : `Verified product/activity record as of ${s.date}. Open the linked source to inspect full details.`)
    return {
      ...s,
      title: s.title.endsWith('业务动态') ? `${companyName} · Operating update` : `${companyName} · Product source check`,
      detail: detailEn
    }
  })
  const market = { ...m, scope: scopeLabel, summary: marketSummary, limitation: marketLimitation, signals: marketSignals }

  if (!context.ready) {
    return {
      ...f,
      context,
      market,
      trends: [],
      paths: [],
      choices: [],
      design: { input: b.input, ai: b.ai, approval: b.approval, feedback: b.feedback },
      economics: { unit: b.costUnit, formula: 'Unit contribution = Net price per unit − Model & tool cost − Human review labor', metric: b.metric, counter: b.counter },
      headline: context.buyerKnown ? 'Pick one concrete workflow bottleneck first' : 'Clarify who pays and for which exact task',
      conclusion: context.buyerKnown
        ? `You want to serve ${buyer}. Start from the last task they spent money or overtime on and isolate the most error-prone step.`
        : 'Add a concrete target buyer, recurring workflow task, and how they handle it today.',
      unknown: 'Route ranking and market sizing are paused until workflow scope is specified.'
    }
  }

  const trends = f.trends.map(t => {
    const tr = TRENDS_EN[t.id]
    return tr ? { ...t, ...tr } : t
  })

  const dataBoundary = has('no-data')
    ? 'Demonstrate on synthetic samples first and obtain written authorization before touching live records.'
    : has('trust')
      ? 'Confirm data-handling boundaries first and test de-identified records inside an approved environment.'
      : 'Use only authorized, de-identified samples.'
  const baseline = brief.matches.find(x => x.kind === 'direct' && x.company.origin === 'curated')
  const compare = baseline
    ? `benchmark side by side against ${baseline.company.name} on the exact same sample`
    : 'run a blind comparison against the buyer’s current manual workflow'
  const gate = `Compare ${b.metric.toLowerCase()} on identical samples while auditing ${b.counter.toLowerCase()}; pause automation immediately on any critical error.`
  const periods = ['Days 1–14', 'Days 15–45', 'Days 46–90']
  const steps = (...rows: [string, string][]) => rows.map(([action, g], i) => ({ period: periods[i], action, gate: g }))

  const pathTitles: Record<RouteId, string> = {
    service: 'Start with a paid pilot service',
    partner: 'Embed into an existing channel',
    product: 'Ship a focused standalone product'
  }

  const byOrig = new Map(f.paths.map(p => [p.id, p]))
  const paths: Path[] = [
    {
      id: 'service',
      title: pathTitles.service,
      offer: `Deliver ${b.deliverable.toLowerCase()} for ${buyer}, priced and accepted per batch.`,
      why: `Keep a human reviewer in the loop on "${b.job.toLowerCase()}" so you verify what buyers actually pay for before automating the highest-rework step.` + (IMPLICATIONS_EN[byOrig.get('service')?.trendId || ''] || ''),
      tradeoff: 'Lowest upfront engineering cost, but marginal labor scales with each client and quality depends on reviewer discipline.',
      milestones: steps(
        [`Interview 5 practitioners, reconstruct their most recent task and baseline handle time. ${dataBoundary}`, 'At least 2 agree to share sample cases and name the budget owner.'],
        [`Deliver ${b.deliverable.toLowerCase()} across 20 cases and ${compare}. Log tool spend, review minutes and rework.`, `Close at least 1 paid pilot order. ${gate}`],
        [`Repeat delivery on a second batch, turn recurring fixes into your ${b.asset.toLowerCase()}, and recalculate unit contribution.`, 'At least 1 client makes a repeat purchase with positive unit contribution after review labor.']
      ),
      stop: 'Pause hiring or custom scope if two consecutive batches require bespoke rewrites or zero repeat purchases; test a channel partner if reaching budget owners is the bottleneck.',
      moveTo: byOrig.get('service')?.moveTo || 'partner',
      trendId: byOrig.get('service')?.trendId || '',
      ...(byOrig.get('service')?.aiNote ? { aiNote: byOrig.get('service')?.aiNote } : {})
    },
    {
      id: 'partner',
      title: pathTitles.partner,
      offer: `Deliver ${b.deliverable.toLowerCase()} inside existing workflows via ${b.partner.toLowerCase()}, settling on verified usage and revenue share.`,
      why: (m.comparable > 0
        ? 'Comparable workflow tools exist; testing inside the buyer’s current workspace checks whether distribution lowers switching friction.'
        : 'Observe where buyers already trigger and sign off on this workflow to validate recurring demand through an established entry point.')
        + (IMPLICATIONS_EN[byOrig.get('partner')?.trendId || ''] || ''),
      tradeoff: 'Faster access to active users, but the partner controls distribution, release cadence, API scope and revenue split.',
      milestones: steps(
        [`Demo an embedded prototype to 3 ${b.partner.toLowerCase()} prospects and confirm data rights and pilot account ownership.`, 'At least 1 partner agrees to a sandbox pilot, introduces live users and specifies API scope.'],
        [`Integrate a single read-only flow: ${b.ai.toLowerCase()}; ${b.approval.toLowerCase()}. Log acceptances and rejections in-app.`, 'Measure end-to-end time before and after integration on identical tasks with traceable rejection reasons.'],
        ['Audit 4 weeks of active usage, support hours and net revenue after rev-share; have a second partner estimate integration effort.', 'Repeat weekly usage and positive net unit contribution after revenue share before onboarding a second partner.']
      ),
      stop: 'Stop building connectors if partners block user feedback, withhold introductions or leave unit economics negative after rev-share; revert to direct paid service pilots.',
      moveTo: byOrig.get('partner')?.moveTo || 'service',
      trendId: byOrig.get('partner')?.trendId || '',
      ...(byOrig.get('partner')?.aiNote ? { aiNote: byOrig.get('partner')?.aiNote } : {})
    },
    {
      id: 'product',
      title: pathTitles.product,
      offer: `Let ${buyer} run "${b.job.toLowerCase()}" self-serve on a team subscription with built-in review, rollback and audit history.`,
      why: `When multiple teams share identical acceptance rules, your ${b.asset.toLowerCase()} compounds across model upgrades and regression checks.` + (IMPLICATIONS_EN[byOrig.get('product')?.trendId || ''] || ''),
      tradeoff: 'Compounds proprietary workflow and evaluation assets, but requires upfront data authorization, product maintenance and direct customer acquisition.',
      milestones: steps(
        [`Align input schemas and acceptance checklists with 2 pilot customers. ${dataBoundary} Separate routine cases from edge cases.`, 'Both customers sign off on the exact same acceptance checklist and permitted data scope.'],
        [`Ship only "${b.job.toLowerCase()}" end to end with human override and rollback; benchmark two models against manual baseline on held-out cases.`, gate],
        [`Onboard a second team self-serve and track 4-week repeat usage, support load and cost ${b.costUnit.toLowerCase()}.`, 'Second customer completes onboarding without founder hand-holding, and at least 1 converts to paid renewal.']
      ),
      stop: 'Freeze feature expansion if customer #2 requires core rule rewrites or manual review erases time savings; narrow back to a single paid deliverable.',
      moveTo: byOrig.get('product')?.moveTo || 'service',
      trendId: byOrig.get('product')?.trendId || '',
      ...(byOrig.get('product')?.aiNote ? { aiNote: byOrig.get('product')?.aiNote } : {})
    }
  ]

  const reference = marketSignals[0]?.title.split(' · ')[0]
  const marketNote = m.comparable > 0
    ? ` Across ${m.pool} curated peers in this sector, ${m.comparable} overlap on workflow tags${reference ? ` — inspect ${reference}’s scope first to gauge switching costs.` : '.'}`
    : m.partial
      ? ` Across ${m.pool} curated peers, ${m.partial} cover partial workflow tags — benchmark against the buyer’s current tool combination.`
      : ' Comparable catalog supply is sparse — treat the buyer’s current manual process as the primary control.'

  const conditions: Record<RouteId, string> = {
    service: 'Confirm a buyer owner who can share redacted samples, sign off on acceptance and discuss pilot pricing.',
    partner: 'Confirm the partner will open sandbox access, introduce live pilot users and share authorized error feedback.',
    product: `Confirm at least two customers can share the exact same acceptance rules and lawfully retain your ${b.asset.toLowerCase()}.`
  }

  const whyByPref: Record<RouteId, string> = {
    service: has('cash')
      ? 'You noted a near-term revenue constraint. Charging per accepted batch validates willingness to pay before funding full product engineering.'
      : has('no-data')
        ? 'Authorized data is not yet in place. Start with human-reviewed pilot batches under explicit client permission before automating.'
        : has('small')
          ? 'With a lean team, manually guard high-risk judgments first and automate only the step buyers repeatedly pay for.'
          : 'Validate willingness to pay with one accepted deliverable first to keep iteration cost low and avoid building for unverified assumptions.',
    partner: 'You have a reachable channel advantage. Borrowing an existing workflow entry point tests real usage frequency while reducing cold acquisition friction.',
    product: 'You cited both customer relationships and usable data. Test whether a second customer can run the exact same workflow without custom rewrites.'
  }

  const choiceLabels: Record<string, string> = {
    fit: 'Best fit for current constraints',
    revenue: 'Fastest path to revenue',
    reach: 'Broadest distribution reach',
    control: 'Strongest product & data control'
  }
  const choices: Choice[] = f.choices.map(ch => {
    const lead = ch.order[0]
    if (ch.key === 'fit') {
      return { ...ch, label: choiceLabels.fit, why: whyByPref[lead] + marketNote, condition: conditions[lead] }
    }
    if (ch.key === 'revenue') {
      return {
        ...ch,
        label: choiceLabels.revenue,
        why: `Sell ${b.deliverable.toLowerCase()} as the minimum paid unit priced on acceptance — surfaces willingness to pay earliest at the cost of manual review hours.`,
        condition: conditions.service
      }
    }
    if (ch.key === 'reach') {
      return {
        ...ch,
        label: choiceLabels.reach,
        why: `Test ${b.partner.toLowerCase()} channels to validate activation inside an existing tool, provided net contribution stays positive after rev-share.`,
        condition: (has('distribution') ? '' : 'Channel access is not yet confirmed. ') + conditions.partner
      }
    }
    return {
      ...ch,
      label: choiceLabels.control,
      why: `Own the acceptance rules and ${b.asset.toLowerCase()} directly so you can swap models and audit errors, while taking on direct sales and maintenance.`,
      condition: (has('data') ? '' : 'Data usage permissions still need confirmation. ') + conditions.product
    }
  })

  const bestId = choices[0]?.order[0] || 'service'
  const bestPath = paths.find(p => p.id === bestId) || paths[0]
  const headlineMap: Record<RouteId, string> = {
    service: 'Start with a paid pilot batch to prove who will pay',
    partner: 'Enter through an existing channel to verify repeat usage',
    product: 'Ship a focused product and test whether customer #2 reuses it self-serve'
  }

  let discovery = f.discovery
  let discoveryHeadline = ''
  if (discovery) {
    const basisScenarios = {
      unknown: {
        headline: 'Help founders pick next week’s first 10 interviewees',
        why: 'These teams already feel the trial-to-paid gap. Benchmarking against their original interview list tests whether your segment pick produces more paid pilots.',
        action: 'Have 3 teams write down their top two candidate segments and initial order. Independently recommend one segment from public evidence and state what result would reverse the call.'
      },
      observed: {
        headline: 'Run a temporal blind test on consented behavioral records first',
        why: 'With consented records in hand, the cheapest test is hiding downstream conversions to check whether your ranking spots high-intent buyers earlier than the founder.',
        action: 'Split consented records by date, hide downstream conversions, and compare how many top-10 picks from your model vs. the founder actually started a pilot.'
      },
      synthetic: {
        headline: 'Use synthetic personas to surface counterexamples, then let live users decide',
        why: 'Synthetic personas can agree confidently while being wrong. Use contrasting personas to surface conflicting hypotheses so you know what to probe in live interviews.',
        action: 'Generate conflicting trigger and objection hypotheses for two segments, seal predictions, and interview 5 real users per segment. Keep synthetic answers separate.'
      },
      starting: {
        headline: 'Run one segment-selection test before building a persona library',
        why: 'Without live records yet, first verify which observable behaviors separate polite interest from willingness to pay so you know which fields to collect later.',
        action: 'Review 3 past wrong-segment cases with founders, log trigger events, workaround cost and budget owners, and manually recommend the next interviewee.'
      }
    }[discovery.basis]
    const gateText = 'Within two weeks, at least 2 of 3 teams complete interviews using the brief and 1 pays for the next cycle; narrow scope if feedback stays purely verbal.'
    const decisionText = 'Recommend one of two candidate segments, specify the trigger that drives payment, and state what evidence falsifies the pick.'
    discovery = {
      ...discovery,
      example: 'Suppose a team builds AI e-commerce support: interview support leads handling high-value weekly refunds before shop owners answering routine FAQs, unless leads lack pilot authority while owners already pay agencies.',
      decision: decisionText,
      experiment: basisScenarios.action,
      gate: gateText,
      checks: discovery.checks.map(chk => {
        const stub = brief.matches.find(x => x.company.name === chk.name)?.company
        const enProf = stub ? englishCompanyProfile(stub) : null
        return {
          ...chk,
          summary: enProf?.summary || chk.summary,
          angle: enProf?.check || 'Use to frame testable hypotheses; count only observed user behavior and real payments as validation.'
        }
      })
    }
    context.questions = []
    const servicePath = paths.find(p => p.id === 'service')!
    const partnerPath = paths.find(p => p.id === 'partner')!
    const productPath = paths.find(p => p.id === 'product')!
    Object.assign(servicePath, {
      title: 'Deliver per-batch first-user selection briefs',
      offer: 'Deliver a trade-off brief across two candidate segments, interview screening rules and a validation scorecard priced per batch.',
      why: basisScenarios.why,
      tradeoff: 'Fastest way to verify whether founders pay for segment selection, though manual synthesis caps concurrent clients.'
    })
    servicePath.milestones[0] = { period: 'Days 1–14', action: basisScenarios.action, gate: gateText }
    servicePath.milestones[1] = {
      period: 'Days 15–45',
      action: 'Compare round-one recommendations against actual pilot starts, logging missed high-intent buyers and false positives.',
      gate: 'A second team reuses the exact same screening fields and pays per batch.'
    }
    Object.assign(partnerPath, {
      title: 'Run a cohort validation workshop with an accelerator',
      offer: 'Have an accelerator sponsor a user-positioning sprint across one cohort where every team leaves with one falsifiable segment decision.',
      why: 'Working across one cohort tests whether the same selection framework generalizes across startups; confirm who controls program budget first.',
      tradeoff: 'Faster founder access, though accelerator procurement cycles may diverge from individual team urgency.'
    })
    partnerPath.milestones[0] = {
      period: 'Days 1–14',
      action: 'Ask an accelerator director to pick 3 cohort teams debating between two user segments and record their baseline picks.',
      gate: 'Confirm budget owner and payment terms, with every participating team committing to report one validation outcome.'
    }
    Object.assign(productPath, {
      title: 'Turn ongoing segment selection into a self-serve workspace',
      offer: 'Let product teams import consented redacted evidence, compare candidate segments and re-rank after each interview sprint.',
      why: 'Only teams running recurring experiments sustain a subscription; prove a second run changes decisions before scaling persona simulation.',
      tradeoff: 'Automation lowers marginal cost, but without live outcome write-backs the system cannot self-correct.'
    })
    productPath.milestones[0] = {
      period: 'Days 1–14',
      action: 'Have two teams independently select a segment, log interview evidence and review outcomes inside the same prototype.',
      gate: 'At least one team runs a second cycle unprompted and explains why rankings shifted.'
    }
    const fitChoice = choices.find(x => x.key === 'fit')
    if (fitChoice) {
      const firstRoute = paths.find(p => p.id === fitChoice.order[0]) || servicePath
      fitChoice.why = firstRoute.why
      fitChoice.condition = firstRoute.milestones[0].gate
      discoveryHeadline = firstRoute.id === 'service' ? basisScenarios.headline : firstRoute.title
    } else {
      discoveryHeadline = basisScenarios.headline
    }
  }

  return {
    ...f,
    context,
    market,
    trends,
    paths,
    choices,
    ...(discovery ? { discovery } : {}),
    design: { input: b.input, ai: b.ai, approval: b.approval, feedback: b.feedback },
    economics: {
      unit: b.costUnit,
      formula: 'Unit contribution = Net price per unit − Model & tool cost − Human review labor',
      metric: b.metric,
      counter: b.counter
    },
    headline: discovery ? discoveryHeadline : headlineMap[bestId],
    conclusion: `${bestPath.offer} Step one: ${bestPath.milestones[0].action}`,
    unknown: 'All timelines, sample sizes and thresholds below are testable operating hypotheses — calibrate against your live baseline. '
      + (context.buyerKnown ? '' : 'Target buyer budget authority is unconfirmed. ')
      + (!brief.matches.length ? 'Zero matched profiles does not prove an empty market.' : 'Whether listed peers directly replace the buyer’s workflow requires hands-on testing.')
  }
}

const ALTERNATIVES_EN: Record<string, { name: string; job: string; comparison: string }> = {
  ValidatorAI: {
    name: 'ValidatorAI',
    job: 'Scores startup ideas and outlines target customers and competitive risks.',
    comparison: 'Submit the exact same idea and compare which assumptions can be falsified in your first five customer interviews.'
  },
  DimeADozen: {
    name: 'DimeADozen',
    job: 'Generates cited startup research reports across multiple positioning angles.',
    comparison: 'Compare your initial concept against one pivot option and trace every cited claim that changes the decision.'
  },
  CustomReport: {
    name: 'CustomReport',
    job: 'Produces white-label market and validation reports for advisory teams.',
    comparison: 'Prepare a client brief from the same prompt and log total verification, editing and delivery hours.'
  },
  Visualping: {
    name: 'Visualping',
    job: 'Monitors competitor pricing and product pages with visual diffs and change summaries.',
    comparison: 'Watch the same vendor URLs and compare missed changes, alert latency and decision-relevant updates.'
  },
  'ChatGPT 深度研究': {
    name: 'ChatGPT Deep Research',
    job: 'Synthesizes cited research reports from specified websites and uploaded documents.',
    comparison: 'Fix identical sources and cutoff dates, then compare omitted alternatives and primary-source verification time.'
  }
}

export function englishAlternatives(rows: Alternative[]): Alternative[] {
  return rows.map(r => {
    const en = ALTERNATIVES_EN[r.name]
    return en ? { ...r, ...en } : r
  })
}
