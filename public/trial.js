// The worksheet is assembled only from the delivered report. Keep the original
// request, account identifiers and payment data out of the file and filename.
const text=value=>typeof value==='string'?value:''
function cell(value){
  const raw=text(value).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu,' ').trim()
  // Quoting a field does not stop Excel evaluating it. Check compatibility
  // characters as well, preserving the original spelling in the displayed text.
  const prefix=/^[=+@−-]/u.test(raw.normalize('NFKC').trimStart())?"'":''
  return '"'+prefix+raw.replaceAll('"','""')+'"'
}
function publicSource(source){
  if(!/^https:\/\//i.test(text(source))||/[\s<>\\\p{Cc}\p{Cf}]/u.test(source))return false
  try{
    const url=new URL(source)
    return url.hostname.includes('.')&&!url.username&&!url.password&&!url.port&&
      ![...url.searchParams.keys()].some(key=>/token|secret|password|session|email|signature|api[-_]?key/i.test(key))
  }catch{return false}
}
function reportDate(report){
  const time=Date.parse(text(report.time))
  return Number.isFinite(time)?new Date(time).toISOString().slice(0,10):''
}

export function trialCSV(item,english=false){
  if(item?.status!=='delivered'||!item.report)return ''
  const report=item.report
  const {matches,strategy,guide}=report
  if(!Array.isArray(matches)||!matches.length||
    !matches.every(m=>text(m?.name).trim()&&publicSource(m.source))||
    !['position','workflow','experiment','pivot'].every(key=>text(strategy?.[key]).trim()))return ''
  const t=(zh,en)=>english?en:zh
  const rows=[[t('阶段','Phase'),t('项目','Item'),t('说明与建议','Instructions and proposals'),
    t('对照组（现有流程）','Control (current process)'),...matches.map(m=>m.name)]]
  // One column per supplier, in report order. All observations start blank.
  const add=(phase,item,note,key)=>rows.push([phase,item,note,'',...matches.map(m=>key?m[key]:'')])
  const scope=t('两周试用复核','Two-week trial review')
  add(scope,t('填写方法','Instructions'),t(
    '使用同一批脱敏样本。在对照组和各公司列填写实测值，未测留空。仅在本地保存，分享前检查敏感信息。',
    'Use the same anonymized cases. Enter measured values for each method. Leave untested cells blank. Keep this file local and check for sensitive data before sharing.'))
  if(reportDate(report))add(scope,t('简报日期（UTC）','Brief date (UTC)'),reportDate(report))
  if(/^[-\w.:]{1,80}$/.test(text(report.revision)))add(scope,t('名单版本','Directory revision'),report.revision)
  const evidence=t('公开资料','Public evidence')
  add(evidence,t('业务说明','Product description'),t('逐项验证公开说法。','Verify each claim independently.'),'summary')
  add(evidence,t('来源','Source URL'),'','source')
  if(matches.some(m=>m.documentation)&&matches.every(m=>!m.documentation||publicSource(m.documentation)))
    add(evidence,t('产品依据','Product evidence'),'','documentation')
  add(evidence,t('资料核对日','Source checked'),'','checked')
  add(evidence,t('待核实问题','Points to verify'),'','reason')
  const plan=t('简报建议','Proposed plan')
  add(plan,t('决策方向','Decision to test'),strategy.position)
  add(plan,t('工作流程','Workflow'),strategy.workflow)
  add(plan,t('两周试验计划','Two-week experiment'),strategy.experiment)
  add(plan,t('停止或调整条件','When to stop or adjust'),strategy.pivot)
  // Guide prompts are shared. The brief's company order can differ from the
  // original example, so never attach questions by array position.
  const usable=value=>text(value).trim()&&(!english||!/\p{Script=Han}/u.test(value))
  if(report.trial){
    for(const [key,label] of [['decision',t('优先验证','Focus')],['experiment',t('分组与对照','Trial groups')],['metric',t('复核指标','Outcome measure')]]){
      if(usable(report.trial[key]))add(plan,label,report.trial[key])
    }
  }
  for(const [key,title] of [['ask',t('演示时追问','Demo question')],['steps',t('对照测试','Test step')]]){
    if(Array.isArray(guide?.[key]))guide[key].filter(usable).forEach((s,i)=>add(plan,title+' '+(i+1),s))
  }
  if(usable(guide?.pass))add(plan,t('建议通过条件','Proposed acceptance criteria'),guide.pass)
  const before=t('开始前','Before the trial')
  add(before,t('起止日期','Trial dates'),t('填写计划开始日和复核日。','Enter the start date and review date.'))
  add(before,t('验收条件','Acceptance criteria'),t(
    '先约定样本量、关键指标、最低改善幅度与不可接受的错误。','Agree on sample size, metric, minimum improvement and unacceptable errors before testing.'))
  for(const week of [t('第 1 周','Week 1'),t('第 2 周','Week 2')]){
    add(week,t('实际样本数','Cases tested'),t('每种方法按相同规则计数。','Apply the same counting rule to each method.'))
    add(week,t('通过数','Cases passed'),t('根据预先约定的条件判定。','Count cases that meet the agreed criteria.'))
    add(week,t('严重错误数','Critical errors'),t('单独记录漏报和未经批准的操作。','Note missed exceptions and unauthorized actions separately.'))
    add(week,t('复核总时长（分钟）','Total review time (minutes)'),t('包含人工纠错时间。','Include time spent correcting mistakes.'))
    add(week,t('关键指标实测值','Measured outcome'),t('注明指标名称、数值与单位。','Record the metric, value and unit.'))
    add(week,t('复验证据','Evidence reference'),t('仅填脱敏的本地记录编号。','Use anonymized local record IDs only.'))
  }
  const review=t('第 14 天','Day 14')
  add(review,t('与对照组的差异','Change from control'),t('按相同单位比较，并说明例外情况。','Compare like units and explain exceptions.'))
  add(review,t('验收结果','Acceptance result'),t('记录是否达标及依据，或说明证据缺口。','Record whether the criteria were met and why, or identify missing evidence.'))
  add(review,t('决定与下一步','Decision and next step'),t('记录继续、缩小范围或停止的理由及复核日期。','Explain whether to continue, narrow the scope or stop. Set the next review date.'))
  return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
}

// The product experiment has two cohorts. Suppliers are research methods,
// never experiment arms. Do not include account details or untrusted free text.
export function cohortCSV(item,english=false){
  const trial=item?.report?.trial
  if(item?.status!=='delivered')return ''
  if(!english&&!trial&&item.report?.guide?.key==='support-interviews'){
    const rows=[
      ['阶段','记录项','填写方法','售后主管组','店主组'],
      ['准备','纳入规则与起止日','只填分组规则和日期。同一商户只归入一组，两组观察期相同。未知留空，实测为零填 0。'],
      ['准备','报价与验收条件','同一试点范围和报价，记录谁有权验收和决定预算，只填角色。'],
      ['第 1 周','受邀商户数','按独立商户去重。只记汇总，不写联系人或工单信息。'],
      ['第 1 周','已访谈商户数','只计真实访谈。模拟画像和重复访谈不增加人数。'],
      ['第 1 周','有预算负责人参与的商户数','仅计实际参加沟通的预算负责人。'],
      ['第 2 周','开始试用商户数','只计实际开始试用的商户。'],
      ['第 2 周','待审批商户数','尚未决定的商户单列，不能算实付。'],
      ['第 2 周','已实付商户数','仅计已确认实际收款的独立商户，不含内部测试或采购意向。'],
      ['第 2 周','已退款商户数','在实付中单列有退款的商户，另记全额退款数。'],
      ['复核','下次验证','比较相同观察期内的实际付款、退款和复核成本。样本有限时只调整访谈顺序。']
    ]
    return '\ufeff'+rows.map((r,i)=>(i?[...r,'','']:r).map(cell).join(',')).join('\r\n')+'\r\n'
  }
  if(!['teamwork','setup','value','tie','full','card'].includes(trial?.stage))return ''
  const t=(zh,en)=>english?en:zh
  const rows=[[t('阶段','Phase'),t('记录项','Measure'),t('填写方法','Instructions'),
    t('对照组（原流程）','Control (current)'),t('实验组（只改一项）','Variant (one change)')]]
  const add=(phase,label,instructions)=>rows.push([phase,label,instructions,'',''])
  const first=t('第 1 周','Week 1'),second=t('第 2 周','Week 2'),review=t('复核','Review')
  const teams=trial.stage==='teamwork',renewal=trial.stage==='full',card=trial.stage==='card'
  const unit=card?t('合格访客','eligible visitors'):teams?t('试用团队','trial teams'):renewal?t('新付费账户','new paying accounts'):t('试用账户','trial accounts')
  const firstOutcome={
    teamwork:t('7 天内用真实结果做出决定的团队','Teams deciding from a real result within 7 days'),
    setup:t('7 天内完成首次真实任务的账户','Accounts completing a first real task within 7 days'),
    full:t('7 天内再次完成任务的账户','Accounts repeating the task within 7 days')
  }[trial.stage]
  add(first,t('负责人和窗口','Owner and window'),t('只填角色、纳入标准与起止日。同一批次，等长观察，未知留空，实测为零填 0。','Use roles, eligibility rules and dates. Use the same cohort and equal windows. Leave unknowns blank. Record measured zeros as 0.'))
  add(first,t('对照与改动','Test design'),t('原流程保持不变。只改一个环节，两组价格相同，按以下单位随机分组。','Keep the control unchanged. Vary one step at the same price. Randomize by the unit below.'))
  add(first,t('每组最低样本数','Minimum group size'),t('开始前约定。未达到时继续观察。','Agree before assignment. Wait if either group falls short.'))
  add(first,t('最低可接受提升（百分点）','Minimum gain (percentage points)'),t('预先约定主指标、目标差值和停止条件。','Agree on the primary outcome, target difference and stop rule beforehand.'))
  add(second,t('分组总数','Assigned total'),t('每组全部'+unit+'，去重，包含分组后未使用的对象。','All assigned '+unit+', counted once. Include inactive units.'))
  if(card){
    add(second,t('开始试用人数','Trial starts'),t('按注册前的原始分组计数，未注册的人仍在分组总数内。','Count by assignment before signup. Keep non-signups in the assigned total.'))
    add(review,t('首次获得实际结果的人数','Visitors reaching a useful result'),t('两组沿用同一个核心任务标准。','Use the same activation event for both groups.'))
  }
  if(teams)add(second,t('接入的团队数','Teams connected'),t('只作过程记录。接入不代表已用结果做决定。','Diagnostic only. Connection alone does not demonstrate use.'))
  if(firstOutcome){
    add(review,firstOutcome,t('两组都观察满 7 天再填，排除样例操作。','Wait for 7 days of follow-up in both groups. Exclude demo actions.'))
    add(review,t('7 天完成率（%）','7-day outcome (%)'),t('上一行 ÷ 本组分组总数 × 100。分母为 0 时留空。','Previous row ÷ assigned total × 100. Leave blank for zero denominator.'))
  }
  if(renewal)add(review,t('已到续费日的账户','Accounts due'),t('仅纳入同一截止日已到期的账户。','Count only accounts due by the common cutoff.'))
  add(review,renewal?t('实付续费账户','Paid renewals'):t('实付数','Paid count'),
    renewal?t('只计已到期且已实付续费的账户。','Count actual paid renewals among accounts due.'):
    t('同批试用全部结束后，按分组单位核实实付。口头意愿和点击不计。','Wait until all trials close. Verify actual payments per assigned unit. Exclude intentions and clicks.'))
  add(review,renewal?t('续费率（%）','Renewal rate (%)'):card?t('访客实付率（%）','Visitor-to-paid rate (%)'):t('试用实付率（%）','Trial-to-paid rate (%)'),
    renewal?t('实付续费账户 ÷ 已到期账户 × 100。无人到期时留空。','Paid renewals ÷ accounts due × 100. Leave blank if none are due.'):
    t('实付数 ÷ 本组分组总数 × 100。分母为 0 时留空。','Paid count ÷ assigned total × 100. Leave blank for zero denominator.'))
  if(card){
    add(review,t('辅助指标：试用实付率（%）','Secondary trial-to-paid rate (%)'),t('实付数 ÷ 开始试用人数 × 100。无人开始试用时留空。','Paid count ÷ trial starts × 100. Leave blank if no trials started.'))
    add(review,t('退款人数','Visitors refunded'),t('在相同退款观察期内单列，核对实付是否持续。','Review refunds separately over equal follow-up periods.'))
  }
  add(review,t('差值与下一步','Difference and next step'),t('主指标的实验组比例减对照组比例，单位为百分点。对照简报中的停止条件，写下反例和下次复核日期。','Subtract control rate from variant rate for the primary outcome in percentage points. Check the brief’s stop rule. Record counterexamples and a review date.'))
  return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
}

export function downloadTrial(item,english=false,cohort=false){
  const csv=cohort?cohortCSV(item,english):trialCSV(item,english)
  if(!csv||typeof document==='undefined')return false
  const link=document.createElement('a')
  link.download=[cohort?'Global-Startup-Cohort':'Global-Startup-Trial',reportDate(item.report),english?'en':'zh'].filter(Boolean).join('-')+'.csv'
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  try{
    link.href=url
    link.click()
    return true
  }finally{
    setTimeout(()=>URL.revokeObjectURL(url),2000)
  }
}
