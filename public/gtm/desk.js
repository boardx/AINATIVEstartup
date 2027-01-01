import {directoryIndex,findDirectory,directoryDetail,directoryPanel} from './directory.js'
import {radar,radarView,comparePinned,reference} from './radar.js'
import {labView,labForm,labSummary,applyLab} from './lab.js'
import {publicProfile,verifiedConfig,matches,profileView,cloudAgent,confirmCloud,weekly} from './workspace.js'
import {evaluate,groups,counts,capacity,economics,example,blank,isoDate,due,percent,num,invalid,focus,search,safeLink,timing,provenance,factReview,testReadout} from './engine.js'
import {offer,safeDraft,decisionPreview,previewMeta,restorePreview} from './offer.js'

const h=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icons={
 radar:'M4 11a8 8 0 1 0 8-8m-4 9a4 4 0 1 0 4-4m0 4 8-8',
 flask:'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
 profile:'M4 21h16M6 21V4h12v17M9 8h1m4 0h1m-6 4h1m4 0h1m-5 9v-5h4v5',
 add:'M12 5v14M5 12h14',edit:'M13 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M10 14l1-4 8-8 3 3-8 8z',arrow:'M4 12h16m-7-7 7 7-7 7',down:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',copy:'M9 9h12v12H9zM15 5V3H3v12h2',close:'M5 5l14 14M19 5 5 19',
 day:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M9 15h6m-3-3v6',save:'M4 3h13l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8',star:'M11 3q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9M19 2v5m-2.5-2.5h5',
 home:'M3 6l2 2 4-5M3 16l2 2 4-5M12 6h9M12 16h9',comp:'M20 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M18 16l5 6',tools:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',cost:'M3 3v18h18M7 16v-4m6 4V6m6 10V9',pin:'M8 3h8l-1 6 4 5H5l4-5zM12 14v7',link:'M6 18 19 5M8 5h11v11'}
const ic=k=>`<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`
const btn=(id,t,cls='',icon='')=>`<button type="button" data-do="${id}" class="${cls}">${icon?ic(icon):''}${t}</button>`
const tabs=[['本周行动','home'],['竞品证据','comp'],['执行工具','tools'],['复盘与采购','cost'],['市场情报','radar'],['实验与价值','flask'],['企业画像','profile']]
const states={ok:'已具备',risk:'先核查',todo:'待补充',info:'建议'}
const title=(t,more='')=>`<div class="row split"><h2>${h(t)}</h2>${more}</div>`
const elt=(k,l,v,type='text',hint='',req=false)=>`<label>${h(l)}<input name="${k}" value="${h(v)}" type="${type}" placeholder="${h(hint)}" ${req?'required':''} ${type==='number'?'min="0" max="10000000" step="1" inputmode="numeric"':'maxlength="150"'}></label>`
const fields=(map,s)=>`<div class="cols">${Object.entries(map).map(([k,l])=>elt(k,l,s[k],'number','未知')).join('')}</div>`
const select=(k,l,v,options)=>`<label>${l}<select name="${k}">${Object.entries(options).map(([val,t])=>`<option value="${val}" ${String(v)===val?'selected':''}>${t}</option>`).join('')}</select></label>`
const nums={...counts,...capacity,...economics}
const goalOptions={sell:'试用转付款',reach:'找到首批客户',activate:'完成首次任务',retain:'复用与续费'}
const asNumber=v=>v===''||v==null?null:Number(v)
const download=(name,body,type='text/plain')=>{
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([body],{type:type+';charset=utf-8'}))
  link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
function chart(s){
  const {trials:t,activated:a,paid:p}=s
  const valid=t>0&&a!=null&&p!=null
  const values=[t,a,p]
  const ys=values.map(x=>valid?Math.max(x===0?0:1,51*x/t):0)
  const ribbon=(x,y,left,right,fill)=>`<path d="M${x} ${54-left} C${x+58} ${54-left} ${y-58} ${54-right} ${y} ${54-right} V${54+right} C${y-58} ${54+right} ${x+58} ${54+left} ${x} ${54+left}Z" fill="url(#${fill})"/>`
  return `<div class="chart"><div class="row split"><strong>试用转化</strong><span>同批机构 · 实付 ${percent(p,t)}</span></div>
    <div class="labels">${values.map((v,i)=>`<div>${['试用结束','首次完成','实际付款'][i]}<b>${num(v)}</b></div>`).join('')}</div>
    ${valid?`<svg viewBox="0 0 340 108" aria-hidden="true"><defs><linearGradient id="l"><stop stop-color="#c8bcff"/><stop offset="1" stop-color="#9277ff"/></linearGradient><linearGradient id="r"><stop stop-color="#9277ff"/><stop offset="1" stop-color="#5a35ed"/></linearGradient></defs>
    ${ribbon(6,170,ys[0],ys[1],'l')}${ribbon(170,334,ys[1],ys[2],'r')}
    ${ys.map((v,i)=>`<rect x="${3+i*164}" y="${54-v}" width="6" height="${2*v}" rx="2" fill="#5835d7"/>`).join('')}</svg><div class="rates"><span>首次完成率　${percent(a,t)}</span><span>完成后付费率　${percent(p,a)}</span></div>`:'<p>填写同一批已结束的试用记录后显示转化图。未填保留为未知。</p>'}</div>`
}
function form(s){
  return `<p>只填机构汇总和公开信息。未知留空，数字 0 表示已确认没有。请勿填写姓名、邮箱、订单或密钥。</p>
    <div class="cols">${elt('product','产品',s.product,'text','例如，竞品研究助理',true)}${select('goal','本期目标',s.goal,goalOptions)}</div>
    ${elt('audience','谁在用',s.audience,'text','例如，第一次采购软件的产品负责人',true)}
    ${elt('pain','他们想完成什么，卡在哪里',s.pain,'text','例如，做完试用却说不清为什么值得买',true)}
    <div class="cols">${elt('buyer','谁有预算',s.buyer,'text','岗位，不填姓名')}${select('windowDays','复核周期',s.windowDays,{7:'7 天',14:'14 天',30:'30 天'})}</div>
    <details><summary>市场范围与情报关键词</summary>
    <div class="cols">${elt('sector','行业',s.sector,'text','例如，工业软件')}${elt('region','目标市场',s.region,'text','例如，东南亚')}</div>
    ${elt('stage','业务阶段',s.stage,'text','例如，已有试点')}
    ${elt('keywords','关注关键词',s.keywords,'text','例如，采购、寻源、workflow')}
    <small>使用公开业务词，逗号分隔，每个词至少两个字符。此处填写只用于本机匹配。</small></details>
    <h3>同批数据 <small>可稍后补充</small></h3><p>按机构去重。只统计已经结束的试用，实付须属于首次完成机构。</p>
    ${fields(Object.fromEntries(Object.entries(counts).slice(0,4)),s)}
    <details><summary>数据来源与已结束的观察期</summary><p>本期是已经结束的记录，行动计划从今天起算。没有填来源的数字只供演算。</p>
    ${elt('recordSource','来源名称（不含个人信息）',s.recordSource,'text','例如，去重后的试用周报')}
    ${elt('periodEnd','最后一天（含当天）',s.periodEnd,'date')}</details>
    <details><summary>目标、获客、交付与续订</summary>${fields(Object.fromEntries(Object.entries(counts).slice(4)),s)}</details>
    <details><summary>现有做法、验收与单位成本</summary>${elt('alternative','现有做法',s.alternative)}${elt('proof','验收依据',s.proof)}${select('pov','订阅价值核算',s.pov||'time',{time:'采购岗位 · 只核节时',sales:'经营者 · 同时测算每单贡献'})}${fields(economics,s)}</details>
    <details><summary>品牌渠道与合作机构</summary><p>本工具只在本地生成提案，不会发布或发信。</p>
    ${select('channel','候选渠道',s.channel,{owned:'品牌自有渠道',community:'创业社群',partner:'机构合作'})}
    ${elt('url','产品页',s.url,'url','https://…')}${select('permission','渠道商业推广规则',s.permission,{unknown:'未核实',allowed:'明确允许',denied:'禁止'})}
    ${elt('rulesUrl','规则原文',s.rulesUrl,'url','https://…')}${elt('expires','许可截止日期',s.expires,'date')}
    <label>合作机构 · 每行一个，建议 3–5 家<textarea name="partners" rows="4" maxlength="600">${h(s.partners.join('\n'))}</textarea></label></details>
    <details><summary>免费诊断容量演练</summary><p>前 5 家、上限 20 家为规划假设。采用同一额度单位，填写后不会开通试点或发放权益。</p>${fields(capacity,s)}</details>`
}
let memory
const fresh=(demo=true)=>({demo,s:demo?{...structuredClone(example),keywords:'采购、竞品',sector:'企业软件',region:'全球',stage:'试用转付费'}:blank(),pins:[],done:[],history:[],timing:{},log:'',saved:false,volume:1})
export function forget(){memory=undefined}
export function mount(host,{companies=[],key='global-startup-gtm-v1',active=()=>host.isConnected,onQuote,css,account='',marketAPI,login,localDigest}={}){
  const root=host.attachShadow({mode:'open'})
  root.innerHTML=(css?'<style>'+css+'</style>':'<link rel="stylesheet" href="/venturescope/gtm/desk.css">')+
    '<div class="page"></div><dialog aria-labelledby="gm-heading"></dialog><div role="status"></div>'
  const main=root.querySelector('.page'),modal=root.querySelector('dialog'),note=root.querySelector('[role=status]')
  let m=memory?.key===key?memory.data:null
  let revision=null
  try{
    revision=localStorage.getItem(key)
    if(m?.saved&&memory.revision!==revision)m=null
    const saved=JSON.parse(revision)
    if(!m&&saved?.saved&&Array.isArray(saved.s?.competitors)&&Array.isArray(saved.history)&&!invalid(saved.s))m=saved
  }catch{}
  const pristine=!m
  if(!m)m=fresh()
  if(!Number.isInteger(m.volume)||m.volume<1||m.volume>240)m.volume=1
  let tab=0,group=0,query='',choices=[],timer,mode,question,opened,preview,rows,plan,s,actions
  let stopped=false,generation=0,signal,pinned=[],lab,assessing,filter='all',limit=6,initial=pristine
  const cloud={account,api:marketAPI,profile:null,agent:null,busy:false}
  let digest=localDigest,loading=false,feedFailed=false
  const live=()=>!stopped&&active()
  const get=id=>rows[id-1]
  const tell=text=>{clearTimeout(timer);note.textContent=text;timer=setTimeout(()=>note.textContent='',3500)}
  const commit=()=>{
    memory={key,data:m,revision}
    if(!m.saved)return
    try{
      if(localStorage.getItem(key)!==revision){
        m.saved=false
        tell('本机记录已被另一页更改。本页暂停保存，请导出后刷新。')
        return
      }
      const value=JSON.stringify(m)
      localStorage.setItem(key,value)
      memory.revision=revision=value
    }
    catch{m.saved=false;tell('保存失败。请先导出本期结果，刷新会丢失修改。')}
  }
  function readRadar(){
    const card=!m.demo&&cloud.agent?.enabled&&matches(m.s,cloud.profile?.profile)&&cloud.agent.history?.[0]
    if(card?.state!=='change'||!digest?.changes)return radar(m,digest)
    // A private card can contain an exact match outside the public top twenty.
    // Re-validate its source timestamps and deduplicate it with current signals.
    return radar(m,{...digest,changes:[...digest.changes,card]})
  }
  function update(){
    const evidenceAsOf=isoDate()
    m.s.today ||= evidenceAsOf
    s={...m.s}
    rows=evaluate({...s,evidenceAsOf})
    plan=focus(s,rows)
    preview=decisionPreview(s,companies)
    if(preview.lane==='tie'){
      plan={title:preview.heading,ids:[5,16,70],proof:preview.measure}
      rows[10]={...rows[10],metric:preview.label,detail:preview.action,action:preview.measure}
    }
    signal=readRadar()
    pinned=comparePinned(s.competitors,companies,evidenceAsOf)
    lab=labSummary(m)
    const change=signal.top
    const observed=pinned.find(x=>x.changed&&s.competitors[x.index].reviewed==='supports')
    if(!preview.blocked&&!lab.active&&(change||observed)){
      const name=change?.name||observed.name
      // A dated signal has its own review key. Keep the original plan and
      // numeric task progress independent of the company or field under review.
      plan={...plan,original:plan.title,change,baseline:change?null:observed,
        title:name+' · '+(change?.task||'重新核实替代关系'),proof:'先读变更原文。若任务、用户或预算不重叠，恢复原来的优先级。'}
      rows[10]={...rows[10],metric:'竞争变化待核',detail:change?.action||'同源摘要已更新，先重做原来的对照任务。',action:plan.proof}
    }
    actions=[...new Set([...plan.ids,...m.pins])].filter(i=>Number.isInteger(i)&&get(i))
  }
  function pop(id,heading,html,ok){
    mode=id
    modal.innerHTML=`<form autocomplete="off"><div class="row split"><h2 id="gm-heading">${heading}</h2><button aria-label="关闭" type="button" data-do="close">${ic('close')}</button></div>${html}<div role="alert"></div>${ok?`<div class="bottom row">${btn('close','取消')}<button class="primary">${ok}</button></div>`:''}</form>`
    if(!modal.open)modal.showModal()
    modal.scrollTop=0
    modal.querySelector('input:not([readonly]), textarea,button')?.focus()
  }
  const warn=msg=>{modal.querySelector('[role=alert]').textContent=msg;modal.querySelector('[role=alert]').scrollIntoView({block:'nearest'})}
  function line(id,task=false){
    const r=get(id),done=m.done.includes(id),pinned=m.pins.includes(id)
    return `<details class="line" data-item="${id}" ${opened===id?'open':''}><summary>
      ${task?`<span class="step ${done?'checked':''}">${done?'✓':String(actions.indexOf(id)+1).padStart(2,'0')}</span>`:`<small class="${r.status}">${states[r.status]}</small>`}
      <b>${h(r.title)}</b><span class="metric">${h(r.metric)}</span></summary>
      <p>${h(r.detail)}</p><div class="paper">${h(r.action)}</div>
      ${[4,7,65,67,68,73].includes(id)?`<div class="paper">${h(provenance(s))}</div>`:''}
      ${[41,44,50,74].includes(id)?btn('edit','补齐品牌及渠道证据','quiet','edit'):''}
      ${[85,87,24].includes(id)?btn('tab-1','核对原始资料','quiet','comp'):''}
      ${[59,93,94].includes(id)?btn('time','用两次同题计时核对','quiet','cost'):''}
      ${[70,79].includes(id)?btn('experiment','比较两组实际结果','quiet','cost'):''}
      <div class="row">${btn('copy-'+id,'复制内容','quiet','copy')}${task?btn('done-'+id,done?'重新打开':'标为完成','quiet'):''}${plan.ids.includes(id)?'':btn('pin-'+id,pinned?'移出本周':'加入本周','quiet','pin')}</div></details>`
  }
  const section=(name,ids)=>`<section>${title(name)}${ids.map(i=>line(i)).join('')}</section>`
  const scope=x=>x.stage?'按本案问题设计的实验示意':'通用研究示意 · 未匹配专属实验表'
  const blurb=()=>preview.blocked?
    `<aside><h3>${h(preview.label||'先补齐资料')}</h3><p>${h(preview.action||preview.reason)}</p>${btn('sample','查看核对步骤','wide','arrow')}</aside>`:
    `<aside><small>${scope(preview)}</small><h3>${h(preview.artifact)}</h3><p>${h(preview.missing)}</p>
      ${btn('sample','查看证据与实验','wide','arrow')}<small>免费查看 · ${m.volume>24?'Studio $1,490':'Team $199'} / 月 · 单账户</small></aside>`
  function home(){
    const n=actions.filter(id=>m.done.includes(id)).length
    const next=plan.change?'复核这条变化':plan.baseline?'比较两期摘要':n===actions.length?'复盘这次行动':'开始下一步'
    return `<div class="hero"><div class="reason"><strong class="eyebrow">${ic('star')} ${h(get(11).metric?.replace(/^[甲乙丙] · /,''))}　·　${s.windowDays} 天计划</strong>
      <h1>${h(plan.title)}</h1><p>${h(get(11).detail)}</p>
      <div class="row">${btn('start',next,'primary','arrow')}${btn('sample',preview.blocked?'看核对步骤':'预览本案成果','plain')}</div></div>${chart(s)}</div>
      ${weekly(m,signal,lab,preview,cloud)}
      <div class="layout"><div><section>${title('本周行动',`<small>${plan.original?'原计划 ':''}${n} / ${actions.length} 已完成</small>`)}${plan.original?`<p>原计划　${h(plan.original)}。核查结果单独记录。</p>`:''}${actions.map(id=>line(id,true)).join('')}
      <div class="row actions">${btn('export','导出行动简报','quiet','down')}${btn('calendar','加入日历','quiet','day')}${btn('log','记录结果','quiet','edit')}</div></section>
      ${section('三条路径，先选一条',[12,13,14])}</div>
      <div><aside><div class="row split"><h3>何时改变判断</h3><small>${due(s).slice(5).replace('-','/')} 复核</small></div>
      <p>${h(plan.proof)}</p>${btn('tool-1','查看取舍与退出条件','link','arrow')}</aside>${blurb()}</div></div>`
  }
  function material(){
    return `<div class="layout tools"><div class="menu"><h3>执行工具</h3>${groups.map((g,i)=>btn('tool-'+i,g,group===i?'chosen':'plain')).join('')}</div>
    <div><section>${title(groups[group],btn('edit','修改输入','quiet','edit'))}
    <p>${['先核对最近一次真实任务，再追问没有购买的原因。','每次只验证一条路径，同时写下能推翻它的证据。','在修改输入中填入候选机构，生成对照方案与活动提案。','把调研发现改成可独立完成的一项工作。','只审核自报规则。这里没有发布权限。','演练资源与履约上限，不会实际发放名额。','访问量与真实客户分开。两期变化仅作描述。','草稿仅供内部编辑。核对来源与发布规则后再使用。','先在竞品证据页选取公开候选。','本组按 Team 每月 199 美元演算，其他用量请看复盘与采购。'][group]}</p>
    ${group===9&&s.pov!=='sales'?'<p>采购岗位仅核节时。要测算自有产品的每单贡献和新增订单门槛，请在编辑数据中选择经营者。</p>':''}
    ${rows.slice(group*10,group*10+10).filter(r=>group!==9||s.pov==='sales'||![91,94].includes(r.id)).map(r=>line(r.id)).join('')}</section></div></div>`
  }

  // Search the shared snapshot locally. Only a selected public ID is sent.
  let fieldMode=false,fieldTicket=0
  const directory={index:null,expires:0,results:[],loaded:new Map(),busy:'',error:'',limit:8}
  function closeFields(){
    fieldTicket++
    fieldMode=false
    directory.busy=directory.error=''
    directory.results=[]
    directory.loaded.clear()
  }
  function fieldQuery(){
    directory.limit=8
    directory.results=directory.index?findDirectory(directory.index,query):[]
  }
  async function lookupCompany(row){
    if(!marketAPI||!live()||tab!==1)return
    let timeout
    const ticket=++fieldTicket
    fieldMode=true
    directory.error=''
    if(directory.expires<=Date.now()){
      directory.index=null
      directory.loaded.clear()
    }
    if(!directory.index)row=null
    if(row&&directory.loaded.get(row.id)?.until*1000<=Date.now())directory.loaded.delete(row.id)
    const focus=()=>row?'[data-do="inspect-'+directory.results.indexOf(row)+'"]':'.find input'
    if(row&&directory.loaded.delete(row.id)){render(focus());return}
    directory.busy=row?.id||'loading'
    render()
    try{
      const value=await Promise.race([
        marketAPI(row?'daily-research?id='+encodeURIComponent(row.id):'daily-research?index=1'),
        new Promise((_,fail)=>{timeout=setTimeout(()=>fail(Error('timeout')),18000)})
      ])
      if(!live()||ticket!==fieldTicket||tab!==1)return
      if(row){
        const detail=directoryDetail(row,value,directory.index.revision)
        if(!detail)throw Error('not current')
        directory.loaded.set(row.id,detail)
      }else{
        directory.index=directoryIndex(value)
        directory.expires=Date.now()+600000
        fieldQuery()
      }
    }catch{
      if(!live()||ticket!==fieldTicket||tab!==1)return
      directory.error=row?.id||'load'
    }finally{clearTimeout(timeout)}
    directory.busy=''
    const typed=main.querySelector('.find input')?.value
    if(typed!==undefined&&typed!==query){
      query=typed.trim()
      fieldQuery()
      return render('.find input')
    }
    render(focus())
  }
  function evidence(){
    if(!query&&!fieldMode)query=m.demo?'竞品 市场调研 用户研究':s.pain
    choices=search(companies,query)
    const card=(c,i,pin=false)=>`<article><div class="row split"><b>${h(c.name)}</b>${pin?btn('remove-'+i,'移除','quiet'):s.competitors.some(d=>c.slug&&d.slug?d.slug===c.slug:d.name===c.name)?'<small>已选择</small>':btn('pick-'+i,'对比','quiet','add')}</div>
      <p>${h(c.summary)}</p><small>${h(c.group)} · 资料日期 ${h(c.observed||'待核')}</small>
      ${!pin&&/^[\w:-]{1,142}$/.test(c.slug||'')?btn('candidate-'+i,signal.watch.some(w=>w.id===c.slug)?'取消关注':'关注变化','quiet'):''}
      ${safeLink(c.source)?`<a href="${h(c.source)}" target="_blank" rel="noopener noreferrer">查看来源 ${ic('link')}</a>`:''}
      ${pin?`<p>个人观察　${h(c.signal||'尚未核实')}</p><small>${h(({against:'反驳',supports:'支持'})[c.reviewed]||'待核')} ${h(c.checkedAt||'')}</small>${btn('signal-'+i,'记录依据或反例','quiet','edit')}`:`<p>命中　${h(c.hits.join('、'))}</p>`}</article>`
    return `<div class="layout research"><section>${title('从公开摘要找相似产品')}
      ${marketAPI?`<div class="row filters"><button type="button" class="quiet" data-do="coredb" aria-pressed="${!fieldMode}">深度样本</button><button type="button" class="quiet" data-do="fielddb" aria-pressed="${fieldMode}">${fieldMode&&directory.error==='load'?'重试 · ':''}YC 与 a16z 每日资料</button></div>`:''}
      <p>${fieldMode?(directory.index?'按编号去重后 '+num(directory.index.records.length)+' 家有 AI 线索的候选。搜索在本机完成，查看证据时只提交公开公司编号。':'读取公开索引，不上传搜索词。'):'本次有 '+num(companies.length)+' 条深度样本。按产品名或任务查找，再核实是否服务同一客户。'}</p>
      <form class="row find" autocomplete="off"><input type="search" name="term" aria-label="产品或任务关键词" value="${h(query)}" maxlength="150" required> <button class="primary">查找</button></form>
      ${fieldMode?`<div class="row chips">${[['ARR','已披露营收/ARR'],['估值','历史估值'],['公司自述客户','具名企业客户'],['披露融资额','披露融资'],['市场调研','市场研究'],['销售','销售工具']].map(([q,l])=>`<button type="button" class="quiet" data-do="quick-${q}">${l}</button>`).join('')}</div>`:''}
      ${fieldMode?directoryPanel(directory,s.competitors,signal.watch):choices.length?choices.map((c,i)=>card(c,i)).join(''):`<p>没有匹配的深度样本。试试具体任务词，如“市场调研”。</p>${marketAPI?btn('fielddb','在 YC 与 a16z 中查找','wide'):''}`}</section>
      <div><aside>${title('待核对',`<small>${s.competitors.length} / 3</small>`)}${s.competitors.length?s.competitors.map((c,i)=>card(c,i,true)).join(''):'<p>添加候选后，比较它们服务的任务、资料日期和来源。链接只在点击时打开。</p>'}
      <p>${h(factReview(s.competitors))}</p>${s.competitors.length&&!preview.blocked?btn('quote','带入免费预览与报价','primary wide','arrow'):''}${btn('tool-8','查看证据缺口','link','arrow')}</aside>${section('需要核实',[83,85,89])}</div></div>`
  }
  function review(){
    const o=offer(s,m.volume),t=timing(m.timing)
    return `<div class="layout"><div><section>${title('与上期对照',btn('next','开始下期','quiet','add'))}
      <table><thead><tr><th>同批机构</th><th>上期</th><th>本期</th></tr></thead><tbody>
      ${['trials','activated','paid','delivered','rate'].map(k=>`<tr><td>${counts[k]||'试用转实付'}</td>${[s.previous||{},s].map(v=>`<td>${k==='rate'?percent(v.paid,v.trials):num(v[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <details><summary>查看输入依据</summary><div class="paper">${h(provenance(s))}</div></details>
      ${line(67)}${line(68)}${line(18)}<p>${h(m.log||'记录哪项假设被支持或被推翻，复盘时只调整一个变量。')}</p>
      <div class="row">${btn('log','记录结果','quiet','edit')}${btn('export','导出本期','quiet','down')}</div>
      ${m.history.length?`<details><summary>过往复盘 · ${m.history.length} 期</summary>${m.history.map(r=>`<article><b>${h(r.date)}　${h(r.title)}</b><p>完成 ${num(r.done)} 项　实付 ${num(r.paid)} / ${num(r.trials)}</p><p>${h(r.log||'暂无记录')}</p></article>`).join('')}</details>`:''}</section>
      <section>${title('本期对照实验',btn('experiment','录入两组','quiet','edit'))}<p>${h(testReadout(m.experiment||{})?.text||'分别填写原流程和改动组的试用与实付机构数。两组只改一个变量，试用全部结束后再比较。')}</p>${line(70)}</section>
      <section>${title('用同一任务验证节时',btn('time','两次计时','quiet','edit'))}
      <p>${t?`两次分别净省 ${t.minutes.join('、')} 分钟。用较少的一次乘以月频次，得到 ${num(t.net)} 分钟，按非负整小时计 ${t.hours} 小时。`:'比较原流程和新流程，把核查与返工计入新流程。先确认成果质量相同。'}</p>
      ${m.volume<=24?line(92)+line(95):'<p>当前按 Studio 用量预估。执行工具中的 Team 演算仅供小规模用量对照。</p>'}</section></div>
      <div>${preview.blocked?blurb():`<aside><small>用量估算 · 非正式报价</small><h2>${o.plan}　$${num(o.monthly)} / 月</h2><p>${h(o.advice)}</p>
      ${o.breakEven?`<strong>每月需净省至少 ${Math.ceil(o.breakEven*60)} 分钟</strong>`:''}
      <p>单账户 · ${m.volume} 次 / 日需求，含重试。先免费预览 3 家出处并保存需求，付款确认后云端自动生成简报并通知领取。</p>${btn('quote','核对用量与免费预览','primary wide','arrow')}${btn('sample','预览本案成果','link','link')}
      <details><summary>与开源自建及传统年框库对照</summary>
      <p><b>开源目录与自建爬虫</b>（yc-oss / Crawl4AI）：零软件费，但需自行维护反爬、排雷同名异构公司并逐条核验融资、估值、收入与真实客户出处。</p>
      <p><b>传统创投数据库</b>（$12,000+ / 年）：侧重基金全量年框，缺少针对具体业务任务的两周买方对照实验表。</p>
      <p><b>Global Startup ${o.plan}</b>（$${num(o.monthly)} / 月）：按月灵活订阅、随时可取消，覆盖 YC 与 a16z 十倍多维证据及同单自动交付决策简报。</p></details>
      <details><summary>2027 百万美金（$1M ARR）阶梯拆解 · 规划试算</summary>
      <p><b>按月面价目标（$83,334 MRR）</b>：${Number.isFinite(s.price)&&s.price>0?`按你填写的单客月价 $${num(s.price)} 试算，年末需约 ${num(Math.ceil(83334/s.price))} 家在付客户`:'例如 260 个 $199/月标准席位 + 22 个 $1,490/月机构席位（合计 $84,520 MRR）'}。</p>
      <p><b>首购与合格试用阶梯</b>：${!m.demo&&s.trials>0&&s.paid>0?`按你当前实付率 ${percent(s.paid,s.trials)} 折算，每新增 10 家实付客户需约 ${num(Math.ceil(10/(s.paid/s.trials)))} 家同口径合格试用（未扣流失与退款，仅供本机试算）`:'先用真实样本拿到首单并验证月度留存与高阶席位升级，再按实测转化率反推每月合格试用缺口'}。</p></details>
      <details><summary>十大无骚扰高意向 GTM 曝光与转化自检清单</summary>
      <p><b>曝光五引擎</b>：① 部署 <code>llms.txt</code> 与结构化基准 JSON 供 AI 搜索引用；② 按具体采购痛点建双语垂直对比页并附 CSV 表；③ 消除外语访客跳出缺口；④ 全站补齐 1200×630 暗社交 OG 预览卡；⑤ 提供已核实企业引用摘要与徽章驱动口碑回链。</p>
      <p><b>转化五闭环</b>：⑥ 免费对比与收藏工具一键桥接付费简报；⑦ 为推荐人自动生成发给 CFO/主管的预算立项请示单；⑧ 结账页中英双语化并列明交付物与 2 小时回本账；⑨ 未付弃单引导先存问题防裸买；⑩ 用量过半自助平滑升级机构席位。</p></details></aside>`}
      <aside><h3>数据留在此设备</h3><p>未保存时，刷新会清空改动。保存后在此浏览器保留最近 8 期复盘。共享设备请避免保存。</p>${btn('save',m.saved?'删除本地保存':'在本机保存','quiet','save')}</aside></div></div>`
  }
  function render(target=''){
    update()
    main.innerHTML=`<div class="row split head"><div><div class="row"><b class="name">市场开发</b><small class="badge">${m.demo?'示例数据 · 非实绩':'我的项目'}</small></div>
      <p>${h(s.product)}　/　${h(goalOptions[s.goal])}　·　${h(s.today)} 起</p></div>
      <div class="row">${btn('save',m.saved?'已保存至本机':'保存到本机','plain','save')}${btn('edit',m.demo?'编辑示例':'编辑数据','','edit')}${btn('new',m.demo?'换成我的数据':'新项目',m.demo?'dark':'','add')}</div></div>
      <nav aria-label="市场开发">${[0,4,1,5,2,3,6].map(n=>{const [t,i]=tabs[n];return `<button type="button" data-do="tab-${n}" aria-pressed="${n===tab}">${ic(i)}${t}</button>`}).join('')}</nav>
      ${[home,evidence,material,review,
       ()=>radarView(m,signal,{filter,limit,loading,error:feedFailed,offline:!marketAPI,agent:cloudAgent(m,cloud,signal),pinned}),
       ()=>labView(m,preview),()=>profileView(m,cloud,signal)][tab]()}
      <div class="row split foot"><small>${cloud.agent?.enabled?'账户已启用每日研究':'本机分析'} · 不发送消息，不创建订单 · ${m.saved?'本机已保存':'刷新前请先保存或导出'}</small>${btn('reset','清空并回到示例','plain')}</div>`
    if(target)main.querySelector(target)?.focus({preventScroll:true})
  }
  function brief(){
    return [s.product+' · 市场开发 · '+(m.demo?'虚构示例，非实绩':'内部草稿'),s.today+' 至 '+due(s)+' 复核',s.audience,s.pain,
      '同批试用 / 首次完成 / 实付 / 交付　'+[s.trials,s.activated,s.paid,s.delivered].map(num).join(' / '),
      provenance(s),testReadout(m.experiment||{})?.text||'尚未记录两组对照数据',
      '优先事项　'+plan.title,get(11).detail,plan.proof,
      ...[signal.top?(plan.change?'本周核查　':'稍后核查　')+signal.top.name+' · '+signal.top.field+' · '+signal.top.action+' '+signal.top.source:'',
        plan.baseline?'核实摘要　'+plan.baseline.name+' · '+plan.baseline.observed+' → '+plan.baseline.checked+' '+plan.baseline.source:'',
        plan.original?'原计划　'+plan.original:'',
        ...((m.reviews||[]).slice(0,3).map(x=>x.day+' · '+x.name+' · '+x.result+' · '+x.note)),
        lab.decision?'实验复核　'+lab.decision:''].filter(Boolean),
      ...actions.map(id=>(m.done.includes(id)?'✓ ':'□ ')+get(id).title+'\n'+get(id).action),
      '退出条件\n'+get(19).action,'已选公开线索，需核实',factReview(s.competitors),...s.competitors.map(c=>c.name+' · '+(c.observed||'日期未知')+'\n'+safeLink(c.source)+'\n个人观察　'+(c.signal||'待核')),
      '复核记录　'+(m.log||'未填写'),'未经授权不得对外发布。'].join('\n\n')
  }
  const sheetPreview=x=>x.sheet?`<details class="worksheet">
    <summary>展开两组对照表 · CSV 样例</summary>
    <table><thead><tr><th scope="col">记录项</th><th scope="col">对照组</th><th scope="col">实验组</th></tr></thead>
    <tbody><tr><th scope="row">对照与改动</th><td>${h(x.sheet.control)}</td><td>${h(x.sheet.change)}</td></tr>
    ${x.sheet.rows.map(k=>`<tr><th scope="row">${h(k)}</th><td>待测</td><td>待测</td></tr>`).join('')}</tbody></table>
    <small>只展示部分列和建议改动。历史数据不能填作实验结果。正式表格的实测栏留空，需自行记录。</small>
    </details>`:''
  let reviewDraft=null
  modal.addEventListener('close',()=>{reviewDraft=null})
  function sample(carry=null){
    reviewDraft=carry
    const x=preview,r=x.source
    if(x.reason)return pop('sample','先确认研究问题',`<p>${h(x.reason)}</p>${btn('edit','补充输入','primary')}`)
    const price=offer(s,carry?.meta.volume??m.volume)
    const body=`<div class="excerpt" data-case="${x.lane}">
      <div class="row split"><span class="badge">${m.demo?'虚构数据 · 演练':'本机输入 · 待核'} </span><small>${h(s.product)}　/　${x.label}</small></div>
      <h3>${h(x.heading)}</h3>
      ${carry&&carry.text!==preview.question?'<small>此处按原诊断展示。返回后可继续编辑研究问题。</small>':''}
      <div class="evidence"><b>输入事实</b><span>${h(x.fact)}<small>${h(x.basis||'缺观察期或来源，仅按输入演算。')}</small></span>
        <b>待验假设</b><span>${h(x.hypothesis)}</span>
        <b>还缺证据</b><span>${h(x.missing)}</span></div>
      <div class="reference">${r?`<b>公开案例</b>　<a target="_blank" rel="noopener noreferrer" href="${h(r.url)}">${h(r.name)} ${ic('link')}</a><p>${h(r.summary)}</p><p>可借鉴的做法　${h(r.lesson)}</p>
        <small>目录快照 ${h(r.checked||'日期待核')}${r.stale?' · 需复查':''} · 只作类比，不代表最终入选或已证实原因。</small>`:
        '<b>公开资料待核</b><p>目录未匹配到可核对的条目，暂不引用公司案例。</p>'}</div>
      <div class="result">${x.blocked?'':'<small>'+scope(x)+'</small>'}<b>${h(x.artifact)}</b><p>${h(x.action)}</p><p><b>复核条件　</b>${h(x.measure)}</p>${sheetPreview(x)}</div>
      ${x.blocked?'<p>先处理交付，此处不引导购买。</p>':`<div class="compare">
        <p><b>免费预览</b>　核对三家候选与来源，证据不足不报价。</p>
        <p><b>${price.plan} $${num(price.monthly)} / 月</b>　单账户。完整简报含两周实验、调整条件和三家公司复核表。${x.sheet?'匹配当前试用问题时，另附两组对照表。':''}</p>
        <small>本页按输入演示。以正式预览为准，订阅需另行确认。</small></div>`}
    </div><div class="row bottom">${btn('edit','调整输入')}${x.blocked?btn('close','返回核对','primary'):btn('quote','核对我的研究问题','primary','arrow')}</div>`
    pop('sample',x.blocked?'交付核对':'本案成果预览',body)
  }
  function quote(){
    if(preview.blocked)return sample()
    const proposed=modal.open&&mode==='sample'&&reviewDraft?reviewDraft:question
    reviewDraft=null
    const restored=restorePreview(proposed?.meta,s,companies)
    const useDraft=restored&&proposed.base===restored.view.question&&safeDraft(proposed.text,restored.volume)
    const draft=useDraft?proposed.text:preview.question
    const volume=useDraft?restored.volume:m.volume
    const block=`<div class="offerhead"><small>${scope(preview)}</small><b>${h(preview.artifact)}</b><p>${h(preview.missing)}</p>${btn('sample','查看依据和实验节选','quiet')}</div>
      <p>${onQuote?'仅带入下方问题和用量，下一页需另行提交。切换身份前请导出未保存的工作区。':'离线版只支持手动复制。打开官网后自行粘贴，不会自动提交。'}请检查文本，勿填私密数字。</p>
      <label>带到简报的问题<textarea name="question" rows="5" maxlength="600" required>${h(draft)}</textarea></label>
      <small id="edited" role="note"></small>
      ${elt('volume','每天深度分析尝试次数 · 含重试',volume,'number')}
      <div id="terms" aria-live="polite"></div>${!onQuote?`<div class="row">${btn('question','复制问题','primary','copy')}<a href="https://global-startup.org/#briefs" target="_blank" rel="noopener noreferrer">打开官网简报页 ${ic('link')}</a></div>`:''}`
    pop('quote','免费预览与报价',block,onQuote?'带到预览表单':'保存本页用量')
    const input=modal.querySelector('[name=volume]'),q=modal.querySelector('textarea')
    const change=()=>{
      const wanted=asNumber(input.value),x=offer(s,wanted)
      modal.querySelector('#terms').innerHTML=`<h3>${x.eligible?x.plan+' · $'+num(x.monthly)+' / 月':'请填 1–240 的整数'}</h3>
        ${x.eligible?`<p>免费核对三家候选 · 单账户每天 ${x.plan==='Team'?24:240} 次尝试，含重试。订阅另行确认，按月自动续费，可取消。</p>`:''}
        ${!onQuote&&x.eligible?`<p id="manual"><b>官网还需手填每天 ${wanted} 次。</b>复制只包括问题，请在报价前核对用量和套餐。</p>`:''}
        <details><summary>领取期限、重试与订阅详情</summary><p>${h(x.summary)}</p></details>
        <p>${m.demo?'本次仅为演练。只查一次时，先用免费预览。若每周都要决定改哪一步，再用自己的数据评估月费。':h(x.advice)}</p>`
    }
    const editNote=()=>{modal.querySelector('#edited').textContent=q.value.trim()===preview.question?'':'已编辑问题，最终研究方向可能变化。'}
    input.addEventListener('input',change);q.addEventListener('input',editNote);change();editNote()
  }
  function edit(id){
    const next=id==='next',v=id==='new'?blank():{...s}
    if(next){v.periodEnd='';v.recordSource='';v.hours=null}
    if(next)for(const k of Object.keys(counts))if(k!=='target')v[k]=null
    pop(id,next?'归档本期，开启下期':id==='new'?'用自己的数据开始':'编辑项目',form(v),next?'归档并开始':'生成行动计划')
    modal.querySelector('input').focus()
  }
  async function copyText(v){
    try{await navigator.clipboard.writeText(v);if(modal.open)warn('已复制');else tell('已复制')}
    catch{if(modal.open){modal.querySelector('textarea')?.select();warn('请手动复制选中的文字。')}else pop('manual','复制内容',`<textarea readonly rows="8">${h(v)}</textarea>`)}
  }
  function removeSaved(){
    try{if(localStorage.getItem(key)!==revision){tell('记录已有更新，请先刷新。');return false}localStorage.removeItem(key);revision=null;return true}
    catch{tell('未能删除，请检查浏览器存储权限。');return false}
  }
  function guard(){
    if(get(45).status!=='risk')return true
    pop('risk','请先移除敏感信息',`<p>${h(get(45).detail)}</p>${btn('edit','编辑数据') }`)
    return false
  }

  function persist(){
    if(!m.saved&&!guard())return
    if(m.saved){
      if(!confirm('删除此身份在本浏览器保存的市场开发数据？本页继续保留，刷新后清空。')||!removeSaved())return
      m.saved=false
    }else{
      if(!confirm('在此浏览器保存并持续更新项目、观察和最近 8 期复盘？本地文件不加密，共享设备请取消。'))return
      m.saved=true
    }
    commit();render()
  }
  function showTime(){
    const f=m.timing
    pop('time','两次同题计时',`<p>输入分钟数。原流程含核查，新流程和后续核查分开。按较少的一次净节时估算月度收益，覆盖原先填写的整小时。</p>${[1,2].map(i=>`<h3>第 ${i} 次</h3>${fields({['old'+i]:'原流程总计',['new'+i]:'新流程操作',['check'+i]:'新流程核验与返工'},f)}`).join('')}
      ${fields({frequency:'每月同类任务次数',hourlyRate:'时薪 · 美元'}, {...f,hourlyRate:s.hourlyRate})}
      <label class="row"><input type="checkbox" name="equivalent" required>两次对照均达到相同的交付质量</label>`,'复算节时')
  }
  // Public data never carries account input. No metrics, lab records or drafts
  // are sent to either private endpoint. An account change invalidates callbacks.
  function restoreAccount(){
    closeFields()
    if(!cloud.profile?.profile||!live())return
    m=fresh(false)
    Object.assign(m.s,publicProfile(cloud.profile.profile),{today:isoDate()})
    const watch=cloud.agent?.watch||[]
    m.watch=watch.slice(0,3).map(id=>({id,name:digest?.changes?.find(x=>x.id===id)?.name||companies.find(c=>c.slug===id)?.name||cloud.agent.history?.find(x=>x.id===id)?.name||id}))
    question=opened=null;query='';filter='all';tab=group=0
    commit()
  }
  async function sync(){
    if(!marketAPI||cloud.busy||!live())return
    const ticket=++generation
    loading=cloud.busy=true
    const call=path=>Promise.resolve().then(()=>marketAPI(path)).catch(()=>null)
    const [data,p,a]=await Promise.all([call('market-digest'),account?call('market-profile'):null,account?call('market-agent'):null])
    if(!live()||ticket!==generation)return
    loading=cloud.busy=false
    digest=data;feedFailed=!data
    cloud.profile=account&&p?.actor===account?p:null
    cloud.agent=verifiedConfig(account,cloud.profile,a)
    if(initial&&m.demo&&!m.saved&&!modal.open&&tab===0&&cloud.profile?.profile)restoreAccount()
    initial=false
    if(!modal.open&&!main.querySelector('input:focus'))render()
  }
  let requestDraft
  function openCloud(op){
    if(cloud.busy)return tell('正在核对账户，请稍后。')
    if(!account||!marketAPI)return
    const form=confirmCloud(op,m,cloud,signal)
    if(!form)return tell('请重新读取画像和授权范围。')
    const profile=op==='publish'||op==='erase'
    const body={actor:account,consent:true}
    if(profile||op==='enable')body.revision=cloud.profile.revision
    if(!profile)body.previous=cloud.agent.revision
    if(op==='enable')body.watch=signal.watch.map(x=>x.id)
    if(op==='publish')body.profile=publicProfile(m.s)
    requestDraft={op,body,profile,method:op==='erase'||op==='disable'?'DELETE':'POST'}
    pop('cloud',form.title,form.body+'<label class="row"><input type="checkbox" required name="approve">我已核对本次操作与范围</label>',form.submit)
  }
  async function submitCloud(){
    const intent=requestDraft
    if(!intent||cloud.busy||!live())return
    const ticket=++generation
    cloud.busy=true
    modal.querySelectorAll('button,input').forEach(el=>{el.disabled=true})
    try{
      const reply=await marketAPI(intent.profile?'market-profile':'market-agent',intent.body,intent.method)
      if(!live()||ticket!==generation)return
      if(reply?.actor!==account)throw Error('changed')
      if(intent.profile){
        cloud.profile=reply
        cloud.agent={actor:account,enabled:false,watch:[],history:[],revision:null}
      }else {
        cloud.agent=verifiedConfig(account,cloud.profile,reply)
        if(!cloud.agent)throw Error('scope')
      }
      requestDraft=null;cloud.busy=false
      if(mode==='cloud')modal.close()
      render()
      tell(({publish:'账户画像已保存',erase:'账户画像已删除',enable:'每日研究已授权，等待云端任务',disable:'已停止云端研究并删除记录'})[intent.op])
    }catch(e){
      if(!live()||ticket!==generation)return
      const message=e.status===400?e.message:'暂无法确认本次操作。请先刷新账户状态，再决定是否重试。'
      if(mode==='cloud'&&modal.open){
        modal.querySelectorAll('button[type=button]').forEach(el=>{el.disabled=false})
        warn(message)
      }else tell(message)
    }finally{
      if(live()&&ticket===generation)cloud.busy=false
    }
  }
  modal.addEventListener('cancel',e=>{if(mode==='cloud'&&cloud.busy)e.preventDefault()})
  modal.addEventListener('close',()=>{if(!modal.open&&mode==='cloud')requestDraft=null})
  function changeWatch(list){
    m.watch=list
    commit();render()
    if(cloud.agent?.enabled)tell('仅修改本机关注。云端仍按原授权运行，可在「市场情报」更新或停止。')
    else if(tab===1)tell('已更新本机关注。去「市场情报」查看，未开启云端监测。')
  }

  function currentChange(item){
    return item&&readRadar().rows.find(x=>x.key===item.key&&!m.closed?.includes(x.key)&&
      ['name','previousChecked','before','after','previousSource','source','category'].every(k=>item[k]===x[k]))
  }
  function assess(item){
    assessing=currentChange(item)
    if(!assessing){render();return tell('本条变化已更新、过期或已复核，请重新查看市场情报。')}
    const x=assessing
    const point=(time,link,label,value)=>`<div><small>${new Date(time*1000).toISOString().slice(0,10)}　${signal.demo?'演练':reference(link,label)}</small><strong>${h(value)}</strong></div>`
    return pop('assess','复核竞争变化',`<p>${h(x.name)} · ${h(x.field)} · ${h(x.provenance)}<br>日期为 UTC 资料核对日，事件发生时间待核。</p>
      <div class="shift-values">${point(x.previousChecked,x.previousSource,'上期来源',x.before)}${point(x.checked,x.source,'本期来源',x.after)}</div>
      <p>${h(x.action)}</p>
      ${select('result','对本期决策的影响','',{'':'请选择',accept:'改变实验方向',keep:'保持原方向',wait:'证据不足'})}
      <label>依据和下一步（选择改变方向时，写明下次只改哪一项）<textarea name="note" rows="4" minlength="2" maxlength="160" required></textarea></label><small>仅在本机记录去标识的观察。已有实验保留原设定。</small>`,'保存复核')
  }

  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-do]')
    if(!b||!active())return
    const [op,v]=b.dataset.do.split('-'),n=Number(v),selector=`[data-do="${b.dataset.do}"]`
    initial=false
    if(op==='fielddb'||op==='coredb'){
      if(op==='fielddb'&&directory.busy==='loading')return
      query=main.querySelector('.find input')?.value.trim()||query
      closeFields()
      if(op==='coredb')return render('.find input')
      if(!directory.index||directory.expires<=Date.now())return void lookupCompany()
      fieldMode=true;fieldQuery();return render('.find input')
    }
    if(op==='nextfield'){directory.limit+=8;return render()}
    if(['inspect','comparefield','watchfield','peerfield'].includes(op)){
      if(!fieldMode||tab!==1||directory.busy&&['peerfield','inspect'].includes(op))return
      const row=directory.results[n]
      if(!row)return
      if(op==='inspect')return void lookupCompany(row)
      const detail=directory.loaded.get(row.id)
      if(!detail||detail.until*1000<=Date.now()||directory.expires<=Date.now()){
        directory.loaded.clear();render();return tell('资料需要重新核对，请再次打开证据。')
      }
      if(op==='peerfield'){
        const peer=detail.peers[Number(b.dataset.do.split('-')[2])]
        if(!peer)return
        query=peer.name
        fieldQuery()
        const linked=directory.results.find(x=>x.id===peer.id)
        if(!linked){render();return tell('未核对到同一家公司，请勿只凭名称合并。')}
        directory.results=[linked,...directory.results.filter(x=>x!==linked)]
        directory.loaded.delete(linked.id)
        return void lookupCompany(linked)
      }
      if(op==='watchfield'){
        if(signal.watch.some(x=>x.id===row.id))return changeWatch(signal.watch.filter(x=>x.id!==row.id))
        if(signal.watch.length>=3)return tell('最多同时关注三家，请先移除一家。')
        return changeWatch([...signal.watch,{id:row.id,name:row.name}])
      }
      if(s.competitors.some(x=>x.slug===row.id))return tell('这家公司已在对比中。')
      if(s.competitors.length>=3)return tell('最多同时比较 3 家，请先移除一家。')
      m.s.competitors.push({...detail.candidate,signal:''})
      commit();render();tell('已按公司编号加入对比。请核对是否服务同一人群。')
      if(window.matchMedia('(max-width:880px)').matches)main.querySelector('.research aside').scrollIntoView({block:'start'})
      return
    }
    if(op==='sync'||op==='refresh')return void sync()
    if(op==='sign')return login?.()
    if(['publish','erase','enable','disable'].includes(op))return openCloud(op)
    if(op==='restore'){
      if(!cloud.profile?.profile||cloud.busy)return
      if(!confirm('载入账户画像会替换当前本机项目，清除旧实验及复盘。请先导出需要的记录。继续吗？'))return
      if(m.saved&&!removeSaved())return
      restoreAccount();render();return
    }
    if(op==='filter'){filter=v;limit=6;return render(selector)}
    if(op==='more'){limit+=6;return render()}
    if(op==='radwatch'||op==='candidate'){
      const x=op==='radwatch'?signal.rows[n]:{id:choices[n]?.slug,name:choices[n]?.name}
      if(!x||!/^[\w:-]{1,142}$/.test(x.id||''))return
      if(signal.watch.some(w=>w.id===x.id))return changeWatch(signal.watch.filter(w=>w.id!==x.id))
      if(signal.watch.length>=3)return tell('最多同时关注三家，请先移除一家。')
      return changeWatch([...signal.watch,{id:x.id,name:x.name}])
    }
    if(op==='unwatch')return changeWatch(signal.watch.filter((w,i)=>i!==n))
    if(op==='autofocus'){
      if(!m.autoReview&&!confirm('允许自动优先核查已关注的公开变化？仅在工作台打开时排序，已有实验与交付优先。不会对外执行。'))return
      m.autoReview=!m.autoReview
      commit();render();return
    }
    if(op==='priority'){
      const x=signal.rows[n]
      if(!x)return
      m.priority=m.priority===x.key?null:x.key
      commit();render(selector)
      tell(m.priority?'已排入核查清单，交付与在途实验优先。':'已取消手动优先核查。')
      return
    }
    if(op==='baseline'){
      const x=pinned[n]
      if(!x?.changed||!confirm('采用本次摘要会撤销旧的替代关系判断。请先核对来源。继续吗？'))return
      Object.assign(m.s.competitors[n],{summary:x.after,observed:x.checked,signal:'',reviewed:'',checkedAt:''})
      commit();render();return
    }
    if(op==='assess')return assess(signal.rows[n])
    if(op==='lab'){
      const f=labForm(v,m,preview)
      if(!f)return tell('请核对实验状态和当前画像。')
      return pop('lab-'+v,f.title,f.html,f.submit)
    }

    if(op==='close')return modal.close()
    if(['new','edit','next'].includes(op))return edit(op)
    if(op==='sample'){
      if(modal.open&&mode==='quote'){
        const q=modal.querySelector('textarea').value.trim()
        const volume=asNumber(modal.querySelector('[name=volume]').value)
        if(!safeDraft(q,volume))return warn('请先核对问题与用量。可关闭此窗口放弃编辑。')
        return sample({text:q,base:preview.question,meta:previewMeta(preview,volume)})
      }
      return sample()
    }
    if(op==='quote')return quote()
    if(op==='quick'){
      query=b.dataset.do.slice(6)
      if(fieldMode&&directory.index&&directory.expires>Date.now()){
        fieldTicket++;directory.busy=directory.error='';fieldQuery();render('.find input');return
      }
      return void lookupCompany()
    }
    if(op==='question'){
      const q=modal.querySelector('textarea').value.trim()
      return !preview.blocked&&safeDraft(q,asNumber(modal.querySelector('[name=volume]').value))?copyText(q):warn('请核对用量和问题，去除联系方式、链接、密钥、收益承诺或地域估值限制。用户研究和采购选型需分开提问。')
    }
    if(op==='experiment'){
      const f=m.experiment||{}
      return pop('experiment','对比一个改动',`<p>只填两个互不重叠的批次。结束前不反复查看以判胜。这里不产生流量或改变线上页面。</p>
        ${fields({control:'原流程 · 结束试用',controlPaid:'原流程 · 实付',changed:'改动组 · 结束试用',changedPaid:'改动组 · 实付'},f)}
        <label class="row"><input type="checkbox" name="random" ${f.random?'checked':''}>事前确定截止点，独立随机分组，窗口和口径一致</label>
        <label class="row"><input type="checkbox" name="issue" ${f.issue?'checked':''}>发现交付或使用质量异常</label>
        <p>随机分组时用两组 Wilson 区间估算差值的 Newcombe 区间。小样本和事后挑选的指标仍需谨慎解释。</p>`,'比较结果')
    }
    if(op==='time')return showTime()
    if(op==='save')return persist()
    if(op==='start'){
      if(plan.change)return assess(plan.change)
      if(plan.baseline){
        const index=plan.baseline.index
        tab=4;filter='all';limit=6;render()
        const entry=main.querySelector(`[data-do="baseline-${index}"]`)
        entry?.focus();entry?.closest('article')?.scrollIntoView({block:'center'})
        return
      }
      const id=actions.find(i=>!m.done.includes(i))
      if(id){
        const el=main.querySelector(`[data-item="${id}"]`)
        el.open=true;el.querySelector('summary').focus();el.scrollIntoView({block:'center'})
        return
      }
      tab=3;render();return
    }
    if(op==='copy')return guard()&&copyText(get(n).title+'\n'+get(n).detail+'\n'+get(n).action)
    if(op==='export')return guard()&&download('Global-Startup-'+s.today+'.txt',brief())
    if(op==='calendar'){
      const date=due(s).replaceAll('-','')
      const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z')
      return download('Global-Startup-review.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Global Startup//Review//ZH','BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@global-startup.org','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+date,'SUMMARY:Global Startup 市场实验复核','END:VEVENT','END:VCALENDAR',''].join('\r\n'),'text/calendar')
    }
    if(op==='log'||op==='signal')return pop(op,op==='log'?'记录本期结论':'记录个人观察',`<p>仅写去标识的结论。不要包含联系方式、交易明细或内部文件。</p>
      <input type="hidden" name="index" value="${n}"><label>${op==='log'?'哪项假设被推翻？下次只改什么？':'有哪些证据支持或反驳它是直接竞品？'}<textarea name="text" maxlength="450" rows="5">${h(op==='log'?m.log:s.competitors[n].signal)}</textarea></label>${op==='signal'?select('reviewed','原始资料是否支持直接替代',s.competitors[n].reviewed||'',{'':'尚未核实',supports:'支持 · 已阅读原文',against:'反驳 · 已阅读原文'}):''}`,'更新记录')
    opened=null
    if(op==='tab'){if(n!==1)closeFields();tab=n;note.textContent='';if(n===4){filter='all';limit=6}}
    if(op==='tool'){closeFields();group=n;tab=2}
    if(op==='reset'){
      if(!confirm('删除本机项目与复盘，恢复虚构示例？云端画像及授权不受影响。')||(m.saved&&!removeSaved()))return
      closeFields();m=fresh();query='';question=null;tab=group=0
    }
    if(op==='pin'||op==='done'){
      const a=op==='pin'?m.pins:m.done
      if(a.includes(n))a.splice(a.indexOf(n),1)
      else a.push(n)
      if(op==='pin')tell(m.pins.includes(n)?'已加入本周行动':'已移出本周行动')
      opened=n
    }
    if(op==='pick'){
      if(s.competitors.length>=3)return tell('最多同时比较 3 家，请先移除一家。')
      m.s.competitors.push({...choices[n],signal:''})
      tell('已加入，来源和日期仍需核对。')
    }
    if(op==='remove')m.s.competitors.splice(n,1)
    if(!['tab','tool'].includes(op))commit()
    render(op==='tab'?'nav '+selector:selector)
    if(op==='tool'||op==='tab')main.querySelector('nav').scrollIntoView({block:'nearest'})
    if(op==='pick'&&window.matchMedia('(max-width:880px)').matches)main.querySelector('.research aside').scrollIntoView({block:'start'})
  })
  root.addEventListener('submit',e=>{
    e.preventDefault()
    if(!active())return
    const d=Object.fromEntries(new FormData(e.target))
    if(e.target.matches('.find')){
      query=d.term.trim()
      if(fieldMode){
        if(directory.busy==='loading')return
        if(!directory.index||directory.expires<=Date.now())return void lookupCompany()
        fieldTicket++;directory.busy=directory.error='';fieldQuery()
      }
      render('.find input');return
    }
    if(mode==='cloud'){
      if(d.approve==='on')void submitCloud()
      return
    }
    if(mode==='assess'){
      if(!assessing||!['accept','keep','wait'].includes(d.result)||d.note.trim().length<2||
        /[@<>]|https?:|(?:密码|token|密钥)\s*[:：=]|(?:\d[ -]*){10}/i.test(d.note))return warn('请选择判断，并填写不含联系方式的复核依据。')
      if(!currentChange(assessing))return warn('当前记录已更新或过期，请刷新情报。')
      const result=({accept:'改变实验方向',keep:'保持原方向',wait:'证据不足'})[d.result]
      m.reviews=[{day:isoDate(),name:assessing.name,source:assessing.source,key:assessing.key,result,note:d.note.trim(),lane:preview.lane,kind:d.result},...(m.reviews||[])].slice(0,20)
      if(d.result!=='wait'){
        m.closed=[assessing.key,...(m.closed||[])].slice(0,60)
        if(m.priority===assessing.key)m.priority=null
      }
      assessing=null;modal.close();commit();render(tab===0?'[data-do="start"]':'nav [data-do="tab-4"]')
      return
    }
    if(mode?.startsWith('lab-')){
      const result=applyLab(mode.slice(4),d,m,preview)
      if(result?.error)return warn(result.error)
      modal.close();commit();render()
      if(result?.message)tell(result.message)
      return
    }

    if(mode==='quote'){
      const q=d.question.trim(),volume=asNumber(d.volume)
      if(preview.blocked||!safeDraft(q,volume))return warn('问题需 10–600 字，请去除联系方式、链接、密钥、收益承诺或地域估值限制，并填写 1–240 的整数次数。用户研究和采购选型需分开提问。')
      if(onQuote&&!onQuote(q,volume))return
      question={text:q,base:preview.question,meta:previewMeta(preview,volume)};m.volume=volume;commit();modal.close();render()
      return
    }
    if(['signal','log'].includes(mode)&&/[@]|https?:|(?:密码|账号|密钥|电话|token)\s*[：:=]|\d{10,}/i.test(d.text))return warn('请只记录去标识的结论，移除联系方式、链接、凭据和长编号。')
    if(mode==='signal'){
      if(d.reviewed&&!d.text.trim())return warn('请注明原始资料里支持或反驳这项判断的具体依据。')
      Object.assign(m.s.competitors[Number(d.index)],{signal:d.text.trim(),reviewed:d.reviewed,checkedAt:d.reviewed?isoDate():''})
    }
    if(mode==='experiment'){
      const exp={control:asNumber(d.control),controlPaid:asNumber(d.controlPaid),changed:asNumber(d.changed),changedPaid:asNumber(d.changedPaid),random:!!d.random,issue:!!d.issue}
      if(!testReadout(exp))return warn('请填写四项整数。每组至少 1 家结束试用，实付不能超过该组试用数量。')
      m.experiment=exp;tab=3
    }
    if(mode==='log')m.log=d.text.trim()
    if(mode==='time'){
      const f=Object.fromEntries(Object.entries(d).map(([k,v])=>[k,asNumber(v)]))
      const t=timing(f)
      if(!t||!f.hourlyRate)return warn('需填写两次完整计时，每栏 0–10000，时薪及月频次须为正数。')
      m.timing=f;m.s.hours=t.hours;m.s.hourlyRate=f.hourlyRate
    }
    if(['new','edit','next'].includes(mode)){
      const next=mode==='next',isNew=mode==='new'
      const data={...d,windowDays:Number(d.windowDays),partners:d.partners.split(/\n/).map(v=>v.trim()).filter(Boolean)}
      for(const k of Object.keys(nums))data[k]=asNumber(d[k])
      for(const k of ['product','audience','pain'])if(!data[k].trim())return warn('请填写产品、使用者和他们遇到的问题。')
      if(data.periodEnd&&data.periodEnd>isoDate())return warn('未结束的试用不能计入本批。请核对最后一天。')
      if(invalid(data))return warn(invalid(data))
      if([data.sector,data.region,data.stage,data.keywords].some(x=>/[<>@]|https?:|(?:密码|token|密钥|api[ _-]?key)\s*[:：=]|(?:\d[ -]*){10}/i.test(x)))return warn('情报关键词和市场信息只能含公开描述。')
      if([data.url,data.rulesUrl].some(u=>u&&!safeLink(u)))return warn('请使用不带登录信息的 HTTPS 公开链接。')
      if(data.recordSource&&evaluate({...data,proof:data.recordSource})[44].status==='risk')return warn('请只填写记录类型，不要包含联系方式。')
      if(evaluate(data)[44].status==='risk')return warn('发现疑似联系方式或凭据，请先删去，只填写公开描述与岗位。')
      const changeScope=!isNew&&!next&&(s.audience.trim()!==data.audience.trim()||s.product.trim()!==data.product.trim())
      const replacing=isNew||next||changeScope
      if(next&&(s.product.trim()!==data.product.trim()||s.audience.trim()!==data.audience.trim()))return warn('跨期对照要保持产品和客户范围一致。不同项目请单独开始。')
      if(isNew&&!m.demo&&!confirm('新项目将替换当前项目和本机复盘，继续吗？'))return
      if(isNew&&m.saved&&!removeSaved())return
      if(changeScope){
        if(!confirm('产品或客群已更换。只沿用公开画像，清除原本机统计、实验、复盘和关注。请在新范围下重新填写数字。账户画像和云端授权不会改变。继续吗？'))return
        if(m.saved&&!removeSaved())return
        const profile=publicProfile(data)
        for(const k of Object.keys(data))delete data[k]
        Object.assign(data,profile)
        m={...fresh(m.demo),s:blank()}
        filter='all';limit=6;tab=group=0
      }
      if(next){
        const changes=(m.reviews||[]).filter(x=>x.day>=s.today).slice(0,3).map(x=>x.name+' · '+x.result+' · '+x.note)
        const outcome=m.lab?.entries?.[0]
        const latest=outcome&&outcome.end>=s.today?[outcome.result,lab.decision].filter(Boolean).join(' · '):''
        m.history.unshift({date:s.today,title:plan.title,done:actions.filter(i=>m.done.includes(i)).length,trials:s.trials,paid:s.paid,log:[m.log,testReadout(m.experiment||{})?.text,latest,...changes].filter(Boolean).join(' · ')})
        m.history=m.history.slice(0,8)
        m.log='';m.done=[];m.experiment=null
        m.s.previous={...Object.fromEntries(Object.keys(counts).map(k=>[k,s[k]??null])),windowDays:s.windowDays,today:s.today,recordSource:s.recordSource,periodEnd:s.periodEnd}
      }
      if(isNew){m=fresh(false);tab=group=0}

      if(!replacing&&[...Object.keys(counts),'product','audience','pain','goal'].some(k=>s[k]!==data[k]))m.done=[]
      if(replacing||data.hours!==s.hours||data.hourlyRate!==s.hourlyRate)m.timing={}
      Object.assign(m.s,data,{today:replacing?isoDate():s.today})
      closeFields();question=null;query='';opened=null
      if(next)tab=0
    }
    modal.close();commit();render()
  })
  try{render()}catch{
    m=fresh();render();tell('本机记录无法读取，已临时打开示例。')
  }
  memory={key,data:m,revision}
  const conflict=e=>{
    if(!active()||!m.saved||(e.key!==key&&e.key!==null)||e.newValue===revision)return
    if(!e.newValue){
      modal.close()
      closeFields();m=fresh();opened=question=null;query='';tab=group=0
      revision=null
      memory={key,data:m,revision}
      render()
      tell('另一页已删除本机记录。本页已清空。')
      return
    }
    m.saved=false;render()
    tell('另一页更新了本机记录。本页暂停自动保存，请导出后刷新。')
  }
  window.addEventListener('storage',conflict)
  if(marketAPI)void sync()
  return {forget,dispose(){stopped=true;generation++;window.removeEventListener('storage',conflict);clearTimeout(timer);modal.close();root.replaceChildren()}}
}
