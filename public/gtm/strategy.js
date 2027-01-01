// Three competing uses of a single experiment slot. This is a transparent
// priority rule, not a conversion model, budget approval or posting mechanism.
const count = n => Number.isSafeInteger(n) && n>=0
const known = n => typeof n==='string' && !!n.trim()
const label = (v,fallback) => {
  if(!known(v))return fallback
  const chars=Array.from(v.trim().replace(/\s+/gu,' '))
  return chars.length>20 ? chars.slice(0,19).join('')+'…' : chars.join('')
}
const company=s=>label(s.product,'当前产品')
const who=s=>label(s.audience,'目标客户')
const what=s=>label(s.pain,'首次关键任务')
const budgetRole=s=>label(s.buyer,'采购决策人')
const row=(status,metric,detail,action)=>({status,metric,detail,action})
function cohort(s) {
  const {trials:t,activated:a,paid:p,delivered:d,eligible:e,renewed:r}=s
  if([t,a,p,d,e,r].some(x=>x!=null&&!count(x))||
    (count(t)&&count(a)&&a>t)||(count(a)&&count(p)&&p>a)||
    (count(t)&&count(p)&&p>t)||(count(d)&&[t,a,p].some(x=>count(x)&&d>x))||
    (count(e)&&count(r)&&r>e))return 'invalid'
  return [t,a,p].every(count)?'complete':'missing'
}
const path = {
 reach:{title:'甲 · 找对人',owner:'市场负责人',output:'一条通过核验的场景假设',freeze:'引导步骤和报价',observe:'符合条件的主动咨询',test:'同一入口能否再次获得合格咨询'},
 activate:{title:'乙 · 首次成功',owner:'产品负责人',output:'一个可独立完成的首项任务',freeze:'渠道和购买条件',observe:'同批机构能独立提交的首次成果',test:'拿走演示和提示后能否独立完成'},
 sell:{title:'丙 · 推进采购',owner:'销售负责人',output:'一页供预算人决定取舍的材料',freeze:'流量来源和首次体验',observe:'预算人实际完成的审批步骤',test:'客户能否自行完成下一步采购'},
 retain:{title:'丙 · 再次使用',owner:'客户成功负责人',output:'一份可复用的上期结果',freeze:'新客渠道和定价',observe:'下一次真实工作中的复用行为',test:'下一周期内客户是否再次使用成果'}
}
export function decide(s) {
  const {trials:t,activated:a,paid:p,delivered:d,target:n,goal}=s
  const state=cohort(s)
  if(state==='invalid') return {block:row('risk','先核对口径','试用、完成、实付、交付的机构数应依次不增，复购也不能超过到期机构数。','逐项核对同批和到期口径。无法确认的数字留空，在修正前保留当前方案。')}
  if(count(p)&&count(d)&&d<p) return {block:row('risk','优先保护交付',`本批 ${p} 家实付，${d} 家已交付，还有 ${p-d} 家需要核对进度。尚无法判断是否逾期。`,'暂停扩大获客。先核对同一订单、交付期限、领取权限和客户能否取回，再恢复增长试验。')}
  if(goal==='retain' && (p>0||s.eligible>0||s.repeats>0))return {key:'retain',why:'本轮目标是保留客户。先追踪下一次实际任务，再单独核对续费。'}
  if(state==='missing')return {key:goal==='sell'?'sell':goal==='activate'?'activate':'reach',provisional:true,why:'尚缺同批数据。先按目标安排调研，不据此调配正式预算。'}
  if(!t)return {key:'reach',provisional:true,why:'本批没有已结束的试用。先做客群调研，尚无市场胜出证据。'}
  if(!a)return {key:'activate',why:`${t} 家已结束试用，均未完成首次任务。先检查能否得到可用成果。`}
  if(count(n)&&n>t)return {key:'reach',why:`目标比本批试用总数多 ${n-t} 家。只打磨现有购买页面不足以达到该规模。`}
  if(count(n)&&n>a)return {key:'activate',why:`即使现有完成者全部购买，离目标仍差 ${n-a} 家。先扩大成功体验的人群。`}
  if(p===t||(count(n)&&n>0&&p>=n))return {key:'retain',why:'当前批次已全部实付或已达到数量目标。先验证现有客户下一次是否仍会使用。'}
  if(goal==='reach' && s.qualified===0)return {key:'reach',why:'当前目标是获客，所录合格咨询为零。先核查受众能否辨认适用场景。'}
  if(t-a===a-p)return {key:goal==='sell'?'sell':'activate',why:'两个环节未继续的机构数相同，先依本轮目标选一处作为试验起点。'}
  return t-a>a-p ? {key:'activate',why:`未完成首次任务的有 ${t-a} 家，多于完成后未付的 ${a-p} 家。先验证首次操作能否产出有用结果。`}:
    {key:'sell',why:`完成后未付的有 ${a-p} 家，多于未完成的 ${t-a} 家。优先确认购买人能否据此决策。`}
}
function card(s,key,detail,action) {
  const d=decide(s)
  if(d.block)return row('risk','暂不启动',d.block.detail,`先保留${path[key].freeze}，暂停准备${path[key].output}。${d.block.action}`)
  const active=d.key===key
  return row(active?'todo':'info',active?'本轮首选':'备选方案',detail,action)
}
const thirdPath=(s,key)=>key==='retain'||(key!=='sell'&&s.goal==='retain')?'retain':'sell'
const sameMotion=(a,b)=>a===b||(['retain','sell'].includes(a)&&['retain','sell'].includes(b))
const nextDates=(today,days)=>{
  if(![7,14,30].includes(days)||!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null
  const t=Date.parse(today+'T00:00:00Z')
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==today||Number(today.slice(0,4))>9998)return null
  return [0,Math.floor(days/2),days-1,days].map(i=>new Date(t+86400000*i).toISOString().slice(0,10))
}
export const steps=[
  {id:11,title:'本轮先走哪条路',gap:'市场、产品和销售同时改动，难以确定下一步和资源优先级',apply(s){
    const d=decide(s)
    if(d.block)return d.block
    const plan=path[d.key]
    if(d.key==='reach')return row(d.provisional?'todo':'info',plan.title,d.why,
      `用免费预览查“${who(s)}如何处理${what(s)}”。列出 3 家候选的来源、核对日期和适用场景，先选一类客户验证。`)
    return row(d.provisional?'todo':'info',plan.title,d.why,`${plan.owner}为${who(s)}准备${plan.output}，验证${plan.test}。保持${plan.freeze}不变。`)
  }},
  {id:12,title:'路径甲聚焦一个客群',gap:'渠道试验没有筛选标准，容易把低价值访问当成有效触达',apply(s){
    const scope=known(s.audience)&&known(s.pain)
    const deadline=/^(核对|交付|审核|采购|选定|签署|整理|提交|发出|选出|上线)/.test(what(s))?`何时完成${what(s)}`:'最晚哪天必须做决定'
    return card(s,'reach',scope?`只验证${who(s)}是否遇到“${what(s)}”。有明确决策、期限和采购意向才记录为合格咨询。`:
      '先定义一种角色和一件正在发生的事。角色或任务缺失时，仅保留调研提纲。',
      scope?`先问“涉及哪个市场？${deadline}？预算范围方便透露吗？”没有具体任务的回答单列，未披露的预算留空。`:
        '在“谁负责、何时要做、做错会返工什么”三栏填入一个真实场景，暂不增加入口。')
  }},
  {id:13,title:'路径乙加快首次产出',gap:'缺少可以交付给下一岗位的首次成果定义',apply(s){
    const proof=label(s.proof,'一个能复核的结果')
    return card(s,'activate',`给${who(s)}一份只需完成“${what(s)}”的最小任务。验收候选为${proof}。`,
      known(s.proof)?`用脱敏样例独立试做，记下首次耗时、可查来源条数和总条数。请${budgetRole(s)}判断能否直接用结果决策。`:
        '先写明接收人、可用结果和一个拒收原因。只删掉首次产出前可后置的一项输入。')
  }},
  {id:14,title:'路径丙验证购买与复用',gap:'没有区分采购前的证明与付费后继续使用的理由',apply(s){
    if(thirdPath(s,decide(s).key)==='retain')return card(s,'retain',`复用场景围绕“${what(s)}”。核对上次的成果能否被下次任务直接继承。`,
      `为${who(s)}列出仍有效的结论和必须重做的判断。下一次只更新变化项，分别核对复用和实付续期。`)
    const alt=label(s.alternative,'目前做法')
    return card(s,'sell',`给${budgetRole(s)}一页选择题，围绕${company(s)}与${alt}的交付差异做决定。`,
      `按同一任务各填一行。方案〔 〕样例〔 〕费用与周期〔 〕交付天数〔 〕。无凭证填未知。写下保留${alt}的条件。`)
  }},
  {id:15,title:'列出暂缓的两项投入',gap:'选择主路径后仍缺少明确的资源取舍清单',apply(s){
    const d=decide(s)
    if(d.block)return row('risk','冻结三条路径','当前条件不足以开展外部增长试验，已有客户交付仍优先。','暂停拓客、改版和销售试验。保留客户当前入口，等待问题解除。')
    const postpone={reach:'新增受众与入口',activate:'重做新手流程',sell:'更改采购说明',retain:'增加复用功能'}
    const keys=['reach','activate',thirdPath(s,d.key)].filter(k=>k!==d.key)
    return row('info','暂缓两项',`${path[d.key].owner}只在${who(s)}中验证一个场景，暂不向其他市场追加投入。`,
      `暂缓${postpone[keys[0]]}、${postpone[keys[1]]}。若有客户无法取回已购成果，优先处理交付。`)
  }},
  {id:16,title:'检验一条记录能否改判',gap:'样本很小时单条误记足以影响优先级，决策缺乏敏感性检查',apply(s){
    const d=decide(s)
    if(d.block)return row('risk','暂不推演',d.block.detail,'先确认数据可靠和客户可领取已购成果，再评估单条记录对方向的影响。')
    if(d.provisional||!s.trials||cohort(s)!=='complete'){
      const first=Array.isArray(s.competitors)&&s.competitors.find(c=>known(c?.name))
      return row('todo','暂不推演','试用数据尚不足，先做一次撤去单条证据的检查。只检验市场假设的依据。',`记录${label(first?.name,'首家候选')}的来源、日期与支持的结论。移除这条证据，若原判断无据可查，标为待核。`)
    }
    const edits=[['完成数减一',{activated:s.activated-1}],['完成数加一',{activated:s.activated+1}],
      ['实付数减一',{paid:s.paid-1}],['实付数加一',{paid:s.paid+1}]]
    const changes=edits.map(([edit,patch])=>[edit,decide({...s,...patch})]).filter(([,r])=>r.key)
    const flip=changes.find(([,r])=>r.key!==d.key)
    if(flip)return row('risk','可能改判',`假设${flip[0]}，优先顺序会从“${path[d.key].title}”变为“${path[flip[1].key].title}”。这只是假设。`,
      '先核对跨期、重复或迟到的记录。暂缓扩大试验，待下一批同口径数据复验。')
    if(!changes.length)return row('info','缺可比情形','单改一条完成或实付记录都会违反当前批次口径，无法单独评估。','回看原始业务事件，按同一机构成组核对完成、实付和交付。')
    return row('info',`${changes.length} 种仍同向`,`仅将完成数或实付数上下调整一家，在可比情形中仍优先“${path[d.key].title}”。`,
      '保留本轮方向。该检查只涉及单条计数修订，客户构成和真实因果仍需另行验证。')
  }},
  {id:17,title:'准备跨岗位交接单',gap:'口头决定没有明确的交接对象、工作样本和退回理由',apply(s){
    const d=decide(s)
    if(d.block)return row('risk','交由核验',d.block.detail,'由运营负责人核实异常。只回报异常类型、处理进度和下一次复核时间，避免转发客户资料。')
    const [receiver,reject]={
      reach:[known(s.buyer)?budgetRole(s):'研究人员与业务决策人','看不出为何选择该市场或依据不可查'],
      activate:['业务验收人','脱离演示后无法复现'],
      sell:[budgetRole(s),'缺少与现有方法的可比证据'],
      retain:['日常使用者','无法指出下次要沿用的结果']
    }[d.key]
    return row('info',path[d.key].owner,`${company(s)}本轮交接给${receiver}，对方有权根据任务需要退回。`,
      `交接单 · ${path[d.key].output}。验收人 · ${receiver}。退回条件 · ${reject}。保留一份脱敏样本供复核。`)
  }},
  {id:18,title:'检查策略是否反复摇摆',gap:'相邻两批推荐不同方向时，缺少延续或换向依据',apply(s){
    const d=decide(s),prev=s.previous
    if(!d.block&&(d.provisional||!s.trials))return row('todo','待配对','暂时没有足够的试用记录。两次预览只能核对研究的一致性，无法代替付费结果。',
      `保持${who(s)}、市场和问题相同，在两个日期分别预览。将候选、出处和建议并排，标注变化是否有新证据支持。`)
    if(d.block||!prev||![7,14,30].includes(s.windowDays)||[s,prev].some(p=>cohort(p)!=='complete'||!p.trials))
      return row('todo','待配对','需要相邻两个等长、均有结束试用的完整窗口才能比较工作重点。','核对两个窗口的机构范围和任务定义。任何一期数据缺失，都先保留原判断。')
    const before=decide({...prev,goal:s.goal,target:s.target})
    if(before.block)return row('risk','先核旧问题','上期记录提示存在未交付或待核事项。直接比较战略会忽略异常影响。','先确认上期异常是否已处理并记录结论，暂不把本期变化解释成增长机会。')
    const changed=d.key!==before.key
    return row('info',changed?'方向有变化':'方向一致',
      `按当前目标重算，相邻两个 ${s.windowDays} 天窗口依次建议“${path[before.key].title}”和“${path[d.key].title}”。`,
      !changed?'核对上期是否真正完成试验。若已做过，先换一种机制解释同一问题，避免原样重复。':
      sameMotion(d.key,before.key)?'同属路径丙。沿用客户决策资料，只切换采购验证与复用验证的重点。':
      '检查是否更换过客群或销售周期。先在一个小组验证新方向，保留旧版本供回退。')
  }},
  {id:19,title:'写下该方案的退出条件',gap:'行动计划不能提前判断哪些观察足以停止继续投入',apply(s){
    const d=decide(s)
    if(d.block)return row('risk','保持暂停',d.block.detail,`仅在问题解除并通过核对后，才重启${company(s)}的下一轮试验。`)
    const [trigger,alternative]={
      reach:['成员虽然看懂介绍，却都没有近期要做的任务','收窄至正在做决策的团队，重新检查渠道匹配'],
      activate:['用户能独立完成操作，但接收人仍需重做成果','恢复原流程，先修改交付标准'],
      sell:['预算人能说明价值，却明确没有本期采购窗口','停止反复报价，先确认决策时间'],
      retain:['客户已有下一次任务，却明确表示旧结果过期','停止追加提醒，先核查资料更新速度']
    }[d.key]
    return row('info','停止条件',`预先写下反证。如果${trigger}，对当前假设提出质疑。`,`${alternative}。关键来源无法复核时暂停采用该结论。缺反馈时不能推定客户拒绝。`)
  }},
  {id:20,title:'排出开工和复核日期',gap:'缺乏可以放进日历的启动、中点与到期决策',apply(s){
    const dates=nextDates(s.today,s.windowDays),d=decide(s)
    if(!dates)return row('todo','日期待补','缺少有效起始日期或周期。暂时不安排有误的复核日期。','选择起始日和 7、14 或 30 天周期。以开始日为第一天，完整周期结束后再复核。')
    if(d.block)return row('risk','先处理阻碍',`原复核日为 ${dates[3]}。因为仍有阻碍，当前不启动试验。`,`${dates[0]} 先核对异常，解决后重新选择起始日并计算完整周期。`)
    const plan=path[d.key]
    return row('info',dates[3],`${dates[0]} 至 ${dates[2]}，共 ${s.windowDays} 天。主看${plan.observe}。次日复核。`,
      `${dates[0]} 记录基线并准备${plan.output}。\n${dates[1]} 排查数据缺口。\n${dates[3]} 复核，决定保留、改动或暂停。`)
  }}
]
export const probes=[
 {id:11,a:{trials:20,activated:6,paid:2},b:{trials:20,activated:15,paid:2}},
 {id:12,a:{goal:'reach'},b:{audience:'财务运营负责人',pain:'核对月末发票'}},
 {id:13,a:{goal:'activate'},b:{goal:'activate',proof:'一份能复核的例外单',buyer:'财务主管'}},
 {id:14,a:{goal:'sell',buyer:'财务总监'},b:{goal:'retain',paid:3}},
 {id:15,a:{goal:'activate'},b:{goal:'sell'}},
 {id:16,a:{trials:10,activated:6,paid:2},b:{trials:20,activated:5,paid:1}},
 {id:17,a:{goal:'sell',buyer:'采购主管'},b:{goal:'reach'}},
 {id:18,a:{windowDays:7,trials:20,activated:6,paid:2,previous:{trials:10,activated:2,paid:1}},b:{windowDays:7,trials:20,activated:6,paid:2,previous:{trials:10,activated:9,paid:1}}},
 {id:19,a:{goal:'reach'},b:{goal:'sell'}},
 {id:20,a:{today:'2028-02-27',windowDays:7},b:{today:'2028-02-27',windowDays:14}}
]
