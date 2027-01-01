import { getLang, isEnglish, toggleLang, t, htmlLang, numberLocale, onLangChange, formatRegion, formatPeerTopic, formatRound } from './lang.js'
import {founderView,bindFounder} from './founder.js'
import {founderText} from './founder-export.js'
import {reviewWorkspace,reviewIndex} from './decisions.js'
import {founderResume,availableCalls,upgradeBlock,resumeBlock} from './founder-resume.js'
import {returnToBuyer} from './handoff.js'
import { membership } from './membership.js'
import { briefDesk } from './briefs.js'
import { trialDraft, firstUsersExample } from './trial-prompts.js'
import { compare } from './compare.js'
import { intelligencePage } from './intelligence.js'
import { paint } from './art.js'
import { directoryView, directoryLinks, TOP18_INVESTORS, TOP16_VCS } from './catalog.js'
const $=s=>document.querySelector(s)
const view=$('#view'), dialog=$('#modal')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=(name,size=18)=>`<svg aria-hidden="true" class="ico" width="${size}" height="${size}"><use href="/venturescope/icons.svg#${name}"></use></svg>`
const link=(url,label)=>/^https:\/\//.test(url)?`<a class="external" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)} ${icon('arrow-up-right',14)}</a>`:''

const SECTORS_ZH={coding:'开发工具',legal:'法律科技',support:'客户服务',health:'医疗健康',sales:'销售营销',voice:'语音技术',infra:'AI 基础设施',research:'搜索研究',finance:'金融财务',creative:'内容创作',operations:'企业运营',education:'教育学习',other:'其他'}
const SECTORS_EN={coding:'DevTools',legal:'LegalTech',support:'Customer Support',health:'Healthcare',sales:'Sales & GTM',voice:'Voice AI',infra:'AI Infrastructure',research:'Search & Research',finance:'Finance',creative:'Creative AI',operations:'Operations',education:'Education',other:'Other'}
const getSectors=()=>isEnglish()?SECTORS_EN:SECTORS_ZH

const NAV_ZH={home:'创业顾问',gtm:'市场开发',companies:'公司库',cohorts:'孵化器',venturescope:'竞品对比',funding:'融资',radar:'趋势',insights:'研究报告',saved:'关注'}
const NAV_EN={home:'Advisor',gtm:'GTM',companies:'Companies',cohorts:'Cohorts',venturescope:'Compare',funding:'Funding',radar:'Radar',insights:'Insights',saved:'Saved'}
const getNavigation=()=>isEnglish()?NAV_EN:NAV_ZH

const SHORT_NAV_ZH={home:'顾问',gtm:'市场',companies:'公司',cohorts:'项目',venturescope:'竞品',insights:'报告'}
const SHORT_NAV_EN={home:'AI',gtm:'GTM',companies:'DB',cohorts:'VC',venturescope:'VS',funding:'Fund',radar:'Trend',insights:'Brief',saved:'Save'}
const getShortNav=()=>isEnglish()?SHORT_NAV_EN:SHORT_NAV_ZH

const products={home:'Startup Agent',companies:'Startup Database',cohorts:'Accelerator Atlas',venturescope:'VentureScope',radar:'Startup Radar',insights:'Startup Insights'}
const getTitles=()=>isEnglish()
  ?{...NAV_EN,home:'Startup Advisor',report:'Startup Strategy Report',review:'Validation & Review',events:'Company Activity',funding:'Funding Activity',saved:'Saved Companies',about:'Sources & Privacy',history:'Research History',institutions:'Accelerator Reviews',plans:'Account & Plans',briefs:'Decision Briefs'}
  :{...NAV_ZH,home:'创业顾问',report:'创业战略调研报告',review:'验证计划与复盘',events:'公司动态',funding:'融资动态',saved:'我的关注',about:'数据来源与隐私',history:'研究记录',institutions:'机构调查',plans:'账户与订阅',briefs:'决策简报'}

const productName=(key,symbol)=>`<div class="product-name">${icon(symbol,16)} ${products[key]}</div>`

const distributionExampleZh='我们在做开源 AI 智能体框架，有人下载，但还没有付费客户。如何判断目标受众，先做付费部署服务、通过工具目录分发，还是推出团队托管版？'
const distributionExampleEn='We are building an open-source AI agent framework with downloads but no paying customers yet. How should we choose our first audience and decide between paid deployment services, tool-directory distribution, or a managed team edition?'
const founderExampleZh='我们想为创业者做全球 AI 创业公司数据库，跟踪竞品和融资，按创始人的想法生成有出处的调研报告和战略路线图。现有公开公司资料，还没有付费客户，希望三个月内拿到首单。该先卖调研服务、接入孵化器，还是做独立产品？'
const founderExampleEn='We want to build a global AI startup database for founders that tracks competitors and funding and turns a founder’s idea into a cited strategy report and roadmap. We have public company records, no paying customers yet, and want our first paid deal within three months. Should we start with a research service, partner with accelerators, or build a standalone product?'
const firstUsersExampleEn='We are an AI customer support startup team with many free trials yet few paying accounts. We want to use buyer personas and user segmentation to identify our first user segment and beachhead use case. Next week we can run ten interviews — should we interview shop owners or post-purchase leads first, and how do we validate with a paid pilot?'

const PROMPTS_ZH=[
  ['headphones','电商售后','我们是两人创业团队，想为跨境电商做 AI 客服，协助核对退货与退款。还没有客户，希望三个月内拿到首单。先做产品还是服务？'],
  ['scale','合同审查','我们为小型律所做 AI 合同审查，已有 3 家付费客户，有授权的脱敏合同样本。怎样把定制项目变成可续费的产品？'],
  ['code-xml','代码审查','我想为研发团队做 AI 代码审查。已有渠道合作伙伴，计划接入 GitLab，如何验证工程师愿意使用，客户愿意付费？'],
  ['code-xml','编程工具竞品','Cursor 有哪些竞品？我想为小团队做 AI 编程工具。'],
  ['scan-search','创业情报产品','想做一个 AI 创业公司数据库，跟踪融资动态，帮创始人分析竞品。该从哪里切入？'],
  ['stethoscope','医疗文书助手','给医院做 AI 病历助手，怎样低风险地验证需求？']
]
const PROMPTS_EN=[
  ['headphones','E-commerce refunds','We are a two-person startup building AI customer support for cross-border merchants to verify returns and refunds. We have no customers yet and need our first paid deal within three months. Should we sell a service or software first?'],
  ['scale','Contract review','We build AI contract review for small law firms, with 3 paying clients and authorized redacted contract samples. How do we turn custom engagements into a repeatable subscription product?'],
  ['code-xml','Code review','I want to build AI code review for engineering teams. We have a channel partner and plan to integrate with GitLab. How should we verify developer adoption and buyer willingness to pay?'],
  ['code-xml','Coding tool rivals','Who are Cursor’s competitors? I want to build an AI coding tool for small engineering teams.'],
  ['scan-search','Startup intelligence','We want to build an AI startup database tracking funding rounds and helping founders analyze competitors. Where is the best initial wedge?'],
  ['stethoscope','Clinical scribe','How can we validate demand for an AI clinical documentation assistant for hospitals with low compliance risk?']
]
const getPrompts=()=>isEnglish()?PROMPTS_EN:PROMPTS_ZH

const PARTS_ZH=[['position','产品切入点','target'],['workflow','AI 原生工作流','workflow'],['experiment','两周验证计划','flask-conical'],['pivot','何时调整方向','git-branch']]
const PARTS_EN=[['position','Initial Wedge','target'],['workflow','AI-Native Workflow','workflow'],['experiment','Two-Week Validation','flask-conical'],['pivot','When to Pivot','git-branch']]
const getParts=()=>isEnglish()?PARTS_EN:PARTS_ZH

function syncShell(initializing=false){
  document.documentElement.lang=htmlLang()
  const desc=document.querySelector('meta[name="description"]')
  const ogTitle=document.querySelector('meta[property="og:title"]')
  const ogDesc=document.querySelector('meta[property="og:description"]')
  if(desc)desc.content=t(
    '描述你的创业想法、客户和现有资源。结合 YC、a16z、Sequoia、Benchmark 等 18 家全球顶级机构被投公司数据与 AI 趋势，分析竞争格局，比较三条战略路径。',
    'Describe your startup idea, target buyer and resources. Analyze competitors across YC, a16z, Sequoia, Benchmark and Top 18 global investors, and build a 90-day validation plan.'
  )
  if(ogTitle)ogTitle.content=t('你的 AI 创业想法，该走哪条路？ | Global Startup','Which path fits your AI startup? | Global Startup')
  if(ogDesc)ogDesc.content=t('输入创业想法，比较竞品、技术趋势和三条战略路径，生成 90 天行动计划。','Compare competitors, technical shifts and three go-to-market paths with a 90-day validation plan.')
  if(initializing&&view?.firstElementChild?.classList.contains('empty')){
    view.firstElementChild.textContent=t('Global Startup AI 正在连接公司数据库…','Connecting to the Global Startup AI company database…')
  }
  const mailHelp=document.querySelector('footer .mail-help')
  if(mailHelp){
    mailHelp.setAttribute('aria-label',t('联系 Global Startup','Contact Global Startup'))
    mailHelp.innerHTML=`<div><strong>${t('产品咨询与报价','Product questions and pricing')}</strong><a href="mailto:hello@global-startup.org">hello@global-startup.org</a></div>
      <div><strong>${t('账户、账单与报告支持','Account, billing and report support')}</strong><a href="mailto:support@global-startup.org">support@global-startup.org</a></div>
      <p>${t('AI 助手可自动回复首次来信。我们保留发件地址和来信摘录 30 天。请勿发送密码、验证码或支付资料。','Our AI assistant may reply automatically to your first email. We keep your sender address and a message excerpt for 30 days. Please omit passwords, verification codes and payment details.')}</p>`
  }
  const foot=document.querySelector('footer .foot')
  if(foot){
    foot.innerHTML=isEnglish()
      ?`<span>Global Startup<small>The AI Intelligence Platform for Entrepreneurs.</small></span><a href="/venturescope/research/?lang=en">Research</a><a href="/venturescope/buyer">Buyer Briefs</a><a href="#about">Sources &amp; Privacy</a><a href="#plans">Account &amp; Plans</a><button type="button" class="lang-link" data-lang-toggle lang="zh-CN">中文</button>`
      :`<span>Global Startup<small lang="en">The AI Intelligence Platform for Entrepreneurs.</small></span><a href="/venturescope/research/">行业研究</a><a href="#about">数据来源与隐私</a><a href="#plans">账户与订阅</a><button type="button" class="lang-link" data-lang-toggle lang="en">English</button>`
  }
}
syncShell(true)

const member=membership({api,icon,esc,toast,changed:accountChanged})
const resume=founderResume()
let draftFocus,guideSource=''
const storageKey=k=>member.key()&&k!=='receipts'?'vs-account-'+member.key()+'-'+k:'vs-'+k
const trials=reviewWorkspace({key:()=>storageKey('trials'),go,toast,api,exportFile,isEnglish,
  openReport:(r,next='report')=>{report=r;go(next)}})
function read(key) {try{const value=JSON.parse(localStorage.getItem(storageKey(key)));return Array.isArray(value)?value:[]}catch{return []}}
function keep(key,v) {try{localStorage.setItem(storageKey(key),JSON.stringify(v));return true}catch{return false}}

const desk=briefDesk({render,api,member,icon,esc,link,toast,get parts(){return getParts()},exportFile})
let companies=[], health={}, saved=new Set(), history=[]
let directory
let route='', feed='events', example=0, draft='', report, busy=false, run=0, mode='basic', filters={}, max=25, timer
const lookup=slug=>companies.find(c=>c.slug===slug)
const money=n=>n==null?t('暂无记录','Unrecorded'):'$'+(n>=1e9?n/1e9+'B':n>=1e6?n/1e6+'M':n.toLocaleString('en-US'))
const weak=c=>!!c.currentListing||!!c.inactiveListing||c.cohorts?.length&&c.cohorts.every(m=>m.aiBasis==='cohort')
const status=c=>c.inactiveListing?t('历史档案 · 来源标注 Inactive','Historical profile · Marked Inactive by source'):
  c.currentListing?t('历史档案','Historical profile'):
  c.origin==='wikidata'?t('开放数据 · 待核实','Open data · Unverified'):
  weak(c)?t('AI 属性待核实','AI role unverified'):t('公开来源','Public source')
function toast(text) {
  clearTimeout(timer)
  $('#toast').textContent=text
  $('#toast').className='show'
  timer=setTimeout(()=>$('#toast').className='',3600)
}
async function api(path,body,method='POST',entry='') {
  const headers={'Content-Type':'application/json','X-GS-Locale':getLang()}
  if(entry&&path==='analyze')headers['X-GS-Entry']=entry
  const r=await fetch('/venturescope/api/'+path, body?{method,headers,body:JSON.stringify(body)}:{headers:{'X-GS-Locale':getLang()}})
  if(!r.headers.get('content-type')?.includes('application/json')) throw Error(t('服务暂时不可用，请稍后重试。','Service is temporarily unavailable. Please try again shortly.'))
  const data=await r.json()
  if(!r.ok) throw Object.assign(Error(data.error||t('服务暂时不可用。','Service temporarily unavailable.')),{status:r.status})
  return data
}
function accountChanged({userChanged,initial,eligibleChanged,localLogin,fromGuest}){
  if(member.account&&(initial||userChanged))resume.sync(member.key(),localLogin)
  const afterLogin=userChanged&&desk.resetAccount(localLogin&&fromGuest)
  if(initial||userChanged){
    if(!initial){
      forgetMarket?.()
      busy=false
      run++
      report=null
      draft=''
      draftFocus=undefined
      guideSource=''
      filters={}
    }
    saved=new Set(read('saved'))
    history=read('history')
  }
  if(initial||userChanged||eligibleChanged)mode=member.canAnalyze()&&availableCalls(member.account)!==0?'deep':'basic'
  if(!initial&&(userChanged||eligibleChanged||route==='plans'))render(afterLogin)
}
function brand(c){
  const logo={deepgram:'deepgram',elevenlabs:'elevenlabs',replit:'replit',cursor:'cursor',perplexity:'perplexity',langchain:'langchain',n8n:'n8n'}[c.slug]
  const mark={
    'fireworks-ai':`<svg viewBox="0 0 32 32">${Array.from({length:10},(_,i)=>`<path transform="rotate(${36*i} 16 16)" fill="white" d="M14 2h5l-2 11h-2z"/>`).join('')}</svg>`,
    lovable:'<span class="heart"></span>',harvey:'H',legora:'L',synthesia:'S',sierra:'S'
  }[c.slug]
  const cls=['harvey','deepgram','fireworks-ai','elevenlabs','replit','lovable','legora','cursor','perplexity','n8n','langchain','synthesia','sierra'].includes(c.slug)?c.slug:'c'+(c.name.charCodeAt(0)%6)
  return `<span aria-hidden="true" class="brand ${cls}">${logo?`<svg><use href="/venturescope/icons.svg#${logo}"></use></svg>`:mark||esc(c.name.slice(0,1).toUpperCase())}</span>`
}
function favorite(c) {
  const on=saved.has(c.slug)
  const label=on?t('取消关注','Remove saved'):t('关注','Save')
  const titleText=on?t('取消关注','Remove from saved'):t('关注公司','Save company')
  return `<button class="fav square ${on?'on':''}" data-save="${c.slug}" title="${titleText}" aria-pressed="${on}" aria-label="${label} ${esc(c.name)}">${icon('bookmark',18)}</button>`
}
function tag(c) {
  const sectors=getSectors()
  return `<span class="tag ${c.sector}">${sectors[c.sector]||sectors.other}</span>`
}
function header(){
  const navigation=getNavigation(),titles=getTitles(),shortNav=getShortNav()
  $('#bar').innerHTML=`<a class="wordmark" href="#home"><img width="34" height="34" src="/venturescope/logo.svg" alt="">Global Startup</a>
    <nav aria-label="${t('主导航','Primary navigation')}">${Object.entries(navigation).map(([k,label])=>`<a href="#${k}" aria-label="${titles[k]}" title="${products[k]||titles[k]}" class="${k===route||k==='cohorts'&&route==='institutions'||route==='report'&&k==='home'?'active':''}"><span>${label}</span><span class="compact-nav">${shortNav[k]||label}</span></a>`).join('')}</nav>
    <aside><button type="button" class="lang-switch" data-lang-toggle lang="${isEnglish()?'zh-CN':'en'}" aria-label="${t('Switch to English','切换为中文')}">${t('EN','中文')}</button><a class="history" aria-label="${t('研究记录','Research History')}" href="#history">${icon('history')}<span>${t('研究记录','History')}</span></a>
    <a class="button ink" href="${!member.key()&&(route==='briefs'||location.hash==='#plans/briefs')?'#plans/briefs':'#plans'}">${member.account?.user?t('我的账户','Account'):t('登录 / 订阅','Sign in')} ${icon('arrow-up-right',15)}</a></aside>`
  const current=$('nav .active')
  if(current){
    current.setAttribute('aria-current','page')
    const nav=current.parentElement
    if(nav.scrollWidth>nav.clientWidth){
      nav.scrollLeft=current.getBoundingClientRect().left-nav.getBoundingClientRect().left-(nav.clientWidth-current.clientWidth)/2
    }
  }
}
function analyzeLabel(){
  if(mode==='deep'&&availableCalls(member.account)===0)return t('额度已用完','Daily quota used')
  if(mode==='deep'&&!member.canAnalyze())return t('保留问题，查看订阅 ','Hold draft & view plans ')+icon('arrow-right',18)
  return (mode==='basic'?t('生成免费报告 ','Run free report '):t('生成深度报告 ','Run deep report '))+icon('arrow-up',18)
}
function composer() {
  const remaining=availableCalls(member.account)
  return `<form class="ask" id="ask">
    <textarea id="idea" aria-label="${t('产品需求、目标客户或公司名称','Startup idea, target buyer, or company name')}" required minlength="2" maxlength="650" rows="${draft.length>60?4:2}" placeholder="${t('例如，我们是两人团队，想帮跨境商家用 AI 处理退款。还没有客户，怎样在三个月内拿到第一单？','e.g., We are a two-person team building AI refund automation for cross-border merchants. No customers yet — how do we land our first paid pilot in 90 days?')}">${esc(draft)}</textarea>
    <div class="flex"><div class="flex agent-mode"><label class="mode">${icon(mode==='deep'?'sparkles':'database',16)}<select id="mode" aria-label="${t('分析模式','Analysis mode')}"><option value="deep">${t('AI 深度分析','Deep AI Analysis')}</option><option value="basic" ${mode==='basic'?'selected':''}>${t('规则分析','Rule Analysis')}</option></select>${icon('chevron-down',14)}</label><span>Startup Agent</span></div>
      <button class="primary" type="submit">${analyzeLabel()}</button>
    </div></form><p id="draft-notice" class="fu-notice-hint"${mode==='deep'&&!member.canAnalyze()?'':' hidden'}>${t('点击后仅在本标签页暂存原问题，最长两小时。登录和付款后需手动提交。','Clicking holds your draft in this tab only for up to 2 hours. You submit manually after signing in and subscribing.')}</p>${member.account?.active?`<p class="fu-quota">${t(`今天剩余 ${remaining??'待确认'} 次深度分析。与决策简报共用，按模型尝试计次，UTC 00:00 恢复。规则分析免费。`,`${remaining??'—'} deep analysis attempts left today (shared with Decision Briefs; resets at 00:00 UTC). Rule analysis is free.`)}</p>`:''}`
}
function examples() {
  const prompts=getPrompts()
  return prompts.slice(example,example+3).map(([i,label],n)=>`<button data-example="${example+n}">${icon(i,16)}${label}</button>`).join('')+`<button data-act="shuffle" class="shuffle" title="${t('换一组示例','More examples')}">${icon('refresh-cw',14)} ${t('换一组','More')}</button>`
}
function home(){
  const researchLang=isEnglish()?'?lang=en':''
  return `<section class="hero">
    <canvas aria-hidden="true" id="wave"></canvas>
    <div class="center">
      <div class="agent-title">${icon('sparkles',16)} Global Startup AI</div>
      <h1>${t('你的 AI 创业想法，<br><em>该走哪条路？</em>','Which strategic path fits<br><em>your AI startup?</em>')}</h1>
      <p class="hero-lead">${t('写下客户、难题和手头资源，结合竞品与技术趋势，比较三条创业路径。','Describe your buyer, workflow and constraints to benchmark competitors, technical shifts and three go-to-market paths.')}</p>
      <p class="dir-home">${health.directory?.total?`<span><a href="#companies">${health.directory.total.toLocaleString('en-US')} ${t('家公司','companies')}</a>${Number.isSafeInteger(health.directory.ai)?' · '+health.directory.ai.toLocaleString('en-US')+' '+t('家有 AI 线索','with AI signals'):''}</span><span><a href="#cohorts/YC">YC</a> · <a href="#cohorts/a16z">a16z</a> · <a href="#cohorts/sequoia">Sequoia</a> ${t('等 18 家顶级机构','&amp; Top 18 VCs')} · <a href="#companies/core">${companies.length.toLocaleString('en-US')} ${t('家深度样本','curated profiles')}</a></span>`:`<a href="#companies">${companies.length.toLocaleString('en-US')} ${t('家公司档案','company profiles')}</a>`}</p>
      ${composer()}
      <div id="examples">${examples()}</div>
      <p class="hero-value">${t('免费规则分析','Free rule analysis')} · <a href="/venturescope/research/first-users/${researchLang}">${t('试用多、付费少？看两周访谈实验','Lots of trials, few buyers? See the 2-week interview test')}</a> · <a href="#home/founder">${t('试用创业公司数据库案例','Try the startup database case')}</a></p>
      <div class="bf-discover"><a href="/venturescope/research/launch/${researchLang}">${icon('file-text',16)} ${t('30 天竞品决策书 · 看三家对照','30-day competitor decision brief · 3-vendor check')} ${icon('arrow-right',15)}</a><a href="#briefs">${t('免费预览与报价','Free preview &amp; quote')}</a>${isEnglish()?`<a href="/venturescope/buyer">Buyer Desk</a>`:`<a href="/venturescope/buyer" lang="en">English Buyer Desk</a>`}</div>
    </div></section>
    <section class="wrap fu-cases" aria-label="${t('创业决策案例','Founder decision cases')}">
      <a href="/venturescope/research/yc-a16z-2027-benchmarks/${researchLang}"><span>${t('2027 十倍数据基准 · 投研与选型','2027 10x Benchmarks · YC &amp; a16z')}</span><strong>${t('1,480 家 YC 与 a16z 融资、估值、ARR 与具名客户如何排雷？','How to verify YC &amp; a16z AI valuations, ARR and real enterprise customers?')} ${icon('arrow-right',16)}</strong></a>
      <a href="/venturescope/research/vc-diligence-workflow/${researchLang}"><span>${t('VC 与企业战投 · Studio 高频方案','VC &amp; Corp Dev · Studio Workflow')}</span><strong>${t('每周筛查 50+ AI 项目：如何压缩竞品排雷与出处核验工时？','Screening 50+ AI deals a week? Cut diligence &amp; rivalry checks to minutes')} ${icon('arrow-right',16)}</strong></a>
      <a href="/venturescope/research/founder-refunds/${researchLang}"><span>${t('电商售后 · 创业案例','E-commerce Support · Founder Case')}</span><strong>${t('AI 退款助手，先卖复核服务还是做系统？','AI refund assistant: sell a review service first or build software?')} ${icon('arrow-right',16)}</strong></a>
      <a href="/venturescope/research/founder-code-review/${researchLang}"><span>${t('开发工具 · 创业案例','Developer Tools · Founder Case')}</span><strong>${t('代码审查，先接入渠道还是做独立产品？','AI code review: integrate into a platform or ship a standalone product?')} ${icon('arrow-right',16)}</strong></a>
    </section>
    <section class="wrap bf-discover" aria-label="${t('垂直赛道选型专页','Vertical AI Buyer Hubs')}">
      <a href="/venturescope/research/ai-coding-tools/${researchLang}">${t('AI 编程与 PR 审查基准','AI Coding &amp; PR Review')} →</a>
      <a href="/venturescope/research/legal-ai-tools/${researchLang}">${t('法律 AI 与合同审查基准','Legal AI &amp; Contracts')} →</a>
      <a href="/venturescope/research/customer-support-ai/${researchLang}">${t('客服与退款自动化基准','Support &amp; Refund AI')} →</a>
      <a href="/venturescope/research/voice-clinical-ai/${researchLang}">${t('语音与医疗临床 AI 基准','Voice &amp; Clinical AI')} →</a>
      <a href="/venturescope/research/ai-search-infra/${researchLang}">${t('AI 搜索与 RAG 底座基准','AI Search &amp; RAG Infra')} →</a>
      <a href="/venturescope/research/open-source-vs-paid-data/${researchLang}">${t('开源爬虫 vs 付费库 TCO','Open-Source vs. Paid TCO')} →</a>
    </section>
    <section class="wrap news"><div class="flex section-head"><h2>${t('市场动态','Market Activity')}</h2>
    <div class="switch"><button class="${feed==='events'?'selected':''}" data-feed="events">${t('公司动态','Product &amp; News')}</button><button class="${feed==='funding'?'selected':''}" data-feed="funding">${t('融资公告','Funding Rounds')}</button></div>
    <a class="more" href="#${feed}">${t('查看全部','View all')} ${icon('arrow-right',15)}</a></div>
    ${table(feed,feed==='events'?events().slice(0,6):funded().slice(0,6))}</section>
    <section class="wrap explore">
    <div class="flex section-head"><h2>${t('创业研究工具','Research Suite')}</h2><a href="#institutions" class="more">${health.reviews??0} ${t('家机构调查','accelerators reviewed')} ${icon('arrow-right',15)}</a></div>
    <div class="explore-list">${[
      ['companies','database',t('查公司业务与来源，按 AI 线索筛选','Search company profiles, sources and AI signals')],
      ['cohorts','globe',t('查 YC 批次、a16z 投资与加速项目','Explore YC batches, a16z investments and cohorts')],
      ['venturescope','binoculars',t('并排对比最多四家公司的公开资料','Compare up to four companies side by side')],
      ['radar','radar',t('按年份查看各赛道在样本中的占比','Track annual sector shares across verified cohorts')],
      ['insights','book-open',t('阅读附原始出处的研究简报','Read cited research briefs on cohorts and pricing')],
      ['home','sparkles',t('输入创业想法，设计两周验证计划','Test a startup idea with a two-week validation plan')]
      ].map(([key,symbol,text])=>`<a href="#${key}" ${key==='home'?'data-agent="true"':''}>${icon(symbol,22)}<span><b>${products[key]}</b><small>${text}</small></span>${icon('arrow-up-right',16)}</a>`).join('')}</div></section>`
}
const funded=()=>companies.filter(c=>c.funding).sort((a,b)=>b.announced.localeCompare(a.announced))
const events=()=>companies.filter(c=>c.event).sort((a,b)=>b.event.date.localeCompare(a.event.date))
function table(type,rows){
  if(!rows.length) return `<div class="empty">${t('没有符合条件的公司，试试其他关键词或筛选条件。','No matching companies found. Try a different keyword or filter.')}</div>`
  const evt=type==='events', deal=type==='funding'
  return `<div class="listing ${type}">
    <div class="head row"><span>${t('公司','Company')}</span><span>${t('赛道','Sector')}</span><span>${evt?t('业务动态','Activity'):deal?t('单轮融资（美元）','Single Round (USD)'):t('主营业务','Focus')}</span><span>${evt||deal?t('公告日期','Announced'):t('投资背景','Backer')}</span><span></span></div>
    ${rows.map(c=>`<div class="row" data-row="${c.slug}">
      <button class="company" data-company="${c.slug}">${brand(c)}<span>${esc(c.name)}${c.inactiveListing?`<small>${t('历史档案','Historical')}</small>`:c.origin==='wikidata'||weak(c)?`<small>${t('待核实','Unverified')}</small>`:''}</span></button>
      <span class="category">${tag(c)}</span>
      <span class="description">${evt?esc(c.event.text):deal?`<b>${money(c.funding)}</b> ${esc(formatRound(c.round))}`:esc(c.summary)}</span>
      <span class="date">${evt?c.event.date:deal?c.announced:esc(c.backer||'—')}</span>
      ${favorite(c)}</div>`).join('')}</div>`
}
let cohortRows=[]
function evidenceOptionsMarkup(){
  return `<select id="evidence" aria-label="${t('档案内容','Profile evidence')}"><option value="">${t('全部档案','All profiles')}</option><option value="team">${t('有团队资料','Has team facts')}</option><option value="funding">${t('有融资金额','Has funding round')}</option><option value="valuation">${t('有历史估值','Has valuation')}</option><option value="event">${t('有经营动态','Has news/events')}</option><option value="peers">${t('有竞品候选','Has peer candidates')}</option></select>`
}
function cohortPage(){
  const sectors=getSectors()
  const list=companies.flatMap(c=>c.cohorts||[])
  const programs=[...new Set(list.map(m=>m.program))].sort((a,b)=>a.localeCompare(b))
  const regions=[...new Set(list.map(m=>m.region))].sort()
  const opts=values=>values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')
  const regionOpts=regions.map(v=>`<option value="${esc(v)}">${esc(formatRegion(v))}</option>`).join('')
  const productCount=companies.filter(c=>c.cohorts?.some(m=>m.aiBasis==='product')).length
  return `<section class="wrap page cohorts-page">${productName('cohorts','globe')}<div class="flex"><h1>${t('全球孵化器、加速器与 18 家顶级投资机构','Global Accelerators &amp; Top 18 Investment Firms')}</h1><button class="button" data-act="csv">${icon('download',15)} ${t('导出 CSV','Export CSV')}</button></div>
  ${health.directory?.total?`<div class="dir-previous"><p class="subtitle">${t('查阅 YC、a16z、Sequoia、Benchmark、Lightspeed、General Catalyst 等 18 家全球顶级机构被投名录（含 2024–2026 近三年全部公开投资项目），或在下方筛选深度样本。','Browse YC, a16z, Sequoia, Benchmark, Lightspeed, General Catalyst and all Top 18 global investors (2024–2026 portfolios), or filter the curated sample below.')}</p>
  ${directoryLinks(health.directory,undefined,isEnglish())}<a class="dir-switch" href="#institutions">${t(`查看 ${health.reviews} 家机构的调查结论与依据`,`Review findings &amp; sources across ${health.reviews} institutions`)} ${icon('arrow-right',15)}</a></div>`:`<a class="backlink" href="#institutions">${t(`查看 ${health.reviews} 家机构的调查结论与依据`,`Review findings &amp; sources across ${health.reviews} institutions`)} ${icon('arrow-right',15)}</a>`}
  <h2>${t('深度样本 · 2024–2026','Curated Sample · 2024–2026')}</h2>
  <p class="subtitle">${t(`本表涵盖 ${programs.length} 个项目、${health.alumni} 家公司、${list.length} 条项目参与记录。其中 ${productCount} 家有产品层面的 AI 资料。各机构仅展示已纳入深度样本的记录。`,`Covers ${programs.length} programs, ${health.alumni} companies and ${list.length} cohort enrollments (${productCount} with product-level AI evidence). Only enrollments included in the curated sample are shown here.`)}</p>
  <div class="filters"><label>${icon('search')}<input id="search" type="search" aria-label="${t('搜索公司或项目','Search companies or programs')}" placeholder="${t('公司、团队、项目或业务','Company, founder, program or focus')}" maxlength="100"></label>
    <select id="year" aria-label="${t('记录年份','Cohort year')}"><option value="">${t('全部年份','All years')}</option>${opts([2026,2025,2024])}</select>
    <select id="region" aria-label="${t('项目覆盖地区','Program region')}"><option value="">${t('全部地区','All regions')}</option>${regionOpts}</select>
    <select id="program" aria-label="${t('孵化项目','Program')}"><option value="">${t('全部项目','All programs')}</option>${opts(programs)}</select>
    <select id="sector" aria-label="${t('赛道','Sector')}"><option value="">${t('全部赛道','All sectors')}</option>${Object.entries(sectors).map(([s,l])=>`<option value="${s}">${l}</option>`).join('')}</select>
    <select id="basis" aria-label="${t('AI 依据','AI evidence')}"><option value="">${t('全部依据','All evidence')}</option><option value="product">${t('产品资料','Product evidence')}</option><option value="cohort">${t('AI 属性待核实','AI role unverified')}</option></select>${evidenceOptionsMarkup()}
  </div>
  <div class="quick"><span class="dir-core-label">${t('加速器样本筛选','Accelerator filter')}</span>${[['YC','YC'],['a16z','a16z'],['Google','Google'],['Techstars','Techstars'],['AWS','AWS'],['奇绩',t('奇绩','MiraclePlus')]].map(([val,label])=>`<button data-core-query="${val}" ${!health.directory?.total?'data-query="'+val+'"':''}>${label}</button>`).join('')}<button data-core-query="">${t('重置','Reset')}</button></div>
  <div id="rows"></div>
  <p class="muted notes">${t('地区指项目范围，年份优先按项目批次，个别滚动项目取可核实的在孵、展示或毕业年份。一家公司可参加多个项目。部分属于成长计划、驻留、专项辅导或资助项目，具体以入选来源为准。产品使用 AI 的证据不足时，会标为待核实并排除出竞品推荐。未收录不代表未入选。','Region reflects program scope. Year follows the official cohort batch or verified participation/demo year for rolling programs. A company may participate in multiple programs. Where product-level AI evidence is insufficient, profiles are marked unverified and excluded from competitor recommendations. Omission does not imply non-enrollment.')}</p>
  </section>`
}
function cohortTable(){
  const sectors=getSectors()
  const {program,region,sector,year,basis}=filters
  const q=(filters.q||'').trim().toLowerCase()
  cohortRows=[]
  for(const c of companies)for(const m of c.cohorts||[]){
    if(!evidence(c,filters.evidence)||program&&program!==m.program||region&&region!==m.region||sector&&sector!==c.sector||year&&+year!==m.year||basis&&basis!==m.aiBasis)continue
    const miracle=(q==='奇绩'||q==='miracleplus')&&m.program.includes('奇绩')
    if(q==='yc'?!m.program.endsWith('(YC)'):q==='a16z'?!m.program.startsWith('a16z'):(q==='奇绩'||q==='miracleplus')?!miracle:['aws','google','techstars'].includes(q)?!m.program.toLowerCase().includes(q):!`${c.name} ${m.program} ${m.batch} ${facts(c,'team').map(x=>x.value).join(' ')} ${c.website} ${c.summary} ${SECTORS_ZH[c.sector]} ${SECTORS_EN[c.sector]}`.toLowerCase().includes(q))continue
    cohortRows.push({c,m})
  }
  cohortRows.sort((a,b)=>b.m.year-a.m.year||a.m.program.localeCompare(b.m.program)||a.c.name.localeCompare(b.c.name))
  const sub=cohortRows.slice(0,max)
  const profiles=Array.from(new Set(cohortRows.map(({c})=>c)))
  const coverage=[['team',t('团队','Team')],['funding',t('融资','Funding')],['valuation',t('估值','Valuation')],['event',t('动态','Events')],['peers',t('竞品','Peers')]].map(([type,name])=>'<span>'+name+' '+profiles.filter(c=>evidence(c,type)).length+'</span>').join('')
  const uniqueCount=new Set(cohortRows.map(({c})=>c.slug)).size
  const prodCount=cohortRows.filter(({m})=>m.aiBasis==='product').length
  $('#rows').innerHTML=`<div class="tally muted">${isEnglish()?`${cohortRows.length} records · ${uniqueCount} companies · ${prodCount} with product evidence`:`${cohortRows.length} 条记录 · ${uniqueCount} 家公司 · ${prodCount} 条有产品依据`}${profiles.length?'<span class="scope-counts">'+coverage+'</span>':''}</div>${sub.length?`<div class="listing alumni">
    <div class="head row"><span>${t('公司','Company')}</span><span>${t('年份与项目','Year &amp; Program')}</span><span>${t('主营业务','Focus')}</span><span>${t('项目地区','Region')}</span><span>${t('入选依据','Source')}</span></div>
    ${sub.map(({c,m})=>`<div class="row" data-row="${c.slug}">
      <button data-company="${c.slug}" class="company">${brand(c)}<span>${esc(c.name)}<small>${c.inactiveListing?t('历史档案','Historical'):m.aiBasis==='cohort'?t('AI 属性待核实','AI role unverified'):sectors[c.sector]}</small></span></button>
      <span class="program"><b>${m.year}</b> ${esc(m.program)}<small>${esc(m.batch)}</small></span><span class="description">${esc(c.summary)}</span>
      <span class="date">${esc(formatRegion(m.region))}</span>${link(m.source,t('原文','Source'))}</div>`).join('')}</div>`:`<div class="empty">${t('未收录符合这些条件的记录。','No enrollments match these filters.')}</div>`}${cohortRows.length>max?`<button class="button load" data-act="next">${t('加载更多','Load more')}</button>`:''}`
}
function cohortCSV(){
  const sectors=getSectors()
  const headers=isEnglish()
    ?['Company','Website','Focus','Sector','Program','Program Region','Year','Batch','AI Evidence','Enrollment Source','Additional Source','Business Source','Single Round USD','Round','Funding Announced','Funding Source','Activity','Activity Date','Activity Source','Team & Date','Team Source','Historical Valuation USD','Valuation Date','Valuation Basis','Valuation Source','Peer Candidates & Shared Task','Peer Sources']
    :['公司','官网','主营业务','赛道','入选项目','项目地区','年份','批次','AI 依据','入选来源','补充来源','业务来源','单轮融资 USD','轮次','融资公告日期','融资原文','经营动态','动态日期','动态来源','团队及资料日期','团队来源','历史估值 USD','估值日期','估值口径','估值来源','竞品候选与共同任务','竞品依据']
  const rows=[headers]
  for(const {c,m} of cohortRows)rows.push([c.name,c.website,c.summary,sectors[c.sector],m.program,formatRegion(m.region),m.year,m.batch,m.aiBasis==='cohort'?t('仅项目背景','Cohort only'):t('产品资料','Product evidence'),m.source,m.proof,c.source,c.funding,formatRound(c.round),c.announced,c.fundingUrl,c.event?.text,c.event?.date,c.event?.url,...extras(c)])
  saveCSV(rows,'Global-Startup-Accelerator-Atlas-2024-2026')
}
function saveCSV(rows,name){
  const quote=x=>'"'+String(x??'').replace(/^[\s]*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"'
  exportFile('\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n'),name+'.csv','text/csv;charset=utf-8')
}
const getJudgments=()=>isEnglish()
  ?{found:'Linked to program','no-list':'Insufficient public roster',inactive:'Historical / inactive',other:'Other organization type',unresolved:'Identity unverified'}
  :{found:'已关联项目','no-list':'名单或证据不足',inactive:'历史项目',other:'其他类型',unresolved:'身份待核'}
let registry
function institutions(){
  if(!registry){
    api('incubators').then(({leads,reviews})=>{
      const byId=new Map(reviews.map(r=>[r.id,r]))
      registry=leads.map(l=>({...l,review:byId.get(l.id)}))
      if(route==='institutions')render()
    }).catch(()=>{if(route==='institutions')view.innerHTML=`<div class="empty">${t('暂时无法载入调查结果。','Unable to load accelerator reviews right now.')}<button data-act="reload">${t('重试','Retry')}</button></div>`})
    return `<div class="empty">${t('正在载入机构调查…','Loading accelerator reviews…')}</div>`
  }
  const judgments=getJudgments()
  return `<section class="wrap page">
    <a class="backlink" href="#cohorts">${t('← 返回入选公司','← Back to cohort enrollments')}</a>
    <h1>${t('机构调查','Accelerator &amp; Incubator Reviews')}</h1>
    <p class="subtitle">${t(`已调查 ${health.reviews} / ${registry.length} 条机构线索。覆盖 2024–2026 年，保留旧名、同名和停运线索。未关联项目表示缺少可核实的对应记录。`,`Reviewed ${health.reviews} of ${registry.length} institution leads (2024–2026), retaining former names, homonyms and inactive programs. Unlinked entries lack verifiable public rosters.`)}</p>
    <div class="filters"><label>${icon('search')}<input id="search" type="search" maxlength="100" aria-label="${t('搜索机构','Search institutions')}" placeholder="${t('机构名称、地区或调查内容','Institution name, country or review notes')}"></label>
    <select id="judgment" aria-label="${t('调查结果','Review finding')}"><option value="">${t('全部结果','All findings')}</option>${Object.entries(judgments).map(([key,v])=>`<option value="${key}">${v} · ${registry.filter(l=>l.review?.result===key).length}</option>`).join('')}</select>
    <button class="button" data-act="reviews-csv">${icon('download',15)} ${t('导出 CSV','Export CSV')}</button></div><div id="rows"></div></section>`
}
function selectedLeads(){
  const q=(filters.q||'').trim().toLowerCase()
  return registry.filter(l=>(!filters.judgment||l.review?.result===filters.judgment)&&
    [l.name,l.country,l.website,l.review?.note,...l.review?.programs||[]].join(' ').toLowerCase().includes(q))
}
function registryRows(){
  const judgments=getJudgments()
  const leads=selectedLeads()
  $('#rows').innerHTML=`<div class="muted tally">${isEnglish()?`${leads.length} institutions`:`${leads.length} 家机构`}</div>
    <div class="review-list">${leads.slice(0,max).map(({name,country,source,review:r})=>`<article>
    <div><h3>${esc(name)}</h3><small>${esc(country||t('地区待核','Region pending'))} · ${r?.checked||t('待查','Pending')}</small></div>
    <div><span class="decision ${r?.result==='found'?'found':''}">${judgments[r?.result]||t('待查','Pending')}</span>
    <p>${esc(r?.note)}</p><div class="links">${link(source,t('原始条目','Lead entry'))}${r?.source?link(r.source,t('调查依据','Review source')):''}${r?.extra?link(r.extra,t('补充来源','Additional source')):''}</div></div>
    <div class="jump">${(r?.programs||[]).map(p=>`<a href="#cohorts/program/${encodeURIComponent(p)}">${esc(p)} ${icon('arrow-right',15)}</a>`).join('')}</div></article>`).join('')}</div>
    ${leads.length>max?`<button class="button load" data-act="next">${t('加载更多','Load more')}</button>`:''}`
}
function reviewCSV(){
  const judgments=getJudgments()
  const rows=[isEnglish()
    ?['Institution','Country/Region','Finding','Review Notes','Linked Programs','Checked Date','Review Source','Additional Source','Lead Source']
    :['机构','地区','调查结果','调查说明','关联项目','核对日期','调查依据','补充依据','线索来源']]
  for(const l of selectedLeads()){
    const r=l.review
    rows.push([l.name,l.country,judgments[r?.result],r?.note,r?.programs.join(' / '),r?.checked,r?.source,r?.extra,l.source])
  }
  saveCSV(rows,'Global-Startup-Accelerator-Atlas-reviews')
}
function facts(c,kind){
  return (c.facts||[]).filter(f=>f.kind===kind).sort((a,b)=>(b.date||'').localeCompare(a.date||''))
}
function evidence(c,type){
  if(!type)return true
  if(type==='peers')return c.peers?.length>0
  if(type==='event')return !!c.event
  return facts(c,type).length>0
}
function extras(c){
  const v=facts(c,'valuation')[0],people=facts(c,'team')
  return [people.map(x=>[x.value,x.detail,x.date].filter(Boolean).join(' · ')).join(' / '),people.map(x=>x.source).join(' / '),v?.value,v?.date,v?.detail,v?.source,
    c.peers?.map(p=>lookup(p.slug)?.name+(isEnglish()?' ('+formatPeerTopic(p.topic)+')':'（'+p.topic+'）')).join(' / '),c.peers?.map(p=>lookup(p.slug)?.source).join(' / ')]
}
function factList(c,kind,empty){
  const lines=facts(c,kind)
  return lines.length?lines.map(f=>`<p>${kind==='team'?esc(f.value):'<strong>'+money(f.value)+'</strong>'}${f.detail?' · '+esc(f.detail):''}</p>
    <small>${f.date?t('资料日期 ','As of ')+esc(f.date):t('未标日期','Undated')} · ${link(f.source,t('查看原文','Source'))} · ${t(f.checked+' 核对','Checked '+f.checked)}</small>`).join(''):`<p>${empty}</p>`
}
function rivals(c){
  if(c.inactiveListing)return `<p>${t('此档案仅供查阅历史资料，暂不推荐现行竞品。','Historical profile only. Active competitor recommendations are disabled.')}</p>`
  const matches=(c.peers||[]).filter(p=>lookup(p.slug)&&!lookup(p.slug).inactiveListing)
  return matches.length?`<small>${t('按两家公司业务描述中的共同任务推荐，需核实目标客户是否重合。','Suggested from shared workflow tasks in public descriptions. Verify whether target buyers overlap.')}</small>${matches.map(p=>`<button class="compare" data-company="${p.slug}"><strong>${esc(lookup(p.slug).name)}</strong><span>${esc(formatPeerTopic(p.topic))}</span>${icon('arrow-right',16)}</button>`).join('')}`:`<p>${t('暂无足够的同类业务证据。','Insufficient evidence of comparable workflow peers.')}</p>`
}
function listPage() {
  if(route==='institutions')return institutions()
  if(route==='cohorts')return cohortPage()
  const titles=getTitles(),sectors=getSectors()
  const label=titles[route]
  const aboutText={
    events:t('查看已收录的产品发布、业务进展与并购公告，日期按来源标注。','Product launches, milestones and M&A announcements dated to their public sources.'),
    funding:t('每家公司展示一笔已核实的历史融资，金额为美元。点击查看公告原文。','One verified historical financing round per company in USD, linked to the original announcement.'),
    companies:t(`深度样本共 ${companies.length} 家，其中 ${health.curated} 家附公开资料，${health.teams} 家有团队资料，${health.rounds} 家有融资金额，${health.valuations} 家有历史估值。`,`${companies.length} profiles in the curated sample: ${health.curated} with primary sources, ${health.teams} with team facts, ${health.rounds} with funding rounds, and ${health.valuations} with historical valuations.`),
    saved:t('关注列表仅保存在当前浏览器，选择公司查看业务、融资和竞品。','Saved companies stay in this browser only. Select a profile to review its focus, funding and peers.')
  }
  if(route==='saved' && !saved.size) return `<section class="wrap page"><h1>${t('我的关注','Saved Companies')}</h1><div class="empty">${icon('bookmark',28)}<p>${t('还没有关注的公司','No saved companies yet')}</p><a class="button primary" href="#companies">${t('浏览公司库','Browse Company Directory')} ${icon('arrow-right',16)}</a></div></section>`
  const savedCurated=route==='saved'?[...saved].map(lookup).filter(c=>c&&c.origin==='curated'&&!weak(c)).slice(0,4):[]
  const savedActions=route==='saved'?`<div class="bf-discover">${savedCurated.length?`<a href="#venturescope/${savedCurated[0].slug}${savedCurated.length>1?'/'+savedCurated.slice(1).map(c=>c.slug).join(','):''}">${icon('binoculars',15)} ${t('在 VentureScope 并排对比已关注公司','Compare saved profiles in VentureScope')} →</a>`:''}<a href="${isEnglish()?'/venturescope/buyer#research/v5':'#briefs/research/v5'}">${t('生成三家选型决策简报与报价','Preview a 3-Vendor Decision Brief &amp; Quote')} →</a><a href="/venturescope/match${isEnglish()?'?lang=en':'?lang=zh'}">${t('批量核对最多 50 家名单','Batch-check up to 50 companies')} →</a></div>`:''
  const opts=(obj,key)=>Object.entries(obj).map(([k,l])=>`<option value="${k}" ${filters[key]===k?'selected':''}>${l}</option>`).join('')
  return `<section class="wrap page">${route==='companies'?productName('companies','database'):''}<h1>${label}${route==='companies'?t(' · 深度样本',' · Curated Sample'):''}</h1>${route==='companies'&&health.directory?.total?`<a class="dir-switch" href="#companies">${icon('arrow-left',15)} ${t(`返回全库 · ${health.directory.total.toLocaleString('en-US')} 家公司`,`Back to full directory · ${health.directory.total.toLocaleString('en-US')} companies`)}</a>`:''}<p class="subtitle">${aboutText[route]}</p>${savedActions}
    <div class="filters"><label>${icon('search')}<input type="search" placeholder="${t('搜索公司、团队、业务或投资机构','Search company, founder, workflow or backer')}" aria-label="${t('搜索公司','Search companies')}" value="${esc(filters.q)}" maxlength="100" id="search"></label>
    <select aria-label="${t('赛道','Sector')}" id="sector">${opts({'':t('全部赛道','All sectors'),...sectors},'sector')}</select>
    <select aria-label="${t('投资背景','Backer')}" id="backer">${opts({'':t('全部 18 家顶级机构','All Top 18 backers'),YC:'YC',a16z:'a16z',...Object.fromEntries(TOP16_VCS.map(v=>[v.name,isEnglish()?v.name:v.zh]))},'backer')}</select>
    ${route==='companies'?`<select aria-label="${t('资料来源','Source type')}" id="origin">${opts({'':t('所有来源','All sources'),curated:t('公开资料','Curated sources'),wikidata:t('待核实','Unverified open data')},'origin')}</select>${evidenceOptionsMarkup()}`:''}</div><div id="rows"></div></section>`
}
function matchesBacker(c,b){
  if(!b)return true
  if(c.backer===b)return true
  const parts=(c.backer||'').split(/\s*\/\s*/).filter(Boolean)
  if(parts.includes(b))return true
  if(b==='YC')return parts.some(p=>p==='YC'||p.startsWith('YC '))||Boolean(c.cohorts?.some(m=>m.program.endsWith('(YC)')))
  if(b==='a16z')return parts.some(p=>p.toLowerCase().startsWith('a16z'))||Boolean(c.cohorts?.some(m=>m.program.startsWith('a16z')))
  return Boolean(c.cohorts?.some(m=>m.program===b))
}
function fillRows(){
  if(!$('#rows'))return
  if(route==='institutions')return registryRows()
  if(route==='cohorts')return cohortTable()
  const q=(filters.q||'').toLowerCase().trim()
  const list=route==='events'?events():route==='funding'?funded():route==='saved'?companies.filter(c=>saved.has(c.slug)):companies
  const rows=list.filter(c=>(!filters.sector||c.sector===filters.sector)&&matchesBacker(c,filters.backer)&&(!filters.origin||c.origin===filters.origin)&&evidence(c,filters.evidence)&&[facts(c,'team').map(x=>x.value).join(' '),c.name,c.summary,c.website,c.backer,c.cohorts?.map(m=>m.program).join(' '),SECTORS_ZH[c.sector],SECTORS_EN[c.sector],c.event?.text,c.round].join(' ').toLowerCase().includes(q))
  $('#rows').innerHTML=`<div class="muted tally">${isEnglish()?`${rows.length} results`:`${rows.length} 条结果`}</div>${table(route,rows.slice(0,max))}${rows.length>max?`<button class="button load" data-act="next">${t('加载更多','Load more')}</button>`:''}`
}
function detail(c){
  if(!c)return toast(t('这条记录已变更，请刷新页面。','This profile changed. Please refresh the page.'))
  dialog.innerHTML=`<div class="flex detail-head">${brand(c)}<h2>${esc(c.name)}</h2>${favorite(c)}<button class="square" data-act="close" aria-label="${t('关闭','Close')}">${icon('x',21)}</button></div>
    <div class="detail-main"><div class="flex">${tag(c)}<small>${status(c)} · ${esc(c.inactiveListing?.checked||c.checked)}</small></div>
    ${c.inactiveListing?`<p>${t('该标记来自目录记录，当前经营情况仍需另行核实。','This status comes from the source directory; current operating status requires separate verification.')} ${link(c.inactiveListing.source,t('查看来源档案','Source profile'))}</p><h3>${t('历史业务资料','Historical Business Summary')}</h3>`:''}
    ${c.currentListing?`<p><b>${t('现用名称 · ','Current name · ')}${esc(c.currentListing.name)}</b>　${esc(c.currentListing.summary)} ${link(c.currentListing.source,t('查看 YC 档案','View YC profile'))}</p><h3>${t('以下为历史资料','Historical Record')}</h3>`:''}
    <p>${esc(c.summary)}</p>
    <div class="flex">${c.origin==='curated'?link(c.website,t('公司官网','Website')):''}${link(c.source,t('资料来源','Primary source'))}<button class="external" data-copy="${c.slug}">${t('复制链接','Copy link')}</button><button class="external" data-copy-cite="${c.slug}">${t('复制引用摘要','Copy cited brief')}</button></div>
    ${c.origin==='curated'&&!c.inactiveListing?`<details class="muted"><summary>${t('嵌入已核实收录徽章（GitHub / Notion）','Embed verified profile badge (GitHub / Notion)')}</summary><p><code>[![Global Startup](https://global-startup.org/venturescope/badge/${esc(c.slug)}.svg)](https://global-startup.org/#company/${esc(c.slug)})</code> <button type="button" class="external" data-copy-badge="${esc(c.slug)}">${t('复制徽章代码','Copy badge Markdown')}</button></p></details>`:''}
    ${c.cohorts?.length?`<h3>${t('项目参与记录','Cohort Enrollments')}</h3>`+c.cohorts.map(m=>`<p>${m.year} · ${esc(m.program)} ${esc(m.batch)}</p><small>${esc(formatRegion(m.region))} · ${m.aiBasis==='cohort'?t('仅有项目背景','Cohort context only'):t('产品资料','Product evidence')} · ${link(m.source,t('入选依据','Enrollment source'))} ${m.proof&&m.proof!==m.source?link(m.proof,t('补充资料','Product proof')):''}</small>`).join(''):''}
    <h3>${t('团队','Team')}</h3>
    ${factList(c,'team',t('暂未核实创始人或负责人。','No verified founder or executive records yet.'))}
    <h3>${t('融资记录','Funding History')}</h3>
    ${factList(c,'funding',t('尚未收录可核实的单轮融资金额。','No verified single-round funding amount recorded.'))}
    <small>${c.backer?t(`投资或孵化背景包括 ${esc(c.backer)}。`,`Backed or accelerated by ${esc(c.backer)}. `):''}${c.funding?t('按公告记录单轮金额，单位为美元。','Recorded per single-round announcement in USD.'):''}</small>
    <h3>${t('历史估值','Historical Valuation')}</h3>
    ${factList(c,'valuation',t('暂未找到可以核实的估值。','No verifiable valuation disclosure recorded.'))}
    ${facts(c,'valuation').length?`<small>${t('估值仅对应披露时点。','Valuations reflect the disclosure date only.')}</small>`:''}
    <h3>${t('经营动态','Operating Activity')}</h3>
    ${c.events?.length?c.events.map(e=>`<p>${esc(e.text)}</p><small>${esc(e.date)}　${link(e.url,t('查看原文','Source'))}</small>`).join(''):`<p>${t('暂未收录独立的经营动态，当前经营状态待核实。','No standalone operating announcements recorded yet.')}</p>`}
    <div class="vs-line"><h3>${t('竞品候选','Peer Candidates')}</h3>${!weak(c)&&c.origin==='curated'?`<a class="external" href="#venturescope/${c.slug}">${t('VentureScope 对比','Compare in VentureScope')} ${icon('arrow-right',14)}</a>`:''}</div>
    ${rivals(c)}
    </div><div class="bottom"><button class="primary" ${weak(c)?'disabled':''} data-focus="${c.slug}">${icon('sparkles')} ${c.inactiveListing?t('历史档案暂不开放分析','Analysis disabled for inactive listing'):weak(c)?t('核实 AI 业务后开放分析','Available once AI product evidence is verified'):t('分析这家公司的竞品','Analyze competitors for this company')}</button>${!weak(c)?`<a class="button" href="${isEnglish()?'/venturescope/buyer#market/v5':'#briefs/market/v5'}">${t('生成三家选型简报','Preview 3-Vendor Brief')} ${icon('arrow-right',15)}</a>`:''}</div>`
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function candidate(c){
  const content=brand(c)+'<span>'+esc(c.name)+'</span>'
  if(lookup(c.slug))return `<button class="company" data-company="${esc(c.slug)}">${content}</button>`
  const url=[c.website,c.source].find(v=>typeof v==='string'&&/^https:\/\/[^/?#@\s]+(?:[/?#]|$)/i.test(v))
  return url?`<a class="company" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${content}</a>`:`<span class="company">${content}</span>`
}
function result() {
  if(busy) return `<div class="wrap empty pending"><div class="spin">${icon('loader-circle',34)}</div><h2>${t('正在研究你的想法','Researching your startup idea')}</h2><p>${t('核对同类公司与技术趋势，比较路径、风险和下一步实验。','Cross-checking comparable companies and technical shifts to compare paths, risks and next experiments.')}</p><button data-act="cancel" class="button">${t('返回编辑','Back to editor')}</button></div>`
  if(!report) return historyPage()
  const r=report,en=isEnglish(),parts=getParts()
  const researchLang=en?'?lang=en':''
  const fallbackLabels=en
    ?{clarify:'Awaiting details · No quota used',quota:'Daily model quota used · Rule analysis shown',unavailable:'Model unavailable · Rule analysis shown',local:'Rule analysis'}
    :{clarify:'等待补充 · 未扣额度',quota:'今日模型额度已用完，以下为规则分析',unavailable:'模型暂时不可用，以下为规则分析',local:'规则分析'}
  const intro=`<section class="wrap page report">
    <div class="flex toolbar"><a href="#home">${icon('arrow-left',16)} ${t('返回','Back')}</a>${trials.intro(r)}<button class="button" data-act="edit">${icon('pen-line',15)} ${t('调整问题','Edit prompt')}</button>${r.founder?`<button type="button" class="button" data-act="print">${t('打印 / PDF','Print / PDF')}</button>`:''}<button class="button" data-act="export">${icon('download',15)} ${t('导出报告','Export report')}</button></div>
    ${productName('home','sparkles')}${r.founder?.context?.ready?`<h1>${esc(r.founder.context.task)}<span class="fr-doc-kind">${t('创业战略调研报告','Startup Strategy Report')}</span></h1><p class="fr-query">${esc(r.query)}</p>`:`<h1>${esc(r.query)}</h1>`}
    <p class="muted">${r.time.slice(0,10)} &nbsp;·&nbsp; ${r.scope?esc(r.scope)+t(' 检索样本 · ',' scoped sample · '):''}${r.founder?.discovery?t(`检索 ${Number(r.count).toLocaleString('zh-CN')} 家 · 展示 ${r.matches.length} 家相邻产品`,`Searched ${Number(r.count).toLocaleString('en-US')} profiles · Showing ${r.matches.length} adjacent tools`):esc(r.count)+t(' 家检索样本',' profiles searched')} &nbsp;·&nbsp; ${r.engine==='rules'?fallbackLabels[r.fallback]||fallbackLabels.local:t('Workers AI 深度分析','Workers AI deep analysis')}　${tag(r)}</p>
    ${founderView(r,en)}${r.founder?.context?.ready&&!r.founder.discovery?`<div class="bf-discover fr-next"><a href="/venturescope/research/launch/${researchLang}">${t('准备立项？先看一份 30 天竞品决策书 →','Scoping a build? Read the 30-day competitor decision brief →')}</a><button type="button" class="button primary" data-brief-advisor>${t('带入原问题，免费预览与报价 →','Carry this prompt into a free brief preview &amp; quote →')}</button></div>`:r.subject&&r.matches?.length>=2?`<div class="bf-discover fr-next"><a href="${en?'/venturescope/buyer#market/v5':'#briefs/market/v5'}">${t('需要两周盲测验收表与三家真源核对？前往决策简报免费报价 →','Need a 2-week blind pilot scorecard &amp; 3 cited vendors? Preview a Decision Brief →')}</a></div>`:''}${upgradeBlock(r,member.account,en)}`
  if(r.founder?.context?.ready===false&&!r.subject)return intro+'</section>'
  return intro+`
    <h2>${r.subject?t(esc(r.subject)+' 的竞品候选','Peer Candidates for '+esc(r.subject)):t('竞品候选','Competitor &amp; Peer Candidates')} <small>${r.matches.length}</small></h2>
    <div class="peers">${r.matches.map(({company:c,kind,reason,validation:v})=>`<article><div class="flex">${candidate(c)}
        <small class="kind">${lookup(c.slug)?.inactiveListing?t('历史档案 · 来源标注 Inactive','Historical · Marked Inactive'):v?esc(v.label):kind==='direct'?t('直接竞品候选','Direct peer candidate'):t('相邻产品','Adjacent product')}</small>${lookup(c.slug)?favorite(c):''}</div>
        <p>${esc(c.summary)}</p><small>${esc(v?.check||reason)}</small><div class="flex refs">${v?.url&&v.url!==c.source?link(v.url,t('核对产品原文','Product docs')):''}${link(c.source,t('业务来源','Source'))}${c.funding?link(c.fundingUrl,money(c.funding)+' · '+c.announced):''}${c.cohorts?.map(m=>link(m.source,[m.year,m.program||t('项目记录','Program'),m.batch].filter(Boolean).join(' '))).join(' ')||''}</div>
        </article>`).join('')||`<p>${t('当前资料不足以确定竞品。请补充付费客户和他们要完成的工作，或输入已知同行的名称。','Insufficient evidence to identify direct competitors yet. Add your target paying customer and workflow, or enter a known peer company.')}</p>`}</div>
    ${comparisonLink(r)}${r.founder?.unified&&r.engine==='rules'?'':`<h2>${r.founder?t('模型建议的备选实验','Model-Suggested Alternative Experiments'):t('建议与验证','Strategy &amp; Validation')}</h2><div class="steps">${parts.map(([k,l,i])=>`<div><h3>${icon(i,19)} ${l}</h3><p>${esc(r.strategy[k])}</p></div>`).join('')}</div>`}
    <small>${t('候选关系和产品方向是研究假设。请先核实来源，按真实业务基线调整实验目标。','Peer relationships and product directions are research hypotheses. Verify primary sources and calibrate thresholds against your real baseline.')}</small>
    <div class="flex response"><div id="feedback">${r.voted?t('已收到评价，感谢反馈。','Feedback recorded. Thank you.'):`${t('这些建议有用吗？','Was this analysis helpful?')} <button class="square" data-feedback="yes" aria-label="${t('有用','Helpful')}">${icon('thumbs-up')}</button><button class="square" data-feedback="no" aria-label="${t('有待改进','Needs improvement')}">${icon('thumbs-down')}</button>`}</div>
      <a href="#plans" class="more">${member.account?.active?t('查看订阅和额度','View plan &amp; daily quota'):t('了解 AI 深度分析','Explore Deep AI Analysis')} ${icon('arrow-right',16)}</a></div></section>`
}
function comparisonLink(r){
  const set=r.matches.map(m=>lookup(m.company.slug)).filter(c=>c?.origin==='curated'&&!weak(c))
  const original=r.subject&&companies.find(c=>c.name===r.subject&&c.origin==='curated'&&!weak(c))
  const base=original||set.shift()
  if(!base||!set.length)return ''
  return `<a class="button vs-link" href="#venturescope/${base.slug}/${set.slice(0,3).map(c=>c.slug).join(',')}">${icon('binoculars',16)} ${t('在 VentureScope 并排对比','Compare side by side in VentureScope')} ${icon('arrow-right',14)}</a>`
}
function historyPage(){
  const logs=trials.list()
  return `<section class="page wrap narrow"><div class="flex"><h1>${t('研究记录','Research History')}</h1>${history.length||logs.length?`<button data-act="clear" class="button">${t('清空记录','Clear local history')}</button>`:''}</div><p class="subtitle">${t('仅在此浏览器内保留最近 20 份报告。验证计划另存至手动删除。','Up to 20 recent reports are stored in this browser only. Validation plans persist until manually deleted.')} <a class="external" href="#briefs">${t('查看账户中的云端决策简报','Open cloud Decision Briefs in your account')} ${icon('arrow-right',15)}</a></p>
    ${reviewIndex(logs,isEnglish())}
    ${history.map((r,i)=>`<button class="history-item" data-report="${i}"><span>${esc(r.query)}</span><small>${r.time.slice(0,10)}</small>${icon('chevron-right')}</button>`).join('')||`<div class="empty">${t('暂无记录','No local reports yet')}<br><a class="button" href="#home">${t('开始第一次分析','Run your first analysis')}</a></div>`}
    </section>`
}
function receipts(){
  return read('receipts').map((v,i)=>`<p class="muted">${esc(v.date)} · ${esc(v.label)}　<button class="button" data-revoke="${i}">${t('撤回该次登记','Withdraw registration')}</button></p>`).join('')
}
function about(){
  if(isEnglish()){
    return `<section class="wrap page narrow about"><h1>Sources &amp; Privacy</h1>
    <p>Global Startup is an AI intelligence platform for entrepreneurs. <strong>Startup Agent</strong> helps founders evaluate product wedges and validation plans. Use <a href="#venturescope">VentureScope</a> to compare companies side by side, or explore <a href="#radar">Startup Radar</a> and <a href="#insights">Startup Insights</a>.</p>
    <p>Explore startups. Discover opportunities. Outthink competitors.</p>
    <h2>Dataset Coverage</h2>
    ${health.directory?.total?`<p>The <a href="#companies">Global Company Directory</a> indexes ${health.directory.total.toLocaleString('en-US')} companies, including ${health.directory.ai.toLocaleString('en-US')} with AI-related signals. Entries span multiple industries; AI signals derive from tags, categories or product documentation and still require workflow verification.</p>
    <p>Cohort batches are cross-checked against the <a href="https://github.com/yc-oss/api">unofficial YC-OSS directory mirror</a> and official YC company pages. <a href="https://a16z.com/portfolio/">a16z portfolio disclosures</a> and <a href="https://speedrun.a16z.com/companies">Speedrun company pages</a> distinguish investments from accelerator batches. Omission does not imply non-enrollment. <a href="https://www.sec.gov/data-research/sec-markets-data/form-d-data-sets">SEC Form D</a> filings reflect issuer notices; amounts sold do not establish closed funding rounds, proceeds received or valuations.</p>
    <p>Open data sources include <a href="https://github.com/runsmlee/ai-startup-dataset">AI Market Watch</a>, <a href="https://indiaaistartups.com/data">India AI Startups</a>, <a href="https://www.worknproof.online/data">WorknProof</a> and <a href="https://huggingface.co/datasets/bramwell-inc/presspool-ai-startup-funding">Presspool</a> (published by Jaxon Parrott and Bramwell, Inc.), used under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> after filtering and normalization.</p>
    <p><a href="https://huggingface.co/datasets/HackerNoon/where-startups-trend">HackerNoon · Where Startups Trend</a> (2024 historical roster) is used under the MIT License. See the full <a href="/venturescope/catalog-notice.txt">attribution &amp; license notice</a>. The <a href="https://www.data.go.kr/data/15084581/fileData.do">Korea Ministry of SMEs and Startups Venture Directory</a> (published May 21, 2026) is used under <a href="https://www.kogl.or.kr/info/licenseTypeEn.do">KOGL Type 1</a>; certification dates indicate venture certification timing only.</p>`:''}
    <p>The <a href="#companies/core">Curated Sample</a> covers ${companies.length} AI startups and related companies: ${health.curated} backed by primary company, program or press sources, plus ${companies.length-health.curated} entries from <a href="https://www.wikidata.org/wiki/Wikidata:Licensing">Wikidata open data</a> marked unverified. Listing does not guarantee active independent operation.</p>
    <p>${health.rounds} profiles include a single verified funding round, ${health.valuations} include a historical valuation, and ${health.teams} include founder or executive records from public sources. ${health.events} operating events are listed in reverse chronological order. Missing funding records do not imply zero funding.</p>
    <p>Open data refreshes run daily. ${health.sync?`Last sync at ${health.sync.finished} UTC (${health.sync.state==='ok'?`completed, +${health.sync.added} profiles`:'retained previous snapshot'}).`:`Baseline checked through ${health.checked}.`}</p>
    <p><a href="#institutions">Accelerator Reviews</a> document per-program verification findings and roster gaps. ${health.peerProfiles} profiles offer workflow-based peer suggestions; direct commercial rivalry is not asserted.</p>
    <h2>Methodology</h2><p>Queries are parsed for named companies, sectors and concrete workflows to separate direct workflow substitutes from adjacent tools. Deep AI Analysis uses Cloudflare Workers AI to stress-test routes and candidate order, falling back to deterministic rule analysis if model output fails safety checks. Free rule analysis makes zero model calls. Check your daily allowance under <a href="#plans">Account &amp; Plans</a>.</p>
    <h2>Data Handling &amp; Privacy</h2><p>Prompts are processed by our Cloudflare Worker; Deep AI Analysis sends relevant profiles, task constraints and dated public technical signals to Workers AI. Do not submit personal data, trade secrets or unauthorized records. Daily aggregate counters track guide visits, generated reports, clarification prompts, rechecks and feedback, plus per-subscriber daily model attempts. Startup Advisor prompts on the home page are not stored in our database. Local research history, saved companies and 90-day validation plans remain in your browser under the active account or guest profile and do not sync across devices.</p>
    <h2>GTM Workspace</h2><p>The GTM workspace runs locally by default. After signing in, you may separately consent to sync a public product summary and keywords, and optionally authorize daily cloud change cards (retaining up to 7 recent cards). Experiments, internal funnel counts and private notes never upload.</p>
    <h2>Decision Briefs &amp; Pilot Reviews</h2><p>Free brief previews match three sourced companies and estimate subscription pricing without saving your question. After signing in and giving explicit consent, Cloudflare D1 stores your question, requirements, delivery status and generated brief for 30 days so you can retrieve or delete it across devices under <a href="#briefs">Decision Briefs</a>. Deleting a brief does not cancel a subscription or refund used quota. The <a href="/venturescope/pilot?lang=en">two-week pilot review tool</a> computes everything locally in your browser.</p>
    <h2>Accounts &amp; Billing</h2><p>Cloudflare D1 stores your username, passkey public keys and cookie-bound session hashes (up to 14 days). Biometrics and device PINs never leave your device. Add a backup passkey before subscribing. Payments and renewals are processed by boardx.us via Stripe; card numbers never touch Global Startup, and research prompts are never sent to Stripe. Your Stripe checkout email is stored in Cloudflare D1 solely for payment confirmations and brief delivery notices during an active subscription.</p>
    <p>Home map outlines derive from <a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a> (arcs are decorative). Icons come from <a href="/venturescope/lucide-license.txt">Lucide</a> and <a href="https://simpleicons.org/">Simple Icons</a>; trademarks belong to their respective owners.</p></section>`
  }
  return `<section class="wrap page narrow about"><h1>数据来源与隐私</h1>
    <p>Global Startup 是面向创业者的全球创业情报平台。Global Startup AI 的创业顾问 Startup Agent 可帮助你判断产品切入点。用 <a href="#venturescope">VentureScope</a> 比较公司，或查看 <a href="#radar">Startup Radar</a> 与 <a href="#insights">Startup Insights</a> 的研究数据。</p>
    <p lang="en">Explore startups. Discover opportunities. Outthink competitors.</p>
    <h2>资料范围</h2>
    ${health.directory?.total?`<p><a href="#companies">全球公司库</a>收录 ${health.directory.total.toLocaleString('en-US')} 家公司，其中 ${health.directory.ai.toLocaleString('en-US')} 家有 AI 相关线索。全库包含不同领域的企业。AI 线索来自标签、分类或产品资料，仍需核实 AI 在产品中的作用。</p>
    <p>通过 <a href="https://github.com/yc-oss/api">YC-OSS 非官方目录镜像</a>与 YC 公司页核对批次。<a href="https://a16z.com/portfolio/">a16z 投资披露</a>与 <a href="https://speedrun.a16z.com/companies">Speedrun 公司页</a>分别用于核对投资关系和项目批次。未收录不代表未入选。<a href="https://www.sec.gov/data-research/sec-markets-data/form-d-data-sets">SEC Form D</a> 记录反映发行人的申报，已售金额不能当作融资轮、到账或估值。</p>
    <p>开放数据来源包括 <a href="https://github.com/runsmlee/ai-startup-dataset">AI Market Watch</a>、<a href="https://indiaaistartups.com/data">India AI Startups</a>、<a href="https://www.worknproof.online/data">WorknProof</a> 和 Jaxon Parrott、Bramwell, Inc. 发布的 <a href="https://huggingface.co/datasets/bramwell-inc/presspool-ai-startup-funding">Presspool</a>。以上数据按 <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> 使用，已筛选、清洗和转码。</p>
    <p><a href="https://huggingface.co/datasets/HackerNoon/where-startups-trend">HackerNoon · Where Startups Trend</a> 为 2024 年历史名录，适用 MIT 许可。查看<a href="/venturescope/catalog-notice.txt">数据署名与许可全文</a>。<a href="https://www.data.go.kr/data/15084581/fileData.do">韩国中小风险企业部（중소벤처기업부）风险企业名录</a>发布于 2026 年 5 月 21 日，采用 <a href="https://www.kogl.or.kr/info/licenseTypeEn.do">KOGL 第一类许可</a>，已筛选、去重和翻译分类。认证日期仅说明企业获认证的时间。</p>`:''}
    <p><a href="#companies/core">深度样本</a>包含 ${companies.length} 家 AI 创业公司和相关企业。${health.curated} 家附有公司、项目或新闻报道等公开资料，另有 ${companies.length-health.curated} 条来自 <a href="https://www.wikidata.org/wiki/Wikidata:Licensing">Wikidata 开放数据</a>，标为待核实。业务标签可能有误，入库不表示仍然独立经营。</p>
    <p>${health.rounds} 家有单轮融资，${health.valuations} 家有历史估值，${health.teams} 家有创办人或负责人信息。团队资料仅反映公开记录，未逐一确认在职。共 ${health.events} 条经营动态，详情页按资料日期倒序展示。未收录的融资不能视为零。投资背景仅列部分机构，投资关系不等于加速器入选。</p>
    <p>开放数据计划每天更新。${health.sync?`最近一次同步于 ${health.sync.finished} UTC ${health.sync.state==='ok'?`完成，新增 ${health.sync.added} 家`:'失败，保留已有资料'}。`:`初始数据日期为 ${health.checked}。`}业务、融资与入选信息另行核实。</p>
    <p><a href="#institutions">机构调查</a>逐家记录调查结论和资料缺口。${health.peerProfiles} 家公司的详情页可按共同业务任务查找竞品候选，未核实直接竞争关系。</p>
    <h2>研究方法</h2><p>先从问题识别公司、行业和任务，再比较业务描述，区分可替代的候选产品与相邻工具。AI 深度分析使用 Cloudflare Workers AI 调整候选顺序和提出实验建议，模型响应无效时改用规则分析。免费规则分析不调用模型。<a href="#plans">账户与订阅</a>中可查看每日额度。建议须经客户访谈和对照实验验证。</p>
    <h2>信息处理</h2><p>问题提交至本站的 Cloudflare Worker，深度分析还会把相关样本、任务、资源条件和公开技术信号交给 Workers AI 推演。技术趋势为已注明日期的资料，未来情景与路径为假设，须按实际试点复核。请勿输入个人隐私、商业机密或未授权的资料。应用数据库按日汇总案例访问、报告生成、需补充的问题次数、复查与反馈次数，同时记录各订阅账户的模型尝试次数。选择保留问题后，原问题和检索对象仅在当前标签页暂存，最长两小时，返回后需要手动提交。首页创业顾问的提问正文不存入数据库。研究记录和关注按当前账户或访客分别保存在本机浏览器，不会跨设备同步。退出登录后本机数据仍保留，共享设备请清除浏览数据。验证计划与复盘记录在本浏览器另存，手动删除前会保留相关报告副本。免费重新核对会向本站提交原始问题及原检索对象，复盘与客户证据不上传。</p>
    <h2>市场开发</h2><p>工作台默认仅在本机处理。登录后，可单独确认保存公开业务描述及关键词，再选择是否授权每日研究及同步关注的公司编号。账户最多保留最近 7 张研究卡，停止研究或更换画像即清除。实验、经营数字和私人备注不会随画像上传。清空浏览器不会撤销云端授权，请在市场开发的「企业画像」和「市场情报」中管理。</p>
    <h2>决策简报</h2><p>保存名单到文件时，公开证据和输入行会保留在下载文件里。请自行妥善保管。复查已交付的三家公司需要另行同意，按 UTC 每天保留最近一次复查时间和结果类别，可单独清除，最晚随简报删除或到期。下载的日历文件只写入复查日期和通用说明，不会自动加入日历。</p><p>免费预览会将问题与需求提交给本站匹配公司和估算订阅费用，不保存提问正文。本站按来源统计访问与预览次数。登录并单独同意后，Cloudflare D1 按账户保存问题、需求、来源、交付状态、首次加载时间和简报，期限为提交后 30 天。在此期间，订阅有效或付款确认后，Workers AI 将处理问题和公司资料，生成一份简报。可在 <a href="#briefs">我的简报</a> 跨设备查收、下载或提前删除。删除简报不会取消订阅，也不会返还已用的分析次数。</p>
    <h2>试用结果与反馈</h2><p><a href="/venturescope/pilot">两周试用复核</a>在浏览器内计算，不上传表格、数值或阈值。登录后可在已交付的简报里自愿保存决定、原因、选中的公司位置和资料纠错类别。我们仅将所选项和时间保存到该账户的简报，用于个人回看和汇总改进。可单独删除，也会随简报一同到期或删除。纠错标记需另行核实，不会直接改写公司资料。</p>
    <h2>账户与订阅</h2><p>本站在 Cloudflare D1 保存用户名、通行密钥公钥和登录会话记录。登录会话采用 Cookie，最长持续 14 天。面容、指纹和设备密码不会发送给本站。请妥善保管通行密钥并添加备用密钥。</p>
    <p>Stripe 处理付款、账单和续费。本站保存关联的客户标识、结账和订阅记录，用于核实支付状态和开通访问权限。本站不收集银行卡号，也不会把研究问题发给 Stripe。订阅按月自动续费，可通过账户页进入 Stripe 管理订阅。</p>
    <p>我们在 Cloudflare D1 保存 Stripe 结账邮箱，用于本订阅的付款确认和简报领取通知，不用于营销。订阅结束后清理通知地址。邮件不含报告正文或登录凭证。如果通知未送达，请登录原账户查看「我的简报」。</p>
    <p>此前的试点登记采用 Cloudflare D1 保存邮箱、方案、时间与随机撤回凭证，按首次登记为准，90 天后定时清理。在原浏览器的账户页可撤回该次登记。清除本机数据前请先撤回。旧登记不会产生订阅或扣款。</p>
    <p>首页陆地轮廓来自 <a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a>。地图连线为装饰，不表示公司所在地。图标来自 <a href="/venturescope/lucide-license.txt">Lucide</a> 和 <a href="https://simpleicons.org/">Simple Icons</a>，公司标识仅用于识别。</p></section>`
}
function exportFile(text,name,type='text/plain;charset=utf-8'){
  const url=URL.createObjectURL(new Blob([text],{type}))
  const a=document.createElement('a')
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function exportReport(){
  const r=report,en=isEnglish(),parts=getParts()
  const full=founderText(r,en)
  if(full)return exportFile(full,'Global-Startup-Strategy-'+r.time.slice(0,10)+'.txt')
  exportFile([
    'Global Startup AI · Startup Agent · '+r.time.slice(0,10),
    r.query,
    r.engine==='rules'?t('规则分析','Rule Analysis'):t('Workers AI 分析','Workers AI Analysis'),
    t('竞品候选','Peer Candidates'),
    ...r.matches.map(({company:c,reason})=>[c.name,c.summary,reason,c.source,c.funding?money(c.funding)+' · '+c.announced+' '+c.fundingUrl:''].join('\n')),
    ...parts.map(([key,name])=>name+'\n'+r.strategy[key]),
    t('方向与目标均待验证，所列融资为历史单轮。','Directions and targets require validation. Listed funding amounts represent single historical rounds.'),
    'Global Startup · https://global-startup.org/#briefs'
  ].join('\n\n'),'Global-Startup-AI-'+r.time.slice(0,10)+'.txt')
}
let market,forgetMarket
function unmountMarket(){
  market?.dispose()
  market=null
}
async function showMarket(){
  const host=document.createElement('div')
  const identity=member.key()
  const active=()=>host.isConnected&&route==='gtm'&&member.key()===identity
  host.textContent=t('正在打开市场开发工作台…','Opening GTM Workspace…')
  view.replaceChildren(host)
  try{
    const {mount}=await import('./gtm/desk.js')
    if(!active())return
    host.textContent=''
    market=mount(host,{companies,key:storageKey('market-v1'),active,english:isEnglish(),
      account:identity,marketAPI:api,login:()=>go('plans'),
      onQuote(question,volume){
        if(!active())return false
        if(desk.loginState()&&!confirm(t('已有未提交的简报。要用这个问题替换当前草稿和预览吗？','An unsaved brief draft is open. Replace it with this question?')))return false
        desk.fromAdvisor(question,volume)
        go('briefs')
        return true
      }
    })
    forgetMarket=market.forget
  }catch{
    if(active())view.innerHTML=`<div class="empty">${t('暂时无法打开市场开发。','Unable to load GTM Workspace right now.')}<button data-act="reload">${t('重试','Retry')}</button></div>`
  }
}
function render(afterLogin){
  syncShell()
  unmountMarket()
  directory?.close()
  directory=null
  dialog.close()
  const navigation=getNavigation(),titles=getTitles(),sectors=getSectors(),prompts=getPrompts()
  const en=isEnglish()
  if(location.hash==='#plans/briefs'&&member.key())window.history.replaceState(null,'','#briefs')
  const [path,task,param]=location.hash.slice(1).split('/')
  if(path==='home'&&['founder','refunds','code-review','open-agent','audience'].includes(task)){
    draft=task==='audience'?(en?firstUsersExampleEn:firstUsersExample):
      task==='founder'?(en?founderExampleEn:founderExampleZh):
      task==='open-agent'?(en?distributionExampleEn:distributionExampleZh):
      prompts[task==='refunds'?0:2][2]
    draftFocus=undefined
    guideSource=task==='audience'?'founder-first-users':['refunds','code-review'].includes(task)?'founder-'+task:''
    mode='basic'
    window.history.replaceState(null,'','#home')
  }
  route=path==='company'?'companies':path||'home'
  if(route==='cohorts'&&task==='program'&&param&&!filters.program){
    try {filters.program=decodeURIComponent(param)}catch{}
  }
  const vcNameMap=Object.fromEntries(TOP16_VCS.map(v=>[v.name,v.id]))
  const group=task==='program'?({'Y Combinator (YC)':'YC','a16z speedrun':'speedrun',...vcNameMap})[filters.program]:task
  const vcGroups=TOP16_VCS.map(v=>v.id)
  const full=health.directory?.total&&(path==='companies'&&!task||path==='cohorts'&&['YC','a16z','portfolio','speedrun','topvc','top18',...vcGroups].includes(group))
  if(!full&&route==='cohorts'&&['YC','a16z'].includes(task)&&filters.q===undefined)filters.q=task
  if(!['home','report','review','history','plans','briefs','about','events','cohorts','institutions',...Object.keys(navigation)].includes(route))route='home'
  desk.leave(route,task)
  if(route==='briefs'&&task==='trial'){
    const normalizedHash=en?location.hash.replace(/^#briefs\/trial\//,'#trial/'):location.hash
    const preset=trialDraft(normalizedHash,!en)
    desk.fromAdvisor(preset?.question||'',preset?.volume)
    window.history.replaceState(null,'','#briefs')
  }
  if(route==='briefs'&&task==='first-users'){
    desk.fromAdvisor(en?firstUsersExampleEn:firstUsersExample)
    window.history.replaceState(null,'','#briefs')
  }
  document.title=route==='home'
    ?t('Global Startup AI · 创业战略调研与公司数据库','Global Startup AI · Startup Strategy Advisor & Company Database')
    :(products[route]?products[route]+' · ':'')+(path==='company'&&lookup(task)?lookup(task).name:titles[route])+' | Global Startup'
  header()
  if(route!=='report' && busy) {busy=false;run++}
  if(route==='gtm')return showMarket()
  if(route==='review')return trials.show(view,report,task,param)
  const context={companies,sectors,esc,icon,link,health,brand,lookup,weak,money,facts,saveCSV,english:en,t,numberLocale:numberLocale(),formatRegion,formatPeerTopic,formatRound}
  if(full){
    directory=directoryView(context,group,route==='cohorts')
    view.innerHTML=directory.html
    directory.mount()
    return
  }
  const comparison=route==='venturescope'?compareCurrent(context,task,param):null
  view.innerHTML=comparison?comparison.html:route==='radar'||route==='insights'?intelligencePage(route,context):route==='home'?home():route==='report'?result():route==='history'?historyPage():route==='plans'?member.page(task,receipts(),desk.loginState()):route==='briefs'?desk.page(task,param):route==='about'?about():listPage()
  for(const [k,v] of Object.entries(filters)){const el=document.getElementById(k==='q'?'search':k);if(el)el.value=v}
  fillRows()
  comparison?.mount?.()
  if(route==='report'&&!busy&&report?.founder)bindFounder(view,en)
  if(route==='plans'){
    if(resume.peek(member.key()))$('.membership .subtitle')?.insertAdjacentHTML('afterend',resumeBlock(member.account,en))
    member.mount()
  }
  if(route==='briefs')desk.mount(afterLogin)
  if(path==='company'&&task)detail(lookup(task))
  if($('#wave'))paint($('#wave'))
}
function compareCurrent(context,task,param){
  const target=lookup(task)
  if(target?.inactiveListing)return {html:`<section class="page wrap empty"><p>${t(`${esc(target.name)} 的来源档案标为 Inactive，暂不作为现行竞品对比。`,`${esc(target.name)} is marked Inactive in its source directory and is excluded from active competitor comparison.`)}</p><a href="#company/${esc(target.slug)}">${t('查看历史档案','View historical profile')}</a></section>`}
  const current=companies.filter(c=>!c.inactiveListing)
  return compare({...context,companies:current,lookup:slug=>current.find(c=>c.slug===slug)},task,param)
}
function go(next){
  if(location.hash==='#'+next)render()
  else location.hash=next
  scrollTo(0,0)
}
async function analyze(query,focus,basis) {
  if (busy)return
  if (query.length<2)return toast(t('请补充你的创业想法。','Please enter your startup idea.'))
  if(mode==='deep'&&availableCalls(member.account)===0){
    await member.refresh()
    if(availableCalls(member.account)===0){
      draft=query
      mode='basic'
      go('home')
      return toast(t('今天的额度已用完，已切到免费规则分析。请确认后提交。','Daily quota exhausted. Switched to free rule analysis — confirm and submit.'))
    }
    return toast(t('账户状态已更新，请重新确认分析模式。','Account updated. Please confirm your analysis mode.'))
  }
  if(mode==='deep'&&!member.canAnalyze()){
    draft=query
    if(!resume.save({query,focus},member.key()))return toast(t('此浏览器无法暂存问题。请先复制问题，再从顶部打开订阅。','Unable to hold draft in this browser. Copy your prompt first, then open Account & Plans.'))
    mode='basic'
    go('plans/founder')
    toast(t('请登录有订阅的账户使用深度分析，或返回使用免费规则分析。','Sign in with an active subscription for Deep AI Analysis, or go back for free rule analysis.'))
    return
  }
  const id=++run
  busy=true
  draft=query
  go('report')
  try {
    const deep=mode==='deep'
    const data=await api('analyze',{query,focus,localOnly:!deep,...(basis?{basis}:{})},'POST',focus?'':guideSource)
    if(id!==run)return
    report={...data,query,locale:getLang(),...(focus?{focus}:{})}
    history=[report,...history].slice(0,20)
    if(!keep('history',history))toast(t('浏览器未能保存研究记录。','Browser could not save research history.'))
    draft=''
    draftFocus=undefined
    guideSource=''
    if(deep&&member.account?.user)void member.refresh()
    busy=false
    render()
    if(basis)$('#view .fr-lead h2')?.focus({preventScroll:true})
  } catch(e) {
    if(id!==run)return
    busy=false
    if(e.status===401||e.status===402){
      await member.refresh()
      go('plans')
    }else go('home')
    toast(e.message)
  }
}
document.addEventListener('submit',async e=>{
  e.preventDefault()
  const form=e.target
  if(form.id==='ask')return analyze($('#idea').value.trim(),draftFocus)
  if(form.id==='refine-idea'&&report&&!busy){
    mode='basic'
    return analyze($('#revised-idea').value.trim(),report.focus)
  }
})
document.addEventListener('input',e=>{
  if(e.target.closest('#dir-filters'))return
  if(e.target.id==='idea'){draft=e.target.value;draftFocus=undefined;if(!draft.trim())guideSource=''}
  if(e.target.id==='search'){filters.q=e.target.value;max=25;fillRows()}
})
document.addEventListener('change',e=>{
  if(e.target.closest('#dir-filters'))return
  const k=e.target.id
  if(k==='mode'){
    mode=e.target.value
    $('#draft-notice').hidden=mode!=='deep'||member.canAnalyze()
    $('.mode .ico').outerHTML=icon(mode==='deep'?'sparkles':'database',16)
    $('#ask button.primary').innerHTML=analyzeLabel()
  }
  if(['sector','backer','origin','year','program','region','basis','judgment','evidence'].includes(k)){filters[k]=e.target.value;max=25;fillRows()}
})
document.addEventListener('click',async e=>{
  if(e.target.closest('[data-lang-toggle]')){
    e.preventDefault()
    const openCompany=dialog.open&&location.hash.startsWith('#company/')?location.hash.split('/')[1]:null
    const idxZh=PROMPTS_ZH.findIndex(x=>x[2]===draft),idxEn=PROMPTS_EN.findIndex(x=>x[2]===draft)
    toggleLang()
    if(idxZh>=0&&isEnglish())draft=PROMPTS_EN[idxZh][2]
    else if(idxEn>=0&&!isEnglish())draft=PROMPTS_ZH[idxEn][2]
    else if(draft===distributionExampleZh&&isEnglish())draft=distributionExampleEn
    else if(draft===distributionExampleEn&&!isEnglish())draft=distributionExampleZh
    else if(draft===founderExampleZh&&isEnglish())draft=founderExampleEn
    else if(draft===founderExampleEn&&!isEnglish())draft=founderExampleZh
    else if(draft===firstUsersExample&&isEnglish())draft=firstUsersExampleEn
    else if(draft===firstUsersExampleEn&&!isEnglish())draft=firstUsersExample
    if(companies.length||health.ok)render()
    if(openCompany)detail(lookup(openCompany))
    return
  }
  if(e.target===dialog && !e.target.closest('button')){
    const b=dialog.getBoundingClientRect()
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()
  }
  if(e.target.closest('[data-member="agent"]'))mode=member.canAnalyze()?'deep':'basic'
  if(e.target.closest('[data-agent]')&&route==='home'){
    e.preventDefault()
    $('#idea').focus()
    return
  }
  if(dialog.open&&e.target.closest('a[href^="#venturescope/"],a[href^="#briefs"],a[href^="/venturescope/buyer"]'))dialog.close()
  const btn=e.target.closest('button,[data-row]')
  if(!btn)return
  if(btn.hasAttribute('data-brief-advisor')&&route==='report'&&report?.founder?.context?.ready&&!busy){
    const question=report.founder.discovery?.previewQuestion||report.query
    if(typeof question!=='string'||!question.trim())return
    desk.fromAdvisor(question)
    return go('briefs')
  }
  if(btn.dataset.basis&&report?.founder?.discovery&&!busy){
    if(btn.getAttribute('aria-pressed')==='true')return
    mode='basic'
    return analyze(report.query,report.focus,btn.dataset.basis)
  }
  if(btn.hasAttribute('data-founder-upgrade')&&report){
    if(member.canAnalyze()){
      draft=report.query;draftFocus=report.focus;mode=availableCalls(member.account)===0?'basic':'deep'
      return go('home')
    }
    if(!resume.save(report,member.key()))return toast(t('此浏览器无法暂存问题。请先导出原报告，再从顶部打开订阅。','Unable to hold draft in this browser. Export your report first, then open Account & Plans.'))
    return go('plans/founder')
  }
  if(btn.hasAttribute('data-founder-discard')){resume.clear();render();return}
  if(btn.hasAttribute('data-founder-resume')){
    const savedDraft=resume.take(member.key())
    if(!savedDraft){render();return toast(t('保留时间已过或账户已切换，请从研究记录重新打开。','Draft expired or account changed. Reopen it from Research History.'))}
    draft=savedDraft.query
    draftFocus=savedDraft.focus
    mode=member.account?.active&&availableCalls(member.account)!==0?'deep':'basic'
    return go('home')
  }
  const d=btn.dataset
  if(btn.hasAttribute('data-start-review')&&route==='report'){
    const path=btn.dataset.startReview||view.querySelector('[data-founder-path][aria-pressed="true"]')?.dataset.founderPath
    return go('review/new/'+(path||'service'))
  }
  if(e.target.closest('a'))return
  if(d.coreQuery!==undefined){
    window.history.replaceState(null,'','#cohorts');filters={q:d.coreQuery};max=25;render()
  }
  if(d.row||d.company)return detail(lookup(d.row||d.company))
  if(d.copy){
    try{await navigator.clipboard.writeText(location.origin+'/#company/'+d.copy);btn.textContent=t('已复制','Copied')}
    catch{btn.textContent=t('请复制地址栏链接','Copy URL from address bar');window.history.replaceState(null,'','#company/'+d.copy)}
    return
  }
  if(d.copyCite){
    const c=lookup(d.copyCite)
    if(!c)return
    const val=facts(c,'valuation')[0]
    const snippet=[
      `**${c.name}** (${getSectors()[c.sector]||c.sector})`,
      c.summary,
      c.funding?`${t('收录单轮融资','Recorded Round')}: ${money(c.funding)} (${c.round||'—'} · ${c.announced||'—'})`:'',
      val?`${t('历史估值','Historical Valuation')}: ${money(val.value)} (${val.date||'—'})`:'',
      `${t('原始出处','Primary Source')}: ${c.source}`,
      `Global Startup: ${location.origin}/#company/${c.slug}`
    ].filter(Boolean).join('\n')
    try{await navigator.clipboard.writeText(snippet);btn.textContent=t('已复制摘要','Copied brief')}
    catch{toast(t('无法访问剪贴板，请手动复制。','Clipboard unavailable; please copy manually.'))}
    return
  }
  if(d.copyBadge){
    const md=`[![Global Startup](https://global-startup.org/venturescope/badge/${d.copyBadge}.svg)](https://global-startup.org/#company/${d.copyBadge})`
    try{await navigator.clipboard.writeText(md);btn.textContent=t('已复制徽章','Badge copied')}
    catch{toast(t('无法访问剪贴板，请手动复制。','Clipboard unavailable; please copy manually.'))}
    return
  }
  if(d.save){
    const c=lookup(d.save)
    if(!c)return
    if(saved.has(d.save))saved.delete(d.save);else saved.add(d.save)
    if(!keep('saved',[...saved]))toast(t('未能保存到本机。','Could not save locally.'))
    document.querySelectorAll('[data-save="'+d.save+'"]').forEach(b=>b.outerHTML=favorite(c))
    if(route==='saved') {
      if(saved.size)fillRows()
      else render()
    }
  }
  if(d.focus){
    dialog.close()
    const name=lookup(d.focus).name
    return analyze(t(name+' 有哪些竞品？如何做出差异化？','Who are '+name+'’s competitors, and how can a startup differentiate?'),d.focus)
  }
  if(d.feed){feed=d.feed;render()}
  if(d.example!==undefined){
    const prompts=getPrompts()
    draftFocus=undefined
    guideSource=''
    draft=prompts[+d.example][2]
    $('#idea').value=draft;$('#idea').focus()
  }
  if(d.report!==undefined){report=history[+d.report];go('report')}
  if(d.feedback){
    const correction=$('.fr-correct')
    if(d.feedback==='no'&&correction){
      correction.open=true
      $('#revised-idea').focus()
      correction.scrollIntoView({block:'center'})
    }
    try{await api('feedback',{helpful:d.feedback==='yes'});report.voted=true;keep('history',history);if($('#feedback'))$('#feedback').textContent=t('已收到评价，感谢反馈。','Feedback recorded. Thank you.')}catch(err){toast(err.message)}
  }
  if(d.revoke!==undefined){
    const arr=read('receipts')
    try{await api('interest',{receipt:arr[+d.revoke].receipt},'DELETE');arr.splice(+d.revoke,1);keep('receipts',arr);$('#receipts').innerHTML=receipts();toast(t('本次撤回已处理。','Registration withdrawn.'))}catch(err){toast(err.message)}
  }
  switch(d.act){
    case 'print':window.print();break
    case 'shuffle':example=example?0:3;$('#examples').innerHTML=examples();break
    case 'next':max+=25;fillRows();break
    case 'close':dialog.close();break
    case 'edit':draft=report.query;draftFocus=report.focus;go('home');break
    case 'cancel':busy=false;run++;go('home');break
    case 'csv':cohortCSV();break
    case 'reviews-csv':reviewCSV();break
    case 'export':exportReport();break
    case 'clear':if(confirm(t('清空当前身份在此浏览器保存的所有报告、市场开发工作区、验证计划和复盘记录？此操作无法撤销。','Clear all saved reports, GTM workspace data, validation plans and review logs for the current profile in this browser? This cannot be undone.'))){
      try{
        forgetMarket?.()
        localStorage.removeItem(storageKey('market-v1'))
        trials.clear()
        resume.clear()
        if(!keep('history',[]))throw Error()
        history=[];report=null;render()
      }catch{toast(t('未能完成清除，请检查浏览器存储权限。','Could not clear storage. Check browser storage permissions.'))}
    }break
    case 'reload':location.reload();break
  }
})
onLangChange(()=>{
  if(companies.length||health.ok)render()
  else syncShell(true)
})
async function start(){
  try{
    const [data,stats]=await Promise.all([api('companies'),api('health'),member.refresh(false,true)])
    companies=data.companies;health=stats
    render()
    addEventListener('hashchange',()=>{filters={};max=25;render();scrollTo(0,0)})
    member.listen()
    let frame=0
    addEventListener('resize',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if($('#wave'))paint($('#wave'))})})
  }catch(err){
    console.error(err)
    view.innerHTML=`<div class="empty">${t('资料暂时无法加载。','Unable to load startup data right now.')}<br><button class="button" data-act="reload">${t('重新连接','Reconnect')}</button></div>`
  }
}
if(!returnToBuyer())start()
