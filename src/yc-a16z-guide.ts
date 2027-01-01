// Server-rendered, zero-JS, CSP-strict bilingual acquisition & diligence guides
// targeting high-intent Team ($199/mo) and Studio ($1,490/mo) buyers in 2027.
const origin='https://global-startup.org'
const base='/venturescope/research/'
const checked='2026-12-31'

export const growthGuides=['yc-a16z-2027-benchmarks/','ai-procurement-roi/','vc-diligence-workflow/'] as const
export type GrowthGuideSlug = typeof growthGuides[number]

const esc=(v:string)=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;')

const csvCell=(v:string|number)=>'"'+String(v).replaceAll('"','""')+'"'
const makeCsvHref=(rows:(string|number)[][])=>
  'data:text/csv;charset=utf-8,'+encodeURIComponent('\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n')

const ogForSlug:Record<GrowthGuideSlug,string>={
  'yc-a16z-2027-benchmarks/':'benchmarks',
  'ai-procurement-roi/':'procurement-roi',
  'vc-diligence-workflow/':'studio-vc'
}

function shell(slug:GrowthGuideSlug,en:boolean,title:string,description:string,body:string){
  const canonical=origin+base+slug
  const altEn=canonical+'?lang=en'
  const altZh=canonical
  const ogImg=`${origin}/venturescope/og/${ogForSlug[slug]}.svg`
  return `<!doctype html>
<html lang="${en?'en':'zh-CN'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Global Startup</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="zh-CN" href="${altZh}">
<link rel="alternate" hreflang="en" href="${altEn}">
<link rel="alternate" hreflang="x-default" href="${altZh}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Global Startup">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${ogImg}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${ogImg}">
<link rel="alternate" type="application/rss+xml" title="Global Startup Releases" href="/venturescope/updates.xml">
<link rel="alternate" type="text/markdown" title="Global Startup LLMs Index" href="/venturescope/llms.txt">
<link rel="icon" href="/venturescope/logo.svg">
<link rel="stylesheet" href="${base}theme.css">
</head>
<body>
<header><div class="wrap">
<a class="brand" href="/"><img src="/venturescope/logo.svg" alt="" width="32" height="32">Global Startup</a>
<nav aria-label="${en?'Site navigation':'站点入口'}">
  <a href="/#companies">${en?'Directory':'公司库'}</a>
  <a href="/#gtm">${en?'GTM Workspace':'市场开发'}</a>
  <a href="${en?'/venturescope/buyer':'/#briefs'}">${en?'Decision Briefs':'决策简报'}</a>
  <a href="${en?altZh:altEn}" hreflang="${en?'zh-CN':'en'}">${en?'中文':'English'}</a>
</nav>
</div></header>
<main class="wrap" itemscope itemtype="https://schema.org/Article">
<meta itemprop="dateModified" content="${checked}">
<meta itemprop="publisher" content="Global Startup">
${body}
</main>
<footer class="wrap">
<span>Global Startup · ${en?'AI Startup & Procurement Intelligence':'AI 创业与采购选型情报'}</span>
<a href="/#about">${en?'Sources & Privacy':'数据来源与隐私'}</a>
<a href="${base}">${en?'All Research Guides':'全部研究案例'}</a>
</footer>
</body>
</html>`
}

const benchmarkCsv=makeCsvHref([
  ['Company','Cohort / Backer','Disclosed Round','Disclosed Valuation','Disclosed Revenue / ARR','Named Customers (Public)','Primary Source URL','Verification Rule'],
  ['Cursor','a16z','Series D · $2.3B (2025-11-13)','$29.3B post-money','$1B+ annualized revenue','OpenAI, Midjourney, Perplexity, Shopify, Instacart','https://cursor.com/blog/series-d','Verify issuer announcement date vs press recap'],
  ['ElevenLabs','a16z','Series C/D · $180M / $500M','$3.3B / $11B','$500M+ ARR (2026-05-05)','HarperCollins, Time, Bertelsmann, Perplexity, Chess.com','https://elevenlabs.io/blog/500m-arr-and-new-investors','Separate annualized run-rate from GAAP audited revenue'],
  ['Abridge','a16z','Series D/E · $250M / $300M','$2.75B / $5.30B','$100M+ ARR','Kaiser Permanente, UPMC, Mayo Clinic, Johns Hopkins','https://www.abridge.com/blog/series-e-media-recap','Confirm health-system rollout scope vs pilot'],
  ['Harvey','a16z','Series D · $300M (2025-02-12)','$3B / $15.5B (2026)','$75M+ ARR','PwC, Allen & Overy, Reed Smith, KKR, Bridgewater','https://www.harvey.ai/blog/harvey-announces-investment-from-ontario-teachers-pension-plan-and-deepens-its-commitment-to-canada','Distinguish law-firm seat deployments from corporate legal'],
  ['Legora','YC','Series D/E · $550M-$600M','$5.6B / $8.80B','$100M+ ARR','Mannheimer Swartling, Bird & Bird, Dentons','https://www.ycombinator.com/companies/legora','Cross-check SEC Form D sold amount ($441.53M) vs press headline'],
  ['Exa','YC S21 / a16z','Series A $17M / Series D $500M','$2.2B (2026-05-20)','Undisclosed (keep blank)','Databricks, Notion, Vercel','https://www.ycombinator.com/companies/exa','Never fabricate missing ARR; mark undisclosed explicitly']
])

function benchmarksPage(en:boolean){
  if(en){
    return shell(
      'yc-a16z-2027-benchmarks/',true,
      '2027 YC & a16z AI Startup Valuation, ARR & Enterprise Customer Benchmarks',
      'Primary-source benchmarks across 1,480 enriched YC and a16z companies: 1,314 funding disclosures, 154 valuations, 109 ARR/revenue filings, and 166 verified customer lists.',
      `<section class="hero">
        <div class="eyebrow"><a href="${base}?lang=en">Research</a><span>/</span>2027 YC &amp; a16z Benchmarks</div>
        <h1 itemprop="headline">How to verify YC &amp; a16z AI startup valuations, ARR and real enterprise customers</h1>
        <p itemprop="description">Across 23,309 tracked companies (including 6,383 YC and 1,718 a16z records), Global Startup cross-checked 1,480 primary disclosures: 1,314 funding records, 154 valuations, 109 revenue/ARR disclosures and 166 named enterprise customer rosters. Every unverified metric remains explicitly blank.</p>
        <a class="cta" href="/venturescope/buyer#research/v40">Preview a Studio diligence brief (240/day) →</a>
        <p class="small">Need ≤24 checks/day? <a href="/venturescope/buyer#research/v5">Preview Team (US$199/mo) →</a> · <a href="${benchmarkCsv}" download="Global-Startup-YC-a16z-2027-Benchmarks.csv">Download sample CSV ↓</a></p>
      </section>
      <section class="highlight">
        <h2>Four diligence errors that distort AI vendor &amp; deal screening</h2>
        <p>1. Treating SEC Form D “amount sold” as a closed round or post-money valuation. 2. Treating target buyer personas (“built for enterprise support teams”) as paying customers. 3. Counting customer revenue uplift as the vendor’s own ARR. 4. Merging homonym companies across cohorts (e.g., YC sales copilot Nomi vs. a16z Speedrun game NoMi).</p>
      </section>
      <div class="row"><h2>Six primary-source reference records</h2><small>Verified <time datetime="${checked}">${checked}</time></small></div>
      <ul class="cards">
        <li><article><h3>Cursor · US$29.3B valuation</h3><p>Disclosed US$2.3B Series D, US$1B+ annualized revenue, and named customers including OpenAI, Midjourney, Perplexity, Shopify and Instacart.</p><a href="https://cursor.com/blog/series-d" target="_blank" rel="noopener noreferrer">Issuer release ↗</a></article></li>
        <li><article><h3>ElevenLabs · US$500M+ ARR</h3><p>Disclosed US$500M+ ARR and enterprise deployments across HarperCollins, Time, Bertelsmann, Perplexity and Chess.com.</p><a href="https://elevenlabs.io/blog/500m-arr-and-new-investors" target="_blank" rel="noopener noreferrer">Issuer release ↗</a></article></li>
        <li><article><h3>Exa · US$2.2B valuation (ARR left blank)</h3><p>Verified YC S21 &amp; a16z Growth record with US$17M Series A, US$500M Series D, and named customers Databricks, Notion and Vercel — while undisclosed revenue stays explicitly marked pending.</p><a href="https://www.ycombinator.com/companies/exa" target="_blank" rel="noopener noreferrer">YC profile ↗</a></article></li>
      </ul>
      <section class="test">
        <div class="eyebrow">Data Stack Comparison</div>
        <h2>Choose the right research tier for your 2027 workflow</h2>
        <ol>
          <li><b>DIY Open-Source (yc-oss + Crawl4AI) · US$0 software fee</b><br>Best when engineers have 15+ hours/month to maintain scrapers, disambiguate homonyms and manually verify SEC Form D / 10-K links.</li>
          <li><b>Global Startup Team · US$199 / month (24 daily AI attempts)</b><br>For startup founders and product leads running weekly 3-vendor workflow comparisons with two-week acceptance worksheets. Cancel anytime.</li>
          <li><b>Global Startup Studio · US$1,490 / month (240 daily AI attempts)</b><br>For VC analysts, accelerator partners, Corp Dev and procurement desks screening 50–200 companies per week — 88% lower annual commitment than US$12,000–US$60,000 legacy seats.</li>
        </ol>
      </section>
      <section class="box">
        <div><h2>Test your own 3-company shortlist for free</h2><p>Preview sources and acceptance criteria before subscribing. No sign-in or card required for preview.</p></div>
        <a class="cta" href="/venturescope/buyer#research/v40">Run free diligence preview →</a>
      </section>`
    )
  }
  return shell(
    'yc-a16z-2027-benchmarks/',false,
    '2027 YC 与 a16z AI 创业公司融资、估值、ARR 与真实客户基准报告',
    '汇总 1,480 家 YC 与 a16z 企业可溯源披露：1,314 家融资记录、154 家历史估值、109 家营收/ARR 申报与 166 家具名企业客户案例，附四大尽调排雷规则。',
    `<section class="hero">
      <div class="eyebrow"><a href="${base}">选型研究</a><span>/</span>2027 YC &amp; a16z 十倍数据基准</div>
      <h1 itemprop="headline">如何核实 YC 与 a16z AI 公司的真实融资、估值、ARR 与具名客户？</h1>
      <p itemprop="description">在全库 23,309 家企业（含 YC 6,383 家、a16z 1,718 家）基础上，Global Startup 逐条交叉核对了 1,480 家一手与监管披露：覆盖 1,314 家融资、154 家估值、109 家收入/ARR 及 166 家具名企业客户。未披露字段一律保留待补证，绝不估算充数。</p>
      <a class="cta" href="/#briefs/research/v40">按机构高频用量预览 Studio（240 次/日） →</a>
      <p class="small">单团队低频选型？<a href="/#briefs/research/v5">按 Team（US$199/月，24 次/日）免费预览 →</a> · <a href="${benchmarkCsv}" download="Global-Startup-YC-a16z-2027-Benchmarks.csv">下载六家标杆核验样表 CSV ↓</a></p>
    </section>
    <section class="highlight">
      <h2>采购选型与投研尽调最常见的四类数据失真</h2>
      <p>1. 把 SEC Form D 申报的「已售金额」直接当成交割融资轮或投后估值；2. 把官网宣传的「目标买家人群」当成已签约的真实付费客户；3. 把「帮客户提升的销售额」误算为供应商自身的 ARR；4. 把同名异构公司混为一谈（如 YC 销售实时辅助 Nomi 与 a16z Speedrun 游戏项目 NoMi）。</p>
    </section>
    <div class="row"><h2>三类典型一手披露样本</h2><small>资料核对日期　<time datetime="${checked}">${checked}</time></small></div>
    <ul class="cards">
      <li><article><h3>Cursor · 投后估值 US$29.3B</h3><p>公司公告披露 US$2.3B D 轮融资、年化收入逾 US$1B，公开具名客户含 OpenAI、Midjourney、Perplexity、Shopify、Instacart。</p><a href="https://cursor.com/blog/series-d" target="_blank" rel="noopener noreferrer">核对公司公告 ↗</a></article></li>
      <li><article><h3>ElevenLabs · US$500M+ ARR</h3><p>官方披露年度经常性收入逾 5 亿美元，具名企业客户涵盖 HarperCollins、Time、Bertelsmann、Perplexity 与 Chess.com。</p><a href="https://elevenlabs.io/blog/500m-arr-and-new-investors" target="_blank" rel="noopener noreferrer">核对公司公告 ↗</a></article></li>
      <li><article><h3>Exa · US$2.2B 历史估值（收入诚实留白）</h3><p>YC S21 与 a16z Growth 交叉收录，已核实 US$17M A 轮、US$500M D 轮及 Databricks、Notion、Vercel 具名客户；未公开营收明确标为待补证。</p><a href="https://www.ycombinator.com/companies/exa" target="_blank" rel="noopener noreferrer">核对 YC 档案 ↗</a></article></li>
    </ul>
    <section class="test">
      <div class="eyebrow">方案与总拥有成本（TCO）对照</div>
      <h2>开源自建、传统年框库与 Global Startup 怎么选？</h2>
      <ol>
        <li><b>开源名录 + 自建爬虫（yc-oss / Crawl4AI）· 软件费 US$0</b><br>适合每月有 15 小时以上工程维护预算、能自行维护反爬与同名排雷规则的技术团队。</li>
        <li><b>Global Startup Team · US$199 / 月（每天 24 次深度分析尝试）</b><br>适合 AI 创始团队与产品负责人按月验证竞品切入点、导出两周盲测验收表；按月订阅、随时可取消，每月仅需净省 2 小时即回本。</li>
        <li><b>Global Startup Studio · US$1,490 / 月（每天 240 次深度分析尝试）</b><br>适合 VC 尽调、孵化器投后、企业战略投资（Corp Dev）与集中采购部门高频筛查；较传统 US$12,000–60,000/年全量席位节省逾 85% 固定年框开支。</li>
      </ol>
    </section>
    <section class="box">
      <div><h2>用你正在尽调的赛道免费试一次</h2><p>无需登录即可免费核对 3 家候选公司与原始出处，确认证据充足后再决定是否保存与订阅。</p></div>
      <a class="cta" href="/#briefs/research/v5">免费预览创投数据与报价 →</a>
    </section>`
  )
}

const roiCsv=makeCsvHref([
  ['Evaluation Dimension','Baseline Process (Before AI)','Vendor A (2-Week Blind Pilot)','Vendor B (2-Week Blind Pilot)','Build Internally','CFO Sign-off Gate'],
  ['Sample size (de-identified tasks)','30 historical cases','Same 30 cases','Same 30 cases','Same 30 cases','Identical input batch sealed in advance'],
  ['Critical miss / policy violation count','Record baseline misses','Must be 0 unflagged critical errors','Must be 0 unflagged critical errors','Must be 0 unflagged critical errors','Any unapproved write or missed policy limit fails immediately'],
  ['End-to-end human review + rework minutes','Record minutes/case','Include setup + false-positive cleanup','Include setup + false-positive cleanup','Include engineering maintenance','Net time saved >= 25% after counting human verification'],
  ['Monthly subscription + usage cost (USD)','$0 incremental','Quote at actual monthly volume','Quote at actual monthly volume','Engineering hours × loaded rate','Payback within <= 1 billing cycle without annual lock-in']
])

function procurementRoiPage(en:boolean){
  if(en){
    return shell(
      'ai-procurement-roi/',true,
      'Enterprise AI Build vs. Buy & 14-Day Pilot ROI Playbook',
      'How product, legal, finance and engineering leaders test AI vendors in 14 days and prove net time savings to budget owners before signing annual contracts.',
      `<section class="hero">
        <div class="eyebrow"><a href="${base}?lang=en">Research</a><span>/</span>AI Procurement &amp; Build vs. Buy ROI</div>
        <h1 itemprop="headline">Prove AI software ROI in 14 days before signing a vendor contract or building in-house</h1>
        <p itemprop="description">Most AI pilots stall between technical demo and CFO approval because teams measure vendor accuracy on cherry-picked examples instead of net human review time including rework. Use this 14-day blind comparison protocol to decide whether to buy, build or hold.</p>
        <a class="cta" href="/venturescope/buyer#invoice/v5">Preview a 3-vendor procurement brief →</a>
        <p class="small">Evaluating across multiple departments? <a href="/venturescope/buyer#contracts/v30">Preview Studio (240/day · US$1,490/mo) →</a> · <a href="${roiCsv}" download="Global-Startup-14-Day-AI-Pilot-ROI.csv">Download CFO sign-off CSV ↓</a></p>
      </section>
      <section class="highlight">
        <h2>Why US$199/mo flexible validation beats a blind US$25,000 annual SaaS commit</h2>
        <p>Before locking into an annual enterprise contract — or spending two engineering sprints rebuilding commodity extraction — run three sourced vendors against 30 de-identified historical tasks. At a US$100/hr loaded team cost, Global Startup Team (US$199/mo) pays back in 2 hours of saved vendor screening; Studio (US$1,490/mo) supports 240 daily analyses across procurement, legal, support and engineering.</p>
      </section>
      <div class="row"><h2>Three high-ROI workflows ready for immediate 3-vendor preview</h2><small>Checked <time datetime="${checked}">${checked}</time></small></div>
      <ul class="cards">
        <li><article><h3>Accounts Payable · Invoice Mismatch</h3><p>Test three YC 2025 tools on duplicate invoices and quantity discrepancies before ledger posting.</p><a href="/venturescope/buyer#invoice/v5">Preview YC invoice tools →</a></article></li>
        <li><article><h3>Legal Ops · Missing Contract Clauses</h3><p>Compare LegalOn, Luminance and General Legal on deleted mandatory clauses rather than surface redlines.</p><a href="/venturescope/buyer#contracts/v30">Preview legal review brief →</a></article></li>
        <li><article><h3>Engineering · Directory-Scoped PR Rules</h3><p>Test CodeAnt AI, CodeRabbit and Greptile on scoped naming rules and silent exceptions.</p><a href="/venturescope/buyer#coding/v10">Preview code review brief →</a></article></li>
      </ul>
      <section class="test">
        <div class="eyebrow">14-Day CFO Approval Protocol</div>
        <h2>Four steps from shortlist to budget sign-off</h2>
        <ol>
          <li><b>Day 1 · Seal 30 de-identified historical cases</b><br>Include normal items, edge-case exceptions and known policy traps. Time your current manual baseline.</li>
          <li><b>Day 5 · Blind-run 3 sourced vendors + internal prototype</b><br>Keep prompts and rules equivalent. Log setup hours, false alarms and human verification minutes.</li>
          <li><b>Day 10 · Score critical misses first, net hours second</b><br>Disqualify any tool that commits unapproved writes or hides missing clauses. Compute net monthly hours saved.</li>
          <li><b>Day 14 · Present the one-page decision brief</b><br>Bring primary source links, blind test counts and explicit stop conditions to finance for immediate approval.</li>
        </ol>
      </section>
      <section class="box">
        <div><h2>Generate your custom 3-vendor acceptance brief</h2><p>Save your workflow question; once subscribed, Workers AI completes your brief and downloadable CSV worksheet automatically in the cloud.</p></div>
        <a class="cta" href="/venturescope/buyer#market/v5">Start free workflow preview →</a>
      </section>`
    )
  }
  return shell(
    'ai-procurement-roi/',false,
    '企业 AI 软件采购立项与 14 天试点 ROI 核算指南｜自研 vs 采购决策',
    '面向产品、研发、法务、财务与采购负责人：用 30 份脱敏样本在 14 天内盲测三家候选厂商与自研方案，核算含人工复核与返工在内的真实净节时与回本周期。',
    `<section class="hero">
      <div class="eyebrow"><a href="${base}">选型研究</a><span>/</span>AI 采购立项与 ROI 核算</div>
      <h1 itemprop="headline">签下数万美元软件年框或立项自研前，怎样在 14 天内向预算负责人证明真实 ROI？</h1>
      <p itemprop="description">多数 AI 试点卡在「技术演示好看、财务审批不过」，原因在于只统计了生成速度，漏掉了人工核查、误报清理与异常处理工时。用这套 14 天同样本盲测规程，一次给出采购、自研或暂缓的可签字依据。</p>
      <a class="cta" href="/#briefs/invoice/v5">免费预览应付发票三家选型简报 →</a>
      <p class="small">跨部门批量评估或集团采购？<a href="/#briefs/contracts/v30">按 Studio（US$1,490/月，240 次/日）预览 →</a> · <a href="${roiCsv}" download="Global-Startup-14-Day-AI-Pilot-ROI.csv">下载财务立项核验表 CSV ↓</a></p>
    </section>
    <section class="highlight">
      <h2>算清回本账：为什么先用 US$199/月做 14 天盲测最划算？</h2>
      <p>无论是签下动辄数万美元的 SaaS 年框，还是投入两名工程师自研一个月，试错成本都远超百倍。按综合人力成本 US$100/小时折算，Global Startup Team（US$199/月，单账户每天 24 次深度分析）每月只要帮团队少踩一次选型坑或净省 120 分钟调研工时即可当月回本；多业务线并行采购可选 Studio（US$1,490/月，每天 240 次）。</p>
    </section>
    <div class="row"><h2>三大高频立项场景一键预览</h2><small>资料核对日期　<time datetime="${checked}">${checked}</time></small></div>
    <ul class="cards">
      <li><article><h3>财务应付 · 供应商发票核单</h3><p>对比三家 YC 2025 发票工具在数量不符与重复单号场景下的审批拦截能力。</p><a href="/#briefs/invoice/v5">预览发票处理选型 →</a></article></li>
      <li><article><h3>企业法务 · 缺失条款审查</h3><p>对比 LegalOn、Luminance 与 General Legal 能否发现整段被删掉的必备免责条款。</p><a href="/#briefs/contracts/v30">预览合同审查选型 →</a></article></li>
      <li><article><h3>研发效能 · 分目录代码审查</h3><p>对比 CodeAnt AI、CodeRabbit 与 Greptile 在合并请求中的目录豁免与误报率。</p><a href="/#briefs/coding/v10">预览代码审查选型 →</a></article></li>
    </ul>
    <section class="test">
      <div class="eyebrow">14 天立项审批规程</div>
      <h2>四步拿到预算负责人签字</h2>
      <ol>
        <li><b>第 1 天 · 封存 30 份脱敏历史业务样本</b><br>混入正常单据、边界异常与曾出过错的案例，先实测现行人工流程总耗时。</li>
        <li><b>第 5 天 · 三家候选厂商与自研原型同题盲测</b><br>统一输入与验收标准，把配置时间、误报排查和人工复核全部计入新流程耗时。</li>
        <li><b>第 10 天 · 先一票否决高风险漏报，再算净节时</b><br>凡出现未经审批自动写库或关键漏报立即淘汰；合格方案按净省工时折算回本周期。</li>
        <li><b>第 14 天 · 输出一页可溯源决策简报</b><br>附上三家厂商原文出处、盲测得分表与明确的停止/回退条件提交审批。</li>
      </ol>
    </section>
    <section class="box">
      <div><h2>带着你的采购场景生成专属简报</h2><p>先免费预览 3 家候选与报价；登录保存并开通订阅后，云端自动生成完整决策简报与双语验收表。</p></div>
      <a class="cta" href="/#briefs/market/v5">输入业务问题免费预览 →</a>
    </section>`
  )
}

const vcCsv=makeCsvHref([
  ['Diligence Gate','Target Company Claim','Primary Source Checked','Comparable Peer 1','Comparable Peer 2','Comparable Peer 3','IC Decision / Next Check'],
  ['Entity & Cohort Identity','Verify exact batch & active status','Official YC / a16z Speedrun / Portfolio URL','','','','Reject homonym or unconfirmed batch claim'],
  ['Financing & SEC Filings','Separate closed equity round from Form D amount sold','SEC EDGAR Form D / Issuer release','','','','Flag discrepancy > 15% for founder Q&A'],
  ['Revenue / ARR Quality','Distinguish GAAP 10-K revenue, ARR run-rate & customer GMV','10-K / Dated issuer announcement','','','','Never extrapolate pilot run-rate as contracted ARR'],
  ['Named Customer Proof','Verify named enterprise logos vs generic buyer personas','Public case study URL & date','','','','Schedule 2 reference calls on exact workflow']
])

function vcDiligencePage(en:boolean){
  if(en){
    return shell(
      'vc-diligence-workflow/',true,
      'VC, Accelerator & Corp Dev AI Deal-Sourcing & Competitive Diligence Workflow',
      'Built for investment analysts, accelerator partners and corporate development teams screening 50+ AI startups per week with Global Startup Studio (240 daily analyses).',
      `<section class="hero">
        <div class="eyebrow"><a href="${base}?lang=en">Research</a><span>/</span>VC &amp; Corp Dev Diligence (Studio)</div>
        <h1 itemprop="headline">Screen AI deal flow and map true workflow competitors in minutes, not analyst days</h1>
        <p itemprop="description">Investment committees and Corp Dev leads waste hours reconciling pitch-deck TAM slides against fragmented blogs and SEC filings. Global Startup Studio combines 23,309 deduplicated profiles, 1,480 primary-enriched YC &amp; a16z dossiers and 240 daily AI analyses in one cited workspace.</p>
        <a class="cta" href="/venturescope/buyer#research/v60">Preview Studio for Investment Teams (US$1,490/mo) →</a>
        <p class="small">Solo angel or scout? <a href="/venturescope/buyer#research/v5">Start with Team (US$199/mo · 24/day) →</a> · <a href="${vcCsv}" download="Global-Startup-IC-Diligence-Checklist.csv">Download IC diligence CSV ↓</a></p>
      </section>
      <section class="highlight">
        <h2>Why emerging managers &amp; Corp Dev desks pick Studio (US$1,490/mo)</h2>
        <p>Legacy venture databases require US$15,000–US$60,000 annual multi-seat contracts yet still group incompatible AI tools under generic “Enterprise SaaS” tags. Studio gives your research desk 240 deep analyses every UTC day (~7,200/month) with workflow-level competitor separation, dated SEC Form D / 10-K cross-checks, and month-to-month flexibility.</p>
      </section>
      <div class="row"><h2>Three diligence workflows included today</h2><small>Checked <time datetime="${checked}">${checked}</time></small></div>
      <ul class="cards">
        <li><article><h3>Batch Cohort Screening</h3><p>Upload or paste a company shortlist in Batch Match to verify canonical domains, YC/a16z batches and homonym collisions.</p><a href="/venturescope/match?lang=en">Open Batch Match tool →</a></article></li>
        <li><article><h3>Workflow Rivalry Stress-Test</h3><p>Separate direct workflow substitutes from upstream APIs (e.g., neural search API Exa vs. end-user interview platform Conveo).</p><a href="/venturescope/buyer#user-simulation/v40">Preview Speedrun diligence brief →</a></article></li>
        <li><article><h3>Daily Portfolio &amp; Watchlist Shifts</h3><p>Track dated field changes across YC, a16z Portfolio, Speedrun and public funding feeds without manual scraping.</p><a href="/#gtm">Open GTM &amp; Radar Workspace →</a></article></li>
      </ul>
      <section class="box">
        <div><h2>Run a live IC diligence preview now</h2><p>Compare startup data sources or test a 3-company competitive thesis at 60 analyses/day Studio volume.</p></div>
        <a class="cta" href="/venturescope/buyer#research/v60">Preview Studio quote &amp; sources →</a>
      </section>`
    )
  }
  return shell(
    'vc-diligence-workflow/',false,
    'VC 投资机构、加速器与企业战投（Corp Dev）AI 赛道尽调工作流｜Studio 方案',
    '专为每周筛查 50+ AI 项目的投资分析师、孵化器合伙人与企业战投负责人打造：结合 23,309 家去重档案、1,480 家 YC/a16z 十倍多维证据与每天 240 次深度分析。',
    `<section class="hero">
      <div class="eyebrow"><a href="${base}">选型研究</a><span>/</span>VC 与企业战投高频尽调（Studio）</div>
      <h1 itemprop="headline">把每周数十家 AI 项目的竞品排雷与一手出处核验，从数天压缩到几分钟</h1>
      <p itemprop="description">投委会（IC）与企业战投在审阅 BP 时，最耗时的是核实「是否真有壁垒与直接竞品」「融资与 ARR 口径有无水分」。Global Startup Studio 将 23,309 家去重公司库、1,480 家 YC &amp; a16z 十倍一手披露档案与每天 240 次深度分析整合在同一工作流中。</p>
      <a class="cta" href="/#briefs/research/v60">按投研机构高频用量预览 Studio（US$1,490/月） →</a>
      <p class="small">独立投资人或单项目尽调？<a href="/#briefs/research/v5">按 Team（US$199/月，24 次/日）预览 →</a> · <a href="${vcCsv}" download="Global-Startup-IC-Diligence-Checklist.csv">下载投委会尽调核验表 CSV ↓</a></p>
    </section>
    <section class="highlight">
      <h2>为什么中型基金、孵化器与战投团队优先选用 Studio（US$1,490/月）？</h2>
      <p>传统创投数据库往往要求绑定 US$15,000–60,000/年的多席位年框，且仅按宽泛行业标签归类，无法区分「底层检索 API（如 Exa）」与「终端访谈应用（如 Conveo）」。Studio 按月灵活订阅（随时可停），单账户每天提供高达 240 次深度分析尝试（每月约 7,200 次），并支持交付后在有效期内免费重查公司资料变动。</p>
    </section>
    <div class="row"><h2>三步完成投委会（IC）竞品与数据交叉核验</h2><small>资料核对日期　<time datetime="${checked}">${checked}</time></small></div>
    <ul class="cards">
      <li><article><h3>01 · 批量名单对齐与同名排雷</h3><p>在批量核对页导入候选名单，自动匹配官网域名、YC/a16z 批次并隔离同名异构项目。</p><a href="/venturescope/match?lang=zh">打开批量核对工具 →</a></article></li>
      <li><article><h3>02 · 同买方同任务竞品深挖</h3><p>按具体付费角色与业务工作流筛选直接替代品，生成含两周盲测建议的投研简报。</p><a href="/#briefs/user-simulation/v40">预览 Speedrun 赛道尽调简报 →</a></article></li>
      <li><article><h3>03 · 每日多源变动雷达跟踪</h3><p>持续比对 YC、a16z Portfolio、Speedrun 与融资动态的跨期字段变化，支撑投后复盘。</p><a href="/#gtm">进入市场情报雷达 →</a></article></li>
    </ul>
    <section class="box">
      <div><h2>立即预览 Studio 投研方案与三家数据源对照</h2><p>无需绑卡即可免费预览候选依据与月费方案，保存需求并开通后云端自动无人值守交付。</p></div>
      <a class="cta" href="/#briefs/research/v60">免费预览 Studio 报价 →</a>
    </section>`
  )
}

export function renderGrowthGuide(slug:string,en=false):Response|null{
  const body=
    slug==='yc-a16z-2027-benchmarks/'?benchmarksPage(en):
    slug==='ai-procurement-roi/'?procurementRoiPage(en):
    slug==='vc-diligence-workflow/'?vcDiligencePage(en):null
  if(!body)return null
  return new Response(body,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'public, max-age=600, no-transform',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'self'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer',
    'X-Frame-Options':'DENY'
  }})
}
