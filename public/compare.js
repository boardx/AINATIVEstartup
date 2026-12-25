// VentureScope reuses the same vetted profile evidence as the advisor. Slugs
// in a shared URL select rows in the local catalog, never arbitrary source URLs.
export function compare({companies,lookup,esc,icon,link,brand,money,facts,sectors,weak,saveCSV},subject,selection){
  const base=lookup(subject)||lookup('legora')||companies.find(c=>c.peers?.length)
  if(!base)return {html:'<section class="page wrap empty">暂时没有可供对比的档案。</section>'}
  const eligible=c=>!!c&&c.origin==='curated'&&!weak(c)
  const suggested=(base.peers||[]).map(p=>p.slug)
  const candidates=selection===undefined?suggested.slice(0,2):selection.split(',').slice(0,3)
  const others=[...new Set(candidates)].map(lookup).filter(c=>eligible(c)&&c!==base)
  const group=[base,...others]
  const topic=c=>base.peers?.find(p=>p.slug===c.slug)?.topic
  const target=rows=>'#venturescope/'+base.slug+'/'+(rows.map(c=>c.slug).join(',')||'-')
  const val=c=>facts(c,'valuation')[0]
  const people=c=>facts(c,'team')[0]
  const absent='<span class="vs-missing">暂无记录</span>'
  const note=(text,url)=>`<div class="vs-note">${esc(text)} ${url?link(url,'来源'):''}</div>`
  const fields=[
    ['主营业务',c=>esc(c.summary)+note(sectors[c.sector],c.source)],
    ['对比依据',c=>c===base?'基准公司':topic(c)?esc(topic(c)):'自行选择，业务重合度待核实'],
    ['项目经历',c=>c.cohorts?.length?c.cohorts.map(m=>link(m.source,[m.year,m.program,m.batch].filter(Boolean).join(' · '))).join('<br>'):absent],
    ['最近收录单轮',c=>c.funding?`<strong>${money(c.funding)}</strong>${note([c.round,c.announced].filter(Boolean).join(' · '),c.fundingUrl)}`:absent],
    ['历史估值',c=>val(c)?`<strong>${money(val(c).value)}</strong>${note([val(c).detail,val(c).date].filter(Boolean).join(' · '),val(c).source)}`:absent],
    ['团队',c=>people(c)?esc(people(c).value)+note(people(c).date||'未标日期',people(c).source):absent],
    ['最近收录动态',c=>c.event?esc(c.event.text)+note(c.event.date,c.event.url):absent]
  ]
  const choices=(base.peers||[]).filter(p=>eligible(lookup(p.slug))&&!group.includes(lookup(p.slug)))
  const pick=(c,selected=false)=>`<a class="vs-chip${selected?' selected':''}" href="${selected?target(others.filter(a=>a!==c)):target([...others,c])}" aria-label="${selected?'移除':'添加'} ${esc(c.name)}">${esc(c.name)} ${icon(selected?'x':'plus',14)}</a>`
  const html=`<section class="wrap page vs-page">
    <div class="product-name">${icon('binoculars',17)} VentureScope</div>
    <div class="flex vs-title"><h1>竞品对比</h1>
      <button class="button" id="vs-csv">${icon('download',15)} 导出对比</button></div>
    <p class="subtitle">输入公司名称或官网，更换基准公司或添加对比对象。最多同时比较四家公司。</p>
    <div class="vs-controls">
      <div class="vs-search">
        <label>${icon('search',19)}<input type="search" id="vs-query" maxlength="100" placeholder="搜索公司名称或域名" aria-label="查找对比公司" autocomplete="off"></label>
        <div id="vs-options" hidden></div>
      </div>
      <span class="vs-label">示例</span>
      ${['legora','cursor','org-reducto-ai','fini'].map(lookup).filter(Boolean).map(c=>`<a class="vs-demo" href="#venturescope/${c.slug}">${esc(c.name)}</a>`).join('')}
    </div>
    <div class="vs-picks"><b>${esc(base.name)}</b><span class="vs-label">对比</span>${others.map(c=>pick(c,true)).join('')}
      ${others.length<3?choices.map(p=>pick(lookup(p.slug))).join(''):''}
      ${!others.length&&!choices.length?'<span class="muted">暂无自动推荐，可搜索添加公司。</span>':''}
    </div>
    ${group.length>2?'<small class="vs-hint">左右滑动查看其他公司</small>':''}
    <div class="vs-scroll" role="region" aria-label="横向滚动查看对比" tabindex="0">
      <table class="vs-matrix"><thead><tr><th scope="col">公司档案</th>${group.map(c=>`<th scope="col"><button class="company" data-company="${c.slug}">${brand(c)}<span>${esc(c.name)}</span>${icon('chevron-right',16)}</button></th>`).join('')}</tr></thead>
      <tbody>${fields.map(([label,format])=>`<tr><th scope="row">${label}</th>${group.map(c=>`<td>${format(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    </div>
    <div class="vs-end"><p class="muted">推荐来自业务描述中的共同任务，实际竞争关系仍需验证。金额按美元列示，估值仅对应披露时点。<a href="#about">查看方法 ${icon('arrow-right',14)}</a></p>
      ${eligible(base)?`<button class="primary" data-focus="${base.slug}">${icon('sparkles',16)} 分析基准公司</button>`:''}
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
        <a href="#venturescope/${c.slug}">设为基准</a>${others.length<3?`<a href="${target([...others,c])}">加入对比</a>`:''}</div>`).join('')||'<p>没有可添加的公司。已选公司、待核实资料不在搜索结果中。</p>'
    }
    input.addEventListener('input',show)
    input.addEventListener('focus',show)
    input.closest('.vs-search').addEventListener('focusout',e=>{if(!e.currentTarget.contains(e.relatedTarget))list.hidden=true})
    input.addEventListener('keydown',e=>{
      if(e.key==='Escape')list.hidden=true
      if(e.key==='Enter'&&!list.hidden)list.querySelector('a')?.click()
    })
    document.querySelector('#vs-csv').onclick=()=>{
      const rows=group.map(c=>[c.name,c.website,c.summary,c.source,c===base?'基准公司':topic(c)||'自行选择',
        c.cohorts?.map(m=>[m.year,m.program,m.batch,m.source].filter(Boolean).join(' ')).join(' / '),
        c.funding,c.round,c.announced,c.fundingUrl,val(c)?.value,val(c)?.date,val(c)?.detail,val(c)?.source,
        people(c)?.value,people(c)?.date,people(c)?.source,c.event?.text,c.event?.date,c.event?.url])
      saveCSV([['公司','官网','业务','业务来源','对比依据','项目与来源','单轮融资 USD','轮次','日期','融资来源','历史估值 USD','估值日期','口径','估值来源','团队','团队日期','团队来源','经营动态','动态日期','动态来源'],...rows],'Global-Startup-VentureScope-'+base.slug)
    }
  }
  return {html,mount}
}
