import { membership } from './membership.js'
import { briefDesk } from './briefs.js'
import { compare } from './compare.js'
import { intelligencePage } from './intelligence.js'
import { paint } from './art.js'
const $=s=>document.querySelector(s)
const view=$('#view'), dialog=$('#modal')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=(name,size=18)=>`<svg aria-hidden="true" class="ico" width="${size}" height="${size}"><use href="/venturescope/icons.svg#${name}"></use></svg>`
const link=(url,label)=>/^https:\/\//.test(url)?`<a class="external" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)} ${icon('arrow-up-right',14)}</a>`:''
const member=membership({api,icon,esc,toast,changed:accountChanged})
const storageKey=k=>member.key()&&k!=='receipts'?'vs-account-'+member.key()+'-'+k:'vs-'+k
function read(key) {try{const value=JSON.parse(localStorage.getItem(storageKey(key)));return Array.isArray(value)?value:[]}catch{return []}}
function keep(key,v) {try{localStorage.setItem(storageKey(key),JSON.stringify(v));return true}catch{return false}}
const sectors={coding:'开发工具',legal:'法律科技',support:'客户服务',health:'医疗健康',sales:'销售营销',voice:'语音技术',infra:'AI 基础设施',research:'搜索研究',finance:'金融财务',creative:'内容创作',operations:'企业运营',education:'教育学习',other:'其他'}
const navigation={home:'创业顾问',companies:'公司库',cohorts:'孵化器',venturescope:'竞品对比',funding:'融资',radar:'趋势',insights:'研究报告',saved:'关注'}
const products={home:'Startup Agent',companies:'Startup Database',cohorts:'Accelerator Atlas',venturescope:'VentureScope',radar:'Startup Radar',insights:'Startup Insights'}
const titles={...navigation,home:'创业顾问',report:'创业分析报告',events:'公司动态',funding:'融资动态',saved:'我的关注',about:'数据来源与隐私',history:'研究记录',institutions:'机构调查',plans:'账户与订阅',briefs:'决策简报'}
const productName=(key,symbol)=>`<div class="product-name">${icon(symbol,16)} ${products[key]}</div>`
const prompts=[
  ['headphones','电商客服竞品','我想为跨境电商做多语言 AI 客服，哪些竞品值得研究？'],
  ['scale','法律 AI 切入点','面向小型律所的 AI 合同审查工具，如何差异化？'],
  ['chart-no-axes-combined','销售助手定位','做一款帮销售团队自动跟进线索的 AI 助手，怎么切入？'],
  ['code-xml','编程工具竞品','Cursor 有哪些竞品？我想为小团队做 AI 编程工具。'],
  ['scan-search','创业情报产品','想做一个 AI 创业公司数据库，跟踪融资动态，帮创始人分析竞品。该从哪里切入？'],
  ['stethoscope','医疗文书助手','给医院做 AI 病历助手，怎样低风险地验证需求？']
]
const parts=[['position','产品切入点','target'],['workflow','AI 原生工作流','workflow'],['experiment','两周验证计划','flask-conical'],['pivot','何时调整方向','git-branch']]
const desk=briefDesk({api,member,icon,esc,link,toast,parts,exportFile})
let companies=[], health={}, saved=new Set(), history=[]
let route='', feed='events', example=0, draft='', report, busy=false, run=0, mode='basic', filters={}, max=25, timer
const lookup=slug=>companies.find(c=>c.slug===slug)
const money=n=>n==null?'暂无记录':'$'+(n>=1e9?n/1e9+'B':n>=1e6?n/1e6+'M':n.toLocaleString('en-US'))
const weak=c=>c.cohorts?.length&&c.cohorts.every(m=>m.aiBasis==='cohort')
const status=c=>c.origin==='wikidata'?'开放数据 · 待核实':weak(c)?'AI 属性待核实':'公开来源'
function toast(text) {
  clearTimeout(timer)
  $('#toast').textContent=text
  $('#toast').className='show'
  timer=setTimeout(()=>$('#toast').className='',3600)
}
async function api(path,body,method='POST') {
  const r=await fetch('/venturescope/api/'+path, body?{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  if(!r.headers.get('content-type')?.includes('application/json')) throw Error('服务暂时不可用，请稍后重试。')
  const data=await r.json()
  if(!r.ok) throw Object.assign(Error(data.error||'服务暂时不可用。'),{status:r.status})
  return data
}
function accountChanged({userChanged,initial,eligibleChanged}){
  if(userChanged)desk.resetAccount()
  if(initial||userChanged){
    if(!initial){
      busy=false
      run++
      report=null
      draft=''
      filters={}
    }
    saved=new Set(read('saved'))
    history=read('history')
  }
  if(initial||userChanged||eligibleChanged)mode=member.canAnalyze()?'deep':'basic'
  if(!initial&&(userChanged||eligibleChanged||route==='plans'))render()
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
  return `<button class="fav square ${on?'on':''}" data-save="${c.slug}" title="${on?'取消关注':'关注公司'}" aria-pressed="${on}" aria-label="${on?'取消关注':'关注'} ${esc(c.name)}">${icon('bookmark',18)}</button>`
}
function tag(c) {return `<span class="tag ${c.sector}">${sectors[c.sector]}</span>`}
const shortNav={home:'顾问',companies:'公司',cohorts:'项目',venturescope:'竞品',insights:'报告'}
function header(){
  $('#bar').innerHTML=`<a class="wordmark" href="#home"><img width="34" height="34" src="/venturescope/logo.svg" alt="">Global Startup</a>
    <nav aria-label="主导航">${Object.entries(navigation).map(([k,label])=>`<a href="#${k}" aria-label="${titles[k]}" title="${products[k]||titles[k]}" class="${k===route||k==='cohorts'&&route==='institutions'||route==='report'&&k==='home'?'active':''}"><span>${label}</span><span class="compact-nav">${shortNav[k]||label}</span></a>`).join('')}</nav>
    <aside><a class="history" aria-label="研究记录" href="#history">${icon('history')}<span>研究记录</span></a>
    <a class="button ink" href="#plans">${member.account?.user?'我的账户':'登录 / 订阅'} ${icon('arrow-up-right',15)}</a></aside>`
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
  return mode==='deep'&&!member.canAnalyze()?'查看订阅 '+icon('arrow-right',18):'开始分析 '+icon('arrow-up',18)
}
function composer() {
  return `<form class="ask" id="ask">
    <textarea id="idea" aria-label="你的创业想法" required minlength="2" maxlength="650" rows="2" placeholder="描述你的创业想法、目标客户，或输入一家公司的名字…">${esc(draft)}</textarea>
    <div class="flex"><div class="flex agent-mode"><label class="mode">${icon(mode==='deep'?'sparkles':'database',16)}<select id="mode" aria-label="分析模式"><option value="deep">AI 深度分析</option><option value="basic" ${mode==='basic'?'selected':''}>规则分析</option></select>${icon('chevron-down',14)}</label><span>Startup Agent</span></div>
      <button class="primary" type="submit">${analyzeLabel()}</button>
    </div></form>`
}
function examples() {
  return prompts.slice(example,example+3).map(([i,t],n)=>`<button data-example="${example+n}">${icon(i,16)}${t}</button>`).join('')+`<button data-act="shuffle" class="shuffle" title="换一组示例">${icon('refresh-cw',14)} 换一组</button>`
}
function home(){
  return `<section class="hero">
    <canvas aria-hidden="true" id="wave"></canvas>
    <div class="center">
      <div class="agent-title">${icon('sparkles',16)} Global Startup AI</div>
      <h1 lang="en">Build the next great<br><em>AI-native company.</em></h1>
      <p>从 <strong>${companies.length.toLocaleString('en-US')}</strong> 家公司档案中发现竞品，找到产品切入点</p>
      ${composer()}
      <div id="examples">${examples()}</div>
      <div class="bf-discover"><a href="#briefs">${icon('file-text',16)} 预览决策简报与报价 ${icon('arrow-right',15)}</a><a href="/venturescope/research/">浏览行业研究</a></div>
    </div></section>
    <section class="wrap news"><div class="flex section-head"><h2>市场动态</h2>
    <div class="switch"><button class="${feed==='events'?'selected':''}" data-feed="events">公司动态</button><button class="${feed==='funding'?'selected':''}" data-feed="funding">融资公告</button></div>
    <a class="more" href="#${feed}">查看全部 ${icon('arrow-right',15)}</a></div>
    ${table(feed,feed==='events'?events().slice(0,6):funded().slice(0,6))}</section>
    <section class="wrap explore">
    <div class="flex section-head"><h2>创业研究工具</h2><a href="#institutions" class="more">${health.reviews} 家机构调查 ${icon('arrow-right',15)}</a></div>
    <div class="explore-list">${[
      ['companies','database','搜索业务、创始人和融资公告'],
      ['cohorts','globe','查阅 YC、a16z 等项目的历年名单'],
      ['venturescope','binoculars','并排对比最多四家公司的公开资料'],
      ['radar','radar','按年份查看各赛道在样本中的占比'],
      ['insights','book-open','阅读附原始出处的研究简报'],
      ['home','sparkles','输入创业想法，设计两周验证计划']
      ].map(([key,symbol,text])=>`<a href="#${key}" ${key==='home'?'data-agent="true"':''}>${icon(symbol,22)}<span><b>${products[key]}</b><small>${text}</small></span>${icon('arrow-up-right',16)}</a>`).join('')}</div></section>`
}
const funded=()=>companies.filter(c=>c.funding).sort((a,b)=>b.announced.localeCompare(a.announced))
const events=()=>companies.filter(c=>c.event).sort((a,b)=>b.event.date.localeCompare(a.event.date))
function table(type,rows){
  if(!rows.length) return '<div class="empty">没有符合条件的公司，试试其他关键词或筛选条件。</div>'
  const evt=type==='events', deal=type==='funding'
  return `<div class="listing ${type}">
    <div class="head row"><span>公司</span><span>赛道</span><span>${evt?'业务动态':deal?'单轮融资（美元）':'主营业务'}</span><span>${evt||deal?'公告日期':'投资背景'}</span><span></span></div>
    ${rows.map(c=>`<div class="row" data-row="${c.slug}">
      <button class="company" data-company="${c.slug}">${brand(c)}<span>${esc(c.name)}${c.origin==='wikidata'||weak(c)?'<small>待核实</small>':''}</span></button>
      <span class="category">${tag(c)}</span>
      <span class="description">${evt?esc(c.event.text):deal?`<b>${money(c.funding)}</b> ${esc(c.round||'未注明轮次')}`:esc(c.summary)}</span>
      <span class="date">${evt?c.event.date:deal?c.announced:esc(c.backer||'—')}</span>
      ${favorite(c)}</div>`).join('')}</div>`
}
let cohortRows=[]
function cohortPage(){
  const list=companies.flatMap(c=>c.cohorts||[])
  const programs=[...new Set(list.map(m=>m.program))].sort((a,b)=>a.localeCompare(b))
  const regions=[...new Set(list.map(m=>m.region))].sort()
  const opts=values=>values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')
  return `<section class="wrap page cohorts-page">${productName('cohorts','globe')}<div class="flex"><h1>全球孵化器与加速器</h1><button class="button" data-act="csv">${icon('download',15)} 导出 CSV</button></div>
  <p class="subtitle">2024–2026 年收录 ${programs.length} 个项目、${health.alumni} 家公司、${list.length} 条项目参与记录。其中 ${companies.filter(c=>c.cohorts?.some(m=>m.aiBasis==='product')).length} 家有产品层面的 AI 资料。</p>
  <a class="backlink" href="#institutions">查看 ${health.reviews} 家机构的调查结论与依据 ${icon('arrow-right',15)}</a>
  <div class="filters"><label>${icon('search')}<input id="search" type="search" aria-label="搜索公司或项目" placeholder="公司、团队、项目或业务" maxlength="100"></label>
    <select id="year" aria-label="记录年份"><option value="">全部年份</option>${opts([2026,2025,2024])}</select>
    <select id="region" aria-label="项目覆盖地区"><option value="">全部地区</option>${opts(regions)}</select>
    <select id="program" aria-label="孵化项目"><option value="">全部项目</option>${opts(programs)}</select>
    <select id="sector" aria-label="赛道"><option value="">全部赛道</option>${Object.entries(sectors).map(([s,l])=>`<option value="${s}">${l}</option>`).join('')}</select>
    <select id="basis" aria-label="AI 依据"><option value="">全部依据</option><option value="product">产品资料</option><option value="cohort">AI 属性待核实</option></select>${evidenceOptions}
  </div>
  <div class="quick">${['YC','a16z','Google','Techstars','AWS','奇绩'].map(label=>`<button data-query="${label}">${label}</button>`).join('')}<button data-query="">重置</button></div>
  <div id="rows"></div>
  <p class="muted notes">地区指项目范围，年份优先按项目批次，个别滚动项目取可核实的在孵、展示或毕业年份。一家公司可参加多个项目。部分属于成长计划、驻留、专项辅导或资助项目，具体以入选来源为准。产品使用 AI 的证据不足时，会标为待核实并排除出竞品推荐。未收录不代表未入选。</p>
  </section>`
}
function cohortTable(){
  const {program,region,sector,year,basis}=filters
  const q=(filters.q||'').trim().toLowerCase()
  cohortRows=[]
  for(const c of companies)for(const m of c.cohorts||[]){
    if(!evidence(c,filters.evidence)||program&&program!==m.program||region&&region!==m.region||sector&&sector!==c.sector||year&&+year!==m.year||basis&&basis!==m.aiBasis)continue
    if(q==='yc'?!m.program.endsWith('(YC)'):q==='a16z'?!m.program.startsWith('a16z'):['aws','google','techstars','奇绩'].includes(q)?!m.program.toLowerCase().includes(q):!`${c.name} ${m.program} ${m.batch} ${facts(c,'team').map(t=>t.value).join(' ')} ${c.website} ${c.summary} ${sectors[c.sector]}`.toLowerCase().includes(q))continue
    cohortRows.push({c,m})
  }
  cohortRows.sort((a,b)=>b.m.year-a.m.year||a.m.program.localeCompare(b.m.program)||a.c.name.localeCompare(b.c.name))
  const sub=cohortRows.slice(0,max)
  const profiles=Array.from(new Set(cohortRows.map(({c})=>c)))
  const coverage=[['team','团队'],['funding','融资'],['valuation','估值'],['event','动态'],['peers','竞品']].map(([type,name])=>'<span>'+name+' '+profiles.filter(c=>evidence(c,type)).length+'</span>').join('')
  $('#rows').innerHTML=`<div class="tally muted">${cohortRows.length} 条记录 · ${new Set(cohortRows.map(({c})=>c.slug)).size} 家公司 · ${cohortRows.filter(({m})=>m.aiBasis==='product').length} 条有产品依据${profiles.length?'<span class="scope-counts">'+coverage+'</span>':''}</div>${sub.length?`<div class="listing alumni">
    <div class="head row"><span>公司</span><span>年份与项目</span><span>主营业务</span><span>项目地区</span><span>入选依据</span></div>
    ${sub.map(({c,m})=>`<div class="row" data-row="${c.slug}">
      <button data-company="${c.slug}" class="company">${brand(c)}<span>${esc(c.name)}<small>${m.aiBasis==='cohort'?'AI 属性待核实':sectors[c.sector]}</small></span></button>
      <span class="program"><b>${m.year}</b> ${esc(m.program)}<small>${esc(m.batch)}</small></span><span class="description">${esc(c.summary)}</span>
      <span class="date">${m.region}</span>${link(m.source,'原文')}</div>`).join('')}</div>`:'<div class="empty">未收录符合这些条件的记录。</div>'}${cohortRows.length>max?'<button class="button load" data-act="next">加载更多</button>':''}`
}
function cohortCSV(){
  const rows=[['公司','官网','主营业务','赛道','入选项目','项目地区','年份','批次','AI 依据','入选来源','补充来源','业务来源','单轮融资 USD','轮次','融资公告日期','融资原文','经营动态','动态日期','动态来源','团队及资料日期','团队来源','历史估值 USD','估值日期','估值口径','估值来源','竞品候选与共同任务','竞品依据']]
  for(const {c,m} of cohortRows)rows.push([c.name,c.website,c.summary,sectors[c.sector],m.program,m.region,m.year,m.batch,m.aiBasis==='cohort'?'仅项目背景':'产品资料',m.source,m.proof,c.source,c.funding,c.round,c.announced,c.fundingUrl,c.event?.text,c.event?.date,c.event?.url,...extras(c)])
  saveCSV(rows,'Global-Startup-Accelerator-Atlas-2024-2026')
}
function saveCSV(rows,name){
  const quote=x=>'"'+String(x??'').replace(/^[\s]*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"'
  exportFile('\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n'),name+'.csv','text/csv;charset=utf-8')
}
const judgments={found:'已关联项目','no-list':'名单或证据不足',inactive:'历史项目',other:'其他类型',unresolved:'身份待核'}
let registry
function institutions(){
  if(!registry){
    api('incubators').then(({leads,reviews})=>{
      const byId=new Map(reviews.map(r=>[r.id,r]))
      registry=leads.map(l=>({...l,review:byId.get(l.id)}))
      if(route==='institutions')render()
    }).catch(()=>{if(route==='institutions')view.innerHTML='<div class="empty">暂时无法载入调查结果。<button data-act="reload">重试</button></div>'})
    return '<div class="empty">正在载入机构调查…</div>'
  }
  return `<section class="wrap page">
    <a class="backlink" href="#cohorts">← 返回入选公司</a>
    <h1>机构调查</h1>
    <p class="subtitle">已调查 ${health.reviews} / ${registry.length} 条机构线索。覆盖 2024–2026 年，保留旧名、同名和停运线索。未关联项目表示缺少可核实的对应记录。</p>
    <div class="filters"><label>${icon('search')}<input id="search" type="search" maxlength="100" aria-label="搜索机构" placeholder="机构名称、地区或调查内容"></label>
    <select id="judgment" aria-label="调查结果"><option value="">全部结果</option>${Object.entries(judgments).map(([key,v])=>`<option value="${key}">${v} · ${registry.filter(l=>l.review?.result===key).length}</option>`).join('')}</select>
    <button class="button" data-act="reviews-csv">${icon('download',15)} 导出 CSV</button></div><div id="rows"></div></section>`
}
function selectedLeads(){
  const q=(filters.q||'').trim().toLowerCase()
  return registry.filter(l=>(!filters.judgment||l.review?.result===filters.judgment)&&
    [l.name,l.country,l.website,l.review?.note,...l.review?.programs||[]].join(' ').toLowerCase().includes(q))
}
function registryRows(){
  const leads=selectedLeads()
  $('#rows').innerHTML=`<div class="muted tally">${leads.length} 家机构</div>
    <div class="review-list">${leads.slice(0,max).map(({name,country,source,review:r})=>`<article>
    <div><h3>${esc(name)}</h3><small>${esc(country||'地区待核')} · ${r?.checked||'待查'}</small></div>
    <div><span class="decision ${r?.result==='found'?'found':''}">${judgments[r?.result]||'待查'}</span>
    <p>${esc(r?.note)}</p><div class="links">${link(source,'原始条目')}${r?.source?link(r.source,'调查依据'):''}${r?.extra?link(r.extra,'补充来源'):''}</div></div>
    <div class="jump">${(r?.programs||[]).map(p=>`<a href="#cohorts/program/${encodeURIComponent(p)}">${esc(p)} ${icon('arrow-right',15)}</a>`).join('')}</div></article>`).join('')}</div>
    ${leads.length>max?'<button class="button load" data-act="next">加载更多</button>':''}`
}
function reviewCSV(){
  const rows=[['机构','地区','调查结果','调查说明','关联项目','核对日期','调查依据','补充依据','线索来源']]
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
const evidenceOptions=`<select id="evidence" aria-label="档案内容"><option value="">全部档案</option><option value="team">有团队资料</option><option value="funding">有融资金额</option><option value="valuation">有历史估值</option><option value="event">有经营动态</option><option value="peers">有竞品候选</option></select>`
function extras(c){
  const v=facts(c,'valuation')[0],people=facts(c,'team')
  return [people.map(t=>[t.value,t.detail,t.date].filter(Boolean).join(' · ')).join(' / '),people.map(t=>t.source).join(' / '),v?.value,v?.date,v?.detail,v?.source,
    c.peers?.map(p=>lookup(p.slug)?.name+'（'+p.topic+'）').join(' / '),c.peers?.map(p=>lookup(p.slug)?.source).join(' / ')]
}
function factList(c,kind,empty){
  const lines=facts(c,kind)
  return lines.length?lines.map(f=>`<p>${kind==='team'?esc(f.value):'<strong>'+money(f.value)+'</strong>'}${f.detail?' · '+esc(f.detail):''}</p>
    <small>${f.date?'资料日期 '+esc(f.date):'未标日期'} · ${link(f.source,'查看原文')} · ${f.checked} 核对</small>`).join(''):`<p>${empty}</p>`
}
function rivals(c){
  const matches=(c.peers||[]).filter(p=>lookup(p.slug))
  return matches.length?`<small>按两家公司业务描述中的共同任务推荐，需核实目标客户是否重合。</small>${matches.map(p=>`<button class="compare" data-company="${p.slug}"><strong>${esc(lookup(p.slug).name)}</strong><span>${esc(p.topic)}</span>${icon('arrow-right',16)}</button>`).join('')}`:'<p>暂无足够的同类业务证据。</p>'
}
function listPage() {
  if(route==='institutions')return institutions()
  if(route==='cohorts')return cohortPage()
  const label=titles[route]
  const about={
    events:'查看已收录的产品发布、业务进展与并购公告，日期按来源标注。',
    funding:'每家公司展示一笔已核实的历史融资，金额为美元。点击查看公告原文。',
    companies:`共 ${companies.length} 家公司，其中 ${health.curated} 家附公开资料，${health.teams} 家有团队资料，${health.rounds} 家有融资金额，${health.valuations} 家有历史估值。`,
    saved:'关注列表仅保存在当前浏览器，选择公司查看业务、融资和竞品。'
  }
  if(route==='saved' && !saved.size) return `<section class="wrap page"><h1>我的关注</h1><div class="empty">${icon('bookmark',28)}<p>还没有关注的公司</p><a class="button primary" href="#companies">浏览公司库 ${icon('arrow-right',16)}</a></div></section>`
  const opts=(obj,key)=>Object.entries(obj).map(([k,l])=>`<option value="${k}" ${filters[key]===k?'selected':''}>${l}</option>`).join('')
  return `<section class="wrap page">${route==='companies'?productName('companies','database'):''}<h1>${label}</h1><p class="subtitle">${about[route]}</p>
    <div class="filters"><label>${icon('search')}<input type="search" placeholder="搜索公司、团队、业务或投资机构" aria-label="搜索公司" value="${esc(filters.q)}" maxlength="100" id="search"></label>
    <select aria-label="赛道" id="sector">${opts({'':'全部赛道',...sectors},'sector')}</select>
    <select aria-label="投资背景" id="backer">${opts({'':'全部投资背景',YC:'YC',a16z:'a16z'},'backer')}</select>
    ${route==='companies'?`<select aria-label="资料来源" id="origin">${opts({'':'所有来源',curated:'公开资料',wikidata:'待核实'},'origin')}</select>${evidenceOptions}`:''}</div><div id="rows"></div></section>`
}
function fillRows(){
  if(!$('#rows'))return
  if(route==='institutions')return registryRows()
  if(route==='cohorts')return cohortTable()
  const q=(filters.q||'').toLowerCase().trim()
  const list=route==='events'?events():route==='funding'?funded():route==='saved'?companies.filter(c=>saved.has(c.slug)):companies
  const rows=list.filter(c=>(!filters.sector||c.sector===filters.sector)&&(!filters.backer||c.backer===filters.backer)&&(!filters.origin||c.origin===filters.origin)&&evidence(c,filters.evidence)&&[facts(c,'team').map(t=>t.value).join(' '),c.name,c.summary,c.website,c.backer,c.cohorts?.map(m=>m.program).join(' '),sectors[c.sector],c.event?.text,c.round].join(' ').toLowerCase().includes(q))
  $('#rows').innerHTML=`<div class="muted tally">${rows.length} 条结果</div>${table(route,rows.slice(0,max))}${rows.length>max?'<button class="button load" data-act="next">加载更多</button>':''}`
}
function detail(c){
  if(!c)return toast('这条记录已变更，请刷新页面。')
  dialog.innerHTML=`<div class="flex detail-head">${brand(c)}<h2>${esc(c.name)}</h2>${favorite(c)}<button class="square" data-act="close" aria-label="关闭">${icon('x',21)}</button></div>
    <div class="detail-main"><div class="flex">${tag(c)}<small>${status(c)} · ${c.checked}</small></div>
    <p>${esc(c.summary)}</p>
    <div class="flex">${c.origin==='curated'?link(c.website,'公司官网'):''}${link(c.source,'资料来源')}<button class="external" data-copy="${c.slug}">复制链接</button></div>
    ${c.cohorts?.length?'<h3>项目参与记录</h3>'+c.cohorts.map(m=>`<p>${m.year} · ${esc(m.program)} ${esc(m.batch)}</p><small>${m.region} · ${m.aiBasis==='cohort'?'仅有项目背景':'产品资料'} · ${link(m.source,'入选依据')} ${m.proof&&m.proof!==m.source?link(m.proof,'补充资料'):''}</small>`).join(''):''}
    <h3>团队</h3>
    ${factList(c,'team','暂未核实创始人或负责人。')}
    <h3>融资记录</h3>
    ${factList(c,'funding','尚未收录可核实的单轮融资金额。')}
    <small>${c.backer?'投资或孵化背景包括 '+esc(c.backer)+'。':''}${c.funding?'按公告记录单轮金额，单位为美元。':''}</small>
    <h3>历史估值</h3>
    ${factList(c,'valuation','暂未找到可以核实的估值。')}
    ${facts(c,'valuation').length?'<small>估值仅对应披露时点。</small>':''}
    <h3>经营动态</h3>
    ${c.events?.length?c.events.map(e=>`<p>${esc(e.text)}</p><small>${esc(e.date)}　${link(e.url,'查看原文')}</small>`).join(''):'<p>暂未收录独立的经营动态，当前经营状态待核实。</p>'}
    <div class="vs-line"><h3>竞品候选</h3>${!weak(c)&&c.origin==='curated'?`<a class="external" href="#venturescope/${c.slug}">VentureScope 对比 ${icon('arrow-right',14)}</a>`:''}</div>
    ${rivals(c)}
    </div><div class="bottom"><button class="primary" ${weak(c)?'disabled':''} data-focus="${c.slug}">${icon('sparkles')} ${weak(c)?'核实 AI 业务后开放分析':'分析这家公司的竞品'}</button></div>`
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function result() {
  if(busy) return `<div class="wrap empty pending"><div class="spin">${icon('loader-circle',34)}</div><h2>正在研究你的想法</h2><p>从 ${companies.length} 家公司中比对客户、任务和产品，再设计验证实验。</p><button data-act="cancel" class="button">返回编辑</button></div>`
  if(!report) return historyPage()
  const r=report
  return `<section class="wrap page report">
    <div class="flex toolbar"><a href="#home">${icon('arrow-left',16)} 返回</a><button class="button" data-act="edit">${icon('pen-line',15)} 调整问题</button><button class="button" data-act="export">${icon('download',15)} 导出报告</button></div>
    ${productName('home','sparkles')}<h1>${esc(r.query)}</h1>
    <p class="muted">${r.time.slice(0,10)} &nbsp;·&nbsp; ${r.scope?esc(r.scope)+' 入选样本 · ':''}${r.count} 家公司 &nbsp;·&nbsp; ${r.engine==='rules'?({quota:'今日模型额度已用完，以下为规则分析',unavailable:'模型暂时不可用，以下为规则分析',local:'规则分析'})[r.fallback]:'Workers AI 深度分析'}　${tag(r)}</p>
    <h2>${r.subject?esc(r.subject)+' 的':''}竞品候选 <small>${r.matches.length}</small></h2>
    <div class="peers">${r.matches.map(({company:c,kind,reason})=>`<article><div class="flex"><button class="company" data-company="${c.slug}">${brand(c)}<span>${esc(c.name)}</span></button>
        <small class="kind">${kind==='direct'?'直接竞品候选':'相邻产品'}</small>${favorite(c)}</div>
        <p>${esc(c.summary)}</p><small>${esc(reason)}</small><div class="flex refs">${link(c.source,'业务来源')}${c.funding?link(c.fundingUrl,money(c.funding)+' · '+c.announced):''}${c.cohorts?.map(m=>link(m.source,m.year+' 入选记录')).join(' ')||''}</div>
        </article>`).join('')||'<p>当前资料不足以确定竞品。请补充付费客户和他们要完成的工作，或输入已知同行的名称。</p>'}</div>
    ${comparisonLink(r)}<h2>建议与验证</h2><div class="steps">${parts.map(([k,l,i])=>`<div><h3>${icon(i,19)} ${l}</h3><p>${esc(r.strategy[k])}</p></div>`).join('')}</div>
    <small>候选关系和产品方向是研究假设。请先核实来源，按真实业务基线调整实验目标。</small>
    <div class="flex response"><div id="feedback">${r.voted?'已收到评价，感谢反馈。':`这些建议有用吗？ <button class="square" data-feedback="yes" aria-label="有用">${icon('thumbs-up')}</button><button class="square" data-feedback="no" aria-label="有待改进">${icon('thumbs-down')}</button>`}</div>
      <a href="#plans" class="more">${member.account?.active?'查看订阅和额度':'了解 AI 深度分析'} ${icon('arrow-right',16)}</a></div></section>`
}
function comparisonLink(r){
  const set=r.matches.map(m=>lookup(m.company.slug)).filter(c=>c?.origin==='curated'&&!weak(c))
  const original=r.subject&&companies.find(c=>c.name===r.subject&&c.origin==='curated'&&!weak(c))
  const base=original||set.shift()
  if(!base||!set.length)return ''
  return `<a class="button vs-link" href="#venturescope/${base.slug}/${set.slice(0,3).map(c=>c.slug).join(',')}">${icon('binoculars',16)} 在 VentureScope 并排对比 ${icon('arrow-right',14)}</a>`
}
function historyPage(){
  return `<section class="page wrap narrow"><div class="flex"><h1>研究记录</h1>${history.length?'<button data-act="clear" class="button">清空记录</button>':''}</div><p class="subtitle">仅保存在此浏览器，最多保留最近 20 份。<a class="external" href="#briefs">查看账户中的云端决策简报 ${icon('arrow-right',15)}</a></p>
    ${history.map((r,i)=>`<button class="history-item" data-report="${i}"><span>${esc(r.query)}</span><small>${r.time.slice(0,10)}</small>${icon('chevron-right')}</button>`).join('')||'<div class="empty">暂无记录<br><a class="button" href="#home">开始第一次分析</a></div>'}
    </section>`
}
function receipts(){
  return read('receipts').map((v,i)=>`<p class="muted">${esc(v.date)} · ${esc(v.label)}　<button class="button" data-revoke="${i}">撤回该次登记</button></p>`).join('')
}
function about(){
  return `<section class="wrap page narrow about"><h1>数据来源与隐私</h1>
    <p>Global Startup 是面向创业者的全球创业情报平台。Global Startup AI 的创业顾问 Startup Agent 可帮助你判断产品切入点。用 <a href="#venturescope">VentureScope</a> 比较公司，或查看 <a href="#radar">Startup Radar</a> 与 <a href="#insights">Startup Insights</a> 的研究数据。</p>
    <p lang="en">Explore startups. Discover opportunities. Outthink competitors.</p>
    <h2>资料范围</h2><p>当前展示 ${companies.length} 家 AI 创业公司和相关企业。${health.curated} 家附有公司、项目或新闻报道等公开资料，另有 ${companies.length-health.curated} 条来自 <a href="https://www.wikidata.org/wiki/Wikidata:Licensing">Wikidata 开放数据</a>，标为待核实。业务标签可能有误，入库不表示仍然独立经营。</p>
    <p>${health.rounds} 家有单轮融资，${health.valuations} 家有历史估值，${health.teams} 家有创办人或负责人信息。团队资料仅反映公开记录，未逐一确认在职。共 ${health.events} 条经营动态，详情页按资料日期倒序展示。未收录的融资不能视为零。投资背景仅列部分机构，投资关系不等于加速器入选。</p>
    <p>开放数据计划每天更新。${health.sync?`最近一次同步于 ${health.sync.finished} UTC ${health.sync.state==='ok'?`完成，新增 ${health.sync.added} 家`:'失败，保留已有资料'}。`:`初始数据日期为 ${health.checked}。`}业务、融资与入选信息另行核实。</p>
    <p><a href="#institutions">机构调查</a>逐家记录调查结论和资料缺口。${health.peerProfiles} 家公司的详情页可按共同业务任务查找竞品候选，未核实直接竞争关系。</p>
    <h2>研究方法</h2><p>先从问题识别公司、行业和任务，再比较业务描述，区分可替代的候选产品与相邻工具。AI 深度分析使用 Cloudflare Workers AI 调整候选顺序和提出实验建议，模型响应无效时改用规则分析。免费规则分析不调用模型。<a href="#plans">账户与订阅</a>中可查看每日额度。建议须经客户访谈和对照实验验证。</p>
    <h2>信息处理</h2><p>问题提交至本站的 Cloudflare Worker，深度分析会一并将候选资料交给模型处理。请勿输入个人隐私、商业机密或未授权的资料。应用数据库记录每日分析与反馈次数、各订阅账户的模型调用次数。首页创业顾问的提问正文不存入数据库。研究记录和关注按当前账户或访客分别保存在本机浏览器，不会跨设备同步。退出登录后本机数据仍保留，共享设备请清除浏览数据。</p>
    <h2>决策简报</h2><p>免费预览会将问题与需求提交给本站匹配公司和估算订阅费用，不保存提问正文。本站按来源统计访问与预览次数。登录并单独同意后，Cloudflare D1 按账户保存问题、需求、来源、交付状态、首次加载时间和简报，期限为提交后 30 天。在此期间，订阅有效或付款确认后，Workers AI 将处理问题和公司资料，生成一份简报。可在 <a href="#briefs">我的简报</a> 跨设备查收、下载或提前删除。删除简报不会取消订阅，也不会返还已用的分析次数。</p>
    <h2>账户与订阅</h2><p>本站在 Cloudflare D1 保存用户名、通行密钥公钥和登录会话记录。登录会话采用 Cookie，最长持续 14 天。面容、指纹和设备密码不会发送给本站。请妥善保管通行密钥并添加备用密钥。</p>
    <p>Stripe 处理付款、账单和续费。本站保存关联的客户标识、结账和订阅记录，用于核实支付状态和开通访问权限。本站不收集银行卡号，也不会把研究问题发给 Stripe。订阅按月自动续费，可通过账户页进入 Stripe 管理订阅。</p>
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
  const r=report
  exportFile(['Global Startup AI · Startup Agent · '+r.time.slice(0,10),r.query,r.engine==='rules'?'规则分析':'Workers AI 分析','竞品候选',...r.matches.map(({company:c,reason})=>[c.name,c.summary,reason,c.source,c.funding?money(c.funding)+' · '+c.announced+' '+c.fundingUrl:''].join('\n')), ...parts.map(([key,name])=>name+'\n'+r.strategy[key]),'方向与目标均待验证，所列融资为历史单轮。'].join('\n\n'),'Global-Startup-AI-'+r.time.slice(0,10)+'.txt')
}
function render(){
  dialog.close()
  const [path,task,param]=location.hash.slice(1).split('/')
  route=path==='company'?'companies':path||'home'
  if(route==='cohorts'&&task==='program'&&param&&!filters.program){
    try {filters.program=decodeURIComponent(param)}catch{}
  }
  if(route==='cohorts'&&['YC','a16z'].includes(task)&&filters.q===undefined)filters.q=task
  if(!['home','report','history','plans','briefs','about','events','cohorts','institutions',...Object.keys(navigation)].includes(route))route='home'
  desk.leave(route,task)
  document.title=route==='home'?'Global Startup AI · 全球创业情报平台':(products[route]?products[route]+' · ':'')+(path==='company'&&lookup(task)?lookup(task).name:titles[route])+' | Global Startup'
  header()
  if(route!=='report' && busy) {busy=false;run++}
  const context={companies,sectors,esc,icon,link,health,brand,lookup,weak,money,facts,saveCSV}
  const comparison=route==='venturescope'?compare(context,task,param):null
  view.innerHTML=comparison?comparison.html:route==='radar'||route==='insights'?intelligencePage(route,context):route==='home'?home():route==='report'?result():route==='history'?historyPage():route==='plans'?member.page(task,receipts()):route==='briefs'?desk.page(task):route==='about'?about():listPage()
  for(const [k,v] of Object.entries(filters)){const el=document.getElementById(k==='q'?'search':k);if(el)el.value=v}
  fillRows()
  comparison?.mount?.()
  if(route==='plans')member.mount()
  if(route==='briefs')desk.mount()
  if(path==='company'&&task)detail(lookup(task))
  if($('#wave'))paint($('#wave'))
}
function go(next){
  if(location.hash==='#'+next)render()
  else location.hash=next
  scrollTo(0,0)
}
async function analyze(query,focus) {
  if (busy)return
  if (query.length<2)return toast('请补充你的创业想法。')
  if(mode==='deep'&&!member.canAnalyze()){
    draft=query
    mode='basic'
    go('plans')
    toast('请登录有订阅的账户使用深度分析，或返回使用免费规则分析。')
    return
  }
  const id=++run
  busy=true
  draft=query
  go('report')
  try {
    const data=await api('analyze',{query,focus,localOnly:mode==='basic'})
    if(id!==run)return
    report={...data,query}
    history=[report,...history].slice(0,20)
    if(!keep('history',history))toast('浏览器未能保存研究记录。')
    draft=''
    busy=false
    render()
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
  if(form.id==='ask')return analyze($('#idea').value.trim())
})
document.addEventListener('input',e=>{
  if(e.target.id==='idea')draft=e.target.value
  if(e.target.id==='search'){filters.q=e.target.value;max=25;fillRows()}
})
document.addEventListener('change',e=>{
  const k=e.target.id
  if(k==='mode'){
    mode=e.target.value
    $('.mode .ico').outerHTML=icon(mode==='deep'?'sparkles':'database',16)
    $('#ask button.primary').innerHTML=analyzeLabel()
  }
  if(['sector','backer','origin','year','program','region','basis','judgment','evidence'].includes(k)){filters[k]=e.target.value;max=25;fillRows()}
})
document.addEventListener('click',async e=>{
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
  if(dialog.open&&e.target.closest('a[href^="#venturescope/"]'))dialog.close()
  const btn=e.target.closest('button,[data-row]')
  if(!btn)return
  const d=btn.dataset
  if(e.target.closest('a'))return
  if(d.query!==undefined){
    window.history.replaceState(null,'','#cohorts'+(['YC','a16z'].includes(d.query)?'/'+d.query:''));filters={q:d.query};max=25;render()
  }
  if(d.row||d.company)return detail(lookup(d.row||d.company))
  if(d.copy){
    try{await navigator.clipboard.writeText(location.origin+'/#company/'+d.copy);btn.textContent='已复制'}
    catch{btn.textContent='请复制地址栏链接';window.history.replaceState(null,'','#company/'+d.copy)}
    return
  }
  if(d.save){
    const c=lookup(d.save)
    if(!c)return
    if(saved.has(d.save))saved.delete(d.save);else saved.add(d.save)
    if(!keep('saved',[...saved]))toast('未能保存到本机。')
    document.querySelectorAll('[data-save="'+d.save+'"]').forEach(b=>b.outerHTML=favorite(c))
    if(route==='saved') {
      if(saved.size)fillRows()
      else render()
    }
  }
  if(d.focus){dialog.close();return analyze(lookup(d.focus).name+' 有哪些竞品？如何做出差异化？',d.focus)}
  if(d.feed){feed=d.feed;render()}
  if(d.example!==undefined){
    draft=prompts[+d.example][2]
    $('#idea').value=draft;$('#idea').focus()
  }
  if(d.report!==undefined){report=history[+d.report];go('report')}
  if(d.feedback){
    try{await api('feedback',{helpful:d.feedback==='yes'});report.voted=true;keep('history',history);if($('#feedback'))$('#feedback').textContent='已收到评价，感谢反馈。'}catch(err){toast(err.message)}
  }
  if(d.revoke!==undefined){
    const arr=read('receipts')
    try{await api('interest',{receipt:arr[+d.revoke].receipt},'DELETE');arr.splice(+d.revoke,1);keep('receipts',arr);$('#receipts').innerHTML=receipts();toast('本次撤回已处理。')}catch(err){toast(err.message)}
  }
  switch(d.act){
    case 'print':window.print();break
    case 'shuffle':example=example?0:3;$('#examples').innerHTML=examples();break
    case 'next':max+=25;fillRows();break
    case 'close':dialog.close();break
    case 'edit':draft=report.query;go('home');break
    case 'cancel':busy=false;run++;go('home');break
    case 'csv':cohortCSV();break
    case 'reviews-csv':reviewCSV();break
    case 'export':exportReport();break
    case 'clear':if(confirm('清空此浏览器保存的所有报告？')){history=[];report=null;keep('history',[]);render()}break
    case 'reload':location.reload();break
  }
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
    view.innerHTML='<div class="empty">资料暂时无法加载。<br><button class="button" data-act="reload">重新连接</button></div>'
  }
}
start()
