// VentureScope reuses the same vetted profile evidence as the advisor. Slugs
// in a shared URL select rows in the local catalog, never arbitrary source URLs.
export function compare({companies,lookup,esc,icon,link,brand,money,facts,sectors,weak,saveCSV,english,
  formatPeerTopic=x=>x||'',formatRound=x=>x||'',formatProgram=x=>x||'',
  formatCompanySummary=c=>c?.summary||'',formatEventText=e=>e?.text||'',formatFactDetail=d=>d||''},subject,selection){
  const en=Boolean(english)
  const base=lookup(subject)||lookup('legora')||companies.find(c=>c.peers?.length)
  if(!base)return {html:`<section class="page wrap empty">${en?'No comparable profiles available right now.':'暂时没有可供对比的档案。'}</section>`}
  const eligible=c=>!!c&&c.origin==='curated'&&!weak(c)
  const suggested=(base.peers||[]).map(p=>p.slug)
  const candidates=selection===undefined?suggested.slice(0,2):selection.split(',').slice(0,3)
  const others=[...new Set(candidates)].map(lookup).filter(c=>eligible(c)&&c!==base)
  const group=[base,...others]
  const topic=c=>base.peers?.find(p=>p.slug===c.slug)?.topic
  const target=rows=>'#venturescope/'+base.slug+'/'+(rows.map(c=>c.slug).join(',')||'-')
  const val=c=>facts(c,'valuation')[0]
  const people=c=>facts(c,'team')[0]
  const absent=`<span class="vs-missing">${en?'Unrecorded':'暂无记录'}</span>`
  const note=(text,url)=>`<div class="vs-note">${esc(text)} ${url?link(url,en?'Source':'来源'):''}</div>`
  const fields=[
    [en?'Core Focus':'主营业务',c=>esc(en?formatCompanySummary(c,true):c.summary)+note(sectors[c.sector],c.source)],
    [en?'Comparison Basis':'对比依据',c=>c===base?(en?'Baseline company':'基准公司'):topic(c)?esc(en?formatPeerTopic(topic(c),true):topic(c)):(en?'Manual selection · workflow overlap unverified':'自行选择，业务重合度待核实')],
    [en?'Cohort History':'项目经历',c=>c.cohorts?.length?c.cohorts.map(m=>link(m.source,[m.year,en?formatProgram(m.program,true):m.program,m.batch].filter(Boolean).join(' · '))).join('<br>'):absent],
    [en?'Recorded Single Round':'最近收录单轮',c=>c.funding?`<strong>${money(c.funding)}</strong>${note([en?formatRound(c.round,true):c.round,c.announced].filter(Boolean).join(' · '),c.fundingUrl)}`:absent],
    [en?'Historical Valuation':'历史估值',c=>val(c)?`<strong>${money(val(c).value)}</strong>${note([en?formatFactDetail(val(c).detail,true):val(c).detail,val(c).date].filter(Boolean).join(' · '),val(c).source)}`:absent],
    [en?'Team':'团队',c=>people(c)?esc(people(c).value)+note(people(c).date||(en?'Undated':'未标日期'),people(c).source):absent],
    [en?'Latest Activity':'最近收录动态',c=>c.event?esc(en?formatEventText(c.event,c,true):c.event.text)+note(c.event.date,c.event.url):absent]
  ]
  const choices=(base.peers||[]).filter(p=>eligible(lookup(p.slug))&&!group.includes(lookup(p.slug)))
  const pick=(c,selected=false)=>`<a class="vs-chip${selected?' selected':''}" href="${selected?target(others.filter(a=>a!==c)):target([...others,c])}" aria-label="${selected?(en?'Remove':'移除'):(en?'Add':'添加')} ${esc(c.name)}">${esc(c.name)} ${icon(selected?'x':'plus',14)}</a>`
  const html=`<section class="wrap page vs-page">
    <div class="product-name">${icon('binoculars',17)} VentureScope</div>
    <div class="flex vs-title"><h1>${en?'Competitor Comparison':'竞品对比'}</h1>
      <div class="flex"><button class="button" id="vs-share" type="button">${en?'Copy Summary & Link':'复制对比摘要与链接'}</button><button class="button" id="vs-csv">${icon('download',15)} ${en?'Export CSV':'导出对比'}</button></div></div>
    <p class="subtitle">${en?'Search by company name or domain to switch the baseline or compare up to four companies side by side.':'输入公司名称或官网，更换基准公司或添加对比对象。最多同时比较四家公司。'}</p>
    <div class="vs-controls">
      <div class="vs-search">
        <label>${icon('search',19)}<input type="search" id="vs-query" maxlength="100" placeholder="${en?'Search company name or domain':'搜索公司名称或域名'}" aria-label="${en?'Find companies to compare':'查找对比公司'}" autocomplete="off"></label>
        <div id="vs-options" hidden></div>
      </div>
      <span class="vs-label">${en?'Examples':'示例'}</span>
      ${['legora','cursor','org-reducto-ai','fini'].map(lookup).filter(Boolean).map(c=>`<a class="vs-demo" href="#venturescope/${c.slug}">${esc(c.name)}</a>`).join('')}
    </div>
    <div class="vs-picks"><b>${esc(base.name)}</b><span class="vs-label">${en?'vs.':'对比'}</span>${others.map(c=>pick(c,true)).join('')}
      ${others.length<3?choices.map(p=>pick(lookup(p.slug))).join(''):''}
      ${!others.length&&!choices.length?`<span class="muted">${en?'No automatic suggestions — search above to add peers.':'暂无自动推荐，可搜索添加公司。'}</span>`:''}
    </div>
    ${group.length>2?`<small class="vs-hint">${en?'Scroll horizontally to inspect all columns':'左右滑动查看其他公司'}</small>`:''}
    <div class="vs-scroll" role="region" aria-label="${en?'Horizontal comparison matrix':'横向滚动查看对比'}" tabindex="0">
      <table class="vs-matrix"><thead><tr><th scope="col">${en?'Profile Dimension':'公司档案'}</th>${group.map(c=>`<th scope="col"><button class="company" data-company="${c.slug}">${brand(c)}<span>${esc(c.name)}</span>${icon('chevron-right',16)}</button></th>`).join('')}</tr></thead>
      <tbody>${fields.map(([label,format])=>`<tr><th scope="row">${label}</th>${group.map(c=>`<td>${format(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    </div>
    <div class="vs-end"><p class="muted">${en?'Suggestions derive from shared workflow tasks in public descriptions; direct commercial rivalry requires live verification. Amounts in USD; valuations reflect disclosure dates only.':'推荐来自业务描述中的共同任务，实际竞争关系仍需验证。金额按美元列示，估值仅对应披露时点。'} <a href="#about">${en?'Methodology':'查看方法'} ${icon('arrow-right',14)}</a></p>
      <div class="flex"><a class="button" href="${en?'/venturescope/buyer#market/v5':'#briefs/market/v5'}">${en?'Preview 3-Vendor Brief':'生成三家选型简报'} ${icon('arrow-right',14)}</a>${eligible(base)?`<button class="primary" data-focus="${base.slug}">${icon('sparkles',16)} ${en?'Analyze baseline company':'分析基准公司'}</button>`:''}</div>
    </div>
  </section>`
  function mount(){
    const input=document.querySelector('#vs-query'),list=document.querySelector('#vs-options')
    const show=()=>{
      const q=input.value.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,'')
      list.hidden=!q
      if(!q)return
      const matches=companies.filter(c=>eligible(c)&&!group.includes(c)&&(c.name.toLowerCase().includes(q)||c.website.toLowerCase().includes(q)))
        .sort((a,b)=>Number(b.name.toLowerCase()===q)-Number(a.name.toLowerCase()===q)||Number(b.name.toLowerCase().startsWith(q))-Number(a.name.toLowerCase().startsWith(q))||a.name.localeCompare(b.name)).slice(0,6)
      list.innerHTML=matches.map(c=>`<div>${brand(c)}<span>${esc(c.name)}<small>${esc(new URL(c.website).hostname)}</small></span>
        <a href="#venturescope/${c.slug}">${en?'Set baseline':'设为基准'}</a>${others.length<3?`<a href="${target([...others,c])}">${en?'Add peer':'加入对比'}</a>`:''}</div>`).join('')||`<p>${en?'No eligible companies found. Already-selected and unverified profiles are excluded.':'没有可添加的公司。已选公司、待核实资料不在搜索结果中。'}</p>`
    }
    input.addEventListener('input',show)
    input.addEventListener('focus',show)
    input.closest('.vs-search').addEventListener('focusout',e=>{if(!e.currentTarget.contains(e.relatedTarget))list.hidden=true})
    input.addEventListener('keydown',e=>{
      if(e.key==='Escape')list.hidden=true
      if(e.key==='Enter'&&!list.hidden)list.querySelector('a')?.click()
    })
    document.querySelector('#vs-share').onclick=async e=>{
      const btn=e.currentTarget
      const shareUrl='https://global-startup.org/'+target(others)
      const lines=[
        `Global Startup VentureScope · ${group.map(c=>c.name).join(' vs. ')}`,
        ...group.map(c=>`- ${c.name}: ${en?formatCompanySummary(c,true):c.summary}${c.funding?' | Round: '+money(c.funding):''}${val(c)?' | Valuation: '+money(val(c).value):''} (${c.source})`),
        `${en?'Live matrix':'在线对比矩阵'}: ${shareUrl}`
      ].join('\n')
      try{await navigator.clipboard.writeText(lines);btn.textContent=en?'Copied!':'已复制摘要与链接'}
      catch{btn.textContent=shareUrl}
    }
    document.querySelector('#vs-csv').onclick=()=>{
      const rows=group.map(c=>[
        c.name,c.website,en?formatCompanySummary(c,true):c.summary,c.source,
        c===base?(en?'Baseline company':'基准公司'):(topic(c)?(en?formatPeerTopic(topic(c),true):topic(c)):(en?'Manual selection':'自行选择')),
        c.cohorts?.map(m=>[m.year,en?formatProgram(m.program,true):m.program,m.batch,m.source].filter(Boolean).join(' ')).join(' / '),
        c.funding,en?formatRound(c.round,true):c.round,c.announced,c.fundingUrl,
        val(c)?.value,val(c)?.date,en?formatFactDetail(val(c)?.detail,true):val(c)?.detail,val(c)?.source,
        people(c)?.value,people(c)?.date,people(c)?.source,
        c.event?(en?formatEventText(c.event,c,true):c.event.text):undefined,c.event?.date,c.event?.url
      ])
      const headers=en
        ?['Company','Website','Focus','Source','Comparison Basis','Cohorts & Sources','Single Round USD','Round','Announced','Funding Source','Historical Valuation USD','Valuation Date','Valuation Basis','Valuation Source','Team','Team Date','Team Source','Latest Activity','Activity Date','Activity Source']
        :['公司','官网','业务','业务来源','对比依据','项目与来源','单轮融资 USD','轮次','日期','融资来源','历史估值 USD','估值日期','口径','估值来源','团队','团队日期','团队来源','经营动态','动态日期','动态来源']
      saveCSV([headers,...rows],'Global-Startup-VentureScope-'+base.slug)
    }
  }
  return {html,mount}
}
