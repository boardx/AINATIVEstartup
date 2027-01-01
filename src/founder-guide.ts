import {caseEvidence,caseEvidenceChecked,decisionFor} from './acquisition.ts'
import {prices,allowances} from './plans.ts'
import {founderTrends} from './founder-trends.ts'

const base='/venturescope/research/'
const origin='https://global-startup.org'

export const founderGuides=[
  {
    slug:'founder-refunds',topic:'refunds',preset:'refunds',label:'电商售后',
    title:'做 AI 退款助手，先卖服务还是软件？',
    description:'面向 Shopify 售后团队，用一笔分两次退的订单，对照 Gorgias、Minimal AI 和 Yuma AI 的公开说明，比较复核服务、渠道合作与独立产品。',
    intro:'假设你能接触几位网店售后主管，却还没有店铺写入权限。可以先按批交付退款复核单，看看主管是否愿意为少查一遍历史记录付费。',
    example:'模拟订单 · 120 美元',rule:'假设商家规定，同一订单累计退款超过 50 美元，须经主管批准。',
    rows:[['客服已退款','30 美元'],['顾客再次申请','25 美元'],['若批准，累计退款','55 美元']],
    expected:'第二笔等审批，重复申请不多退。',
    focus:'能否把跨渠道的两笔退款放在一起核对？',
    alternatives:'先观察售后人员如何查历史退款。若店铺现有配置已经能拦住重复申请，而且核对只需几秒，单卖审批功能的理由就很弱。',
    routes:[
      ['按批复核退款','向售后主管交付带政策依据、已退金额和待确认项的建议单。按验收通过的批次收费，退款仍由店铺决定。','能拿到授权样本时先试。若逐单补查和返工耗尽服务费，暂停增加服务量。'],
      ['嵌入客服平台','和系统实施商把累计金额与例外提示放在工单旁。先算清每家店的接入工时和渠道分成。','有合作方能引荐试点店铺再接入。若查不到跨渠道记录，先退回人工复核。'],
      ['做多店审批工具','让商家按店铺配置退款规则，回看同一订单的审批历史。按店铺试报月费，计入持续维护成本。','让第二家店独立配置。若每换一家都得重写判断逻辑，先保留服务模式。']
    ],
    trial:'主管真的能少花时间吗？',
    steps:[
      '请售后人员回忆最近一次分次退款。只记核对步骤和用时。用虚构订单编出 20 个案例，包含刚好达到门槛、超过门槛、退款处理中和重复申请，预先写好判断标准。',
      '在隔离的测试店铺里，一组沿用原流程，一组先看建议单。两组核对同一批案例，交换样本顺序。记录每单总工时，包含找资料、复核和返工。全程只用模拟资金。',
      '对照上面的模拟订单，重复发送第二笔申请。核对审批前是否仍只退了 30 美元，批准一次后是否合计 55 美元。比较两组总工时，再请有预算权的主管评估按批报价。'
    ],
    gate:'建议只在总工时比原流程至少减少 20%，且错退、重复退款和越权执行均为零时继续。出现任一资金错误就停止自动执行测试，逐笔查明原因。',
    trend:'tool-interop',signal:'客服平台接入会变容易吗？',
    scenario:'未来 12–24 个月，若更多客服平台采用相同的工具调用协议，商家可能更看重能否可靠还原退款历史、拦截越权操作。',
    watch:'拿同一笔模拟订单在两套平台测试，记录第二次接入工时和拒绝授权后的写入次数。接入工时未降，就继续按项目估算实施成本。'
  },
  {
    slug:'founder-code-review',topic:'coding',preset:'code-review',label:'开发工具',
    title:'做 AI 代码审查，团队愿为哪一步付费？',
    description:'用同一份合并请求对照 CodeAnt AI、CodeRabbit 和 Greptile 的规则范围。比较代码审查服务、平台集成与独立产品，设计两周试验。',
    intro:'假设你认识几位维护多个仓库的工程师。先挑一条经常引发争议的目录规则，试着帮他们少处理无关评论，再决定要不要单独开发审查平台。',
    example:'示例仓库 · 两次提交',rule:'假设团队规定，只有 ui 目录下的文件名必须以大写字母开头。',
    rows:[['ui/button.ts','应提示一次'],['examples/button.ts','无需提示'],['更名为 ui/Button.ts','不再提示']],
    expected:'修复后重跑审查，同一问题不再出现。',
    focus:'现成的规则配置能解决多少问题？',
    alternatives:'先让维护者用现有工具或静态检查脚本处理同一条规则。若脚本就能准确处理目录例外，用这个例子说服团队增购 AI 审查工具会很难。',
    routes:[
      ['按次做审查','为临近发版的团队复核一批合并请求，交付带文件位置、复现步骤和规则出处的清单。按验收批次报价。','先找维护者复核。若逐条判断建议比原审查还慢，缩小到一种高频错误。'],
      ['接入代码托管平台','与平台集成方在合并请求中展示建议，让维护者就地驳回误报。估算每个仓库的配置和支持工时。','先确认最小读取权限与反馈权限。无法追踪修复后的评论时，暂停扩展集成。'],
      ['做跨仓库规则产品','让研发负责人维护共用规范和目录例外，发布前回放历史变更。用第二个仓库测试按团队订阅是否可行。','若第二个仓库仍需工程师逐条重配，先提供规则整理服务，再决定是否做订阅。']
    ],
    trial:'评论少了，审查真的更快吗？',
    steps:[
      '和维护者写下需要报告的错误与允许的例外。用空白测试仓库构造 20 份合并请求，包含正确文件、违规文件和更名修复。预先登记全部样本，禁止提交私有代码或密钥。',
      '同一批请求分别用现有检查流程和候选方案审查。第一轮提交两个同名文件，第二轮只修正界面文件。确认审查实际重跑，未运行记为未验证。全程不自动合并。',
      '由另一位维护者核对漏报、误报和修复后重复评论。把配置、读评论、复核和返工都计入总工时。邀请负责人按明确范围评估下一批的收费试单。'
    ],
    gate:'建议只在全部样本完成复测、总工时比原流程至少减少 20%、漏报和误报均不增加时继续。若修复后仍重复提醒，先停止推广并排查规则范围。',
    trend:'work-trials',signal:'自选的审查样本能代表全队吗？',
    scenario:'未来 12–24 个月，若团队要求按全部审查任务核算订阅价值，少数成功案例可能难以支持续费。',
    watch:'在获准的试点里连续登记一周的请求，分开统计跳过、放弃和完成的任务。若只在自选样本上节省时间，缩小适用范围后再报价。'
  }
] as const

type Guide=typeof founderGuides[number]
const paths=['付费服务','渠道合作','独立产品']
const dates=['第 1–3 天','第 4–10 天','第 11–14 天']
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;')

function source(url:string,label:string){
  const target=new URL(url)
  if(target.protocol!=='https:'||target.username||target.password)throw Error('Invalid guide source')
  return `<a href="${escape(url)}" rel="noopener noreferrer">${escape(label)} <span aria-hidden="true">↗</span></a>`
}

function render(g:Guide){
  const canonical=origin+base+g.slug+'/'
  const products=caseEvidence[g.topic]
  const decision=decisionFor(products.map(p=>p.name))
  const trend=founderTrends.find(t=>t.id===g.trend)
  if(decision?.key!==g.topic||!trend||products.length!==3)throw Error('Missing founder guide evidence')
  const cta=`<a class="cta" href="/#home/${g.preset}">带入创业问题 <span aria-hidden="true">→</span></a>`
  return `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${g.title} | Global Startup</title>
<meta name="description" content="${g.description}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Global Startup">
<meta property="og:url" content="${canonical}"><meta property="og:title" content="${g.title}">
<meta property="og:description" content="${g.description}">
<meta property="og:image" content="${origin}/venturescope/og/founder.svg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/venturescope/logo.svg"><link rel="stylesheet" href="/venturescope/founder-guide.css">
</head><body>
<header><nav class="wrap" aria-label="站点入口">
  <a href="/" class="brand"><img src="/venturescope/logo.svg" width="32" height="32" alt="">Global Startup</a>
  <a href="${base}">全部研究</a>
</nav></header>
<main class="wrap">
  <section class="hero">
    <div><p class="label">创业决策示例　/　${g.label}</p>
    <h1>${g.title.replace('，','，<wbr>')}</h1><p class="lead">${g.intro}</p>
    <div class="actions">${cta}<a href="#trial">查看两周试验 <span aria-hidden="true">↓</span></a></div></div>
    <figure class="${g.topic}"><figcaption>${g.example}</figcaption>
      <p>${g.rule}</p><dl>${g.rows.map(([term,value])=>`<div><dt>${term}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <p class="expected"><b>预期</b>${g.expected}</p>
    </figure>
  </section>
  <section class="chapter">
    <p class="label">01　竞争与替代方案</p><h2>${g.focus}</h2><p class="intro">${g.alternatives}</p>
    <ul class="vendors">${products.map((p,i)=>`<li>
      <h3>${escape(p.name)}</h3><p>${escape(p.summary)}</p>
      <p class="ask"><b>待验证</b>${escape(decision.ask[i])}</p>
      ${source(p.source,p.name+' 原文')}</li>`).join('')}
    </ul>
    <p class="note">厂商资料核对日期为 <time datetime="${caseEvidenceChecked}">${caseEvidenceChecked}</time>，未独立实测。仅凭公开说明无法判断以上问题的答案。
    <a href="${base}${g.topic}">查看同题验收步骤 →</a></p>
  </section>
  <section class="chapter">
    <p class="label">02　三条创业路径</p><h2>先卖什么，什么时候换方向？</h2>
    <ul class="paths">${g.routes.map(([title,offer,limit],i)=>`<li>
      <div><span>${paths[i]}</span><h3>${title}</h3></div><p>${offer}</p><p>${limit}</p></li>`).join('')}
    </ul>
  </section>
  <section class="chapter" id="trial">
    <p class="label">03　两周对照试验</p><h2>${g.trial}</h2>
    <ol class="trial">${g.steps.map((step,i)=>`<li><b>${dates[i]}</b><p>${step}</p></li>`).join('')}</ol>
    <aside><h3>决定是否继续</h3><p>${g.gate}</p>
      <p>以上样本量和门槛均为示例，尚无试验结果。试用好评和口头意向不计收入。单独记录是否收到独立客户的真实付款。</p></aside>
  </section>
  <section class="chapter outlook">
    <div><p class="label">04　技术信号</p><h2>${g.signal}</h2>
    <p>${escape(trend.observation)}</p><p class="note">${source(trend.url,trend.publisher+' 原文')}　<time datetime="${trend.date}">${trend.date}</time></p></div>
    <div><h3>未来假设</h3><p>${g.scenario}</p><h3>如何检验</h3><p>${g.watch}</p></div>
  </section>
  <section class="end"><div><h2>换成你的客户和资源</h2>
    <p>带入示例问题，按实际阶段、预算和权限修改后再提交。请勿填写个人信息或商业机密。</p></div>${cta}</section>
</main>
<footer class="wrap"><a href="/#about">数据来源与隐私</a>${founderGuides.filter(t=>t!==g).map(t=>`<a href="${base}${t.slug}/">${t.title} →</a>`).join('')}</footer>
</body></html>`
}

// This is a fictional worked example. Never use a submitted question, usage
// history or a customer identifier to construct a public URL or landing page.
function firstUsers(){
  const title='试用的人不少，先访谈谁才能找到付费场景？'
  const canonical=origin+base+'first-users/'
  const cta='<a class="cta" href="/#home/audience">带入示例，免费分析 <span aria-hidden="true">→</span></a>'
  return `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Global Startup</title>
<meta name="description" content="用一个 AI 客服案例比较两组试用者。带走三道访谈问题和一份两周实验计划，验证用户画像能否带来付费试点。">
<link rel="canonical" href="${canonical}"><meta property="og:url" content="${canonical}">
<meta property="og:title" content="${title}"><meta property="og:type" content="article">
<link rel="icon" href="/venturescope/logo.svg"><link rel="stylesheet" href="/venturescope/founder-guide.css">
</head><body><header><nav class="wrap" aria-label="站点入口">
<a href="/" class="brand"><img src="/venturescope/logo.svg" width="32" height="32" alt="">Global Startup</a>
<a href="${base}">全部研究</a></nav></header>
<main class="wrap"><section class="hero">
<div><p class="label">创业决策示例　/　首批付费用户</p>
<h1>试用多，付费少，<wbr>下周先访谈谁？</h1>
<p class="lead">假设你的创业团队在做 AI 客服，下周的用户研究只够访谈十个人。先找每天回复重复咨询的店主，还是每周复核高额退款的售后主管？</p>
<div class="actions first-choice">${cta}<a class="sample-link" href="/#briefs/first-users">预览三家工具与报价</a></div>
<p class="first-terms">两种预览都免费，无需登录。可先修改示例，再手动提交。<br>保存需求并订阅后可领取完整报告。Team 每月 ${prices.team/100} 美元，单账户每天最多 ${allowances.team} 次深度分析尝试，含重试，UTC 00:00 重置。按月自动续费，可取消。</p>
<div class="actions first-more"><a href="#trial">查看两周实验 ↓</a><a href="/venturescope/research/trial-to-paid/#zh">用自己的数据诊断流失 →</a></div></div>
<figure class="refunds"><figcaption>虚构案例 · 一次取舍</figcaption>
<p>以下都是待验证的假设。先比较两组人现在为解决问题付出了什么。</p>
<dl><div><dt>小店店主</dt><dd>每天回重复咨询</dd></div>
<div><dt>售后主管</dt><dd>每周人工核对退款</dd></div>
<div><dt>优先约谈</dt><dd>售后主管</dd></div></dl>
<p class="expected"><b>改变判断的条件</b>如果主管没有试点权限，而店主已经在为外包付费，换成先找店主。</p></figure></section>
<section class="chapter"><p class="label">01　访谈提纲</p><h2>用最近一次经历判断购买意愿</h2>
<ul class="vendors">
<li><h3>上一次是什么时候？</h3><p>请对方复盘最近一笔异常退款或咨询，按顺序讲清发生了什么、花了多久、谁介入。</p><p class="ask"><b>记录</b>具体触发事件和频率。</p></li>
<li><h3>现在怎么解决？</h3><p>了解现在用的工具、人力和外包费用。如果换掉这个流程，谁需要承担出错的后果？</p><p class="ask"><b>记录</b>替代成本和风险承担者。</p></li>
<li><h3>谁能启动试点？</h3><p>请对方说明最近一次购买类似服务时，谁批预算、谁负责验收、用了多少天。</p><p class="ask"><b>记录</b>预算人、验收条件和下一步。</p></li>
</ul></section>
<section class="chapter" id="trial"><p class="label">02　两周实验</p><h2>哪组商户愿意为节省客服时间付费？</h2>
<ol class="trial">
<li><b>第 1–3 天</b><p>约 5 位售后主管和 5 位店主自愿参加，每家商户只计一次。事先写明试点任务、报价和截止日。只使用经授权的脱敏资料。</p></li>
<li><b>第 4–10 天</b><p>用同一份提纲复盘最近一笔退款或重复咨询，展示同一个只读原型。让预算负责人确认验收条件与决定日期。</p></li>
<li><b>第 11–14 天</b><p>分别记录两组受邀、已访谈、试用和实际付款的商户数。单列待审批和退款，观察期相同后再比较。</p></li></ol>
<aside><h3>什么结果值得继续？</h3><p>同一报价下，优先复验实际付费商户更多的那组。如果两组都没有实付，先检查痛点和预算。十次访谈只能帮助选择下一轮访谈对象。</p></aside></section>
<section class="chapter"><p class="label">03　选研究方法</p><h2>下周只有十次访谈机会，先把谁放进名单？</h2>
<p>先从试用记录找出反复遇到同一阻碍的人，再用真人访谈核实替代成本和预算。模拟访谈可以帮你找反例，不能证明谁会付款。</p>
<p>免费预览会对照三家工具的做法和出处。你可以修改案例问题，再决定是否需要含访谈提纲和两周对照步骤的简报。我们不代招受访者。</p>
<div class="actions"><a class="cta" href="/#briefs/first-users">免费预览三家工具与报价 →</a><a href="#trial">返回两周实验</a></div></section>
<section class="end"><div><h2>把这个实验换成你的项目</h2><p>免费比较三条战略路径，核对相邻产品和出处。需要持续研究时，Team 每月 ${prices.team/100} 美元，自动续费，可取消。保存需求并确认订阅后，报告生成时会发来领取通知。</p></div>${cta}</section>
</main><footer class="wrap"><a href="/#about">数据来源与隐私</a><a href="${base}launch/">查看 30 天竞品决策书 →</a></footer></body></html>`
}

export function founderGuide(slug:string):Response|null{
  const guide=founderGuides.find(g=>g.slug===slug)
  if(!guide&&slug!=='first-users')return null
  return new Response(guide?render(guide):firstUsers(),{headers:{
    'Content-Type':'text/html; charset=utf-8','Content-Language':'zh-CN',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'self'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
    'Permissions-Policy':'camera=(), microphone=(), geolocation=()','Cache-Control':'public, max-age=300, no-transform'
  }})
}
