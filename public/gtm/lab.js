// Workspace-local records. Storage and identity remain the responsibility of desk.js.
import {isoDate,percent,timing,testReadout,safeLink} from './engine.js'

const metrics={
  setup:['七日首项完成率','纳入试用的机构','7 天内完成真实任务','增加一个可编辑示例','实付率下降或只增加了演示操作'],
  value:['试用实付率','试用结束的机构','已实付','同价增加一份交付样例','退款或履约异常增加'],
  tie:['试用实付率','试用结束的机构','已实付','只修复两组复盘中可重复的一个障碍','流失仅转移到后续环节'],
  reach:['合格咨询率','符合纳入规则的独立机构','有明确任务、期限及决策人','只替换一个站内行业案例','咨询量上升但需求不符合条件'],
  retain:['七日复用率','新付费机构','7 天内再次完成真实任务','增加上次设置的复用入口','已到期账户的实付续费率下降']
}
const decisions={adopt:'采用改动',adjust:'调整实验',rollback:'撤回改动',keep:'保持原方案',defer:'暂缓决定'}
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const date=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x
const move=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)
const text=(s,max=160)=>typeof s==='string'&&s.trim().length>=2&&s.length<=max&&!/[@<>]|https?:|(?:密码|账号|密钥|电话|订单号|token|password|api[_-]?key)\s*[:=]|(?:\d[ -]*){10}|\bsk-[a-z0-9_-]{10,}/i.test(s.normalize('NFKC'))
const yes=x=>x==='on'||x===true
function integer(value,min=0,max=10000000){
  const n=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value
  return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null
}
const cents=x=>/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(String(x))?Math.round(Number(x)*100):null
const money=v=>(v<0?'−':'')+'$'+(Math.abs(v)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const rate=x=>/^\d{1,3}(\.\d{1,2})?$/.test(String(x))&&+x>0&&+x<=100?Number(x):null
const btn=(k,title,cls='')=>`<button type="button" data-do="lab-${k}" class="${cls}">${title}</button>`
const input=(k,title,v='',props='type="number" min="0" max="10000000" step="1"')=>`<label>${title}<input name="${k}" value="${h(v)}" ${props} required></label>`
const memo=(k,title,v='')=>input(k,title,v,'type="text" maxlength="160" minlength="2"')
const flag=(k,title)=>`<label class="row"><input type="checkbox" name="${k}">${title}</label>`
const proof=memo('proof','证据摘要 · 仅写去标识的来源和结论')
const error='请填写可核查的去标识记录，不含联系方式、网址、凭据或订单号。'
const choices=Object.entries(decisions).map(([k,t])=>`<option value="${k}">${t}</option>`).join('')
const opKey=k=>String(k).replace(/^lab-/,'')
function available(x){return !x?.blocked&&Object.hasOwn(metrics,x?.lane)}
function sameChange(a,b){
  const clean=x=>String(x).normalize('NFKC').toLowerCase().replace(/[\p{P}\s]/gu,'')
  return clean(a)===clean(b)
}
// Only the latest accepted review for this decision can become a suggestion.
// Reopening a form never consumes it. A locked experiment owns its snapshot.
function proposal(m,lab,lane,today){
  const previous=lab.entries.find(x=>x.lane===lane)
  const shift=previous&&['adopt','rollback','adjust'].includes(previous.decision)
  const control=previous?.decision==='adopt'?previous.change:previous?.controlLabel
  const prior=shift?`上次${decisions[previous.decision]} · ${previous.change}。依据　${previous.proof}。下一步　${previous.next}`:''
  const review=Array.isArray(m.reviews)?m.reviews.find(x=>x?.kind==='accept'&&x.lane===lane):null
  const ready=review&&date(review.day)&&review.day<=today&&review.day>move(today,-7)&&
    (!previous||review.day>=previous.end)&&typeof review.key==='string'&&/^[^<>\s]{1,320}$/.test(review.key)&&
    !lab.entries.some(x=>x.origin?.key===review.key)&&text(review.note,220)&&text(review.name)&&
    (safeLink(review.source)||m.demo&&review.key.startsWith('sample|'))&&
    !(shift&&sameChange(review.note,previous.change))&&!(control&&sameChange(review.note,control))
  const pending=ready?{key:review.key,name:review.name,day:review.day,note:review.note.trim().slice(0,160).replace(/[\uD800-\uDBFF]$/,'')}:null
  const suggested=pending?.note??(shift||control?'':metrics[lane][3])
  const context=[control?'新对照组　'+control: '',prior,pending?`待确认 · ${pending.name} · ${pending.day} 的复核建议　${pending.note}`:''].filter(Boolean).join('\n')
  return {pending,control,suggested,context}
}
function validPlan(x){
  return !!x&&Object.hasOwn(metrics,x.lane)&&date(x.start)&&date(x.review)&&
    x.review>=move(x.start,7)&&integer(x.minimum,1)===x.minimum&&x.minimum>0&&
    rate(x.lift)===x.lift&&x.lift>0&&text(x.change)&&text(x.stop)
}
function validArchive(x){
  if(!validPlan(x)||!date(x.end)||x.end<x.start||!text(x.proof)||!text(x.next)||!Object.hasOwn(decisions,x.decision))return false
  if(x.aborted)return x.decision==='defer'&&!x.cash
  if(x.end<x.review||![x.random,x.closed,x.issue].every(b=>typeof b==='boolean'))return false
  const result=verdict(x,x)
  return !!result&&result.result===x.result&&result.achieved===x.achieved&&(!x.cash||net(x)!==null)
}
function read(m){
  const lab=m.lab
  if(lab==null)return {schema:1,demo:!!m.demo,entries:[],id:0}
  // Unknown versions and a changed data scope must never be merged into totals.
  if(lab.schema!==1||lab.demo!==!!m.demo||!Array.isArray(lab.entries)||lab.entries.length>24||
     !Number.isSafeInteger(lab.id)||lab.id<0||!lab.entries.every(validArchive)||
     (lab.active&&!validPlan(lab.active)))return null
  return lab
}
function baseline(s,lane){
  if(!['tie','value'].includes(lane))return '按新实验的同期对照组核算，历史口径不可直接替代'
  if(!integer(s?.trials,1)||integer(s?.paid)===null||s.paid>s.trials)return '历史实付率待核'
  return `历史输入 ${s.paid}/${s.trials}（${percent(s.paid,s.trials)}），仅供参考`
}
function detail(x){
  return `${x.start} 至 ${x.review} · 每组至少 ${x.minimum} 家 · 目标提高 ${x.lift} 个百分点`
}
function rule(x){
  return `<p>${h(detail(x))}</p><p>${h(x.base)}</p>${x.controlLabel?'<p>新对照组　'+h(x.controlLabel)+'</p>':''}
    ${x.origin?'<p>复核来源　'+h(x.origin.name)+' · '+h(x.origin.day)+'</p>':''}
    <p>实验组仅改一项　${h(x.change)}</p><p>暂停条件　${h(x.stop)}</p>`
}
export function labSummary(m,today=isoDate()){
  const lab=read(m),active=lab?.active,last=lab?.entries[0]
  return {active:!!active,due:!!active&&date(today)&&today>=active.review,
    decision:last?decisions[last.decision]+' · '+last.next:'',
    changes:lab?.entries.filter(x=>['adopt','adjust','rollback'].includes(x.decision)).length??0}
}

// Estimates based on conversion multipliers or hourly rates never enter cash totals.
// Only an independently reconciled increment can be recorded, once per completed trial.
function canValue(x){
  if(!x||!['value','tie'].includes(x.lane)||x.aborted||!x.random||x.issue||!x.closed||!x.achieved)return false
  const result=testReadout(x)
  return !!result&&x.control>=x.minimum&&x.changed>=x.minimum&&result.low*100>=x.lift
}
function net(x){
  if(!canValue(x))return null
  const v=x.cash
  if(!v||!text(v.proof)||!date(v.date)||v.date<x.end||!integer(v.count,1,x.changedPaid)||v.checked!==true||
     ![v.cash,v.refunds,v.cost].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=9999999999)||v.cash<=0||v.refunds>v.cash)return null
  return v.cash-v.refunds-v.cost
}
function verdict(a,f){
  const r=testReadout(f)
  if(!r)return null
  const gap=(f.changedPaid/f.changed-f.controlPaid/f.control)*100
  const enough=Math.min(f.control,f.changed)>=a.minimum
  const caution=f.issue?'已触发暂停条件，先撤回改动并核查。':
    !f.closed?'观察窗口尚未对齐，只保留记录。':
    !f.random?'分组未确认独立随机，只描述差异。':
    !enough?'样本低于预设下限，不选择胜出方案。':
    r.high<0?'结果倾向原方案，建议回退。':
    r.low*100<a.lift?'区间下限未达到预设目标，先保留原方案。':''
  return {achieved:!caution,
    result:`对照组 ${f.controlPaid}/${f.control}，实验组 ${f.changedPaid}/${f.changed}。相差 ${gap.toFixed(2)} 个百分点。`+
      (f.random&&f.closed?`近似 95% 区间为 ${(100*r.low).toFixed(2)} 至 ${(100*r.high).toFixed(2)} 个百分点。`:'')+
      (caution||'达到预设目标，建议小范围复用，继续检查交付成本。')}
}
export function labForm(op,m,preview,today=isoDate()){
  const lab=read(m)
  if(!lab||!date(today))return null
  const a=lab.active,last=lab.entries[0]
  const demo=m.demo?'<p class="badge">合成演练 · 只用于体验，单独记录</p>':''
  const form=(title,html,submit)=>({title,html:demo+`<input type="hidden" name="revision" value="${lab.id}">`+html,submit})
  switch(opKey(op)){
    case 'start':{
      if(a||!available(preview))return null
      const [label,unit,success,,stop]=metrics[preview.lane]
      const p=proposal(m,lab,preview.lane,today)
      return form('预登记增长实验',`<p><b>${label}</b> · ${unit}中，${success}的比例。</p>
        <small>${h(baseline(m.s,preview.lane))}</small>
        ${p.context?'<div class="paper">'+h(p.context)+'</div>':''}
        ${memo('change','实验组唯一改动',p.suggested)}
        ${p.pending?`<input type="hidden" name="reviewKey" value="${h(p.pending.key)}">${flag('confirmReview','已核对复核来源和本次改动，同意用于本轮实验')}`:''}
        <div class="cols">${input('minimum','每组至少多少家',m.demo?40:'','type="number" min="1" max="10000000"')}${input('lift','最低提升 · 百分点',m.demo?3:'','type="number" min="0.01" max="100" step="0.01"')}</div>
        ${memo('stop','什么情况必须暂停',stop)}
        ${input('review','复核日期',m.demo?today:move(today,14),'type="date" min="'+(m.demo?today:move(today,7))+'" max="'+move(today,90)+'"')}
        <p>${m.demo?'示例模拟过去 14 天，可立即复盘。':'今天起登记，7 至 90 天后复核。请按历史基线和最小可接受变化确定样本量。'}保持${p.control?'新对照组':'原流程'}不变。分组前固定条件，到期复核一次。此处不会更改实际客户流程。</p>`,'锁定实验条件')
    }
    case 'stop':return !a?null:form('停止本次实验',`<p>仅记录原因和后续决定，不据此判断效果。</p>${proof}${memo('next','下一步如何处理')}`,'停止并归档')
    case 'finish':{
      if(!a||today<a.review)return null
      const [label,unit,success]=metrics[a.lane]
      return form('复核实验结果',`<p><b>${label}</b> · ${h(detail(a))}</p>
        <small>按独立机构去重，纳入分组后未使用的对象。实测为零填 0，缺记录请稍后再填。</small>
        <div class="cols">${input('control','对照组 · '+unit)}${input('changed','实验组 · '+unit)}${input('controlSuccess','对照组 · '+success)}${input('changedSuccess','实验组 · '+success)}</div>
        ${flag('random','两组独立随机分配，仅变更登记项')}${flag('closed','同一口径，两组均已完成观察')}${flag('issue','发生质量异常或触发暂停条件')}
        <small>预设暂停条件　${h(a.stop)}</small>${proof}
        <label>实际决定<select name="decision" required><option value="">请选择</option>${choices}</select></label>
        ${memo('next','调整依据与下一步')}`,'计算并归档')
    }
    case 'time':return form('两次同题实测',`<p>每次按分钟填写，包含核查、纠错与返工。只合计这两次已完成的任务。</p>
        ${[1,2].map(i=>`<h3>第 ${i} 次</h3><div class="cols">${input('old'+i,'原流程合计')}${input('new'+i,'新流程执行')}</div>${input('check'+i,'新流程核查与返工')}`).join('')}
        ${flag('equivalent','两次均完成同类任务且交付质量相当')}${proof}`,'更新实测节时')
    case 'value':return m.demo||!canValue(last)||last.cash?null:form('核对增量净贡献',`
        <p>仅本轮已对账的增量交易。排除原本会发生的付款、未收款意向和重复计入的交易。没有独立归因依据时保持未知。</p>
        ${input('count','可归因的增量交易机构数')}
        ${['增量实收','其中退款','新增成本，含费用与履约'].map((v,i)=>input(['cash','refunds','cost'][i],v+' · 美元','','type="number" min="0" max="99999999.99" step="0.01"')).join('')}
        ${proof}${flag('checked','已核对去重实收、退款、成本与独立归因凭据')}`,'记录本轮净贡献')
    default:return null
  }
}
export function applyLab(op,d,m,preview,today=isoDate()){
  const lab=read(m)
  if(!lab||!d||!labForm(op,m,preview,today)||integer(d.revision)!==lab.id||today<lab.active?.start)return {error:'实验状态已变化或尚未到期，请重新打开。'}
  const a=lab.active,entries=lab.entries
  const commit=(patch,message)=>{
    m.lab={...lab,...patch,id:lab.id+1}
    return {message}
  }
  const archive=x=>commit({active:null,entries:[x,...entries].slice(0,24)},x.result)
  const key=opKey(op)
  if(key!=='start'&&!text(d.proof))return {error}
  if(key==='start'){
    if(!text(d.change)||!text(d.stop))return {error}
    const minimum=integer(d.minimum,1),lift=rate(d.lift)
    if(!minimum||!lift)return {error:'每组至少 1 家，最低提升填写 0.01 至 100 个百分点。'}
    if(!date(d.review)||d.review<(m.demo?today:move(today,7))||d.review>move(today,90))return {error:'请核对复核日期。'}
    const active={lane:preview.lane,start:m.demo?move(today,-14):today,review:d.review,minimum,lift,stop:d.stop.trim(),change:d.change.trim(),base:baseline(m.s,preview.lane)}
    const p=proposal(m,lab,preview.lane,today)
    if((d.reviewKey||null)!==(p.pending?.key||null))return {error:'复核建议已变化，请重新打开实验。'}
    if(p.pending){
      if(!yes(d.confirmReview))return {error:'请先核对复核来源和可编辑的改动。'}
      active.origin=p.pending
    }
    if(p.control){
      if(sameChange(p.control,active.change))return {error:'实验组必须与已采用的新对照组不同。'}
      active.controlLabel=p.control
    }
    return commit({active},'已锁定条件，到期后可填写实测结果。')
  }
  const proof=d.proof.trim()
  if(key==='time'){
    const f={frequency:1}
    for(const k of ['old1','old2','new1','new2','check1','check2'])f[k]=integer(d[k],0,10000)
    if(!yes(d.equivalent)||!timing(f)||!f.old1||!f.old2)return {error:'需两次同质量计时，每项 0 至 10000 分钟，原流程耗时须大于零。'}
    return commit({time:{...f,proof,date:today}},'已更新两次任务的实际耗时。')
  }
  if(key==='value'){
    const cash={date:today,proof,count:integer(d.count,1),checked:yes(d.checked),cash:cents(d.cash),refunds:cents(d.refunds),cost:cents(d.cost)}
    const x={...entries[0],cash}
    if(net(x)===null)return {error:'请核对独立归因凭据、去重数量及实际金额，退款不得超过实收。'}
    return commit({entries:[x,...entries.slice(1)]},'已记录本轮净贡献，仅供内部复核。')
  }
  if(!text(d.next))return {error}
  const note={...a,proof,next:d.next.trim(),end:today}
  if(key==='stop')return archive({...note,aborted:true,decision:'defer',result:'已停止实验。未比较效果。'})
  if(!Object.hasOwn(decisions,d.decision))return {error:'请明确记录本次实际决定。'}
  const counts={control:integer(d.control,1),changed:integer(d.changed,1),controlPaid:integer(d.controlSuccess),changedPaid:integer(d.changedSuccess),random:yes(d.random),closed:yes(d.closed),issue:yes(d.issue)||preview?.lane==='hold'}
  const result=verdict(a,counts)
  if(!result)return {error:'请按同一口径填入完整人数，每组至少 1 家，成功数不能超过分组总数。'}
  if(d.decision==='adopt'&&!result.achieved)return {error:result.result+' 如实选择保留、调整或暂缓。'}
  return archive({...note,...counts,...result,decision:d.decision})
}

export function labView(m,preview,today=isoDate()){
  const lab=read(m)
  if(!lab||!date(today))return '<section class="lab"><h2>实验记录待核</h2><p>项目范围或记录格式已变化，暂停展示和写入。请恢复原项目后再核对。</p></section>'
  const q=labSummary(m,today),a=lab.active,last=lab.entries[0]
  const latestNet=m.demo?null:net(last)
  const measured=lab.time&&text(lab.time.proof)?timing(lab.time):null
  const minutes=measured?measured.minutes[0]+measured.minutes[1]:null
  const elapsed=minutes===null?'待测':minutes<0?'多用 '+Math.abs(minutes)+' 分钟':minutes+' 分钟'
  const stat=(name,v,note)=>`<div><small>${name}</small><h3>${v}</h3><small>${note}</small></div>`
  const context=!a&&available(preview)?proposal(m,lab,preview.lane,today).context:''
  const live=a?`<div class="lab-current">
        <div class="row split"><h3>${metrics[a.lane][0]}</h3><small class="${q.due?'todo':'info'}">${q.due?'到期复核':'观察中'}</small></div>
        ${rule(a)}
        ${preview?.lane==='hold'?'<p class="risk">存在交付缺口，请先核查，暂停采用新方案。</p>':''}
        <div class="row">${q.due?btn('finish','复核实验结果','primary'):''}${btn('stop','提前停止')}</div></div>`:
      available(preview)?`<div class="lab-current"><h3>${metrics[preview.lane][0]}</h3><p>${h(preview.hypothesis)}</p>
        <div class="paper">${h(context||preview.action)}</div>${btn('start','预登记增长实验','primary')}</div>`:
        `<p>${h(preview?.reason||preview?.action||'请先完善企业画像。')}</p>`
  const history=lab.entries.map(x=>{
    const v=m.demo?null:net(x)
    return `<details class="line"><summary><small>${h(x.end)}</small><b>${metrics[x.lane][0]} · ${decisions[x.decision]}</b></summary>
      ${rule(x)}<p>${h(x.result)}</p><p>依据　${h(x.proof)}</p><div class="paper">下一步　${h(x.next)}</div>
      ${v===null?'':`<p>增量净贡献　${money(v)} · ${x.cash.count} 家。实收 ${money(x.cash.cash)}，退款 ${money(x.cash.refunds)}，新增成本 ${money(x.cash.cost)}。</p><small>${h(x.cash.date)} · ${h(x.cash.proof)} · 自报对账</small>`}
      </details>`
  }).join('')
  return `<div class="lab">
    <section><div class="row split"><h2>增长实验</h2><small class="${m.demo?'badge':'info'}">${m.demo?'虚构演练 · 不计实绩':'本项目 · 用户自报'}</small></div>
      ${live}${last?`<div class="paper">上次复核 · ${h(last.result)}\n${h(q.decision)}</div>`:''}
    </section>
    <section><div class="row split"><h2>客户价值</h2><small>${m.demo?'仅供演练':'内部复核 · 未独立审计'}</small></div>
      <div class="lab-stats">
        ${stat('净节时',elapsed,'最近两次同题实测合计')}
        ${stat('决策变化',last?q.changes+' 次':'待复盘','已归档 '+lab.entries.length+' 次实验')}
        ${stat('上次实验增量净贡献',latestNet===null?'待核':money(latestNet),'实收扣减退款和新增成本')}
      </div>
      <p>节时已扣除核查与返工。采用、调整或撤回各计一次。只有达到预设目标的随机实付实验，另有去重归因凭据时才登记净贡献。</p>
      ${measured?`<small>${h(lab.time.date)} · 两次净省 ${measured.minutes[0]} 和 ${measured.minutes[1]} 分钟 · ${h(lab.time.proof)}</small>`:''}
      <div class="row actions">${btn('time','记录两次耗时')}${!m.demo&&canValue(last)&&!last.cash?btn('value','核对增量净贡献'):''}</div>
    </section>
    ${history?`<section class="lab-list"><div class="row split"><h2>决策记录</h2><small>最近 24 次 · 按复核日排序</small></div>${history}</section>`:''}
  </div>`
}
