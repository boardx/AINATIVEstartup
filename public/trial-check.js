export function diagnose(values){
 if(values.length!==3||!values.every(v=>/^[0-9]{1,8}$/.test(v)))return null
 const [all,active,paid]=values.map(Number)
 if(!all||active>all||paid>active)return null
 const lost=[all-active,active-paid]
 const stage=paid===all?'full':lost[0]===lost[1]?'tie':lost[0]>lost[1]?'setup':'value'
 return {stage,lost,all,paid,rate:100*paid/all}
}
const copy={
 setup:[
 ['More accounts stopped before their first result.','更多账户在首次获得结果前离开。'],
 ['Compare up to five stalled trials with recent activations.','选最多五位未激活者，与近期已激活者对照。'],
 ['What did you try first? Show me the last step before you stopped.','第一次想完成什么？能演示停下前的最后一步吗？'],
 ['Offer a guided example to half the next cohort. Compare activation and later payment rates.','随机让下一批一半账户体验引导示例，对比激活率及后续实付率。']],
 value:[
 ['More accounts got a result but never paid.','更多账户拿到结果后没有付费。'],
 ['Compare up to five activated nonbuyers with recent payers, if any.','选最多五位已激活但未付款者，尽可能与已付款者对照。'],
 ['What did you use instead next time? Who approves spending on that task?','下一次你用什么办法解决？谁可以批准这项支出？'],
 ['Show a worked paid deliverable to a random half of the next cohort at the same price. Compare actual purchases per trial.','价格不变，随机给下一批一半账户展示完整交付样例。比较每组试用转实付率。']],
 tie:[
 ['Both steps lost the same number of accounts.','两个环节流失的账户数相同。'],
 ['Choose volunteers from both groups.','从两个流失环节分别邀请参与者。'],
 ['What did you expect to get, and where did the process stop?','你本来想得到什么？实际在哪一步停下？'],
 ['Pick one repeated blocker, change only that step and compare paid conversion.','选一个反复出现的障碍，只改这一步，再对照实付率。']],
 full:[
 ['All trials converted in this cohort. Check repeat use next.','这批账户全部付费，下一步验证持续使用。'],
 ['Select recent paying accounts with different usage levels.','选择使用频率不同的付费账户。'],
 ['Which task did you repeat after paying?','付款后，哪项任务又做了一次？'],
 ['Track second use over seven days and check actual renewals when due.','记录七天内的再次使用，续费到期后再核实真实复购。']]
}
const followUp={
 setup:['Would a guided example help users get their first result?','引导示例能否帮助用户第一次完成任务？'],
 value:['Why did activated users stop before paying?','已经拿到结果的用户，为什么没付费？'],
 tie:['Which of the two drop-offs should you test first?','两个环节流失一样多，先改哪一步？'],
 full:['Which paying users come back and renew?','哪些付费用户会再次使用、到期续费？']
}
function mount(){
 const $=id=>document.getElementById(id)
 const inputs=['starts','active','paid'].map($)
 const labels=[...document.querySelectorAll('[data-zh]')].map(el=>[el,el.textContent])
 let edited=false
 function render(){
  const zh=location.hash==='#zh',t=(a,b)=>zh?b:a
  document.documentElement.lang=t('en','zh-CN')
  $('lang').textContent=t('中文','English')
  for(const [el,en] of labels)el.textContent=t(en,el.dataset.zh)
  $('team-preview').href=zh?'/#briefs/trial/teamwork':'/venturescope/buyer#trial/teamwork'
  $('card-guide').href='/venturescope/research/no-card-trial/'+(zh?'zh/':'')
  if(edited)$('sample').textContent=t('Your cohort · counts stay in this tab.','当前输入 · 仅保留在此页面')
  const r=diagnose(inputs.map(i=>i.value))
  $('error').hidden=!!r
  $('preview').removeAttribute('href')
  $('result-preview').removeAttribute('href')
  $('next-step').hidden=!edited||!r
  $('metrics').hidden=$('experiment').hidden=$('offer').hidden=!r
  if(!r){$('error').textContent=t('Enter whole counts. Trials must be positive. Paid ≤ activated ≤ trials.','请填写整数，试用数大于零，且付款数 ≤ 激活数 ≤ 试用数。');return}
  $('error').textContent=''
  $('next-question').textContent=t(...followUp[r.stage])
  $('preview').href=(zh?'/#briefs/trial/':'/venturescope/buyer#trial/')+r.stage
  if(edited)$('result-preview').href=$('preview').getAttribute('href')
  const pct=r.rate>0&&r.rate<0.1?'<0.1':r.rate<100&&r.rate>99.9?'>99.9':Number(r.rate.toFixed(1))
  $('rate').textContent=pct+'%'
  $('chart').replaceChildren(...[...r.lost,r.paid].map((n,i)=>{
   const row=document.createElement('div'),bar=document.createElement('progress')
   const label=[t('Before activation','激活前流失'),t('Activated, unpaid','已激活未实付'),t('Paid','已实付')][i]
   bar.max=r.all;bar.value=n;bar.setAttribute('aria-label',label)
   const count=document.createElement('b');count.textContent=n.toLocaleString('en-US')
   row.append(label,count,bar)
   return row
  }))
  ;['decision','select','ask','test'].forEach((key,i)=>{$(key).textContent=t(...copy[r.stage][i])})
 }
 for(const input of inputs)input.oninput=()=>{edited=true;render()}
 $('lang').onclick=()=>{location.hash=location.hash==='#zh'?'en':'zh'}
 $('reset').onclick=()=>{inputs.forEach(i=>i.value=i.defaultValue);edited=false;render()}
 $('print').onclick=()=>window.print()
 window.addEventListener('hashchange',render)
 render()
}
if(typeof document!=='undefined')mount()
