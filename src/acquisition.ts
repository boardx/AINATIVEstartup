// Product claims are editorial snapshots. Keep them separate from generated advice.
const origin='https://global-startup.org'
const base='/venturescope/research/'
const checked='2026-12-25'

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
    {name:'Gorgias',summary:'Shopify 店铺给人工客服设置的退款上限不适用于 AI 动作。AI 部分退款可单独设置金额上限。',source:'https://docs.gorgias.com/en-US/set-refund-caps-and-reasons-for-shopify-9404746'},
    {name:'Minimal AI',summary:'可查阅 Shopify 历史退款记录，按商品全额或部分原路退款，商家可配置读写权限。',source:'https://gominimal.ai/integrations/shopify'},
    {name:'Yuma AI',summary:'可按商家政策核对退货资格、生成退货标签并发起退款，例外情况可移交人工处理。',source:'https://yuma.ai/use-cases/sup002-instantly-process-returns-and-refunds-with-zero-agent-time'}
  ],
  contracts:[
    {name:'LegalOn',summary:'可按企业自己的合同审查标准或预置规则识别偏差，结合首选条款和备选表述提出修订建议。',source:'https://www.legalontech.com/review'},
    {name:'Luminance',summary:'支持按核对清单审查来稿，参考历史谈判记录，并在 Microsoft Word 内生成修订标记。',source:'https://www.luminance.com/platform/product/negotiation'},
    {name:'General Legal',summary:'提供律师参与的合同服务。主服务协议先经 AI 初审，再由律师判断、协商并更新客户审查标准。',source:'https://general.legal/blog/ai-native-msa-review'}
  ],
  coding:[
    {name:'CodeAnt AI',summary:'支持按代码仓库配置团队审查规则。质量检查未通过时，可修改后重新提交并触发检查。',source:'https://docs.codeant.ai/pull_request/quality_gates/setup'},
    {name:'CodeRabbit',summary:'可按文件路径匹配规则，在审查配置中为符合指定路径模式的文件设置专门的审查要求。',source:'https://docs.coderabbit.ai/pr-reviews/review-instructions'},
    {name:'Greptile',summary:'支持组织默认配置和仓库配置，可为指定仓库、目录或文件类型划定审查规则的范围。',source:'https://www.greptile.com/learning'}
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
function page(path:string,title:string,description:string,content:string) {
  const url=origin+path
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · ${site}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="${slugs.some(s=>path===base+s)?'article':'website'}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<link rel="canonical" href="${url}">
<link rel="alternate" type="application/rss+xml" title="Global Startup 公司动态" href="/venturescope/updates.xml">
<link rel="icon" href="/venturescope/logo.svg">
<link rel="stylesheet" href="${base}theme.css">
</head>
<body>
<header><div class="wrap">
<a class="brand" href="/"><img src="/venturescope/logo.svg" alt="" width="32" height="32">${site}</a>
<nav aria-label="站点入口"><a href="/#companies">公司库</a><a href="/venturescope/updates">公司动态</a><a href="/#plans">账户与订阅</a></nav>
</div></header>
<main class="wrap">${content}</main>
<footer class="wrap"><span>${site}　·　AI 创业与产品研究</span><a href="/#about">数据来源与隐私</a><a href="${base}">全部研究案例</a></footer>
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
function directory() {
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
  <section class="box"><div><h2>研究你正在做的产品决策</h2><p>输入业务问题，免费预览候选公司和订阅报价。预览无需付款。</p></div>${cta('','免费预览与报价')}</section>`)
}

function article(slug:string) {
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
  <h2>继续阅读</h2><div class="related">${slugs.filter(s=>s!==slug).map(s=>`<a href="${base}${s}">${cases[s].title} →</a>`).join('')}</div>`)
}

function reply(body:string,type:string) {
  return new Response(body,{headers:{
    'Content-Type':type+'; charset=utf-8','Cache-Control':'public, max-age=600',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'self'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'
  }})
}

function escape(value:string) {
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;')
}

export function updates(items:{name:string,title:string,url:string,date:string}[]):Response {
  const releases=items.map(item=>{
    if(![item.name,item.title,item.url,item.date].every(v=>typeof v==='string' && v.trim()))return ''
    let url:URL
    try {url=new URL(item.url)}catch{return ''}
    if(!['https://github.com','https://pypi.org'].includes(url.origin) || url.username || url.password || url.protocol!=='https:')return ''
    const date=item.date.slice(0,10)
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(item.date)))return ''
    return `<li><time datetime="${date}">${date}</time>
      <div><b>${escape(item.name)}</b>${escape(item.title)}</div>
      <a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${url.hostname==='github.com'?'GitHub':'PyPI'} 原文 ↗</a></li>`
  }).join('')
  const intro='跟踪公司在 GitHub 和 PyPI 上公开发布的软件版本。版本变化可以帮助团队确定复测时间，具体功能以原始发布说明为准。'
  return reply(page('/venturescope/updates','AI 公司动态与软件版本更新',intro,`
    <section class="hero"><div class="eyebrow"><a href="${base}">选型研究</a><span>/</span>公司动态</div>
    <h1>AI 公司最新发布</h1><p>${intro}</p></section>
    <div class="row"><h2>版本记录</h2><a href="/venturescope/updates.xml">订阅 RSS ↗</a></div>
    ${releases?`<ul class="releases">${releases}</ul>`:'<p>暂时没有可展示的版本记录，请稍后再来。</p>'}
    <section class="box"><div><h2>这些更新会影响你的选型吗？</h2><p>描述业务场景，免费预览可对比的公司与订阅报价。<br><a href="${base}">查看选型研究案例 →</a></p></div>${cta('','免费预览与报价')}</section>`),'text/html')
}

export function acquisition(path:string):Response|null {
  if(path==='/research')return Response.redirect(origin+base,308)
  if(!path.startsWith('/research/'))return null
  const slug=path.slice('/research/'.length)
  if(slug==='')return reply(directory(),'text/html')
  if(slug==='theme.css')return reply(style,'text/css')
  if(slug==='sitemap.xml'){
    const links=[base,...slugs.map(s=>base+s),'/venturescope/updates']
    return reply(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${links.map(link=>'<url><loc>'+origin+link+'</loc></url>').join('\n')}
</urlset>`,'application/xml')
  }
  return Object.hasOwn(cases,slug)?reply(article(slug),'text/html'):null
}
