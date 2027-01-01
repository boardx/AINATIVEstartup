import {trialStore,routes,stages,decisions,decisionsEn,canReview,localDay} from './decision-store.js'
import {assess,reviewDates,suggestPlan} from './decision-engine.js'
import {interviewGuide} from './decision-interview.js'
import {researchDiff} from './decision-diff.js'
import {decisionText,decisionCalendar} from './decision-export.js'
import {planForm,entryForm} from './decision-forms.js'

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const routeFor=(r,k)=>r.founder.paths.find(p=>p.id===k)
const latest=(log,stage)=>log.entries.findLast(e=>e.stage===stage)
function status(log,en=false){
  const dates=reviewDates(log.plan.start)
  const i=stages.findIndex(k=>!latest(log,k))
  const last=log.entries.at(-1)
  if(last?.safety==='failed')return en?'Guardrail breached · Paused':'触及底线，暂停复核'
  if(last?.decision==='stop')return en?'Stopped':'已选择停止'
  if(last?.decision==='switch')return en?'Switched route':'已选择换路径'
  if(i<0)return en?'All 3 checkpoints logged':'已记录三个阶段'
  return (localDay()>=dates[i]?(en?'Review due':'待复盘'):(en?'Next review':'下次复盘'))+' · '+dates[i]
}
export function reviewIndex(logs,en=false){
  if(!logs.length)return ''
  return `<section class="dj dj-index"><h2>${en?'My Validation Plans':'我的验证计划'}</h2>
    ${logs.map(log=>`<a class="dj-trial-link" href="#review/${esc(log.id)}">
      <div><b>${esc(log.plan.metric)}</b><span>${esc(routeFor(log.report,log.plan.path)?.title)} · ${log.entries.length} ${en?(log.entries.length===1?'entry':'entries'):'条记录'}</span></div>
      <strong>${esc(status(log,en))} →</strong></a>`).join('')}
    <h2>${en?'Strategy Reports':'调研报告'}</h2></section>`
}
function interview(r,key,en=false){
  const g=interviewGuide(r,key,en)
  return `<details class="dj-interview">
    <summary>${en?`Customer Interview Guide <span>${g.questions.length} questions</span>`:`客户访谈提纲 <span>${g.questions.length} 个问题</span>`}</summary>
    <p><b>${en?'Who to interview':'找谁谈'}</b> ${esc(g.who)}</p>
    <ol>${g.questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ol>
    <p><b>${en?'Verify evidence':'核对证据'}</b> ${esc(g.proof)}</p><p><b>${en?'Boundaries':'注意'}</b> ${esc(g.avoid)}</p>
  </details>`
}
const unavailableMarkup=en=>en
  ?'<h1>Validation Plan Not Found</h1><p class="dj-sub">Open this plan in the browser and account profile where it was saved.</p><a href="#history" class="button">Back to Research History</a>'
  :'<h1>未找到这份计划</h1><p class="dj-sub">请在保存时使用的浏览器和账户中打开。</p><a href="#history" class="button">返回研究记录</a>'
function startPage(r,wanted,en=false){
  const id=routes.includes(wanted)?wanted:r.founder.choices?.[0]?.order?.[0]||'service'
  const path=routeFor(r,id)
  if(!path)return unavailableMarkup(en)
  const now=localDay()
  return `<div class="dj-head"><button class="dj-link" data-dj="original">${en?'← Back to report':'← 返回原报告'}</button><a href="#history">${en?'Research History':'研究记录'}</a></div>
    <div class="dj-kicker">${en?'Startup Strategy · Pilot Design':'创业战略 · 试验设计'}</div><h1>${en?'What outcome will validate this route?':'用什么结果验证这条路径？'}</h1>
    <p class="dj-sub">${esc(r.founder.context.task)} · ${en?'Lock thresholds before logging live results.':'先写下判断标准，再记录实际结果。'}</p>
    <div class="dj-options" aria-label="${en?'Select route to validate':'验证哪条路径'}" role="group">
      ${r.founder.paths.map(p=>`<button type="button" data-dj-path="${esc(p.id)}" aria-pressed="${p.id===id}">${esc(p.title)}</button>`).join('')}
    </div><p class="dj-offer">${esc(path.offer)}</p>
    ${interview(r,id,en)}
    ${planForm(r,id,{...suggestPlan(r,id,en),path:id,start:now},now,en)}
    <p class="dj-privacy">${en?'Plans, report snapshots and reviews stay in this browser under the active account or guest profile and survive the 20-report history rotation. Delete before sharing a device; omit personal or confidential data.':'仅在当前浏览器、当前账户或访客的研究记录中保存计划、报告副本和复盘。不会随最近 20 份报告轮换删除。共享设备请主动删除，请勿填写个人信息或保密资料。'}</p>`
}
function checkMarkup(check,en=false){
  if(!check)return ''
  return `<div class="dj-check-result"><b>${esc(check.date)} · ${check.comparable?(en?'Compared with original report':'与原报告对照'):(en?'Comparison unavailable':'暂时无法比较')}</b>
    <p>${esc(check.summary)}</p>${(Array.isArray(check.items)?check.items:[]).map(row=>`<article><b>${esc(row?.title)}</b>
    <p>${esc(row?.detail)}</p>${/^https:\/\/[^/?#\\@\s]+(?:[/?#]|$)/i.test(row?.url)?`<a class="external" href="${esc(row.url)}" target="_blank" rel="noopener noreferrer">${en?'View source ↗':'查看来源 ↗'}</a>`:''}</article>`).join('')}</div>`
}
const safetyZh={clear:'未触及底线',unknown:'未核实',failed:'触及底线'}
const safetyEn={clear:'No guardrail breach',unknown:'Unverified',failed:'Guardrail breached'}
function evidence(log,en=false){
  const sMap=en?safetyEn:safetyZh,dMap=en?decisionsEn:decisions
  return log.entries.slice().reverse().map(e=>{
    const a=assess(log.plan,e,en)
    return `<article class="dj-observed" data-verdict="${esc(a.state)}">
      <div class="dj-result"><span>${en?`Day ${e.stage} · Logged ${esc(e.date)}`:`第 ${e.stage} 天 · 记录于 ${esc(e.date)}`}</span><b>${esc(a.title)}</b></div>
      <p>${esc(a.reason)}${esc(a.next)}</p><div class="dj-numbers">${en?`Sample ${esc(e.n||'—')} · Observed ${esc(e.value||'—')} · ${esc(sMap[e.safety]||'Unverified')} · Your call: ${esc(dMap[e.decision])}`:`样本 ${esc(e.n||'待填')}　实测 ${esc(e.value||'待填')}　${esc(sMap[e.safety]||'未核实')}　你的决定 · ${esc(dMap[e.decision])}`}</div>
      ${e.evidence?`<blockquote>${esc(e.evidence)}</blockquote>`:''}
    </article>`
  }).join('')
}
function activePage(log,stage,en=false){
  const {plan:p,report:r}=log,dates=reviewDates(p.start),path=routeFor(r,p.path)
  const step=path.milestones[stages.indexOf(stage)]
  const last=log.entries.at(-1)
  return `<div class="dj-head"><a href="#history">${en?'← Research History':'← 研究记录'}</a><button class="dj-link" data-dj="original">${en?'View original report':'查看原报告'}</button></div>
    <div class="dj-kicker">${esc(path.title)} · ${en?'Started '+esc(p.start):esc(p.start)+' 开始'}</div>
    <h1>${esc(r.founder.context.task)}</h1>
    <div class="dj-summary"><b>${en?'Hypothesis Under Test':'待验证的假设'}</b><p>${esc(p.assumption)}</p>
      <div><span>${esc(p.metric)}</span><strong>${esc(p.baseline)} → ${p.direction==='up'?(en?'at least':'至少'):(en?'at most':'至多')} ${esc(p.target)}</strong><span>${en?`Min ${esc(p.min)} samples`:`至少 ${esc(p.min)} 个样本`}</span></div></div>
    <div class="dj-head dj-tools"><span>${esc(status(log,en))}</span><div>
      <button type="button" class="button" data-dj="calendar">${en?'Download calendar (.ics)':'下载复盘日历'}</button>
      <button type="button" class="button" data-dj="memo">${en?'Export review memo':'导出复盘备忘'}</button>
    </div></div>
    <p class="dj-privacy">${en?'The calendar file uses generic titles for manual import. The memo contains your evidence notes and decisions — store it securely.':'日历文件使用通用标题，需自行导入日历。备忘包含你的证据与决定，请妥善保管。'}</p>
    ${interview(r,p.path,en)}
    <section id="dj-observations"><h2>${en?'Checkpoint Logs':'试验记录'} <small>${log.entries.length}</small></h2>
    <p class="dj-sub">${en?'Evaluated against your initial thresholds. All numbers are self-reported; hitting a metric does not prove collected revenue. New entries preserve prior logs.':'按你的记录与最初门槛比较。所有数据均为自报，达到指标不能证明已收款。新增记录会保留旧结果。'}</p>
    ${last?evidence(log,en):`<p class="dj-prompt">${en?'No checkpoints logged yet. Pick a stage below to record verifiable outcomes.':'还没有复盘。选一个阶段，记录可核查的结果。'}</p>`}
    </section>
    <section><h2>${en?'Log Checkpoint Review':'记录本次验证'}</h2>
    <div class="dj-options" aria-label="${en?'Select checkpoint stage':'选择复盘阶段'}" role="group">${stages.map((k,i)=>`<button data-dj-stage="${k}" aria-pressed="${k===stage}">${en?`Day ${k}${latest(log,k)?' · Logged':''}`:`第 ${k} 天${latest(log,k)?' · 已记录':''}`}<span>${esc(dates[i])}</span></button>`).join('')}</div>
    <div id="dj-input"><p class="dj-offer">${esc(step.action)}</p><p><b>${en?'Original report gate':'原报告建议'}</b> ${esc(step.gate)}</p>
    ${entryForm(r,log,stage,localDay(),en)}</div></section>
    <section class="dj-recheck"><h2>${en?'Has External Evidence Changed?':'外部证据有变化吗？'}</h2>
    <p>${en?`Re-query the live directory and diff against your ${esc(r.time.slice(0,10))} snapshot. Saves only the latest diff in this browser without altering your original report or thresholds.`:`从当前数据库重新检索，与 ${esc(r.time.slice(0,10))} 的原报告对照。在此浏览器保留最近一次核对结果，原报告和预设门槛不变。`}</p>
    <details><summary>${en?'View original prompt to be re-checked':'查看将重新提交的原问题'}</summary><p>${esc(r.query)}</p></details>
    <p class="dj-privacy">${en?'Submits only your original prompt and focus company. Pilot logs and customer evidence never upload. Uses free rule retrieval without consuming deep quota.':'仅提交原问题和原检索对象。试验、客户反馈和复盘数据不上传。使用免费规则检索，不消耗深度额度。'}</p>
    <button class="button" data-dj="refresh">${en?'Re-check for free':'免费重新核对'}</button><div id="dj-check" role="status">${checkMarkup(log.check,en)}</div></section>
    <div class="dj-head dj-end"><button class="dj-link" data-dj="restart">${en?'Start a new plan (keep this log)':'另建计划，保留原记录'}</button><button data-dj="remove">${en?'Delete this plan':'删除这份计划'}</button></div>
    <p class="dj-privacy">${en?'Stored in this browser only (no cross-device sync). Manage all plans under Research History.':'仅保存在当前浏览器。不能跨设备同步。可在研究记录中管理所有计划。'}</p>`
}
function inputValues(form){
  return Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,String(v).trim()]))
}
function showError(form,message){
  const el=form.querySelector('[data-decision-errors]')
  el.textContent=message
  el.focus()
}
export function reviewWorkspace({key,openReport,go,toast,exportFile,api,isEnglish=()=>false}){
  const store=()=>trialStore(key,undefined,isEnglish())
  function intro(report){
    if(!canReview(report))return ''
    const en=isEnglish()
    const prior=store().list().find(l=>l.report.time===report.time&&l.report.query===report.query)
    return prior?`<a class="button" href="#review/${prior.id}">${en?'View validation plan':'查看验证计划'}</a>`:
      `<button type="button" class="button dj-start" data-start-review>${en?'Build validation plan':'制定验证计划'}</button>`
  }
  function show(root,report,task,param){
    const en=isEnglish()
    const repo=store()
    let log=repo.get(task)
    const current=log?.report||report
    const create=task==='new'&&canReview(current)
    let path=routes.includes(param)?param:current?.founder?.choices?.[0]?.order?.[0]||'service'
    let stage=stages.find(k=>!log||!latest(log,k))||90
    root.innerHTML='<section class="wrap page dj" id="decision-view"></section>'
    const page=root.querySelector('#decision-view')
    const draw=()=>{page.innerHTML=log?activePage(log,stage,en):create?startPage(current,path,en):unavailableMarkup(en)}
    draw()
    if(!create&&!log)return
    const focus=sel=>{
      const el=page.querySelector(sel)
      if(el){el.tabIndex=-1;el.focus({preventScroll:true});el.scrollIntoView({block:'start'})}
    }
    let dirty=false,checking=false
    const discard=()=>!dirty||confirm(en?'Discard unsaved form changes?':'切换将放弃尚未保存的填写内容，继续吗？')
    page.oninput=e=>{if(e.target.closest('form'))dirty=true}
    page.onsubmit=e=>{
      e.preventDefault()
      const form=e.target,values=inputValues(form)
      try{
        if(form.id==='decision-plan'&&create){
          const plan={...values,path}
          const {errors}=assess(plan,undefined,en)
          if(plan.start>localDay())errors.push(en?'Start date cannot be in the future.':'开始日不能晚于今天。')
          if(errors.length)return showError(form,errors.join(' '))
          const trial=repo.create(current,plan)
          dirty=false
          go('review/'+trial.id)
        }else if(form.id==='decision-entry'&&log){
          const entry={...values,date:localDay(),stage}
          const a=assess(log.plan,entry,en)
          if(a.state==='invalid')return showError(form,a.errors.join(' '))
          if(a.state!=='stop'&&!entry.n&&!entry.value&&!entry.evidence)return showError(form,en?'Enter a sample count, observed value, or verifiable evidence notes.':'请记录样本数、实测值或可复查的证据。')
          log=repo.append(log,entry)
          dirty=false
          draw()
          focus('#dj-observations')
        }
      }catch(err){showError(form,err.message)}
    }
    page.onclick=async e=>{
      const button=e.target.closest('button')
      if(!button||button.type==='submit'&&button.form)return
      const {dj,djPath,djStage}=button.dataset
      if(dj==='original'&&discard())return openReport(current)
      if(djPath&&create&&routes.includes(djPath)&&djPath!==path&&discard()){
        path=djPath;dirty=false
        window.history.replaceState(null,'','#review/new/'+path)
        draw()
        page.querySelector('[data-dj-path][aria-pressed="true"]').focus()
      }
      if(!log)return
      if(djStage&&stages.includes(+djStage)&&+djStage!==stage&&discard()){
        stage=+djStage;dirty=false;draw()
        page.querySelector('[data-dj-stage][aria-pressed="true"]').focus()
      }
      if(dj==='restart'&&discard())return openReport(current,'review/new/'+log.plan.path)
      if(dj==='calendar')return exportFile(decisionCalendar(current,log,en),'Global-Startup-Reviews.ics','text/calendar;charset=utf-8')
      if(dj==='memo')return exportFile(decisionText(current,log,en),'Global-Startup-Decisions-'+log.plan.start+'.txt')
      if(dj==='remove'&&confirm(en?'Delete this validation plan, its report snapshot and all checkpoint logs? This cannot be undone.':'删除这份计划、它的报告副本和全部复盘记录？此操作无法撤销。')){
        try{repo.remove(log);go('history')}catch(err){toast(err.message)}
      }
      if(dj==='refresh'&&!checking){
        checking=true
        button.disabled=true
        const showCheck=msg=>{const slot=page.querySelector('#dj-check');if(slot)slot.textContent=msg}
        showCheck(en?'Comparing live directory against your original snapshot…':'正在核对当前档案与原报告…')
        try{
          const origLocale=current.locale==='en'?'en':en?'en':'zh'
          const data=await api('analyze',{query:current.query,focus:current.focus,localOnly:true,...(current.locale==='en'?{locale:'en'}:{})},'POST','founder-recheck')
          if(!page.isConnected)return
          const check={...researchDiff(current,{...data,query:current.query},origLocale==='en'),date:localDay()}
          log=repo.rechecked(log,check)
          page.querySelector('#dj-check').innerHTML=checkMarkup(check,en)
        }catch(err){showCheck((en?'No new comparison saved. ':'未保存新的对照结果。')+err.message)}
        finally{
          checking=false
          const next=page.querySelector('[data-dj="refresh"]')
          if(next)next.disabled=false
        }
      }
    }
  }
  return {intro,show,list:()=>store().list(),clear:()=>store().clear()}
}
