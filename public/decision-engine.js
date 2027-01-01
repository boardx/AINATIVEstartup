// No clock, persistence or network. A result concerns the entered trial only.
const paths=['service','partner','product']
const decisions=['continue','adjust','switch','stop','undecided']
const unsafe=/<\/?[a-z][^>]*>|[\p{Cf}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/iu
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const blank=v=>v==null||typeof v==='string'&&!v.trim()
const plain=(value,max)=>typeof value==='string'&&value.length<=max&&!unsafe.test(value)
const fragment=(value,max,fallback)=>plain(value,max)&&!emptyText(value)?value.trim().replace(/[。；]+$/u,''):fallback
const percentage=metric=>/[%％]|百分比|\b(?:percent|rate)\b/i.test(metric)

function serviceMetric(raw,en=false){
  if(en){
    const metric=fragment(raw,65,'Human review minutes per task')
    if(percentage(metric)){
      const down=/\b(?:error|miss|false|timeout|reject|churn|fail|rework)\b/i.test(metric)
      return {metric:/[%]/.test(metric)?metric:metric+' (%)',direction:down?'down':'up'}
    }
    const units=/\b(?:cost|fee|spend)\b/i.test(metric)?' (USD)':/\bhours?\b/i.test(metric)?' (hrs)':
      /(?:minutes?|seconds?|rounds?|count|hours?|units?|days?|[)）])$/i.test(metric)?'':' (min)'
    return {metric:metric+units,direction:'down'}
  }
  const metric=fragment(raw,65,'每件任务的人工复核分钟数')
  if(percentage(metric)||/率$/.test(metric)){
    const down=/错误|漏报|误报|超时|退回|流失|失败|返工/.test(metric)
    return {metric:percentage(metric)?metric:metric+'（%）',direction:down?'down':'up'}
  }
  const units=/费用$|成本$/.test(metric)?'（元）':/工时$/.test(metric)?'（小时）':
    /(?:分钟数?|秒数?|轮数|次数|小时|件数|天数|[)）])$/.test(metric)?'':'（分钟）'
  return {metric:metric+units,direction:'down'}
}

export function suggestPlan(report,path,en=false){
  const f=report?.founder
  if(en){
    const task=fragment(f?.context?.task,50,'this workflow')
    const buyer=f?.context?.buyerKnown===true?fragment(f.context.buyer,40,'target buyers'):'target buyers'
    const approval=fragment(f?.design?.approval,65,'A designated owner reviews outputs before external use')
    const counter=fragment(f?.economics?.counter,55,'critical errors')
    const boundary=path==='partner'?'Never transmit data back to the channel beyond agreed permissions.':
      path==='product'?'Never read or reuse unauthorized customer data across tenants.':'Never execute or send outputs externally without sign-off.'
    const limited=Array.isArray(f?.context?.signals)&&f.context.signals.some(s=>s?.key==='no-data')
    const guard=((limited?'Use synthetic samples only until written data authorization is granted. ':'')+approval+'. '+boundary+' Pause immediately on any permission breach, leak, or '+counter+' > 0.').slice(0,240)
    const fields={baseline:'',target:'',min:'20',guard}
    if(path==='partner')return {
      ...fields,direction:'up',metric:`"${task}" channel self-completion rate (%)`.slice(0,100),
      assumption:`Embedding "${task}" inside the partner channel increases the share of ${buyer} completing acceptance without founder hand-holding, counting all initiated cases (including drop-offs).`.slice(0,240)
    }
    if(path==='product')return {
      ...fields,direction:'up',metric:`"${task}" cross-customer self-serve pass rate (%)`.slice(0,100),
      assumption:`Customer #2 completes "${task}" under the exact same product rules, lifting the share of initiated cases passing acceptance without custom code or manual concierge work.`.slice(0,240)
    }
    const {metric,direction}=serviceMetric(f?.economics?.metric,true)
    return {
      ...fields,metric:metric.slice(0,100),direction,
      assumption:`Delivering "${task}" in batches for ${buyer} ${direction==='up'?'improves':'reduces'} "${metric}" against their current workflow on identical samples (including rework and failures).`.slice(0,240)
    }
  }
  const task=fragment(f?.context?.task,50,'这项工作')
  const buyer=f?.context?.buyerKnown===true?fragment(f.context.buyer,40,'目标客户'):'目标客户'
  const approval=fragment(f?.design?.approval,65,'负责人复核后才能对外使用结果')
  const counter=fragment(f?.economics?.counter,55,'关键错误次数')
  const boundary=path==='partner'?'不得超出约定权限向渠道回传数据。':
    path==='product'?'不得跨客户读取或复用未获授权的资料。':'不得擅自执行或向外发送结果。'
  const limited=Array.isArray(f?.context?.signals)&&f.context.signals.some(s=>s?.key==='no-data')
  const guard=(limited?'未取得数据授权前仅可用自制样本。':'')+approval+'。'+boundary+'若发生越权、泄露或“'+counter+'”大于零，立即暂停。'
  const fields={baseline:'',target:'',min:'20',guard}
  if(path==='partner')return {
    ...fields,direction:'up',metric:'“'+task+'”渠道独立完成率（%）',
    assumption:'将“'+task+'”嵌入渠道后，与原入口相比，'+buyer+'无需我方逐单协助就通过验收的比例会提高。两边都按全部发起的案例计算，含中途退出。'
  }
  if(path==='product')return {
    ...fields,direction:'up',metric:'“'+task+'”跨客户复用验收率（%）',
    assumption:'让第二家客户用同一套产品规则完成“'+task+'”。与现有做法相比，所有发起的案例中，无需定制或人工代办就通过验收的比例会提高。'
  }
  const {metric,direction}=serviceMetric(f?.economics?.metric)
  return {
    ...fields,metric,direction,
    assumption:'为'+buyer+'按批交付“'+task+'”。与客户现有流程在同批案例上比较，计入返工和失败后，“'+metric+'”会'+(direction==='up'?'提高':'降低')+'。'
  }
}

export function reviewDates(start){
  if(typeof start!=='string'||!/^(?!0000)\d{4}-\d\d-\d\d$/.test(start))return []
  const date=new Date(start+'T00:00:00Z')
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==start)return []
  const dates=[14,45,90].map(day=>new Date(date.getTime()+(day-1)*86400000).toISOString())
  return dates.some(s=>s.startsWith('+'))?[]:dates.map(s=>s.slice(0,10))
}

// Compare finite decimal inputs as digits. Converting first to Number can turn
// a near miss into a pass, or two different thresholds into an equal pair.
function decimal(value){
  if(typeof value!=='string'||value.length>80||!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim()))return null
  const [whole,fraction='']=value.trim().split('.')
  return [whole.replace(/^0+/,'')||'0',fraction.replace(/0+$/,'')]
}
function compare([a,x],[b,y]){
  if(a.length!==b.length)return a.length-b.length
  if(a!==b)return a>b?1:-1
  return x===y?0:x>y?1:-1
}
function count(value,min){
  if(typeof value!=='string'||value.length>80||!/^\d+$/.test(value.trim()))return null
  const n=Number(value)
  return Number.isSafeInteger(n)&&n>=min?n:null
}
const placeholder=/^(?:(?:无|没有|暂无|尚无|未提供|缺少)(?:证据|数据|记录|材料)?|未填|未知|待(?:补充?|定|确认|核实|填写)|不适用|none|null|undefined|unknown|n\/?a|tbd|todo|pending|no evidence)[。.！!]?$/i
function emptyText(value){
  return blank(value)||typeof value==='string'&&(!/[\p{L}\p{N}]/u.test(value)||placeholder.test(value.trim()))
}

export function assess(plan,entry,en=false){
  const errors=[]
  const result=(state,title,reason,next)=>({state,title,reason,next,errors})
  const p=record(plan)?plan:{}
  if(!paths.includes(p.path))errors.push(en?'Select a service, partner, or product route.':'请选择服务、渠道或产品路径。')
  if(!reviewDates(p.start).length)errors.push(en?'Enter a valid start date (YYYY-MM-DD).':'请填写有效开始日，格式为 YYYY-MM-DD。')
  const planFields=en
    ?[['assumption','a falsifiable hypothesis',240],['metric','a metric and unit',100],['guard','a safety guardrail',240]]
    :[['assumption','可检验的假设',240],['metric','指标和单位',100],['guard','风险线',240]]
  for(const [key,label,max] of planFields){
    if(!plain(p[key],max)||emptyText(p[key]))errors.push(en?`Enter ${label} (up to ${max} characters).`:'请填写'+label+'，限 '+max+' 字。')
  }
  const up=p.direction==='up'
  if(!up&&p.direction!=='down')errors.push(en?'Choose whether the metric should increase or decrease.':'请选择提高或降低指标。')
  const min=count(p.min,1)
  if(min===null)errors.push(en?'Minimum sample size must be a positive integer.':'最低样本数须为正整数。')
  const percent=typeof p.metric==='string'&&/[%％]|百分比/.test(p.metric)
  function measure(raw,label){
    const value=decimal(raw)
    if(!value)errors.push(en?`${label} must be a non-negative decimal without units or exponents.`:label+'须为非负十进制数，不带单位或指数。')
    else if(percent&&compare(value,['100',''])>0)errors.push(en?`${label} is a percentage and cannot exceed 100.`:label+'是百分比，不能超过 100。')
    return value
  }
  const base=measure(p.baseline,en?'Baseline':'基线'),target=measure(p.target,en?'Target':'目标')
  if(base&&target&&(up||p.direction==='down')&&(up?compare(target,base)<=0:compare(target,base)>=0)){
    errors.push(en?(up?'Target must be higher than baseline when improving upward.':'Target must be lower than baseline when reducing.'):(up?'要提高指标，目标必须高于基线。':'要降低指标，目标必须低于基线。'))
  }

  const reviewing=entry!=null
  const e=record(entry)?entry:{}
  if(reviewing&&!record(entry))errors.push(en?'Invalid review entry format.':'复盘记录格式有误。')
  const n=blank(e.n)?null:count(e.n,0)
  if(n===null&&!blank(e.n))errors.push(en?'Observed sample size must be a non-negative integer.':'实际样本数须为非负整数。')
  const actual=blank(e.value)?null:measure(e.value,en?'Observed value':'实测值')
  if(!blank(e.evidence)&&!plain(e.evidence,1000))errors.push(en?'Keep evidence summary within 1,000 characters.':'请用 1000 字内的文字记录证据。')
  if(!blank(e.safety)&&!['clear','failed','unknown'].includes(e.safety))errors.push(en?'Confirm the safety guardrail status.':'请核对风险线检查结果。')
  if(!blank(e.decision)&&!decisions.includes(e.decision))errors.push(en?'Select a valid review decision.':'请选择有效的复盘决定。')

  // A known breach takes precedence even when the rest of the form is incomplete.
  if(e.safety==='failed')return en
    ?result('stop','Guardrail breached — pause immediately',
      'This entry records a safety guardrail breach; metric gains never offset a boundary failure.',
      'Pause the pilot and isolate affected outputs. Investigate root cause, remediate and re-verify before resuming.')
    :result('stop','触及风险线，立即暂停',
      '本次记录已确认风险线被突破，指标改善也不能抵消风险。','先停止试验并隔离受影响的结果，查明原因、修复并复核后再决定是否重试。')
  if(errors.length)return en
    ?result('invalid','Please check form fields',errors[0],'Fix the field and re-evaluate against your preset threshold.')
    :result('invalid','请检查填写内容',errors[0],'修正后再按原定口径核对。')
  if(!reviewing)return en
    ?result('hold','Awaiting first checkpoint review','Validation plan is complete; no observed checkpoint entries yet.','Collect cases under your preset rubric, retaining failures, drop-offs and safety checks.')
    :result('hold','等待首轮复盘','计划填写完整，尚无实测记录。','按约定口径收集案例，保留失败、退出和风险检查记录。')

  const missing=[]
  if(e.safety!=='clear')missing.push(en?'safety guardrail unconfirmed':'尚未确认风险线')
  if(n===null)missing.push(en?'missing sample count':'缺少实际样本数')
  else if(n<min)missing.push(en?`insufficient sample (${n} of ${min} required)`:'样本不足，现有 '+n+'，至少需要 '+min)
  if(!actual)missing.push(en?'missing observed value':'缺少实测值')
  if(emptyText(e.evidence))missing.push(en?'missing verifiable evidence notes':'缺少可复核的证据记录')
  const next=action=>e.decision==='stop'?(en?'Retain this log and halt the current validation cycle as decided.':'保留记录，按已选决定停止本轮试验。'):action
  if(missing.length)return en
    ?result('hold','Insufficient evidence — hold judgment',missing.join('; ')+'. ',
      next('Verify safety first, then complete sample size, observed metric and evidence under the original rubric.'))
    :result('hold','证据不足，暂缓判断',missing.join('，')+'。',
      next('先核实风险，再按原定口径补齐样本、实测值和证据。'))
  const gap=compare(actual,target)
  const passed=up?gap>=0:gap<=0
  if(en){
    const reason=`Across ${n} samples, observed ${e.value.trim()} vs. target ${up?'at least ':'at most '}${p.target.trim()}. `
    return passed
      ?result('pass','Checkpoint threshold met',reason,
        next('Audit evidence and unit costs before retesting on an independent batch. One pass does not prove durability.'))
      :result('miss','Checkpoint threshold missed',reason,
        next('Inspect failed and reworked cases to isolate the primary bottleneck. Start a new plan if changing metrics or switching routes.'))
  }
  const reason='按所填记录，样本 '+n+' 个，实测 '+e.value.trim()+'，目标为'+(up?'至少 ':'至多 ')+p.target.trim()+'。'
  return passed?result('pass','本轮指标达到门槛',reason,
    next('复核证据和成本，再决定是否换一批独立样本复测。单轮结果不能证明可持续。')):
    result('miss','本轮指标未达门槛',reason,
      next('检查失败和返工样本，找出最主要的原因。若要调整指标或换路径，请另立计划。'))
}
