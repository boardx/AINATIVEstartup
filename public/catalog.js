// The directory is paginated. Rich company reports remain in the smaller research sample.
const num=n=>Number.isSafeInteger(n)?n.toLocaleString('en-US'):'—'
export const TOP18_INVESTORS=[
  {id:'yc',name:'Y Combinator',zh:'Y Combinator (YC)',short:'YC',zhShort:'YC'},
  {id:'a16z',name:'a16z',zh:'a16z',short:'a16z',zhShort:'a16z'},
  {id:'sequoia',name:'Sequoia Capital',zh:'Sequoia 红杉资本',short:'Sequoia',zhShort:'红杉 Sequoia'},
  {id:'benchmark',name:'Benchmark',zh:'Benchmark',short:'Benchmark',zhShort:'Benchmark'},
  {id:'founders-fund',name:'Founders Fund',zh:'Founders Fund',short:'Founders Fund',zhShort:'Founders Fund'},
  {id:'khosla',name:'Khosla Ventures',zh:'Khosla Ventures',short:'Khosla',zhShort:'Khosla'},
  {id:'lightspeed',name:'Lightspeed Venture Partners',zh:'Lightspeed 光速创投',short:'Lightspeed',zhShort:'Lightspeed'},
  {id:'accel',name:'Accel',zh:'Accel',short:'Accel',zhShort:'Accel'},
  {id:'index',name:'Index Ventures',zh:'Index Ventures',short:'Index',zhShort:'Index'},
  {id:'general-catalyst',name:'General Catalyst',zh:'General Catalyst',short:'General Catalyst',zhShort:'General Catalyst'},
  {id:'bessemer',name:'Bessemer Venture Partners',zh:'Bessemer Venture Partners',short:'Bessemer',zhShort:'Bessemer'},
  {id:'kleiner-perkins',name:'Kleiner Perkins',zh:'Kleiner Perkins 凯鹏华盈',short:'Kleiner Perkins',zhShort:'Kleiner Perkins'},
  {id:'greylock',name:'Greylock',zh:'Greylock',short:'Greylock',zhShort:'Greylock'},
  {id:'thrive',name:'Thrive Capital',zh:'Thrive Capital',short:'Thrive',zhShort:'Thrive'},
  {id:'coatue',name:'Coatue',zh:'Coatue',short:'Coatue',zhShort:'Coatue'},
  {id:'menlo',name:'Menlo Ventures',zh:'Menlo Ventures',short:'Menlo',zhShort:'Menlo'},
  {id:'gv',name:'GV',zh:'GV (Google Ventures)',short:'GV',zhShort:'GV'},
  {id:'nea',name:'NEA',zh:'NEA 恩颐投资',short:'NEA',zhShort:'NEA'}
]
export const TOP16_VCS=TOP18_INVESTORS.slice(2)
const vcById=Object.fromEntries(TOP16_VCS.map(v=>[v.id,v]))
const groupsZh={
  all:'所有来源',top18:'18 家顶级机构汇总',yc:'Y Combinator',a16z:'a16z 全部',portfolio:'a16z 投资组合',speedrun:'a16z Speedrun',
  topvc:'新增 16 大顶级 VC（2024–2026）',
  ...Object.fromEntries(TOP16_VCS.map(v=>[v.id,v.zh+' (2024–2026)'])),
  sec:'SEC Form D',core:'深度样本'
}
const groupsEn={
  all:'All sources',top18:'Top 18 Investors (All)',yc:'Y Combinator',a16z:'a16z (All)',portfolio:'a16z Portfolio',speedrun:'a16z Speedrun',
  topvc:'16 Top VCs (2024–2026)',
  ...Object.fromEntries(TOP16_VCS.map(v=>[v.id,v.name+' (2024–2026)'])),
  sec:'SEC Form D',core:'Curated sample'
}
const kindsZh={yc:'YC',portfolio:'a16z 投资',speedrun:'Speedrun',txo:'a16z TxO',vc:'顶级 VC',sec:'SEC Form D',core:'深度样本'}
const kindsEn={yc:'YC',portfolio:'a16z Investment',speedrun:'Speedrun',txo:'a16z TxO',vc:'Top VC',sec:'SEC Form D',core:'Curated sample'}
const statesZh={Active:'运营中',Inactive:'非活跃',Acquired:'已被收购',Public:'已上市'}
const statesEn={Active:'Active',Inactive:'Inactive',Acquired:'Acquired',Public:'Public'}
const periodsZh={'':'全部年份',recent:'近三年 · 2024–2026',2026:'2026 年',2025:'2025 年',2024:'2024 年'}
const periodsEn={'':'All years',recent:'Recent 3 yrs · 2024–2026',2026:'2026',2025:'2025',2024:'2024'}
const usd=new Intl.NumberFormat('en-US',{maximumFractionDigits:2})
const initialGroup=task=>task==='YC'?'yc':(['a16z','portfolio','speedrun','topvc','top18'].includes(task)||Object.hasOwn(vcById,task))?task:'all'
const address=group=>group==='all'?'#companies':group==='yc'?'#cohorts/YC':'#cohorts/'+group
const hasBatches=group=>['yc','speedrun','a16z'].includes(group)
const cjkRe=/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/

export function directoryLinks(stats,active,en=false){
  if(!stats?.total)return ''
  const links=[['all',en?'All':'全库',stats.total],['yc','YC',stats.yc],['a16z','a16z',stats.a16z]]
  if(Number.isSafeInteger(stats.topvc))links.push(['topvc',en?'16 Top VCs':'16 大 VC',stats.topvc])
  const pills=stats.vcs?`<div class="dir-vc-pills" role="navigation" aria-label="${en?'Top 18 Investment Institutions':'18 家顶级投资机构'}">
    <span>${en?'Top 18 VCs:':'18 家顶级机构：'}</span>
    ${TOP18_INVESTORS.map(inv=>{
      const cnt=inv.id==='yc'?stats.yc:inv.id==='a16z'?stats.a16z:stats.vcs?.[inv.id]
      if(!cnt)return ''
      const lbl=en?inv.short:inv.zhShort
      return `<a href="${address(inv.id)}" ${inv.id===active?'aria-current="page"':''}>${lbl} <span>${num(cnt)}</span></a>`
    }).join('')}
  </div>`:''
  return `<div class="dir-tabs" role="group" aria-label="${en?'Company directory':'公司目录'}">
    ${links.map(([key,label,n])=>`<a href="${address(key)}" ${key==='all'?'':'data-query="'+label+'"'} ${key===active?'aria-current="page"':''}>${label} <span>${num(n)}</span></a>`).join('')}
  </div>${pills}`
}

export function directoryView(context,task,cohorts){
  const {esc,icon,brand,health,lookup,saveCSV,english,
    formatLocation=x=>x||'',formatDirectoryTags=x=>Array.isArray(x)?x:[],
    formatDirectoryBasis=x=>x||'',formatDirectorySummary=c=>c?.summary||''}=context
  const en=Boolean(english)
  const groups=en?groupsEn:groupsZh
  const kinds=en?kindsEn:kindsZh
  const states=en?statesEn:statesZh
  const periods=en?periodsEn:periodsZh
  const stats=health.directory
  const start=cohorts?initialGroup(task):'all'
  const options=(pairs,key)=>pairs.map(([value,label])=>`<option value="${esc(value)}"${value===key?' selected':''}>${esc(label)}</option>`).join('')
  const urlOf=value=>{
    if(typeof value!=='string'||!value.startsWith('https://'))return
    try{const u=new URL(value);if(!u.username&&!u.password&&u.hostname)return u}catch{}
  }
  const external=(url,text)=>urlOf(url)?`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(text)} ${icon('arrow-up-right',14)}</a>`:''
  const isVcGroup=Object.hasOwn(vcById,start)
  const groupList=cohorts
    ?(start==='yc'?['yc']:['a16z','portfolio','speedrun'].includes(start)?['a16z','portfolio','speedrun']:['top18','topvc',...TOP16_VCS.map(v=>v.id)])
    :Object.keys(groups)
  const activeVc=isVcGroup?vcById[start]:null
  const title=cohorts
    ?(start==='yc'?'Y Combinator':['a16z','portfolio','speedrun'].includes(start)?'a16z':activeVc?(en?activeVc.name:activeVc.zh):start==='top18'?(en?'Top 18 Investment Institutions':'全球 18 家顶级投资机构'):(en?'16 Top Venture Capital Firms (2024–2026)':'16 家顶级 VC 近三年投资（2024–2026）'))
    :(en?'Global Company Directory':'全球公司库')
  const vcTotal=activeVc?(stats.vcs?.[activeVc.id]??0):(stats.topvc??0)
  const intro=en
    ?(!cohorts?`Indexes ${num(stats.total)} companies (${num(stats.ai)} with AI signals) across Y Combinator, a16z, Sequoia, Benchmark, Lightspeed, General Catalyst and 18 top global investors.`
      :start==='yc'?`${num(stats.ycRecent)} companies in 2024–2026 batches (${num(stats.ycAI)} with AI signals). Cross-checked via YC-OSS mirror and primary historical records — expand any row to inspect sources.`
      :['a16z','portfolio','speedrun'].includes(start)?`${num(stats.portfolio)} portfolio disclosures and ${num(stats.speedrun)} Speedrun companies (${num(stats.speedrunRecent)} in 2024–2026 batches), plus TxO, deduplicated across a16z programs.`
      :activeVc?`${num(vcTotal)} verified 2024–2026 startup investments for ${activeVc.name}, sourced from official portfolio disclosures, funding announcements and regulatory filings.`
      :`${num(stats.topvc)} verified 2024–2026 startup companies across 16 top venture capital firms (Sequoia, Benchmark, Founders Fund, Khosla, Lightspeed, Accel, Index, General Catalyst, Bessemer, Kleiner Perkins, Greylock, Thrive, Coatue, Menlo, GV, NEA).`)
    :(!cohorts?`收录 ${num(stats.total)} 家公司，其中 ${num(stats.ai)} 家有 AI 相关线索；覆盖 YC、a16z、红杉、Benchmark、Lightspeed、General Catalyst 等全球 18 家顶级投资机构。`:
      start==='yc'?`2024–2026 年批次收录 ${num(stats.ycRecent)} 家公司，其中 ${num(stats.ycAI)} 家有 AI 相关线索。批次依据 YC-OSS 目录镜像及独立历史资料，展开公司即可查看来源。`:
      ['a16z','portfolio','speedrun'].includes(start)?`投资组合收录 ${num(stats.portfolio)} 家。Speedrun 收录 ${num(stats.speedrun)} 家，含独立历史记录，${num(stats.speedrunRecent)} 家属于 2024–2026 年批次。a16z 总数另含 TxO，跨项目按公司去重。`:
      activeVc?`收录 ${activeVc.zh} 在 2024–2026 年公开披露投资的 ${num(vcTotal)} 家创业公司，源自机构官网投资组合、融资公告与监管申报，展开可核对原始出处。`:
      `收录除 YC、a16z 外新增 16 家全球顶级 VC（Sequoia、Benchmark、Founders Fund、Khosla、Lightspeed、Accel、Index、General Catalyst、Bessemer、Kleiner Perkins、Greylock、Thrive、Coatue、Menlo、GV、NEA）在 2024–2026 年的 ${num(stats.topvc)} 家被投创业公司。`)
  const shortcuts=en
    ?[['Disclosed ARR','ARR'],['Valuations','估值'],['Named customers','客户'],['SEC Form D','Form D'],['User research','user research'],['Support & tickets','support ticket'],['Coding & review','code review'],['Voice AI','voice']]
    :[['ARR / 营收','ARR'],['历史估值','估值'],['具名企业客户','客户案例'],['SEC 申报融资','Form D'],['用户研究','用户研究'],['客服与工单','客服与工单'],['编程与代码审查','编程与代码审查'],['报道领投方','报道领投方']]
  const html=`<section class="wrap page dir-page" id="directory">
    <div class="product-name">${cohorts?icon('globe',16)+' Accelerator Atlas':icon('database',16)+' Startup Database'}</div>
    <div class="dir-heading"><h1>${title}</h1>
      <a href="${cohorts?'#cohorts':'#companies/core'}">${cohorts?(en?'Browse other accelerators & curated sample':'查看其他项目与深度样本'):(en?'Curated sample · '+num(health.companies):'查看深度样本 · '+num(health.companies))} ${icon('arrow-right',16)}</a>
    </div>
    <p class="subtitle">${intro}</p>
    <details class="dir-daily" data-daily><summary>${en?'Checking daily refresh status…':'正在查询每日更新状态…'}</summary></details>
    <div class="dir-top">${directoryLinks(stats,cohorts?start:'all',en)}
      <div class="dir-exports"><a href="/venturescope/match?lang=${en?'en':'zh'}">${en?'Batch match list':'批量核对名单'}</a><a href="/venturescope/catalog-notice.txt" target="_blank" rel="noopener">${en?'Data licenses':'数据许可'}</a><button class="button" type="button" data-dir-export disabled>${icon('download',15)} ${en?'Export page CSV':'导出本页 CSV'}</button></div>
    </div>
    ${cohorts?'':`<details class="dir-lab">
      <summary>${en?'Search supplemental profiles by buyer, workflow, team or investor':'按客户、场景、团队或投资方查公司'}</summary>
      <p>${en?'Searches enriched company dossiers independently (space-separated terms must all match). Expand any match to verify primary sources.':'在有补充资料的公司中独立检索，空格表示同时满足。场景与客户类型由公开描述推断，展开可核对出处。'}</p>
      <div class="lab-row"><input aria-label="${en?'Search supplemental dossiers':'检索补充资料'}" placeholder="${en?'e.g. code review enterprise':'例如 销售团队 客户关系管理'}" maxlength="100" autocomplete="off">
      <select aria-label="${en?'Supplemental scope':'补充资料范围'}"><option value="all">${en?'All enriched profiles':'全部补充档案'}</option><option value="ai">${en?'With AI signals':'有 AI 线索'}</option><option value="1">YC</option><option value="14">a16z</option><option value="128">${en?'16 Top VCs':'16 大顶级 VC'}</option><option value="16">${en?'SEC filings':'SEC 申报'}</option></select></div>
      <div class="lab-shortcuts">${shortcuts.map(([lbl,val])=>`<button type="button" data-topic="${esc(val)}">${esc(lbl)}</button>`).join('')}</div>
      <p data-cloud-status></p><section></section>
    </details>`}
    <form id="dir-filters" role="search">
      <label class="dir-search">${icon('search')}<input id="search" name="q" type="search" maxlength="80" placeholder="${en?'Search company, domain or focus':'搜索公司、域名或业务'}" aria-label="${en?'Search company, domain or focus':'搜索公司、域名或业务'}" autocomplete="off"></label>
      <select id="${cohorts?'program':'origin'}" name="group" aria-label="${en?'Source scope':'来源范围'}">${options(groupList.map(k=>[k,groups[k]]),start)}</select>
      <select id="year" name="year" aria-label="${en?'Record year':'记录年份'}">${options(['','recent','2026','2025','2024'].map(k=>[k,periods[k]]),'')}</select>
      <select id="batch" name="batch" aria-label="${en?'Cohort batch':'项目批次'}" ${hasBatches(start)?'':'hidden'}><option value="">${en?'All batches':'全部批次'}</option></select>
      <label class="dir-ai"><input id="dir-ai" name="ai" value="1" type="checkbox">${en?'AI signals only':'仅看 AI 线索'}</label>
      <button type="reset" class="dir-reset">${en?'Reset':'重置'}</button>
    </form>
    <p class="dir-note" id="dir-note"></p>
    <div id="rows" aria-busy="true">
      <div class="dir-line"><p class="tally" role="status">${en?'Loading…':'正在查询…'}</p><div class="dir-pager"></div></div>
      <div id="dir-results"></div><div class="dir-pager"></div>
    </div>
    <div class="dir-tail">${stats.checked?`<span>${en?'Checked through '+esc(stats.checked):'资料核对至 '+esc(stats.checked)}</span>`:''}<a href="#about">${en?'Sources & methodology':'数据来源与口径'} ${icon('arrow-right',14)}</a><a href="#institutions">${en?'Accelerator reviews':'机构调查'} ${icon('arrow-right',14)}</a></div>
  </section>`
  let root,form,rows,output,notice,tally,download,timer,controller,current
  function note(){
    const g=form.elements.group.value
    if(en){
      if(g==='yc')return 'Spring batches use the P prefix. All years include historical and announced upcoming batches; batch year does not equal incorporation year.'
      if(g==='portfolio')return 'Portfolio disclosure does not imply accelerator enrollment. Dated announcements filter by year; undated entries appear under "All years" only.'
      if(g==='a16z'||g==='speedrun')return 'Speedrun counts reflect cohort batches. Portfolio disclosures are listed separately; undated records appear under "All years" only.'
      if(g==='topvc'||g==='top18'||Object.hasOwn(vcById,g))return 'Covers publicly verifiable 2024–2026 startup investments from official VC portfolio directories, press releases and regulatory filings. Undisclosed stealth deals are never fabricated.'
      if(g==='sec')return 'Filtered by U.S. SEC Form D filing year. Reported amounts sold do not establish proceeds received, closed rounds or valuations.'
      return 'Year filters by cohort batch, investment disclosure, filing or certification date. AI signals derive from tags or product descriptions and require primary-source verification.'
    }
    if(g==='yc')return '春季批次以 P 标示。全部年份含历史及少量已公开的未来批次，批次年不代表成立年份。'
    if(g==='portfolio')return '投资披露不代表入营。有公告的记录按公告年份筛选。未披露年份的记录仅在「全部年份」中显示。'
    if(g==='a16z'||g==='speedrun')return 'Speedrun 按项目批次统计。投资披露单独列出，缺少年份的记录仅在「全部年份」中显示。'
    if(g==='topvc'||g==='top18'||Object.hasOwn(vcById,g))return '收录 2024–2026 年各顶级机构官网投资组合、融资新闻稿与监管申报中可公开核实的被投公司；未公开的隐身轮次绝不编造。'
    if(g==='sec')return '按美国 SEC 申报年份筛选。申报已售金额不代表到账、单轮融资或估值。'
    return '年份按批次、投资披露、申报或认证等记录筛选。全库含历史和少量未来批次记录，AI 线索仍需核实。'
  }
  const sourceLabelsEn={
    '韩国中小风险企业部 · 风险企业名录':'Korea MSS Venture Directory',
    'YC-OSS 非官方目录镜像':'YC-OSS Directory Mirror',
    'a16z 投资组合披露':'a16z Portfolio Disclosure'
  }
  function cleanSourceLabel(raw){
    if(!raw||!en||!cjkRe.test(raw))return raw
    if(raw.endsWith(' · 投资组合披露'))return raw.slice(0,-' · 投资组合披露'.length)+' · Portfolio Disclosure'
    return sourceLabelsEn[raw]||'Public directory record'
  }
  function label(l){
    const base=l.identityConfirmed===false?(en?'Homonym disclosure · Entity unverified':'同名披露 · 主体待核实'):(l.kind==='vc'&&l.investor?l.investor:(kinds[l.kind]||cleanSourceLabel(l.label)))
    return [base,l.batch||l.year].filter(Boolean).join(' · ')
  }
  function source(l){
    const isSec=l.kind==='sec'
    const amount=isSec&&l.amount!=null&&Number.isFinite(+l.amount)?(en?`Reported sold US$${usd.format(+l.amount)}`:`申报已售 US$${usd.format(+l.amount)}`):null
    const financing=l.fundingRange
      ?(en?'Historical funding range '+l.fundingRange:'历史融资区间 '+l.fundingRange)
      :l.fundingText?[en&&cjkRe.test(l.fundingStage||'')?'Reported round':l.fundingStage,l.fundingText,l.combined?(en?'Combined disclosure':'合并披露，未拆轮'):(en?'Reported amount':'报道金额')].filter(Boolean).join(' · '):''
    const line=[cleanSourceLabel(l.label)||kinds[l.kind],l.batch,l.date||l.year,amount,financing].filter(Boolean).join(' · ')
    return `<li><span>${esc(line||(en?'Public record':'公开资料'))}</span>${external(l.source,en?'View source':'查看来源')}${l.listing?external(l.listing,en?'Portfolio':'投资组合'):''}${l.identitySource?external(l.identitySource,en?'Cross-source identity proof':'跨机构身份依据'):''}</li>`
  }
  function productCard(c,refs){
    const review=c.productReview
    if(!review||!['invoice','industrial-quotes','support-tickets','user-simulation','knowledge-retrieval'].includes(review.key))return ''
    const kind=['invoice','support-tickets'].includes(review.key)?'yc':'speedrun'
    const enrollment=refs.find(l=>l.kind===kind&&l.batch&&l.source===review.profile)
    if(!enrollment||!urlOf(review.profile)||!urlOf(review.source))return ''
    if(en){
      return `<section class="dir-product" aria-label="Same-task comparison for ${esc(c.name)}">
        <div class="dir-product-head">
          <h3><span>Same-task check</span>${esc(review.task)}</h3>
          <p>Product docs checked <time datetime="${esc(review.checked)}">${esc(review.checked)}</time> · Not live-tested${c.status==='Active'?'':' · Operating status unverified'}</p>
        </div>
        <div class="dir-product-body">
          <p><b>Public claim</b>${esc(review.summary)}</p>
          <p><b>Acceptance check</b>${esc(review.check)}</p>
        </div>
        <div class="dir-product-links">
          ${external(review.source,'Vendor docs')}${external(review.profile,label(enrollment))}
          <a data-dir-brief href="#briefs/${review.key}">Preview 3-vendor comparison brief ${icon('arrow-right',15)}</a>
        </div>
      </section>`
    }
    return `<section class="dir-product" aria-label="${esc(c.name)} 的同一任务对照">
      <div class="dir-product-head">
        <h3><span>同一任务对照</span>${esc(review.task)}</h3>
        <p>产品资料核对于 <time datetime="${esc(review.checked)}">${esc(review.checked)}</time> · 未实测${c.status==='Active'?'':' · 营业状态待核实'}</p>
      </div>
      <div class="dir-product-body">
        <p><b>公开说明</b>${esc(review.summary)}</p>
        <p><b>验收问题</b>${esc(review.check)}</p>
      </div>
      <div class="dir-product-links">
        ${external(review.source,'厂商原文')}${external(review.profile,label(enrollment))}
        <a data-dir-brief href="#briefs/${review.key}">预览三家公司的对照简报 ${icon('arrow-right',15)}</a>
      </div>
    </section>`
  }
  const cloudPath='/venturescope/api/daily-research'
  const titlesZh={yc:'YC · YC-OSS 镜像',portfolio:'a16z Portfolio',speedrun:'a16z Speedrun',investment:'a16z 投资名单',funding:'Presspool',market:'AI Market Watch',proof:'WorknProof',india:'India AI Startups',announcements:'公司公告',profile:'YC 公司页'}
  const titlesEn={yc:'YC · YC-OSS Mirror',portfolio:'a16z Portfolio',speedrun:'a16z Speedrun',investment:'a16z Investment List',funding:'Presspool',market:'AI Market Watch',proof:'WorknProof',india:'India AI Startups',announcements:'Company Announcements',profile:'YC Company Pages'}
  const titles=en?titlesEn:titlesZh
  const dimensions=['业务','团队','融资','估值','客户','收入','现状','竞品']
  const dimEn={'业务':'Workflow & Product','团队':'Team','融资':'Financing','估值':'Valuation','客户':'Customers & Target Buyers','收入':'Revenue Disclosures','现状':'Operating Status','竞品':'Comparable Tools'}
  const fieldKeyEn={'工作场景':'Workflow','产品摘要':'Summary','服务对象':'Target customer','目标用户':'Target buyer','产品标签':'Product tags','YC 细分行业':'YC sub-industry','Speedrun 赛道':'Speedrun track','目录团队规模':'Directory team size','YC 页面创始人':'YC founders','项目页团队':'Program team','公开创始人':'Founders','YC 状态':'YC status','YC 批次':'YC batch','Speedrun 批次':'Speedrun cohort','投资组合分类':'Portfolio stage','发展阶段':'Stage','招聘':'Hiring','招聘线索':'Hiring signal','产品发布':'Product launch','YC 标注成立年份':'YC founded year','a16z 组合':'a16z portfolio','a16z 披露名单':'a16z investment list','公司自述客户（待核）':'Self-reported customers (unverified)','披露融资额（待核）':'Self-reported funding (unverified)','披露估值（待核）':'Self-reported valuation (unverified)','披露指标（待核）':'Self-reported revenue/ARR (unverified)','第三方融资区间（非估值）':'Reported funding range (not valuation)','YC Top Companies 官方入选门槛':'YC Top Companies threshold','创始团队':'Team','团队规模':'Team size','最近披露':'Latest round','历史融资':'Historical funding','披露估值':'Disclosed valuation','经营状态':'Status','成立年份':'Founded','所在地区':'Location','开源与定价':'Pricing & open source'}
  const provEn={'公司公告':'Company announcement','监管申报':'Regulatory filing','第三方报道':'Press report','公司自报线索':'Self-reported','目录记录':'Directory record','文本线索':'Text signal'}
  function translateFieldKeyEn(k){
    if(fieldKeyEn[k])return fieldKeyEn[k]
    const m=/^(.+?) · (\d{4}-\d\d-\d\d)$/.exec(k)
    if(m){
      const map={'报道金额':'Reported amount','报道轮次':'Reported round','报道领投方':'Reported lead investor','报道历史估值':'Reported valuation','报道营收指标':'Reported revenue','投后估值':'Post-money valuation','年度经常性收入 ARR':'Disclosed ARR','年化收入':'Annualized revenue','收入年化运行率':'Run-rate revenue','当时月收入':'Monthly revenue','公开客户案例':'Named customer case','订阅用户':'Subscribers','公司规模':'Team size','承诺资本':'Committed capital','种子轮':'Seed round','天使轮':'Angel round','战略轮':'Strategic round','SEC Form D 已售额':'SEC Form D amount sold','SEC Form D 申报营收区间':'SEC Form D revenue range','SEC 10-K 年营收':'SEC 10-K annual revenue','SEC 披露公众流通市值':'SEC public float','公开财报/Wikidata 营收记录':'Public filing / Wikidata revenue','公开市值/估值记录':'Public market cap / valuation'}
      if(map[m[1]])return map[m[1]]+' · '+m[2]
      const r=/^([A-H]) 轮$/.exec(m[1])
      if(r)return 'Series '+r[1]+' · '+m[2]
    }
    if(k.startsWith('YC 所列报道 · '))return 'YC listed press · '+k.slice('YC 所列报道 · '.length)
    return cleanEnText(k,'Field')
  }
  function translateValEn(v){
    if(!v)return v
    const normalized=String(v).replaceAll('、',', ')
      .replace(/^投资组合页可查，当前持股待核$/,'Listed on a16z portfolio page (current holding unverified)')
      .replace(/^名单可查，当前持股与运营状态待核$/,'Listed on a16z investment list (current holding unverified)')
      .replace(/^运营中$/,'Active').replace(/^非活跃$/,'Inactive').replace(/^已被收购$/,'Acquired').replace(/^已上市$/,'Public')
      .replace(/^YC 标记正在招聘$/,'Marked hiring on YC')
      .replace(/^a16z (.+?) 投资公告$/,'a16z $1 investment announcement')
      .replace(/^种子轮$/,'Seed').replace(/^([A-H]) 轮$/,'Series $1')
      .replace(/^(\d+) 人$/,'$1 people')
    return cleanEnText(normalized,'Recorded in primary source — open link to inspect')
  }
  const checkedAt=t=>new Date(t*1000).toISOString().slice(0,16).replace('T',' ')+' UTC'
  async function cloud(suffix=''){
    const r=await fetch(cloudPath+suffix,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(18000)})
    if(!r.ok)throw Error('cloud')
    const data=await r.json()
    if(data.revision!==stats.revision)throw Error('revision')
    return data
  }
  const statusLabel=en
    ?{current:'Current',failed:'Check failed',checking:'Checking',interrupted:'Interrupted',stale:'Update due',pending:'Awaiting initial run'}
    :{current:'有效',failed:'复核失败',checking:'复核中',interrupted:'复核中断',stale:'待更新',pending:'等待首轮'}
  function sourceTime(s){
    if(s.issue==='sample_only')return en?'Sample only · Historical archive retained':'仅供样本 · 保留历史档案'
    const tag=s.dailyVerified?(en?'24h cycle verified':'跨日通过'):s.lateRecovery?(en?'Recovered after >25h gap':'已恢复，跨日间隔超时'):
      Object.hasOwn(statusLabel,s.status)?statusLabel[s.status]:s.issue?(en?'Retry queued':'待重试'):s.fresh?(en?'Current':'有效'):(en?'Pending':'待核')
    return tag+(s.checked?' · '+(s.status==='current'?'':(en?'Last ok ':'上次成功 '))+checkedAt(s.checked):'')
  }
  async function showFreshness(){
    const box=root.querySelector('[data-daily]')
    if(!box?.matches?.('details'))return
    try{
      const {sources,primary=[]}=await cloud()
      const paused=sources.filter(s=>s.issue==='sample_only')
      const ok=sources.filter(x=>x.status?x.status==='current':x.fresh&&!x.issue)
      const time=Math.max(...sources.map(x=>x.checked||0))
      if(en){
        box.innerHTML=`<summary>Daily source refresh · ${ok.length} / ${sources.length-paused.length} feeds healthy${paused.length?' · static sample feeds retained':''} ${time?' · '+checkedAt(time):''}</summary>
          <p>Public feeds are checked daily; on upstream errors the previous verified snapshot is retained. Candidate leads remain separate from the main directory.</p>
          <p>24-hour continuity verified across ${sources.filter(s=>s.dailyVerified).length} / ${sources.length-paused.length} feeds (requires two consecutive successful runs 24–25 hours apart). Timestamps in UTC.</p>
          ${sources.map(s=>`<div><strong>${esc(titles[s.feed]||s.feed)}</strong><span>${s.stats?`Matched ${num(s.stats.matched)} · Candidates ${num(s.stats.pending)}`:'No reading yet'}${s.previousChecked?'<br>Previous '+checkedAt(s.previousChecked):''}</span><span>${sourceTime(s)}</span></div>`).join('')}`
        for(const p of primary){
          const counts=Number.isSafeInteger(p.current)
            ?`Current ${num(p.current)} / ${num(p.queued)} · Confirmed ${num(p.confirmed)}<br>Pending ${num(p.pending)} · Checking ${num(p.checking)} · Stale ${num(p.stale)} · Interrupted ${num(p.interrupted)} · Failed ${num(p.failed)}`
            :`Confirmed ${num(p.confirmed)} / ${num(p.queued)} · Issues ${num(p.issues)} · Status pending`
          box.insertAdjacentHTML('beforeend',`<div><strong>${esc(titles[p.feed]||p.feed)} · Rolling check</strong><span>${counts}</span><span>${p.lastCheck?'Last ok '+checkedAt(p.lastCheck):'Awaiting first run'}</span></div>`)
        }
        return
      }
      box.innerHTML=`<summary>每日资料更新 · ${ok.length} / ${sources.length-paused.length} 个来源正常${paused.length?' · 另有来源仅提供样本':''} ${time?' · '+checkedAt(time):''}</summary>
        <p>每天核对公开来源。出现异常时保留上次成功版本。不同来源的公司可能重叠。候选记录尚未并入主库。</p>
        <p>跨日复核通过 ${sources.filter(s=>s.dailyVerified).length} / ${sources.length-paused.length} 个来源。两次成功更新需相隔至少 24 小时且不足 25 小时，且本轮仍有效。UTC 时间如下。</p>
        ${sources.map(s=>`<div><strong>${esc(titles[s.feed]||s.feed)}</strong><span>${s.stats?'匹配 '+num(s.stats.matched)+' 家 · 候选 '+num(s.stats.pending)+' 家':'暂无读数'}${s.previousChecked?'<br>上次 '+checkedAt(s.previousChecked):''}</span><span>${sourceTime(s)}</span></div>`).join('')}`
      for(const p of primary){
        const counts=Number.isSafeInteger(p.current)
          ?`当前有效 ${num(p.current)} / ${num(p.queued)} 家 · 历史成功 ${num(p.confirmed)} 家<br>待核 ${num(p.pending)} · 复核中 ${num(p.checking)} · 到期 ${num(p.stale)} · 中断 ${num(p.interrupted)} · 失败 ${num(p.failed)}`
          :`历史成功 ${num(p.confirmed)} / ${num(p.queued)} 家 · 异常 ${num(p.issues)} · 当前状态待核`
        box.insertAdjacentHTML('beforeend',`<div><strong>${esc(titles[p.feed]||p.feed)} · 滚动复核</strong><span>${counts}</span><span>${p.lastCheck?'最近成功 '+checkedAt(p.lastCheck):'等待首轮'}</span></div>`)
      }
    }catch{box.innerHTML=`<summary>${en?'Daily refresh status unavailable · Existing profiles remain accessible':'每日更新状态暂不可用 · 仍可查看已有档案'}</summary>`}
  }
  const cleanEnText=(val,fallback='See linked primary source')=>!en||!cjkRe.test(val||'')?val:fallback
  function liveCard(sources){
    if(!sources.length)return ''
    const lines=[]
    for(const category of dimensions){
      const entries=new Set(),parts=[]
      for(const record of sources){
        const {card:c,feed}=record
        const label=(titles[feed]||feed)+' · '+sourceTime(record)
        for(const [area,k,v,t] of c.fields){
          if(area!==category||entries.has(k+' '+v))continue
          entries.add(k+' '+v)
          const dispK=en?translateFieldKeyEn(k):k
          const dispV=en?translateValEn(v):v
          const dispT=en?(provEn[t]||cleanEnText(t,'Primary record')):t
          parts.push(`<div><dt>${esc(dispK)}</dt><dd>${esc(dispV)}</dd><dd>${external(c.url,dispT+' · '+label)}</dd></div>`)
        }
        if(category==='竞品')for(const [id,name,why,url] of c.peers){
          if(entries.has(id)||entries.size>=4)continue
          entries.add(id)
          const dispWhy=cleanEnText(why,'Shared workflow')
          parts.push(`<div><dt>${en?'Adjacent workflow · ':'相近场景 · '}${esc(dispWhy)}</dt><dd>${esc(name)}</dd><dd>${external(url,(en?'Candidate peer · ':'待核竞品 · ')+label)}</dd></div>`)
        }
      }
      if(parts.length)lines.push(`<h4>${en?(dimEn[category]||category):category}</h4><dl>${parts.join('')}</dl>`)
    }
    if(en){
      return `<h3>Daily Tracking${sources.some(s=>s.card.pending)?' · Candidate entity (identity unverified)':''}</h3>
        ${sources.some(s=>s.status!=='current')?'<p>Some feeds have not completed the current cycle; previous verified records are shown below with source dates.</p>':''}
        <p>Timestamps reflect system check times. Buyer types and adjacent tools come from text matching; self-reported and press figures are unaudited.</p>
        ${lines.join('')}<p>Only sourced fields are listed.</p>`
    }
    return `<h3>每日跟踪${sources.some(s=>s.card.pending)?' · 候选公司，身份待核':''}</h3>
      ${sources.some(s=>s.status!=='current')?'<p>部分来源本轮尚未核实，下方保留上次成功记录。请查看每条资料的来源和日期。</p>':''}
      <p>时间为系统核对时间。客户类型和相近产品来自文本匹配。公司自报与第三方报道未经独立审计，年度化指标不等于全年实收。</p>
      ${lines.join('')}<p>仅列有依据的字段。未列出的信息尚待核实。</p>`
  }
  const loaded=new Map()
  async function showEvidence(slot,revision){
    const id=slot.dataset.evidence
    if(slot.dataset.started||!id)return
    slot.dataset.started='1'
    let code=0
    for(const c of id)code=(code*31+c.codePointAt(0))%128
    const bucket=code.toString(16).padStart(2,'0')
    try{
      slot.textContent=en?'Checking company dossier…':'正在核对公司资料…'
      if(!loaded.has(bucket))loaded.set(bucket,fetch('/venturescope/depth/'+bucket+'.json',{redirect:'error',credentials:'omit'}).then(r=>{
        if(!r.ok)throw Error('unavailable')
        return r.json()
      }))
      const [data,recent]=await Promise.all([loaded.get(bucket),cloud('?id='+encodeURIComponent(id)).catch(()=>null)])
      const live=recent&&recent.id===id?liveCard(recent.sources):`<p>${en?'Daily tracking unavailable; showing archived dossier below.':'每日跟踪暂不可用，以下为历史资料。'}</p>`
      if(!revision||data.revision!==revision)throw Error('revision')
      const pair=Object.hasOwn(data.profiles,id)?data.profiles[id]:null
      if(!pair){slot.innerHTML=live||(en?'No supplemental dossier yet; see primary sources below.':'暂无补充证据，已知来源见下方。');return}
      const [facts,peers]=pair
      const lines=facts.map(([key,value,url,date,kind])=>{
        const dispK=en?(fieldKeyEn[key]||cleanEnText(key,'Evidence')):key
        const dispV=cleanEnText(value,'Verified in primary source — open link to inspect')
        const dispKind=cleanEnText(kind,'Source')
        return `<div><dt>${esc(dispK)}</dt><dd>${esc(dispV)}</dd><dd>${external(url,dispKind+' · '+date)}</dd></div>`
      }).join('')
      if(en){
        slot.innerHTML=live+`<h3>Product &amp; Operating Evidence</h3><dl>${lines}</dl>
          ${peers.length?`<h3>Adjacent Product Leads</h3><p>Matched from public workflow descriptions; direct rivalry is not asserted.</p>${peers.map(([,name,why,url])=>`<div class="peer">${external(url,name)}<span>${esc(cleanEnText(why,'Shared workflow'))}</span></div>`).join('')}`:''}
          <p>Dates reflect source verification. Text inferences aid filtering only; verify funding ranges and valuations against primary disclosures.</p>`
        return
      }
      slot.innerHTML=live+`<h3>业务与运营证据</h3><dl>${lines}</dl>
        ${peers.length?`<h3>相近产品线索</h3><p>按公开描述匹配场景，尚未证实直接竞争关系。</p>${peers.map(([,name,why,url])=>`<div class="peer">${external(url,name)}<span>${esc(why)}</span></div>`).join('')}`:''}
        <p>日期为资料核对日。文本推断仅供筛选，融资区间和历史估值需结合原始披露复核。</p>`
    }catch{
      loaded.delete(bucket)
      delete slot.dataset.started
      slot.textContent=en?'Supplemental dossier temporarily unavailable. Re-expand to retry or inspect primary links below.':'补充资料暂时不可用。可重新展开，或先查看下方原始来源。'
    }
  }

  function result(c,group){
    const refs=Array.isArray(c.links)?c.links:[]
    const relevant=refs.filter(l=>group==='a16z'?['portfolio','speedrun','txo'].includes(l.kind)
      :Object.hasOwn(vcById,group)?(l.kind==='vc'&&l.investorId===group)
      :group==='topvc'?l.kind==='vc'
      :group==='top18'?['yc','portfolio','speedrun','txo','vc'].includes(l.kind)
      :l.kind===group)
    const first=relevant[0]||refs.find(l=>l.kind==='yc'||l.kind==='speedrun'||l.kind==='vc')||refs[0]
    const core=c.slug&&lookup(c.slug)
    const cleanTags=en?formatDirectoryTags(c.tags,true):(Array.isArray(c.tags)?c.tags:[])
    const tags=cleanTags.join(' · ')
    const summaryText=en?formatDirectorySummary(c,core,true):(c.summary||'')
    const name=esc(c.name)
    const rawLoc=en?formatLocation(c.location,true):c.location
    const location=rawLoc||urlOf(c.website)?.hostname.replace(/^www\./,'')
    const state=Object.hasOwn(states,c.status)?states[c.status]:c.status
    const card=productCard(c,refs)
    const metadata=en
      ?[c.founded?'Founded '+c.founded:null,c.teamSize!=null?'Team size '+c.teamSize:null,state,c.checked?'Checked '+c.checked:null].filter(Boolean)
      :[c.founded?'成立于 '+c.founded:null,c.teamSize!=null?'团队 '+c.teamSize+' 人':null,state,c.checked?'核对于 '+c.checked:null].filter(Boolean)
    const basis=typeof c.aiBasis==='string'
      ?(en?formatDirectoryBasis(c.aiBasis,true):c.aiBasis.replace(/^YC · /,'').replace(/^tag:/,'目录标签 · ').replace(/^product-keyword$/,'产品描述中的相关关键词'))
      :''
    return `<details class="dir-result">
      <summary class="dir-grid">
        <span class="dir-company">${brand(core||{name:c.name,slug:''})}<span><b>${name}</b><small>${esc(location||'')}</small></span></span>
        <span class="dir-caption"><span>${esc(summaryText||tags||(en?'Business summary pending':'业务资料待补充'))}</span></span>
        <span class="dir-kind">${esc(first?label(first):'—')}${refs.length>1?`<small>${en?`+${refs.length-1} more`:'另有 '+(refs.length-1)+' 条记录'}</small>`:''}${card?`<small class="dir-product-hint">${en?'Same-task check':'可对照同一任务'}</small>`:''}</span>
        <span class="dir-flags">${c.ai?`<span class="dir-yes">${en?'AI signal':'AI 线索'}</span>`:`<span class="dir-unknown">${en?'Unlabeled':'未标注'}</span>`}${icon('chevron-down',16)}</span>
      </summary>
      <div class="dir-details">
        <div class="dir-fields"><strong>${name}</strong>${external(c.website,en?'Website':'公司官网')}${core?`<button type="button" data-company="${esc(core.slug)}">${en?'Curated profile':'深度档案'} ${icon('panel-right',15)}</button>`:''}</div>
        ${metadata.length?'<p>'+esc(metadata.join(' · '))+'</p>':''}
        ${card}
        ${summaryText?'<p>'+esc(summaryText)+'</p>':''}
        ${tags?'<p>'+esc(tags)+'</p>':''}
        ${c.ai?`<p><b>${en?'AI Signal':'AI 线索'}</b>　${esc(basis||(en?'Source classification':'来源标注'))}${en?' — verify product workflow in primary docs.':'，请结合原文核查产品用途。'}</p>`:''}
        <section class="dir-evidence" aria-live="polite" data-evidence="${esc(c.id||'')}"></section>
        <ul>${refs.map(source).join('')}</ul>
        ${refs.some(l=>l.kind==='sec')?`<p class="dir-warning">${en?'SEC Form D reports securities sold at filing time and does not establish proceeds received, funding rounds or valuations. Separate filings may cover the same offering.':'Form D 披露的是申报时已售金额，不能当作到账金额、融资轮或估值。不同日期的申报可能覆盖同一次发行。'}</p>`:''}
      </div>
    </details>`
  }
  function clear(){
    clearTimeout(timer)
    controller?.abort()
    controller=null
    current=null
  }
  function pending(){
    clear()
    download.disabled=true
    notice.textContent=note()
    rows.setAttribute('aria-busy','true')
    tally.textContent=en?'Loading…':'正在查询…'
    root.querySelectorAll('.dir-pager').forEach(el=>el.replaceChildren())
    output.replaceChildren()
  }
  function show(data,group){
    const {items,limit,total,page,batches}=data
    const batch=form.elements.batch
    if(hasBatches(group)){
      const chosen=batch.value
      const values=(batches||[]).filter(x=>x.batch).map(({batch,n})=>[batch,batch+' · '+num(n)])
      if(chosen&&!values.some(([key])=>key===chosen))values.unshift([chosen,chosen])
      batch.innerHTML=options([['',en?'All batches':'全部批次'],...values],chosen)
      batch.hidden=false
    }
    tally.innerHTML=en
      ?`<strong>${num(total)}</strong> companies${items.length?`　<span>Showing ${num((page-1)*limit+1)}–${num((page-1)*limit+items.length)}</span>`:''}`
      :`<strong>${num(total)}</strong> 家公司${items.length?'　<span>显示 '+num((page-1)*limit+1)+'–'+num((page-1)*limit+items.length)+'</span>':''}`
    output.innerHTML=items.length?`<div class="dir-list">
      <div class="dir-grid dir-header" aria-hidden="true"><span>${en?'Company':'公司'}</span><span>${en?'Focus & Tags':'业务与领域'}</span><span>${en?'Source & Batch':'来源与批次'}</span><span>${en?'AI Signal':'AI 依据'}</span></div>
      ${items.map(c=>result(c,group)).join('')}</div>`:`<div class="empty">${en?'No matching records. Try changing the year, batch or search terms.':'没有符合条件的记录。试试更换年份、批次或关键词。'}</div>`
    root.querySelectorAll('.dir-result').forEach(panel=>panel.addEventListener('toggle',()=>{
      if(panel.open)showEvidence(panel.querySelector('[data-evidence]'),data.revision)
    }))
    const pages=Math.ceil(total/limit)
    root.querySelectorAll('.dir-pager').forEach(el=>{
      el.innerHTML=pages<2?'':`<button type="button" aria-label="${en?'Previous page':'上一页'}" data-dir-page="${page-1}" ${page<=1?'disabled':''}>${icon('chevron-left',17)}</button>
        <span>${num(page)} / ${num(pages)}</span>
        <button type="button" aria-label="${en?'Next page':'下一页'}" data-dir-page="${page+1}" ${page>=pages?'disabled':''}>${icon('chevron-right',17)}</button>`
    })
    download.disabled=!items.length
    rows.setAttribute('aria-busy','false')
    current=data
  }
  async function load(page=1){
    pending()
    const request=controller=new AbortController()
    const params=new URLSearchParams({page:String(page),limit:'25'})
    if(en)params.set('lang','en')
    for(const [name,value] of new FormData(form))if(value.trim())params.set(name,value.trim())
    const timeout=setTimeout(()=>request.abort(),18000)
    try{
      const res=await fetch('/venturescope/api/directory?'+params,{signal:request.signal,redirect:'error'})
      if(!res.ok)throw Error()
      const data=await res.json()
      if(controller!==request||!root.isConnected)return
      if(![data.page,data.limit,data.total].every(Number.isSafeInteger)||data.page<1||data.limit<1||!Array.isArray(data.items))throw Error()
      show(data,params.get('group'))
    }catch{
      if(controller!==request||!root.isConnected)return
      tally.textContent=en?'Unable to load directory right now':'目录暂时无法载入'
      rows.setAttribute('aria-busy','false')
      output.innerHTML=`<button class="button" type="button" data-dir-page="${page}">${en?'Retry':'重试'}</button>`
    }finally{clearTimeout(timeout)}
  }
  function researchPanel(){
    const panel=root.querySelector('.dir-lab')
    if(!panel?.matches?.('details'))return
    const q=panel.querySelector('input'),scope=panel.querySelector('select'),out=panel.querySelector('section')
    const norm=x=>x.normalize('NFKC').toLowerCase()
    let list,busy=false,limit=12
    function paint(){
      if(!list)return
      const words=norm(q.value).trim().split(/\s+/).filter(Boolean).slice(0,8)
      const matches=list.filter(({ai,group,text})=>(scope.value==='all'||(scope.value==='ai'?ai:group&Number(scope.value)))&&words.every(w=>text.includes(w)))
      const details=matches.slice(0,limit).map(({id,name,site,pairs})=>{
        const hits=pairs.filter(line=>words.some(w=>norm(line).includes(w)))
        const rawPreview=(hits.length?hits:pairs).filter(line=>!en||!cjkRe.test(line)).slice(0,2).join(' · ')
        const preview=rawPreview||(en?'Open to inspect sourced dossier':'')
        return `<details><summary><strong>${esc(name)}</strong><span>${esc(preview)}</span></summary>
          ${external(site,en?'Website':'公司官网')}<div data-evidence="${esc(id)}" class="dir-evidence"></div></details>`
      }).join('')
      out.innerHTML=`<p role="status">${en?`${num(matches.length)} matches · Showing ${num(Math.min(limit,matches.length))}`:`${num(matches.length)} 家匹配 · 显示 ${num(Math.min(limit,matches.length))} 家`}</p>${details}${matches.length>limit?`<button type="button">${en?'Show more':'显示更多'}</button>`:''}`
      out.querySelectorAll('details').forEach(p=>p.addEventListener('toggle',()=>{
        if(p.open)showEvidence(p.querySelector('[data-evidence]'),stats.revision)
      }))
      out.querySelector('button')?.addEventListener('click',()=>{limit+=12;paint()})
    }
    function refresh(){limit=12;paint()}
    q.addEventListener('input',refresh)
    scope.addEventListener('change',refresh)
    panel.querySelectorAll('button[data-topic]').forEach(b=>b.addEventListener('click',()=>{q.value=b.dataset.topic;refresh()}))
    panel.addEventListener('toggle',async()=>{
      if(!panel.open||busy||list)return
      busy=true
      out.textContent=en?'Loading supplemental dossier index…':'正在载入公开资料索引…'
      try{
        const r=await fetch('/venturescope/depth/index.json',{credentials:'omit',redirect:'error'})
        if(!r.ok)throw Error()
        const [data,daily]=await Promise.all([r.json(),cloud('?index=1').catch(()=>null)])
        if(data.revision!==stats.revision)throw Error()
        const extra=new Map()
        for(const [id,name,site,ai,group,lines,pending] of daily?.rows||[]){
          if(!extra.has(id))extra.set(id,{name,site,ai,group,lines:new Set(),pending})
          for(const line of lines)extra.get(id).lines.add(line)
        }
        for(const id of data.records.map(r=>r[0]))if(extra.has(id))extra.get(id).listed=true
        for(const [id,c] of extra)if(!c.listed)data.records.push([id,c.name,c.site,c.ai,c.group,[]])
        panel.querySelector('[data-cloud-status]').textContent=daily
          ?(en?'Merged daily updates with archived dossiers. Candidate leads are excluded from main counts.':'已合并每日资料与历史记录。候选公司不计入主库。')
          :(en?'Daily index unavailable; searching archived dossiers.':'每日检索暂不可用，当前检索历史记录。')
        list=data.records.map(([id,name,site,ai,group,entries])=>{
          const more=extra.get(id)
          const pairs=[...new Set([...(more?.lines||[]),...entries.map(([key,v])=>data.fields[key]+' · '+v)])]
          if(more?.pending)name+=en?' · Candidate':' · 待核候选'
          return {id,name,site,ai,group,pairs,text:norm([name,site,...pairs].join(' '))}
        })
        paint()
      }catch{list=null;out.textContent=en?'Supplemental index unavailable. Re-expand to retry.':'补充资料索引暂不可用，重新展开可重试。'}
      finally{busy=false}
    })
  }
  function mount(){
    root=document.getElementById('directory')
    showFreshness()
    researchPanel()
    form=root.querySelector('form')
    rows=root.querySelector('#rows')
    output=root.querySelector('#dir-results')
    notice=root.querySelector('#dir-note')
    tally=root.querySelector('.tally')
    download=root.querySelector('[data-dir-export]')
    const allBatchesOption=`<option value="">${en?'All batches':'全部批次'}</option>`
    form.addEventListener('input',e=>{
      if(e.target.name!=='q')return
      pending()
      if(!e.isComposing)timer=setTimeout(()=>load(),350)
    })
    form.addEventListener('compositionend',()=>{pending();timer=setTimeout(()=>load(),350)})
    form.addEventListener('change',e=>{
      if(e.target.name==='q')return
      if(e.target.name==='group'){
        form.elements.batch.innerHTML=allBatchesOption
        form.elements.batch.hidden=!hasBatches(e.target.value)
      }
      load()
    })
    form.addEventListener('submit',e=>{e.preventDefault();load()})
    form.addEventListener('reset',event=>{
      event.preventDefault()
      form.elements.q.value=''
      form.elements.year.value=''
      form.elements.ai.checked=false
      form.elements.group.value=start
      form.elements.batch.innerHTML=allBatchesOption
      form.elements.batch.hidden=!hasBatches(start)
      load()
    })
    root.addEventListener('click',e=>{
      const btn=e.target.closest('[data-dir-page]')
      if(btn&&!btn.disabled){load(Number(btn.dataset.dirPage));form.scrollIntoView({block:'start'})}
    })
    download.addEventListener('click',()=>{
      if(!current)return
      const headers=en
        ?['Company','Website','Summary','Location','Status','Founded','Team Size','Tags','AI Signal','AI Evidence','Source & Batch','Source URLs','Checked Date']
        :['公司','官网','业务','地点','状态','成立年','团队人数','标签','AI 线索','AI 依据','来源与批次','原始链接','核对日']
      const csv=[headers]
      for(const c of current.items){
        const core=c.slug&&lookup(c.slug)
        csv.push([
          c.name,c.website,en?formatDirectorySummary(c,core,true):c.summary,
          en?formatLocation(c.location,true):c.location,c.status,c.founded,c.teamSize,
          (en?formatDirectoryTags(c.tags,true):(c.tags||[])).join(' / '),
          c.ai?(en?'Yes':'有线索'):(en?'Unlabeled':'未标注'),
          en?formatDirectoryBasis(c.aiBasis,true):c.aiBasis,
          c.links?.map(label).join(' / '),
          c.links?.flatMap(l=>[l.source,l.identitySource].filter(Boolean)).join(' / '),
          c.checked
        ])
      }
      saveCSV(csv,'Global-Startup-'+form.elements.group.value+'-page-'+current.page)
    })
    load()
  }
  return {html,mount,close:clear}
}
