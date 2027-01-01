import {readTrial} from './trial-import.js'
import {assessPilot} from './pilot-score.js'

const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const words=en=>(zh,eng)=>en?eng:zh
const labels=en=>{
  const t=words(en)
  return {advance:t('进入下一轮评估','Advance to review'),retest:t('调整后重测','Revise and retest'),
    insufficient:t('证据不足','More data needed'),stop:t('停止扩大试用','Stop rollout')}
}
function reasons(en){
  const t=words(en)
  return {
    critical:t('出现严重错误，先核查原因。','Investigate critical errors first.'),
    missing:t('缺少记录或验收标准。','Complete the weekly observations and thresholds.'),
    invalid:t('数值格式或范围不正确。','Check numeric formats and ranges.'),
    inconsistent:t('通过数或严重错误样本数超过总数。','Pass or critical counts exceed the test size.'),
    zero_cases:t('没有有效样本。','No cases were tested.'),
    unequal_cases:t('样本量与现有流程不一致。','Sample sizes differ from the control.'),
    too_few_cases:t('样本量未达到最低要求。','Sample is smaller than the required minimum.'),
    zero_control_time:t('现有流程耗时为零，无法计算节约率。','A zero control time prevents a savings comparison.'),
    pass_below_control:t('通过率低于现有流程。','Pass rate fell below the control.'),
    pass_below_goal:t('通过率未达标。','Pass rate missed the target.'),
    saving_below_goal:t('复核耗时节约不足。','Time savings missed the target.')
  }
}
const fields=['total','passed','critical','minutes']
function pilot(root,en,report){
  const t=words(en),q=s=>root.querySelector(s)
  const locked=report?.matches.map(m=>m.name)
  const generic=[t('方案 A','Option A'),t('方案 B','Option B'),t('方案 C','Option C')]
  let names=locked??generic,importId=0,sample=false
  const control=t('现有流程','Control')
  const title=t('哪款工具值得继续试用？','Which tools deserve a longer trial?')
  const heading=report?'h2':'h1'
  const fieldTitles=[t('样本数','Cases'),t('通过数','Passed'),t('严重错误样本','Critical cases'),t('复核总分钟','Total minutes')]
  const input=(key,label)=>`<label>${label}<input type="text" inputmode="${key==='minCases'?'numeric':'decimal'}" name="${key}" maxlength="14" autocomplete="off" placeholder="${key==='minCases'?'≥ 1':'0 – 100'}" required></label>`
  root.innerHTML=`<div class="pt-head">
    <div class="pt-kicker">${t('两周试用复核','Two-week pilot review')}</div>
    <${heading}>${title}</${heading}>
    <p>${t('比较同一批案例的通过率、严重错误和人工复核耗时。原始数字和文件仅在本页处理，关闭后不保留。','Compare the same cases across three tools and your current process. Files and measurements stay on this page and are discarded when you leave.')}</p>
  </div>
  <form data-pilot-form autocomplete="off" novalidate>
    <section class="pt-panel">
      <h3>${t('1　先定验收标准','1　Set acceptance criteria')}</h3>
      <div class="pt-goals">
        ${input('minCases',t('每周最少样本数','Minimum cases per week'))}
        ${input('passRate',t('最低通过率 (%)','Minimum pass rate (%)'))}
        ${input('saving',t('每件至少节省时间 (%)','Minimum time saved (%)'))}
      </div>
      <p class="pt-help">${t('两周须分别达标，且通过率均不低于现有流程。只要候选工具出现一次严重错误，就先停止扩大试用。','Both weeks must meet both targets and match or beat the control pass rate. A single critical error stops a rollout.')}</p>
    </section>
    <section class="pt-panel">
      <div class="pt-bar"><h3>${t('2　记录试用结果','2　Record results')}</h3>
        <div class="pt-actions">
          ${report?'':`<button type="button" data-example>${t('试用虚构示例','Try sample data')}</button>`}
          <button type="button" data-import>${t('导入复核表 CSV','Import trial CSV')}</button>
          <input hidden type="file" accept=".csv,text/csv">
        </div>
      </div>
      <p class="pt-help">${t('填写两周的实测值，未测请留空。严重错误按涉及的样本数计算，复核时间包括人工纠错。也可导入简报下载的复核表。','Leave untested cells blank. Count cases with a critical error once. Include manual corrections in total minutes. You can import a completed worksheet from a brief.')}</p>
      <p class="pt-notice" role="status" data-note></p>
      <div data-weeks></div>
      <label class="pt-confirm"><input type="checkbox" name="comparable">${t('各方案与现有流程每周使用相同案例和判定规则。','All methods used the same cases and criteria within each week.')}</label>
      <div class="pt-actions"><button class="pt-primary" type="submit">${t('复核三家结果 →','Compare results →')}</button>
        <button type="button" data-clear>${t('清空','Reset')}</button></div>
    </section>
  </form>
  <section data-pilot-results tabindex="-1" hidden></section>
  <div data-feedback-area></div>
  ${report?'':`<aside class="pt-cta"><div><strong>${t('还在选供应商？','Still choosing vendors?')}</strong>
    <p>${t('免费核对公司资料与适用场景，再决定是否订阅。','Check three candidates and their sources for free before subscribing.')}</p></div>
    <a href="${en?'/venturescope/buyer#support-tickets':'/#briefs/support-tickets'}">${t('预览决策简报 →','Preview a brief →')}</a></aside>`}`
  const form=q('form'),note=q('[data-note]'),result=q('[data-pilot-results]')
  const goalKeys=['minCases','passRate','saving']
  function tables(weeks){
    result.hidden=true
    result.replaceChildren()
    q('[data-weeks]').innerHTML=[0,1].map(w=>`<fieldset><legend>${en?'Week '+(w+1):'第 '+(w+1)+' 周'}</legend>
      <div class="pt-grid pt-colheads" aria-hidden="true"><span></span>${fieldTitles.map(name=>'<span>'+name+'</span>').join('')}</div>
      ${[control,...names].map((name,v)=>{
        const row=v?weeks?.[w].vendors[v-1]:weeks?.[w].control
        return `<div class="pt-grid"><strong>${esc(name)}</strong>${fields.map((f,i)=>`<label><span>${fieldTitles[i]}</span>
          <input type="text" maxlength="14" name="w${w}v${v}${f}" aria-label="${esc(name)} · ${fieldTitles[i]}" inputmode="${i===3?'decimal':'numeric'}" value="${esc(row?.[f])}" autocomplete="off"></label>`).join('')}</div>`
      }).join('')}</fieldset>`).join('')
    form.elements.comparable.checked=false
  }
  tables()
  const file=q('input[type=file]')
  const invalid=msg=>{note.textContent=msg;note.setAttribute('role','alert')}
  const info=msg=>{note.setAttribute('role','status');note.textContent=msg}
  form.oninput=e=>{
    if(e.target===file)return
    importId++
    result.hidden=true
    result.replaceChildren()
    e.target.removeAttribute('aria-invalid')
    if(!sample)info('')
  }
  q('[data-import]').onclick=()=>file.click()
  file.onchange=async()=>{
    const selected=file.files?.[0],seq=++importId
    file.value=''
    if(!selected)return
    try{
      if(selected.size>1048576)throw {code:'SIZE'}
      const parsed=readTrial(new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer()),locked??null)
      if(seq!==importId)return
      names=parsed.names
      if(sample)goalKeys.forEach(k=>form.elements[k].value='')
      sample=false
      tables(parsed.weeks)
      info(t('已在本机读取两周记录。请核对公司顺序并确认验收标准。','Read locally. Check the company order and your acceptance criteria.'))
    }catch(e){
      if(seq!==importId)return
      const problem={SIZE:t('文件超过大小或行数限制。','File exceeds size or row limit.'),
        FORMULA:t('请移除公式，仅保留实际数值。','Remove formulas. Use measured values only.'),
        NAMES:t('请核对三家公司及顺序。','Check company names and their order.'),
        NUMBER:t('请检查样本数和分钟数。','Check case counts and minutes.'),
        TOTAL:t('通过或严重错误样本数超过总数。','A pass or critical count exceeds the total.')}[e.code]
      invalid((problem||t('请使用原始格式的 UTF-8 复核表。','Use the original UTF-8 trial template.'))+t(' 当前记录未替换。',' No entries were replaced.'))
    }
  }
  q('[data-clear]').onclick=()=>{
    importId++
    form.reset();sample=false;names=locked??generic
    tables();info('')
    for(const el of form.querySelectorAll('[aria-invalid]'))el.removeAttribute('aria-invalid')
  }
  if(!report)q('[data-example]').onclick=()=>{
    q('[data-clear]').click()
    sample=true
    goalKeys.forEach((k,i)=>form.elements[k].value=[20,95,20][i])
    const row=(passed,critical,minutes)=>({total:20,passed,critical,minutes})
    tables([0,1].map(w=>({control:row(18,0,100),vendors:[row(19+w,0,70+w*5),row(19,0,w?90:60),row(19,w,60)]})))
    info(t('虚构示例，不能作为厂商表现或采购依据。','Illustrative sample. These are not observed vendor results.'))
    form.elements.comparable.checked=true
    form.requestSubmit()
  }
  form.onsubmit=e=>{
    e.preventDefault();e.stopPropagation()
    result.hidden=true
    let bad
    const number=(key,max,integer=false)=>{
      const input=form.elements[key],raw=input.value.trim(),n=Number(raw)
      if(!raw)return null
      if(!/^\d+(?:\.\d+)?$/.test(raw)||!Number.isFinite(n)||n>max||integer&&!Number.isInteger(n)||key==='minCases'&&n<1){
        bad??=input;input.setAttribute('aria-invalid','true')
        return null
      }
      return n
    }
    const goals=Object.fromEntries(goalKeys.map(k=>[k,number(k,k==='minCases'?1e6:100,k==='minCases')]))
    const weeks=[0,1].map(w=>{
      const [control,...vendors]=[0,1,2,3].map(v=>Object.fromEntries(fields.map(f=>[f,number('w'+w+'v'+v+f,f==='minutes'?1e8:1e6,f!=='minutes')])))
      return {control,vendors}
    })
    if(bad){
      invalid(t('请输入有效的非负数字。样本数用整数，百分比不超过 100。','Use non-negative numbers, whole case counts and percentages up to 100.'))
      bad.focus();return
    }
    const scores=assessPilot(weeks,goals)
    const comparable=form.elements.comparable.checked
    const outcomes=labels(en),messages=reasons(en)
    const pct=x=>Number.isFinite(x)?Number(x.toFixed(2))+'%':'—'
    result.innerHTML=`<h3>${sample?t('虚构示例 · 复核结果','Sample data · Results'):t('复核结果','Results')}</h3>
      <p>${t('按每周未舍入的数据判断。时间为每件复核相对现有流程的节省比例，负数表示更慢。','Each week is assessed before rounding. Savings use time per case against the control. Negative means slower.')}</p>
      <div class="pt-results">${scores.vendors.map(({state,weeks,reasons:codes,issues},i)=>{
        if(!comparable&&state!=='stop')state='insufficient'
        const details=codes.map(code=>{
          const affected=[...new Set(issues.filter(a=>a.code===code&&a.week).map(a=>a.week))]
          return (affected.length===1?(en?'Week '+affected[0]+' · ':'第 '+affected[0]+' 周 · '):'')+messages[code]
        })
        if(!comparable)details.unshift(t('请确认两周分别使用同一组案例与规则。','Confirm comparable cases and criteria.'))
        if(!details.length)details.push(t('两周均达标。下一步核对费用、权限和上线风险。','Both weeks passed. Review cost, permissions and rollout risk next.'))
        return `<article data-pilot-state="${state}"><h4>${esc(names[i])}</h4><strong>${outcomes[state]}</strong>
          <table><thead><tr><th>${t('周','Wk')}</th><th>${t('通过率','Pass')}</th><th>${t('对照通过率','Control')}</th><th>${t('省时','Saved')}</th></tr></thead>
          <tbody>${weeks.map((r,w)=>`<tr><th>${w+1}</th><td>${pct(r.passRate)}</td><td>${pct(r.controlPassRate)}</td><td>${pct(r.saving)}</td></tr>`).join('')}</tbody></table>
          ${details.map(v=>`<p>${esc(v)}</p>`).join('')}</article>`
      }).join('')}</div>`
    result.hidden=false
    result.focus({preventScroll:true});result.scrollIntoView({block:'start'})
  }
}
const main=document.getElementById('pilot-workspace')
if(main){
  const en=new URL(location.href).searchParams.get('lang')==='en'
  if(en){
    document.documentElement.lang='en'
    document.title='AI vendor pilot review · Global Startup'
    const link=document.getElementById('pilot-lang')
    link.textContent='中文';link.href='/venturescope/pilot'
  }
  pilot(main,en)
  addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
}

export async function showReview(button,item,en,api){
  const t=words(en)
  if(item?.status!=='delivered'||item.report?.matches?.length!==3)return
  const {mountOutcome}=await import('./outcome-form.js')
  if(!button.isConnected||document.querySelector('.pt-dialog'))return
  const modal=document.createElement('dialog')
  modal.className='pt-dialog'
  modal.setAttribute('aria-label',t('试用复核与反馈','Review a trial'))
  modal.innerHTML=`<div class="pt-dialog-top"><button type="button" data-jump>${t('我的决定与纠错 ↓','Decision and flags ↓')}</button>
    <button type="button" data-close>${t('关闭','Close')} ×</button></div><div class="gs-pilot"></div>`
  const container=modal.querySelector('.gs-pilot')
  pilot(container,en,item.report)
  const area=container.querySelector('[data-feedback-area]')
  mountOutcome(area,item,en,api)
  area.addEventListener('reviewed',event=>{
    button.textContent=event.detail?t('试用复核 · 已保存反馈','Review trial · Feedback saved'):t('试用复核与反馈','Review trial & give feedback')
  })
  modal.querySelector('[data-jump]').onclick=()=>area.querySelector('select').focus()
  modal.querySelector('[data-close]').onclick=()=>modal.close()
  modal.addEventListener('close',()=>{modal.remove();button.focus()},{once:true})
  button.after(modal)
  modal.showModal()
}
