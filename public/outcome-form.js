// Explicitly opt in to the categorical result. Neither the worksheet, scores,
// thresholds, uploaded file nor comments are inputs to the API.
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function mountOutcome(root,item,en,api){
  const t=(zh,eng)=>en?eng:zh
  const decisions={advance:t('继续下一步评估','Continue evaluation'),narrow:t('缩小试用范围','Narrow the trial'),stop:t('停止试用','Stop the trial'),undecided:t('还不能决定','Not decided')}
  const reasons={quality:t('输出质量','Quality'),time:t('节省时间','Time'),cost:t('总成本','Cost'),risk:t('风险与权限','Risk or permissions'),
    fit:t('场景匹配','Workflow fit'),evidence:t('证据充足程度','Evidence quality'),other:t('其他','Other')}
  const issues={identity:t('公司身份或批次','Company or cohort'),source:t('来源缺失或过期','Missing or outdated source'),status:t('经营状态','Operating status'),capability:t('功能描述','Product claim'),other:t('其他','Other')}
  const companies=item.report.matches.map(m=>m.name)
  const names=Object.fromEntries(companies.map((s,i)=>[i,s]))
  const field=(key,title,options,blank)=>`<label>${title}<select name="${key}"><option value="">${blank}</option>${Object.entries(options).map(([id,label])=>`<option value="${id}">${esc(label)}</option>`).join('')}</select></label>`
  const select=t('请选择','Choose one')
  const guidance={
    advance:t('下一步可复核正式费用、数据权限与退出条件。','Next, verify total costs, data access and exit terms.'),
    narrow:t('先划出低风险场景，再用新的留出样本复测。','Limit the scope to low-risk cases, then test on a fresh holdout.'),
    stop:t('保留当前流程，记录阻碍再次试用的关键条件。','Keep the current process and identify what must change before a new trial.'),
    undecided:t('列出仍缺的依据，用相同案例向候选公司复核。','List missing evidence and ask each vendor to demonstrate the same cases.')
  }
  const prior=item.outcome
  root.innerHTML=`<form class="pt-panel" data-outcome-form>
    <h3>${t('我的决定与资料纠错','My decision and source corrections')}</h3>
    <p>${t('选填。可以只标记存疑的资料。你的判断独立于上方计算。','Optional. You can flag a source without recording a decision. Make your own choice independently of the calculation.')}</p>
    <div class="pt-goals">
      ${field('decision',t('我的决定','My decision'),decisions,t('不记录决定','No decision to record'))}
      ${field('reason',t('主要原因','Main reason'),reasons,select)}
      ${field('choice',t('继续评估的公司','Candidate to evaluate'),names,select)}
    </div>
    <div class="pt-goals">
      ${field('issue',t('待核实资料','Flag for review'),issues,t('无','No flag'))}
      ${field('subject',t('需要核对的公司','Company to check'),names,select)}
    </div>
    <p class="pt-help">${t('标记不直接改变公司资料。删除简报或简报到期时一并清除，可随时单独删除。','A flag does not change published company data. Remove your feedback at any time. It expires with the brief.')}</p>
    <label class="pt-confirm"><input type="checkbox" name="consent" required>${t('同意将以上所选分类、公司位置和保存时间存入此账户，用于复查简报和汇总改进。','Save only my selected categories, company positions and timestamp to my account for review and aggregate product improvements.')}</label>
    <div class="pt-actions"><button class="pt-primary" type="submit">${t('保存反馈','Save feedback')}</button>
      <button data-erase type="button">${t('删除反馈','Delete feedback')}</button></div>
    <p class="pt-notice" data-outcome-note role="status"></p>
  </form>`
  const form=root.querySelector('form'),el=form.elements,erase=form.querySelector('[data-erase]'),note=form.querySelector('[data-outcome-note]')
  const sync=()=>{
    const toggle=(key,on)=>{
      el[key].required=on
      el[key].disabled=!on
      if(!on)el[key].value=''
      el[key].parentNode.hidden=!on
    }
    toggle('reason',!!el.decision.value)
    toggle('choice',['advance','narrow'].includes(el.decision.value))
    toggle('subject',!!el.issue.value)
    erase.hidden=!item.outcome
  }
  const display=(value,deleted=false)=>{
    for(const k of ['decision','reason','choice','issue','subject'])el[k].value=value?.[k]??''
    el.consent.checked=false
    sync()
    note.textContent=value?[t('已保存。','Saved.'),guidance[value.decision],value.issue?t('已记录待核实类别。','Flag recorded.'):null].filter(Boolean).join(' '):
      deleted?t('反馈已删除，简报仍保留。','Feedback deleted. Your brief is unchanged.'):''
  }
  display(prior)
  form.onchange=e=>{
    if(e.target!==el.consent){el.consent.checked=false;note.textContent=''}
    sync()
  }
  let pending=false
  async function write(remove){
    if(pending||!root.isConnected||(!remove&&!el.consent.checked))return
    const value={decision:el.decision.value||null,reason:el.reason.value||null,
      choice:el.choice.value===''?null:Number(el.choice.value),issue:el.issue.value||null,
      subject:el.subject.value===''?null:Number(el.subject.value)}
    if(!remove&&!value.decision&&!value.issue){
      note.textContent=t('请先选择决定或纠错类别。','Choose a decision or flag a source first.');el.consent.checked=false;return
    }
    const body={id:item.id,previous:item.outcome??null}
    if(!remove)Object.assign(body,{value,consent:true})
    pending=true
    note.textContent=t('正在核对…','Checking…')
    for(const control of el)control.disabled=true
    try{
      const response=await api('briefs/outcome',body,remove?'DELETE':'POST')
      if(!root.isConnected)return
      if(!Object.hasOwn(response,'outcome'))throw Error('No receipt')
      item.outcome=response.outcome
      display(item.outcome,remove)
      root.dispatchEvent(new CustomEvent('reviewed',{detail:!!item.outcome}))
    }catch{
      note.textContent=t('无法确认结果。请关闭本页并刷新收件箱，再核对已保存的反馈。','Could not confirm the result. Close this dialog and refresh your inbox before trying again.')
    }finally{
      pending=false
      for(const control of el)control.disabled=false
      el.consent.checked=false
      sync()
    }
  }
  form.onsubmit=e=>{e.preventDefault();e.stopPropagation();write(false)}
  erase.onclick=()=>{
    if(item.outcome&&confirm(t('只删除反馈？简报将保留。','Delete only the feedback and keep your brief?')))write(true)
  }
}
