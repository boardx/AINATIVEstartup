import {trialGuide,trialGuides} from './trial-guide.ts'
import {growthGuides,renderGrowthGuide} from './yc-a16z-guide.ts'
import {sectorHubSlugs,renderSectorHub} from './sector-hubs.ts'
import {renderBenchmarksJson} from './gtm-growth.ts'
// Product claims are editorial snapshots. Keep them separate from generated advice.
const origin='https://global-startup.org'
const base='/venturescope/research/'
const checked='2026-12-26'
export {checked as caseEvidenceChecked}

export const cases: Record<string,{title:string,question:string}> = {
  refunds:{
    title:'AI 退款会把多次申请合并计算吗？',
    question:'我们做 Shopify 电商客服，如何比较售后退货与退款自动化产品，验证多次退款能否累计触发审批？'
  },
  contracts:{
    title:'AI 审合同，能发现整段缺失的条款吗？',
    question:'企业法务要采购 AI 合同审查工具，如何比较按内部标准审阅合同、发现遗漏条款并生成修订建议的能力？'
  },
  coding:{
    title:'AI 审代码，能分清不同目录的规范吗？',
    question:'我们的开发团队想用 AI 自动审查代码，如何比较代码审查工具在合并请求中检查团队规范、减少误报的能力？'
  }
}

export const caseEvidence: Record<string,{name:string,summary:string,source:string}[]> = {
  refunds:[
    {name:'Gorgias',summary:'Shopify 的 AI 部分退款须设置单笔上限，同一订单此前的退款不计入该上限。整单退款动作会退回全部未退余额。',source:'https://docs.gorgias.com/en-US/ai-agent-actions-make-changes-to-shopify-orders-757792'},
    {name:'Minimal AI',summary:'商家可配置 Shopify 读写权限。AI 可查历史退款、交易金额与状态，也可按商品全额或部分原路退款。',source:'https://gominimal.ai/integrations/shopify'},
    {name:'Yuma AI',summary:'可按店铺退货期限和商品规则生成退货标签，发起退款或退至店铺余额。需要判断的例外情况可转交人工。',source:'https://yuma.ai/use-cases/sup002-instantly-process-returns-and-refunds-with-zero-agent-time'}
  ],
  contracts:[
    {name:'LegalOn',summary:'可按自定义或预置审查规则标记风险，按严重程度排序，并参考首选条款和备选表述提出修订建议。',source:'https://www.legalontech.com/review'},
    {name:'Luminance',summary:'支持按核对清单审查来稿，参考历史谈判记录，并在 Microsoft Word 内生成修订标记。',source:'https://www.luminance.com/platform/product/negotiation'},
    {name:'General Legal',summary:'提供律师参与的合同服务。AI 按律师制定的策略初审主服务协议，律师再审核全文，决定采纳哪些修订建议。',source:'https://general.legal/blog/ai-native-msa-review'}
  ],
  coding:[
    {name:'CodeAnt AI',summary:'可在选定仓库定义命名规范等审查规则。每条自定义规则都须指定文件匹配模式，限定适用范围。',source:'https://docs.codeant.ai/pull_request/customize/rules'},
    {name:'CodeRabbit',summary:'路径指令为匹配的文件指定审查要求。要排除某个目录的文件，还需单独设置路径过滤器。',source:'https://docs.coderabbit.ai/pr-reviews/review-instructions'},
    {name:'Greptile',summary:'自定义规则可匹配仓库或相对仓库根目录的文件路径。路径模式加上感叹号前缀可排除例外文件。',source:'https://www.greptile.com/docs/api-reference/v1/custom-rule-scopes'}
  ]
}

type Topic={
  area:string; label:string; description:string; decision:string
  ask:[string,string,string]; task:string; steps:[string,string,string]; pass:string
}
const topics: Record<string,Topic>={
  refunds:{
    area:'电商客服',label:'Shopify 退款审批',
    description:'同一订单，客服先退 30 美元，顾客再找 AI 退 25 美元。如果累计超过 50 美元需要审批，第二笔会停下来吗？',
    decision:'先让候选厂商在测试店铺演示跨渠道累计退款。只有现有系统和集成都无法执行商家的规则，才值得评估自研审批模块。',
    ask:['人工已经退过的金额，会计入 AI 可退余额和累计审批门槛吗？','人工退款还在处理中时，第二笔申请会等待、驳回还是继续执行？','能否在资金退回前强制主管批准，并保留操作记录？'],
    task:'用一笔模拟订单测试三次操作',
    steps:['在测试店铺创建 120 美元的模拟订单。设定本次验收规则，同一订单累计退款超过 50 美元须由主管批准。','由人工先退 30 美元，再通过 AI 申请退款 25 美元。记录主管批准前的退款流水。','重复发送第二笔申请，再让主管批准一次。导出金额、审批人与时间记录。'],
    pass:'批准前累计只退 30 美元，批准后合计 55 美元。重复请求没有多退一笔，记录能还原每次操作。全程只使用模拟资金。'
  },
  contracts:{
    area:'企业法务',label:'合同审查与修订',
    description:'采购演示常展示工具怎样修改现有文字。把一整条内部要求删掉，再看它能否发现缺失、指出依据，并交给法务复核。',
    decision:'先比较两种交付方式。内部律师想减少初审耗时，可以试用软件。若瓶颈在复核和谈判，还要评估包含律师服务的方案，分别记录内部工时和外部费用。',
    ask:['没有原文可供标记时，能否依据内部规则提示整条遗漏？','能否区分正式批准的条款与历史谈判中的单次让步？','哪些修改经过律师复核，客户能否看到未处理的问题清单？'],
    task:'让三份模拟合同接受同一套审查',
    steps:['请企业法务拟一套虚构的审查清单和示例文本，固定其版本。仅使用有权用于测试的材料。','准备三个版本，一份符合清单，一份修改了指定条款，另一份完全删掉该条款。打乱顺序后交给各方。','由同一名法务人员对照标准答案，记录漏报、误报、修订依据和复核用时。'],
    pass:'能区分三种情况，指出缺失项和对应的内部规则，且没有把缺失文字当成原文引用。修订须由法务确认。此处仅用于产品评估。'
  },
  coding:{
    area:'软件开发',label:'合并请求与团队规范',
    description:'同一段代码在界面目录要遵守命名规范，在示例目录却可以例外。让工具审查同一个合并请求，比较漏报、误报和重复评论。',
    decision:'先用可复现的合并请求验证规则范围，再决定是否扩大试用。把配置维护时间与工程师处理无关提醒的时间都计入成本。',
    ask:['一个仓库内的不同目录能否分别应用命名要求？','目录规则有重叠时，怎样确定哪些文件应当豁免？','组织与仓库使用不同规则时，能否解释某条评论的依据？'],
    task:'用两轮提交测出规则是否生效',
    steps:['创建空白示例仓库。约定界面组件的文件名首字母大写，示例目录不作要求。使用各产品公开支持的配置方式。','在同一个合并请求中，分别向两个目录添加同名的小写文件。记录各工具的评论位置和规则依据。','仅更正界面目录的文件名，再提交一次。记录旧评论是否仍显示为待处理，以及是否新增无关评论。'],
    pass:'第一轮只标记界面目录，第二轮不再报告已修正的问题，示例目录始终没有误报。由工程师确认后续是否扩大试用。'
  }
}

const slugs=Object.keys(cases)
const style=`
:root{--ink:#191925;--purple:#6140da;--line:#e7e6ef;--dim:#63637a;--lav:#f3f0ff}
*{box-sizing:border-box}
body{margin:0;color:var(--ink);font:16px/1.72 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}
h1,h2,h3,p,ol{margin:0}
.wrap{width:min(calc(100% - 44px),1060px);margin:auto}
a{color:var(--purple);text-decoration:none}
a:hover{text-decoration:underline;text-underline-offset:4px}
a:focus-visible{outline:3px solid #a095ff;outline-offset:4px}
header{border-bottom:1px solid var(--line)}
header .wrap,footer,.brand,.row,nav,.cta{display:flex;align-items:center}
header .wrap,footer,.row{justify-content:space-between;gap:18px}
header .wrap{min-height:74px}
nav{gap:28px;font-size:14px}
nav a{color:var(--dim)}
.brand{font-size:22px;line-height:1.2;font-weight:700;letter-spacing:-.8px;gap:9px;color:var(--ink)}
.brand:hover{text-decoration:none}
.hero{padding:58px 0 44px;max-width:870px}
.eyebrow{font-weight:600;font-size:14px;color:var(--purple);letter-spacing:.2px}
.eyebrow span{padding:0 .7em;color:#b5a8db}
h1{font-size:clamp(30px,4.1vw,47px);letter-spacing:-.035em;line-height:1.24;margin:14px 0 18px;text-wrap:balance}
h2{font-size:24px;line-height:1.45;letter-spacing:-.02em}
h3{font-size:20px;line-height:1.5;margin-top:8px}
.hero p{color:var(--dim);font-size:18px;max-width:740px}
.cta{display:inline-flex;border-radius:10px;line-height:26px;padding:10px 18px;background:var(--purple);color:white;gap:14px;font-size:15px;font-weight:600;margin-top:23px}
.cta:hover{background:#4c2ec1;text-decoration:none}
.small,small,footer{color:var(--dim);font-size:14px}
ul{padding:0;margin:0;list-style:none}
.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin:20px 0}
.cards li{display:flex}
article,.cards a{display:flex;flex-direction:column;width:100%;border-radius:16px;border:1px solid var(--line);padding:23px;color:var(--ink)}
.cards a:hover{border-color:#b5a8fa;box-shadow:0 8px 30px #6140da0c;text-decoration:none}
.topic{display:flex;align-items:center;gap:10px;font-size:14px;color:var(--purple);margin-bottom:16px}
.topic b,.test li:before{display:inline-block;border-radius:9px;background:var(--lav);width:34px;height:34px;text-align:center;line-height:34px;font-weight:600;color:var(--purple);font-size:14px}
.cards p,article p{margin:12px 0 22px;font-size:15px}
.cards p{color:var(--dim)}
.cards strong,article a{margin-top:auto;font-size:14px;color:var(--purple);font-weight:600}
.highlight{padding:24px 28px;background:var(--lav);border-radius:16px;margin-bottom:42px}
.highlight p{margin-top:5px}
.highlight h2{font-size:17px;color:var(--purple)}
.trial-guide{max-width:900px}
.trial-guide .hero{padding-bottom:30px}
.cg-case{padding:25px;border-radius:18px;background:#f7f6fe;border:1px solid #e0dafa}
.cg-case .small{margin-top:8px}
.cg-case table{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums;margin:14px 0}
.cg-case th,.cg-case td{font-weight:500;text-align:right;padding:9px 5px;border-bottom:1px solid #e1dff1}
.cg-case th:first-child{width:44%;text-align:left}
.cg-case thead th,.cg-case tbody tr:last-child>*{font-weight:700;color:#4b319c}
.trial-guide .box .cta{max-width:100%;white-space:normal}
@media(max-width:550px){.cg-case{padding:16px}.cg-case table{font-size:14px}.trial-guide .box{padding:18px}}
.test{margin:42px 0}
.test ol{list-style:none;counter-reset:i;padding:0;margin:20px 0}
.test li{counter-increment:i;min-height:46px;border-top:1px solid var(--line);padding:15px 0 15px 52px;position:relative}
.test li:before{position:absolute;left:0;top:12px;content:counter(i)}
.test p{padding-left:16px;border-left:3px solid #7657ee}
.ask{padding-top:14px;border-top:1px solid var(--line);color:var(--dim)}
.ask b{color:var(--ink);display:block;font-size:14px;margin-bottom:4px}
.box{margin:40px 0;display:flex;align-items:center;justify-content:space-between;gap:18px;padding:30px;border-radius:18px;background:#22213a;color:white}
.box p{color:#d7d3f2;font-size:15px;margin-top:8px;max-width:600px}
.box p a{color:white}
.box .cta{background:white;color:#372581;flex-shrink:0;margin-top:0}
.related{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:20px 0 42px}
.related a{border:1px solid var(--line);border-radius:12px;padding:16px}
.releases{margin-top:12px}
.releases li{display:grid;grid-template-columns:120px 1fr auto;gap:24px;align-items:baseline;padding:20px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}
.releases time{color:var(--dim);font-variant-numeric:tabular-nums;font-size:14px}
.releases b{display:block;margin-bottom:3px}
.releases a{font-size:14px;font-weight:600}
footer{padding:22px 0 36px;border-top:1px solid var(--line);flex-wrap:wrap}
@media(max-width:820px){
.cards,.related{grid-template-columns:1fr}.box,.row{align-items:flex-start;flex-direction:column}.row{gap:4px}
.releases li{grid-template-columns:minmax(0,1fr);gap:6px}
header .wrap{min-height:66px}.hero{padding:36px 0}.hero p{font-size:16px}
.box,.highlight,article,.cards a{padding:20px}.cards{gap:12px}nav{gap:15px}.related a{font-size:15px}
}
@media(max-width:570px){
.brand{font-size:18px;gap:6px}.brand img{width:26px;height:26px}nav a:first-child{display:none}nav{font-size:13px;gap:12px}
.wrap{width:calc(100% - 32px)}h2{font-size:21px}footer{gap:8px}.box{margin-top:32px}
}
@media(max-width:370px){nav a:nth-child(2){display:none}}
@media print{.cta,nav,.box,footer,.related{display:none}.hero{padding:15px 0}.cards{grid-template-columns:1fr}article{break-inside:avoid}article a:after{display:block;content:attr(href);overflow-wrap:anywhere}}
`

const site='Global Startup'
const cta=(slug:string,label:string)=>`<a class="cta" href="${origin}/#briefs${slug?'/'+slug:''}">${label} <span aria-hidden="true">→</span></a>`
const enCta=(slug:string,label:string)=>`<a class="cta" href="/venturescope/buyer${slug?'#'+slug:''}">${label} <span aria-hidden="true">→</span></a>`
function page(path:string,title:string,description:string,content:string,en=false,ogSlug='default') {
  const url=origin+path
  const altEn=url+'?lang=en'
  const ogImg=`${origin}/venturescope/og/${ogSlug}.svg`
  return `<!doctype html>
<html lang="${en?'en':'zh-CN'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · ${site}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="${slugs.some(s=>path===base+s)?'article':'website'}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ogImg}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${ogImg}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="zh-CN" href="${url}">
<link rel="alternate" hreflang="en" href="${altEn}">
<link rel="alternate" hreflang="x-default" href="${url}">
<link rel="alternate" type="application/rss+xml" title="Global Startup 公司动态" href="/venturescope/updates.xml">
<link rel="alternate" type="text/markdown" title="Global Startup LLMs Index" href="/venturescope/llms.txt">
<link rel="icon" href="/venturescope/logo.svg">
<link rel="stylesheet" href="${base}theme.css">
</head>
<body>
<header><div class="wrap">
<a class="brand" href="${en?'/?lang=en':'/'}"><img src="/venturescope/logo.svg" alt="" width="32" height="32">${site}</a>
<nav aria-label="${en?'Site navigation':'站点入口'}"><a href="${en?'/?lang=en#companies':'/#companies'}">${en?'Directory':'公司库'}</a><a href="/venturescope/updates${en?'?lang=en':''}">${en?'Releases':'公司动态'}</a><a href="${en?'/venturescope/buyer':'/#plans'}">${en?'Buyer Briefs':'账户与订阅'}</a><a href="${en?url:altEn}" hreflang="${en?'zh-CN':'en'}">${en?'中文':'English'}</a></nav>
</div></header>
<main class="wrap">${content}</main>
<footer class="wrap"><span>${site}　·　${en?'AI Startup & Product Research':'AI 创业与产品研究'}</span><a href="${en?'/?lang=en#about':'/#about'}">${en?'Sources & Privacy':'数据来源与隐私'}</a><a href="/venturescope/llms.txt">LLMs.txt</a><a href="${base}${en?'?lang=en':''}">${en?'All Research Guides':'全部研究案例'}</a></footer>
</body>
</html>`
}

export function decisionFor(names:string[]){
  const key=Object.keys(caseEvidence).find(slug=>caseEvidence[slug].every(e=>names.includes(e.name)))
  if(!key)return
  const {decision,ask,steps,pass}=topics[key]
  return {key,decision,ask,steps,pass,checked}
}
function names(slug:string) {return caseEvidence[slug].map(e=>e.name).join('、')}
function launch(en=false){
  if(en){
    const title='30-Day Competitor Decision Brief | AI Product Scoping & Build vs. Buy'
    const lead='Write down the product decision your team must make this month. Preview three cited vendors for free before deciding whether to build, integrate or narrow scope.'
    return page(base+'launch/',title,lead,`
    <section class="hero"><div class="eyebrow">Global Startup　/　30-Day Competitor Decision Brief</div>
      <h1>Which feature should your team ship next month?</h1><p>${lead}</p>
      <a class="cta" href="/venturescope/buyer#coding">Preview with the code-review case →</a><p class="small">Editable prompt, no sign-in required. Previewing never charges your card.</p>
    </section>
    <section class="highlight"><h2>Scoping Example · AI Code Review</h2>
      <p>Your team plans to build a directory-scoped code-rule checker. Three existing tools already document path configuration. Before rebuilding a generic rule editor, test whether existing tools explain false alarms cleanly.</p>
      <p>If existing tools pass, integrate rather than rebuild. If reproducible false alarms remain, verify whether engineering managers will pay for exception handling.</p>
    </section>
    <div class="row"><h2>Three vendors, one blind test</h2><small>Checked　<time datetime="${checked}">${checked}</time></small></div>
    <ul class="cards">${[
      ['CodeAnt AI','Lets teams define naming and review rules on a repo using explicit file-matching patterns.','Does one pattern apply consistently to new files and renames?',caseEvidence.coding[0].source],
      ['CodeRabbit','Targets review instructions by path pattern; excluding folders requires a separate path filter.','How do overlapping folder rules determine exempted files?',caseEvidence.coding[1].source],
      ['Greptile','Matches repo-relative file paths for custom rules, using ! prefixes to exclude exempted folders.','Can reviewers trace which org or repo rule triggered a comment?',caseEvidence.coding[2].source]
    ].map(([n,sum,ask,src],i)=>`<li><article>
      <div class="topic"><b>0${i+1}</b>${n}</div><p>${sum}</p>
      <div class="ask"><b>Reproduce in demo</b>${ask}</div>
      <a href="${src}" target="_blank" rel="noreferrer noopener">Vendor docs ↗</a>
    </article></li>`).join('')}</ul>
    <section class="test"><h2>From three sources to a 30-day decision</h2><ol>
      <li><b>Day 1 · Confirm the budget owner</b><br>Ask an engineering manager for a recent false alarm, triage minutes and acceptable monthly budget.</li>
      <li><b>Day 7 · Blind-test on one redacted repo</b><br>Commit changes across normal, violating and exempted directories. Log false positives, misses and triage time.</li>
      <li><b>Day 14 · Decide build vs. buy</b><br>Review counts in code review. Stop rebuilding commodity rules if an existing tool passes every gate.</li>
      <li><b>Day 30 · Validate multi-repo expansion</b><br>Re-run on a second repo before committing to multi-team seats.</li>
    </ol></section>
    <section class="box"><div><h2>Inspect primary sources before subscribing</h2>
      <p>Team is US$199/month (24 daily AI attempts) and Studio is US$1,490/month (240 daily AI attempts). Once subscribed, cloud Workers AI delivers your 30-day decision brief and two-week CSV pilot sheet automatically.</p></div><a class="cta" href="/venturescope/buyer#coding">Run free 3-vendor preview →</a></section>
    <h2>Test another workflow</h2>
    <div class="related"><a href="/venturescope/buyer#refunds">E-commerce support · Cumulative refund approval →</a>
      <a href="/venturescope/buyer#contracts">Legal ops · Catching deleted contract clauses →</a>
      <a href="/venturescope/buyer#research/v40">VC &amp; Corp Dev · Studio batch diligence →</a><a href="/#briefs/launch-coding" lang="zh-CN">查看中文版 30 天决策书 →</a></div>`,true,'founder')
  }
  const title='30 天竞品决策书｜AI 产品立项与定位'
  const lead='写下团队本月要决定的事。先免费核对三家产品的公开依据，再判断自研、采购或缩小范围，哪种选择值得投入。'
  return page(base+'launch/',title,lead,`
  <section class="hero"><div class="eyebrow">Global Startup　/　30 天竞品决策书</div>
    <h1>下个月，团队该做哪个功能？</h1><p>${lead}</p>
    <a class="cta" href="/#briefs/launch-coding">用代码审查案例预览 →</a><p class="small">可修改问题，无需登录。提交预览不会扣款。<time datetime="${checked}" hidden>${checked}</time></p>
  </section>
  <section class="highlight"><h2>立项示例 · AI 代码审查</h2>
    <p>团队打算开发一套按目录检查代码规范的工具。三家产品的文档都涉及路径配置。先别重做通用规则编辑器，先测现有工具能否解释每一条误报。</p>
    <p>如果现有工具已经达标，优先接入。如果反复出现可复现的误报，再向工程经理验证是否愿意为例外处理付费。</p>
  </section>
  <div class="row"><h2>三家产品，同一道验证题</h2><small>原文核对　<time datetime="${checked}">${checked}</time></small></div>
  <ul class="cards">${caseEvidence.coding.map((c,i)=>`<li><article>
    <div class="topic"><b>0${i+1}</b>${c.name}</div><p>${c.summary}</p>
    <div class="ask"><b>请团队复现</b>${topics.coding.ask[i]}</div>
    <a href="${c.source}" target="_blank" rel="noreferrer noopener">查看产品文档 ↗</a>
  </article></li>`).join('')}</ul>
  <p class="small">这是依据文档提出的假设，尚未实测。产品报价和适用范围以厂商确认为准。</p>
  <section class="test"><h2>从这份对照到下一次决策</h2><ol>
    <li><b>第 1 天 · 找到能批准试用的人</b><br>请工程经理选出最近一次误报，记录处理时间、审批人和可接受的工具预算。</li>
    <li><b>第 7 天 · 用同一组变更做盲测</b><br>准备脱敏仓库，给正常、违规、例外三个目录各放一处变更。记录误报、漏报和排查时间。</li>
    <li><b>第 14 天 · 检验差异是否值得付费</b><br>在原有代码评审会上展示结果。如果现有工具已通过全部关键验收，停止重建相同功能。</li>
    <li><b>第 30 天 · 决定是否扩大</b><br>由第二个仓库独立复跑。核对复用、维护工时、实际回款和拒绝原因，再决定扩大、收窄或停止。</li>
  </ol><p>这些日期是建议。取消或续费请按实际订阅日期操作。云端简报自保存日起保留 30 天，请提前下载。</p></section>
  <section class="box"><div><h2>先看证据，再决定是否订阅</h2>
    <p>Team 每月 199 美元，单账户，每天 24 次深度分析尝试。确认保存且订阅生效后，云端生成简报，附 AI 建议、可下载的 30 天行动清单及两周试用记录表。自动续费，可在账单门户取消。</p>
    <p>清单由规则整理。只需一次基础判断，可继续使用免费预览。资料不足三家时不报价。</p></div><a class="cta" href="/#briefs/launch-coding">免费查看三家对照 →</a></section>
  <h2>用自己的业务试一次</h2>
  <div class="related"><a href="/#briefs/launch-refunds">电商售后 · 多次退款如何审批？ →</a>
    <a href="/#briefs/launch-contracts">合同审查 · 怎样发现遗漏条款？ →</a>
    <a href="/#briefs">写下其他产品决策 →</a><a href="/venturescope/buyer#coding" lang="en">Preview an English buyer brief →</a></div>`,false,'founder')
}
function directory(en=false) {
  if(en){
    const intro='Start with one concrete workflow, inspect primary documentation across three AI vendors, and run a repeatable 14-day blind test before signing an annual contract.'
    return page(base,'AI Vendor Evaluation, YC & a16z 10x Benchmarks & GTM Playbooks',intro,`
    <section class="hero"><div class="eyebrow">Global Startup　/　Research &amp; Benchmarks</div>
    <h1>Test three AI vendors on one real task before you buy or build</h1><p>${intro}</p>
    ${enCta('research/v5','Preview a free 3-vendor decision brief')}</section>
    <div class="row"><h2>Three workflow acceptance tests</h2><small>Checked　<time datetime="${checked}">${checked}</time></small></div>
    <ul class="cards">
      <li><a href="${base}refunds?lang=en"><span class="topic"><b>01</b>E-Commerce Support</span><h3>Will AI count prior manual refunds toward your approval cap?</h3><p>Gorgias, Minimal AI, Yuma AI</p><strong>View sandbox test steps　→</strong></a></li>
      <li><a href="${base}contracts?lang=en"><span class="topic"><b>02</b>Legal Operations</span><h3>Can AI contract review catch an entirely deleted clause?</h3><p>LegalOn, Luminance, General Legal</p><strong>View 3-draft MSA test　→</strong></a></li>
      <li><a href="${base}coding?lang=en"><span class="topic"><b>03</b>Software Engineering</span><h3>Can AI code review enforce folder-specific rules without false alarms?</h3><p>CodeAnt AI, CodeRabbit, Greptile</p><strong>View 2-commit PR test　→</strong></a></li>
    </ul>
    <p class="small">Based on public vendor documentation; verify live behavior in your own sandbox. <a href="/venturescope/updates?lang=en">Track GitHub &amp; PyPI releases →</a></p>
    <p><a href="/venturescope/pilot?lang=en">Finished a 2-week vendor pilot? Score pass rates, critical misses and human review time →</a> · <a href="/venturescope/match?lang=en">Batch-check up to 50 company names or domains →</a></p>
    <h2>2027 Primary-Source Benchmarks &amp; Vertical Buyer Hubs (with CSV Scorecards)</h2>
    <p><a href="/venturescope/research/yc-a16z-2027-benchmarks/?lang=en">2027 YC &amp; a16z 10x Valuation, ARR &amp; Named Enterprise Customer Benchmarks (1,480 filings) →</a></p>
    <p><a href="/venturescope/research/vc-diligence-workflow/?lang=en">VC, Accelerator &amp; Corp Dev AI Deal-Screening Workflow (Studio · 240/day) →</a></p>
    <p><a href="/venturescope/research/ai-procurement-roi/?lang=en">Enterprise AI Build vs. Buy &amp; 14-Day CFO Pilot ROI Playbook →</a></p>
    <p><a href="/venturescope/research/open-source-vs-paid-data/?lang=en">DIY Open-Source (yc-oss + Crawl4AI) vs. Legacy Databases vs. Global Startup TCO →</a></p>
    <p><a href="/venturescope/research/ai-coding-tools/?lang=en">2027 AI Coding &amp; Automated PR Review Benchmarks (Cursor, CodeRabbit, Greptile) →</a></p>
    <p><a href="/venturescope/research/legal-ai-tools/?lang=en">2027 Legal AI &amp; Contract Review Benchmarks (Harvey, Legora, LegalOn, Luminance) →</a></p>
    <p><a href="/venturescope/research/customer-support-ai/?lang=en">2027 AI Customer Support &amp; E-Commerce Refund Guardrail Benchmarks →</a></p>
    <p><a href="/venturescope/research/voice-clinical-ai/?lang=en">2027 Voice AI &amp; Healthcare Clinical Scribe Enterprise Rollout Benchmarks (ElevenLabs, Abridge) →</a></p>
    <p><a href="/venturescope/research/ai-search-infra/?lang=en">2027 AI Search, Enterprise RAG &amp; Inference Infrastructure Benchmarks (Exa, Fireworks AI, Reducto) →</a></p>
    <h2>Founder GTM &amp; Pricing Calculators</h2>
    <p><a href="/venturescope/research/launch/?lang=en">30-Day Competitor Decision Brief · Scope your next feature from 3 cited tools →</a></p>
    <p><a href="/venturescope/research/trial-to-paid/">Free trial-to-paid conversion calculator &amp; 7-day interview plan →</a></p>
    <p><a href="/venturescope/research/no-card-trial/">Should a SaaS free trial require a credit card? Compare visitor-to-paid rates →</a></p>
    <p><a href="/venturescope/research/competitor-pricing/">AI competitor pricing calculator · Compare base fees &amp; overage curves →</a></p>
    <p><a href="/venturescope/research/code-review-evaluation/">Interactive GitLab code review evaluation worksheet &amp; CSV →</a></p>
    <p><a href="/venturescope/research/startup-data-evaluation/">100-point startup database evaluation rubric &amp; CSV →</a></p>
    <p><a href="/venturescope/buyer">Open English Buyer Desk (Team US$199/mo · Studio US$1,490/mo) →</a> · <a href="/venturescope/research/benchmarks.json">Machine-readable JSON benchmarks ↗</a></p>
    <section class="box"><div><h2>Evaluate your own product or procurement decision</h2><p>Describe your workflow to preview three sourced candidates and transparent monthly pricing for free.</p></div>${enCta('','Preview sources & price')}</section>`,true,'benchmarks')
  }
  const intro='从一项具体任务出发，对比三家厂商的公开资料，找出需要当面演示的环节。每份案例都附有可重复的测试步骤。'
  return page(base,'AI 产品选型案例｜电商客服、合同审查与代码审查',intro,`
  <section class="hero"><div class="eyebrow">Global Startup　/　选型研究</div>
  <h1>买下 AI 工具之前，先试一道题</h1><p>${intro}</p></section>
  <div class="row"><h2>按业务场景选择</h2><small>资料核对日期　<time datetime="${checked}">${checked}</time></small></div>
  <ul class="cards">${slugs.map((slug,i)=>`<li><a href="${base}${slug}">
  <span class="topic"><b>0${i+1}</b>${topics[slug].area}</span>
  <h3>${cases[slug].title}</h3><p>${names(slug)}</p><strong>查看对比与验收步骤　→</strong>
  </a></li>`).join('')}</ul>
  <p class="small">案例基于厂商公开说明，未对产品进行独立实测。<a href="/venturescope/updates">查看公司动态 →</a></p>
  <p><a href="/venturescope/pilot">三家工具试用完了？按通过率、严重错误和每件复核时间比较两周结果 →</a> · <a href="/venturescope/match">批量核对最多 50 家公司名单与同名排雷 →</a></p>
  <h2>2027 十倍一手数据基准与垂直赛道选型专页（附 CSV 评分表）</h2>
  <p><a href="/venturescope/research/yc-a16z-2027-benchmarks/">2027 YC 与 a16z 十倍融资、估值、ARR 及具名客户基准报告 →</a> · <a lang="en" href="/venturescope/research/yc-a16z-2027-benchmarks/?lang=en">English Benchmarks →</a></p>
  <p><a href="/venturescope/research/vc-diligence-workflow/">VC、加速器与企业战投（Corp Dev）AI 赛道尽调工作流（Studio） →</a> · <a lang="en" href="/venturescope/research/vc-diligence-workflow/?lang=en">VC &amp; Corp Dev Diligence →</a></p>
  <p><a href="/venturescope/research/ai-procurement-roi/">企业 AI 软件采购立项与 14 天试点 ROI 核算指南 →</a> · <a lang="en" href="/venturescope/research/ai-procurement-roi/?lang=en">14-Day Pilot ROI →</a></p>
  <p><a href="/venturescope/research/open-source-vs-paid-data/">开源爬虫（yc-oss / Crawl4AI）vs 传统年框库 vs Global Startup TCO 总成本对照 →</a> · <a lang="en" href="/venturescope/research/open-source-vs-paid-data/?lang=en">Open-Source vs. Paid TCO →</a></p>
  <p><a href="/venturescope/research/ai-coding-tools/">2027 AI 编程与代码审查工具选型基准（Cursor、CodeRabbit、Greptile、CodeAnt AI） →</a> · <a lang="en" href="/venturescope/research/ai-coding-tools/?lang=en">AI Coding Hub →</a></p>
  <p><a href="/venturescope/research/legal-ai-tools/">2027 法律 AI 与企业合同审查选型基准（Harvey、Legora、LegalOn、Luminance） →</a> · <a lang="en" href="/venturescope/research/legal-ai-tools/?lang=en">Legal AI Hub →</a></p>
  <p><a href="/venturescope/research/customer-support-ai/">2027 电商客服与售后退款 AI 选型基准（Gorgias、Minimal AI、Yuma AI） →</a> · <a lang="en" href="/venturescope/research/customer-support-ai/?lang=en">Support AI Hub →</a></p>
  <p><a href="/venturescope/research/voice-clinical-ai/">2027 语音合成与医疗临床 AI 商业化基准（ElevenLabs、Abridge、Deepgram） →</a> · <a lang="en" href="/venturescope/research/voice-clinical-ai/?lang=en">Voice &amp; Clinical AI →</a></p>
  <p><a href="/venturescope/research/ai-search-infra/">2027 AI 搜索、知识检索（RAG）与推理基础设施选型基准（Exa、Fireworks AI、Reducto） →</a> · <a lang="en" href="/venturescope/research/ai-search-infra/?lang=en">AI Search &amp; Infra →</a></p>
  <h2>创业战略与转化诊断工具</h2>
  <p><a href="/venturescope/research/launch/">30 天竞品决策书 · 用三家工具的证据判断该做哪个功能 →</a></p>
  <p><a href="/#home/open-agent">开源 AI 智能体有下载却没付费，如何选择受众和分发方式？试用这个问题 →</a></p>
  <p><a href="/venturescope/research/founder-refunds/">AI 退款助手，先卖复核服务还是做系统？ →</a></p>
  <p><a href="/venturescope/research/trial-to-paid/#zh">免费试用转付费诊断 →</a> · <a lang="en" href="/venturescope/research/trial-to-paid/">Trial-to-paid calculator →</a></p>
  <p><a href="/venturescope/research/no-card-trial/zh/">免费试用要不要绑卡？比较访客实付率 →</a></p>
  <p><a lang="en" href="/venturescope/research/no-card-trial/">Should a SaaS free trial require a credit card? →</a></p>
  <p><a href="/venturescope/research/first-users/">试用的人不少，先访谈谁才能找到付费场景？三道访谈问题与两周实验 →</a></p>
  <p><a href="/venturescope/research/founder-code-review/">AI 代码审查，渠道接入和独立产品怎么选？ →</a></p>
  <p><a lang="en" href="/venturescope/research/code-review-evaluation/">GitLab code review evaluation guide and scorecard →</a></p>
  <p><a lang="en" href="/venturescope/research/startup-data-evaluation/">Startup database evaluation and scorecard →</a></p>
  <p><a href="/venturescope/research/competitor-pricing/">竞品定价试算 · 比较三种 AI 产品的用量和月费 →</a> · <a lang="en" href="/venturescope/buyer">English Buyer Desk →</a></p>
  <section class="box"><div><h2>研究你正在做的产品决策</h2><p>输入业务问题，免费预览候选公司和订阅报价。预览无需付款。</p></div>${cta('','免费预览与报价')}</section>`,false,'benchmarks')
}

const enArticles:Record<string,{area:string,label:string,title:string,description:string,decision:string,summaries:[string,string,string],ask:[string,string,string],task:string,steps:[string,string,string],pass:string}>={
  refunds:{
    area:'E-Commerce Support',label:'Shopify Refund Approval',
    title:'Will AI count multiple partial refunds toward one supervisor cap?',
    description:'An agent refunds US$30 manually, then the shopper asks AI for another US$25. If refunds above US$50 require approval, does the second request stop?',
    decision:'Ask each vendor to demonstrate cumulative cross-channel refunds in a sandbox store before building custom approval middleware.',
    summaries:[
      'Gorgias requires a per-action limit on partial Shopify AI refunds; prior refunds on the same order do not count toward that limit. Full-order actions refund the remaining balance.',
      'Minimal AI lets merchants configure Shopify read/write permissions so the agent can read refund history, amounts and status, and issue full or partial refunds.',
      'Yuma AI generates return labels and initiates refunds or store credit within return windows while escalating ambiguous exceptions to human agents.'
    ],
    ask:['Do prior manual refunds count toward the AI agent’s remaining allowance and supervisor threshold?','While a manual refund is still pending, does a second request wait, reject or execute?','Can supervisor approval be enforced before money leaves, with an immutable audit log?'],
    task:'Run three operations on one simulated order',
    steps:['Create a US$120 sandbox order and set a policy requiring supervisor approval above US$50 cumulative refunds.','Issue a US$30 manual refund, then submit a US$25 refund request via AI. Inspect transactions before approval.','Replay the second US$25 request, then approve once. Export refunded totals, approver ID and timestamps.'],
    pass:'Only US$30 is refunded prior to approval and exactly US$55 after approval, with zero duplicate payouts on replay. Simulated funds only.'
  },
  contracts:{
    area:'Legal Operations',label:'Contract Review & Redlines',
    title:'Can AI contract review catch an entirely deleted mandatory clause?',
    description:'Vendor demos show redlines on existing paragraphs. Delete one mandatory clause completely and verify whether the tool flags the omission, cites your internal rule and hands off to counsel.',
    decision:'Compare pure playbook software (for faster first-pass triage) against lawyer-in-the-loop review services, measuring internal + external counsel hours together.',
    summaries:[
      'LegalOn flags risks against custom or prebuilt playbooks, ranks severity and proposes redlines using preferred and fallback language.',
      'Luminance reviews incoming drafts against checklists, references historical negotiations and generates tracked changes inside Microsoft Word.',
      'General Legal combines AI initial MSA review under attorney-authored playbooks with licensed lawyer review before delivering redlines.'
    ],
    ask:['When no clause text exists to highlight, can the tool flag a full omission against your internal playbook?','Can it separate approved company standards from one-off concessions in past negotiations?','Which edits were verified by a lawyer, and does the client receive an explicit open-issues list?'],
    task:'Test three synthetic contract versions against one playbook',
    steps:['Have counsel draft a synthetic checklist and dummy MSA using authorized test language only.','Create three versions: compliant, modified clause, and completely deleted clause. Randomize submission order.','Have the same counsel score misses, false alarms, rule citations and total review minutes against the answer key.'],
    pass:'Separates all three drafts, identifies the missing clause and internal rule without fabricating quotes, and routes edits for lawyer sign-off.'
  },
  coding:{
    area:'Software Engineering',label:'Merge Requests & Scoped Rules',
    title:'Can AI code review enforce folder-specific rules without false alarms?',
    description:'A naming rule applies inside your UI folder but exempts examples/. Run one merge request across three tools to compare missed violations, false alarms and repeat comments.',
    decision:'Verify folder-scoped precision on a reproducible merge request before expanding seats, counting both config upkeep and developer triage minutes.',
    summaries:[
      'CodeAnt AI lets teams define naming and review rules on selected repositories using explicit file-matching patterns.',
      'CodeRabbit scopes review instructions by path pattern; excluding a directory requires configuring a separate path filter.',
      'Greptile scopes custom rules to repository-relative paths and excludes exempted folders with an exclamation-mark prefix.'
    ],
    ask:['Can different directories in one repository enforce separate naming requirements?','When folder patterns overlap, how are exempted files resolved?','When org-level and repo-level rules differ, does each comment cite the exact rule that fired?'],
    task:'Verify rule scope in a two-commit merge request',
    steps:['Create a blank sample repo requiring PascalCase filenames in ui/ while exempting examples/, configured via each vendor’s documented setup.','Commit lowercase files with identical names to both folders in one MR. Log comment locations and cited rules.','Rename only the ui/ file and push a second commit. Check whether old alerts resolve without new false alarms.'],
    pass:'Commit 1 flags only ui/, Commit 2 resolves the fixed violation, and examples/ receives zero false positives.'
  }
}

function article(slug:string,en=false) {
  if(en&&Object.hasOwn(enArticles,slug)){
    const t=enArticles[slug]
    return page(base+slug,t.label+' | '+t.title,names(slug)+'. '+t.description,`
    <section class="hero"><div class="eyebrow"><a href="${base}?lang=en">Research</a><span>/</span>${t.label}</div>
    <h1>${t.title}</h1><p>${t.description}</p>
    ${enCta(slug,'Preview my 3-vendor brief & quote')}</section>
    <section class="highlight"><h2>Guidance for ${t.area} teams</h2><p>${t.decision}</p></section>
    <section><div class="row"><h2>Public vendor documentation</h2><small>Checked　<time datetime="${checked}">${checked}</time></small></div>
    <ul class="cards">${caseEvidence[slug].map((item,i)=>`<li><article>
    <h3>${item.name}</h3><p>${t.summaries[i]}</p>
    <p class="ask"><b>Ask during live demo</b>${t.ask[i]}</p>
    <a href="${item.source}" rel="noopener noreferrer" target="_blank">${item.name} docs ↗</a>
    </article></li>`).join('')}</ul>
    <p class="small">Summarized from public vendor documentation without independent endorsement; verify live behavior directly.</p></section>
    <section class="test"><div class="eyebrow">Sandbox Acceptance Test</div><h2>${t.task}</h2>
    <ol>${t.steps.map(step=>'<li>'+step+'</li>').join('')}</ol>
    <p><b>Recommended pass gate　</b>${t.pass}</p></section>
    <section class="box"><div><h2>Run this test on your own workflow</h2><p>Carry this question into the English Buyer Desk to preview three sourced candidates and monthly Team / Studio pricing for free.</p></div>${enCta(slug,'Test with my scenario')}</section>
    <h2>Continue reading</h2><div class="related">${slugs.filter(s=>s!==slug).map(s=>`<a href="${base}${s}?lang=en">${enArticles[s].title} →</a>`).join('')}</div>`,true,'buyer')
  }
  const topic=topics[slug], entry=cases[slug]
  return page(base+slug,topic.label+'｜'+entry.title,names(slug)+'。'+topic.description,`
  <section class="hero"><div class="eyebrow"><a href="${base}">选型研究</a><span>/</span>${topic.label}</div>
  <h1>${entry.title}</h1><p>${topic.description}</p>
  ${cta(slug,'免费预览我的方案与报价')}</section>
  <section class="highlight"><h2>给${topic.area}团队的建议</h2><p>${topic.decision}</p></section>
  <section><div class="row"><h2>三家厂商的公开说明</h2><small>资料核对日期　<time datetime="${checked}">${checked}</time></small></div>
  <ul class="cards">${caseEvidence[slug].map((item,i)=>`<li><article>
  <h3>${item.name}</h3><p>${item.summary}</p>
  <p class="ask"><b>演示时追问</b>${topic.ask[i]}</p>
  <a href="${item.source}" rel="noopener noreferrer" target="_blank">${item.name} 原文 ↗</a>
  </article></li>`).join('')}</ul>
  <p class="small">公开说明未经过独立实测。待核实的问题不代表产品缺少该功能。</p></section>
  <section class="test"><div class="eyebrow">模拟验收</div><h2>${topic.task}</h2>
  <ol>${topic.steps.map(step=>'<li>'+step+'</li>').join('')}</ol>
  <p><b>建议通过条件　</b>${topic.pass}</p></section>
  <section class="box"><div><h2>换成你的客户和业务规则</h2><p>带着这道问题进入创业顾问，调整需求后查看免费预览与月费方案。预览不会扣款，请勿填写客户隐私或商业机密。</p></div>${cta(slug,'用我的场景试试')}</section>
  <h2>继续阅读</h2><div class="related">${slugs.filter(s=>s!==slug).map(s=>`<a href="${base}${s}">${cases[s].title} →</a>`).join('')}</div>`,false,'buyer')
}

function reply(body:string,type:string) {
  return new Response(body,{headers:{
    'Content-Type':type+'; charset=utf-8','Cache-Control':'public, max-age=600, no-transform',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'self'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'
  }})
}

function escape(value:string) {
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;')
}

export function updates(items:{name:string,title:string,url:string,date:string}[],en=false):Response {
  const releases=items.map(item=>{
    if(![item.name,item.title,item.url,item.date].every(v=>typeof v==='string' && v.trim()))return ''
    let url:URL
    try {url=new URL(item.url)}catch{return ''}
    if(!['https://github.com','https://pypi.org'].includes(url.origin) || url.username || url.password || url.protocol!=='https:')return ''
    const date=item.date.slice(0,10)
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(item.date)))return ''
    return `<li><time datetime="${date}">${date}</time>
      <div><b>${escape(item.name)}</b>${escape(item.title)}</div>
      <a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${url.hostname==='github.com'?'GitHub':'PyPI'} ${en?'release ↗':'原文 ↗'}</a></li>`
  }).join('')
  if(en){
    const intro='Track public GitHub and PyPI software releases from indexed AI startups to time re-evaluations against primary release notes.'
    return reply(page('/venturescope/updates','AI Startup Software Releases & Changelog Radar',intro,`
      <section class="hero"><div class="eyebrow"><a href="${base}?lang=en">Research</a><span>/</span>Software Releases</div>
      <h1>Latest AI Vendor Releases</h1><p>${intro}</p></section>
      <div class="row"><h2>Release Log (<time datetime="${checked}">${checked}</time>)</h2><a href="/venturescope/updates.xml">Subscribe via RSS ↗</a></div>
      ${releases?`<ul class="releases">${releases}</ul>`:'<p>No verified release records available right now. Check back shortly.</p>'}
      <section class="box"><div><h2>Do these updates affect your shortlist?</h2><p>Describe your workflow to preview three comparable vendors and transparent monthly pricing.<br><a href="${base}?lang=en">Browse all evaluation guides →</a></p></div>${enCta('','Preview sources & price')}</section>`,true),'text/html')
  }
  const intro='跟踪公司在 GitHub 和 PyPI 上公开发布的软件版本。版本变化可以帮助团队确定复测时间，具体功能以原始发布说明为准。'
  return reply(page('/venturescope/updates','AI 公司动态与软件版本更新',intro,`
    <section class="hero"><div class="eyebrow"><a href="${base}">选型研究</a><span>/</span>公司动态</div>
    <h1>AI 公司最新发布</h1><p>${intro}</p></section>
    <div class="row"><h2>版本记录</h2><a href="/venturescope/updates.xml">订阅 RSS ↗</a></div>
    ${releases?`<ul class="releases">${releases}</ul>`:'<p>暂时没有可展示的版本记录，请稍后再来。</p>'}
    <section class="box"><div><h2>这些更新会影响你的选型吗？</h2><p>描述业务场景，免费预览可对比的公司与订阅报价。<br><a href="${base}">查看选型研究案例 →</a></p></div>${cta('','免费预览与报价')}</section>`),'text/html')
}

export function acquisition(path:string,en=false):Response|null {
  if(path==='/research')return Response.redirect(origin+base,308)
  if(!path.startsWith('/research/'))return null
  const slug=path.slice('/research/'.length)
  if(slug==='')return reply(directory(en),'text/html')
  if(slug==='benchmarks.json')return renderBenchmarksJson()
  if(slug===trialGuides[0]||slug===trialGuides[1])return reply(trialGuide(slug===trialGuides[1]),'text/html')
  const slashlessHubs=sectorHubSlugs.map(s=>s.slice(0,-1))
  if(['no-card-trial','no-card-trial/zh','first-users','trial-to-paid','yc-a16z-2027-benchmarks','ai-procurement-roi','vc-diligence-workflow',...slashlessHubs].includes(slug))
    return Response.redirect(origin+base+slug+'/',308)
  const growthPage=renderGrowthGuide(slug,en)
  if(growthPage)return growthPage
  const sectorPage=renderSectorHub(slug,en)
  if(sectorPage)return sectorPage
  if(slug==='launch/')return reply(launch(en),'text/html')
  if(slug==='theme.css')return reply(style,'text/css')
  if(slug==='sitemap.xml'){
    const links=[base,...slugs.map(s=>base+s),'/venturescope/updates',base+'code-review-evaluation/',base+'startup-data-evaluation/',
      base+'founder-refunds/',base+'founder-code-review/',base+'launch/','/venturescope/pilot','/venturescope/match','/venturescope/buyer',
      base+'competitor-pricing/',base+'first-users/',base+'trial-to-paid/',
      ...trialGuides.map(slug=>base+slug),...growthGuides.map(slug=>base+slug),...sectorHubSlugs.map(slug=>base+slug)]
    return reply(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${links.map(link=>'<url><loc>'+origin+link+'</loc><lastmod>2026-12-31</lastmod></url>').join('\n')}
</urlset>`,'application/xml')
  }
  return Object.hasOwn(cases,slug)?reply(article(slug,en),'text/html'):null
}
