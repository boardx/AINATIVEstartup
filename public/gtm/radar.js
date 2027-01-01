import {safeLink} from './engine.js'

// One dated change is evidence about an observation, never an inferred sale.
const text=v=>String(v??'')
export const esc=v=>text(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const stamp=t=>Number.isSafeInteger(t)&&t>0&&t<253402300800?new Date(t*1000).toISOString().slice(0,10):'时间待核'
const labels={yc:'YC 公开目录',speedrun:'a16z Speedrun',investment:'a16z 投资名单',portfolio:'a16z 投资组合',india:'India AI',market:'AI Market Watch',funding:'融资报道',proof:'WorknProof',sample:'虚构市场样本'}
const states={current:'可比较',pending:'等待数据',baseline:'首次基线',stale:'已过期',failed:'更新失败'}
const kinds={
  '业务':['复做相同任务','用同一份公开输入复做两款产品。若输出不可替代，保持原定位。'],
  '客户':['重新核对购买人','先核实双方是否争夺同一笔预算。只有同岗、同任务、同预算才提高竞争优先级。'],
  '现状':['复核替代路径','核实原始公告和产品能否继续使用。目录状态不足以证明退出市场。'],
  '融资':['验证资金用途','查原始公告和产品发布。尚未改变客户选择时，不因融资改价或跟进投入。'],
  '估值':['核实估值口径','先区分投前、投后和二手报价。仅用于核查资本活动，不据此调整市场规模。'],
  '收入':['核对收入口径','确认同币种、同周期和收入定义。自报数字不能代替客户续费证据。'],
  '团队':['核查投入方向','把岗位变化与近期产品发布对照。只有任务重叠时才调整验证顺序。']
}
export function reference(url,caption){
 const href=safeLink(url)
 return href?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(caption)} ↗</a>`:''
}
const normal=s=>text(s).normalize('NFKC').trim().toLowerCase()
const tokens=s=>[...new Set(normal(s).split(/[\s，,、；;]+/u).filter(q=>q.length>=2&&!['ai','b2b','saas'].includes(q)))].slice(0,12)
const goodId=v=>typeof v==='string'&&/^[\w:-]{1,142}$/.test(v)
const fresh=(sec,now)=>Number.isSafeInteger(sec)&&sec<=now&&sec>now-25*3600

export function radar(m,payload,now=Math.floor(Date.now()/1000)){
 const d=payload?.demo&&!m.demo?null:payload
 const watch=(Array.isArray(m.watch)?m.watch:[]).filter(w=>goodId(w?.id)&&typeof w.name==='string').slice(0,3)
 const sources=(Array.isArray(d?.sources)?d.sources:[]).filter(s=>s&&Object.hasOwn(labels,s.feed)&&
   (s.feed!=='sample'||d.demo)).map(s=>({...s,status:s.status==='current'&&!fresh(s.checked,now)?'stale':s.status}))
 const scope=tokens(m.s.keywords),seen=new Set()
 const rows=[]
 for(const x of Array.isArray(d?.changes)?d.changes:[]){
   const src=sources.find(s=>s.feed===x?.feed)
   if(!src||!goodId(x.id)||!Object.hasOwn(kinds,x.category)||!Number.isSafeInteger(x.previousChecked)||x.previousChecked<=0||
     x.previousChecked>=x.checked||!fresh(x.checked,now)||x.checked!==src.checked||x.previousChecked!==src.previousChecked||src.status!=='current'||
     ![x.before,x.after,x.field,x.name].every(t=>typeof t==='string'&&t.trim())||normal(x.before)===normal(x.after)||
     (!d.demo&&(!safeLink(x.source)||!safeLink(x.previousSource))))continue
   const key=[x.feed,x.id,x.checked,encodeURIComponent(x.field)].join('|')
   if(seen.has(key))continue
   seen.add(key)
   const hay=normal([x.name,x.before,x.after,x.field].join(' '))
   const hit=scope.find(w=>hay.includes(w))
   const watched=watch.some(w=>w.id===x.id)
   const candidate=m.s.competitors?.some(c=>c?.reviewed!=='against'&&(!c.publicDirectory||c.slug===x.id)&&normal(c.name)===normal(x.name)&&
     (c.source===x.source||c.source===x.previousSource))
   const [task,action]=kinds[x.category]
   rows.push({...x,key,watched,task,action,match:watched?'正在关注':candidate?'同名同来源':hit?'关键词 · '+hit:'',
     rank:watched?3:candidate?2:hit?1:0})
 }
 rows.sort((a,b)=>b.rank-a.rank||b.checked-a.checked||a.name.localeCompare(b.name))
 const current=sources.filter(s=>s.status==='current').length
 const selected=rows.find(x=>x.key===m.priority)||(m.autoReview&&rows.find(x=>x.watched&&!m.closed?.includes(x.key)))
 const top=selected&&!m.closed?.includes(selected.key)?selected:null
 return {status:d?.status||'unavailable',demo:!!d?.demo,sources,current,rows,watch,top,missing:!!m.priority&&!selected,
   truncated:sources.some(s=>s.truncated),date:stamp(Math.max(0,...sources.map(s=>s.checked||0)))}
}

// Monitor chosen catalogue entries independently of the summary feed. Require
// an exact issuer and a newer dated observation before suggesting a change.
export function comparePinned(pins,catalog,day){
 return pins.map((p,index)=>{
   if(p.publicDirectory)return {index,changed:false,name:p.name,source:p.source,checked:null,observed:p.observed,
     before:p.summary,after:null,text:'每日资料基线 · 仅按同一目录字段监测变化'}
   const matches=catalog.filter(q=>!q.inactiveListing&&normal(q.name)===normal(p.name)&&
     safeLink(q.proof||q.source)===p.source&&(!p.slug||p.slug===q.slug))
   const c=matches.length===1?matches[0]:null
   const valid=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\d$/.test(t)&&t<=day&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString().slice(0,10)===t
   const comparable=!!(c&&safeLink(p.source)&&valid(p.observed)&&valid(c.checked)&&c.checked>p.observed&&
     typeof c.summary==='string'&&c.summary.trim()&&p.summary)
   const changed=comparable&&normal(p.summary)!==normal(c.summary)
   return {index,changed,name:p.name,source:p.source,checked:comparable?c.checked:null,observed:p.observed,
     before:p.summary,after:comparable?c.summary:null,text:changed?'公开摘要有变化':comparable?'后续核对摘要相同':'等待同源新记录'}
 })
}

export function changeCard(x,i,m,synthetic){
 const done=m.closed?.includes(x.key)
 return `<article class="shift">
   <div class="row split"><div class="row"><b>${esc(x.name)}</b><small class="${x.match?'info':'badge'}">${esc(x.match||x.category)}</small></div>
   <button type="button" class="quiet" data-do="radwatch-${i}">${x.watched?'取消关注':'关注变化'}</button></div>
   <p>${esc(x.field)} · ${esc(x.provenance)} · ${esc(labels[x.feed])}</p>
   <div class="shift-values"><div><small>${stamp(x.previousChecked)}　${synthetic?'演练':reference(x.previousSource,'上期')}</small><strong>${esc(x.before)}</strong></div>
   <div><small>${stamp(x.checked)}　${synthetic?'演练':reference(x.source,'本期')}</small><strong>${esc(x.after)}</strong></div></div>
   <p><b>建议</b>　${esc(x.action)}</p>
   <div class="row">${done?'<span class="ok">本条已复核</span>':`<button type="button" class="quiet" data-do="priority-${i}">${m.priority===x.key?'移出优先核查':'本周优先核查'}</button>
   <button type="button" class="link" data-do="assess-${i}">记录复核结论</button>`}</div>
 </article>`
}
export function radarView(m,r,{filter,limit,loading,error,offline,agent,pinned}){
 const match=r.rows.filter(x=>filter==='focus'?x.rank>0:filter==='watch'?x.watched:true)
 const value=!r.sources.length?'待核':r.current+' / '+r.sources.length
 return `<div class="row split"><div><h2>市场情报</h2><p>${r.demo?'虚构演练 · 仅用于体验，从未发生过这些市场事件。':offline?'离线文件不获取新情报。可在示例项目中演练。':'比较同源公开记录。日期为 UTC 核对日，未必是事件发生日。'}</p></div>
 ${offline?'':`<button type="button" data-do="refresh" ${loading?'disabled':''}>${loading?'读取中…':'刷新情报'}</button>`}</div>
 ${error?'<p class="risk">情报暂不可用，已停止根据旧变化调整行动。</p>':''}
 <div class="pulse"><div><small>可比较来源</small><b>${value}</b></div><div><small>本页字段变化</small><b>${r.current?r.rows.length:'待核'}</b></div>
 <div><small>匹配本案</small><b>${r.current?r.rows.filter(x=>x.rank>0).length:'待核'}</b></div><div><small>最近核对</small><b>${r.date}</b></div></div>
 <div class="layout"><div><section><div class="row split"><h2>哪些变化值得查</h2><div class="row filters">${[['all','全部'],['focus','相关'],['watch','关注']].map(([k,label])=>`<button type="button" class="quiet" aria-pressed="${k===filter}" data-do="filter-${k}">${label}</button>`).join('')}</div></div>
 ${r.truncated?'<p>部分来源仅显示精选变化。未出现的公司仍可能有动态。</p>':''}
 ${match.slice(0,limit).map(x=>changeCard(x,r.rows.indexOf(x),m,r.demo)).join('')||
 `<div class="paper">${loading?'正在核对两期记录…':r.current?'本次可比样本中未发现匹配变化。不代表市场没有变化。':'尚无当前可比的两期来源。不会把首次收录或过期资料当作新闻。'}</div>`}
 ${match.length>limit?'<button type="button" data-do="more" class="wide">查看更多变化</button>':''}
 <details><summary>来源状态与覆盖范围</summary><p>每个来源最多展示 20 条变动。首次记录先建基线，缺证和失效时不作推断。</p>${r.sources.map(s=>`<p>${esc(labels[s.feed])} · ${esc(states[s.status]||'待核')} · ${stamp(s.checked)} · 比较 ${esc(s.compared??'未知')} 家 · 显示 ${esc(s.shown??'未知')} 条</p>`).join('')||'没有可核对的来源。'}</details></section>
 ${pinned.length?`<section><h3>已选竞品的公开摘要</h3>${pinned.map(p=>`<article><b>${esc(p.name)}</b><p>${esc(p.text)}　${reference(p.source,'查来源')}</p>${p.changed?`<p>${esc(p.observed)}　${esc(p.before)}</p><p>${esc(p.checked)}　${esc(p.after)}</p><button type="button" data-do="baseline-${p.index}">采用新基线并重核竞品关系</button>`:''}</article>`).join('')}</section>`:''}</div>
 <div><aside><div class="row split"><h3>持续关注</h3><small>${r.watch.length} / 3</small></div>
 ${r.watch.map((x,i)=>`<p class="row split"><b>${esc(x.name)}</b><button type="button" class="quiet" data-do="unwatch-${i}">移除</button></p>`).join('')||'<p>从情报或竞品证据中选择“关注变化”。云端监测需另外启用。</p>'}
 <button type="button" class="quiet" data-do="tab-1">查找竞品</button>
 <p>只有同一家公司具备两期可比资料时才能核查变化。缺少记录时结果为未知。</p>
 <p>关键词　${esc(m.s.keywords||'尚未设置')}</p><button type="button" data-do="edit" class="link">编辑画像与关键词</button>
 <p>${m.autoReview?'工作台打开时，优先核查已关注公司最新变化。':'可授权 Agent 在工作台打开时重排每周核查任务，不改价格、不发消息。'}</p>
 <button type="button" data-do="autofocus" class="wide">${m.autoReview?'关闭本机自动排序':'允许本机自动排序'}</button></aside>
 ${agent}
 <aside><h3>复核记录</h3>${m.reviews?.length?m.reviews.map(x=>`<article><small>${esc(x.day)}　${esc(x.result)}</small><p>${esc(x.name)} · ${esc(x.note)}</p>${reference(x.source,'依据')}</article>`).join(''):'<p>写下变化是否改变了客户的选择，以及推翻判断的证据。</p>'}</aside></div></div>`
}
