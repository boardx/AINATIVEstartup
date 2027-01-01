// A discussion guide. Every signal remains a hypothesis until independently observed.
const count = x => Number.isSafeInteger(x) && x >= 0
const clean = x => typeof x === 'string' ? x.trim().replace(/\s+/gu, ' ') : ''
const subject = (x, fallback) => {
  const chars = Array.from(clean(x))
  return chars.length > 23 ? chars.slice(0, 22).join('') + '…' : chars.join('') || fallback
}
const product = s => subject(s.product, '这款产品')
const job = s => subject(s.pain, '这项工作')
const segment = s => subject(s.audience, '目标团队')
const result = (status, metric, detail, action) => ({status, metric, detail, action})
const loose = s => !clean(s.audience) || /^(?:所有|任何|每个|每家|全部|每一)[类种家个的]*(?:人|企业|公司|团队|组织|用户|行业)$|^(?:大众|大家|用户|所有人|everyone|all|anyone|all companies)$/i.test(clean(s.audience))

// The groups are disjoint subsets of completed trial cohorts, not web visits.
function groups(s) {
  const {trials:t, activated:a, paid:p} = s
  if ([t,a,p].some(x => x != null && !count(x)) ||
      (count(t) && count(a) && a > t) || (count(a) && count(p) && p > a) ||
      (count(t) && count(p) && p > t)) return 'invalid'
  if (![t,a,p].every(count)) return 'missing'
  if (!t) return 'empty'
  return [
    {label:'未完成首次任务', n:t-a, ask:'请停在最后一次操作。你当时期待看到什么？'},
    {label:'完成后未购买', n:a-p, ask:'下一次遇到同一任务时，你最终用了什么？'},
    {label:'实付', n:p, ask:'哪件事让你们在那一天决定付款？'}
  ]
}
const interviewOrder = g => [g[0],g[1]].filter(x => x.n).sort((a,b) => b.n-a.n)
const task = {
  reach:['寻找方案','上一次你从哪里听说这种做法？是什么让你愿意花时间点开？'],
  activate:['首次操作','从打开到第一次得到可用结果，你在哪一步停下来找过帮助？'],
  sell:['预算流转','当时你把结果交给了谁？对方要求的下一份材料是什么？'],
  retain:['再次使用','上次完成后，下一次类似任务相隔多久？那次是怎样做的？']
}

export const steps = [
  {id:1, title:'筛出真正做过任务的人', gap:'受众标签无法判断受访者是否遇到过该问题', apply(s){
    if (loose(s)) return result('todo','补充范围','受众范围还不足以抽样。优先选择能复述一次具体操作的执行人。', `先问“最近一次需要${job(s)}时，你负责了哪一步？”用职责、业务阶段和触发事件重写人群。`)
    return result('info','筛选问题',`先找${segment(s)}里亲自做过这项工作的人。区分任务记录与个人回忆。`, `“上次遇到‘${job(s)}’是哪一天？你亲手做了什么？”可当场对照任务日期，仅记核实状态，不收截图。`)
  }},
  {id:2, title:'核对使用者和预算人', gap:'使用者喜欢产品并不能说明预算由谁批准', apply(s){
    const buyer = subject(s.buyer,'')
    if (!buyer) return result('todo','预算人待核',`还不知道谁能为${product(s)}批准预算。先画出实际签批顺序。`, '“最近采购类似工具时，谁提出、谁验收、谁批准？哪一步可以叫停？”仅记录岗位。')
    if (clean(s.buyer)===clean(s.audience)) return result('info','核实兼任',`使用者和预算人都填了${buyer}，仍需确认其独立决策权限。`, '“上一次你能直接决定的采购是什么？超过什么条件需要其他岗位加入？”记下例外条件。')
    return result('info','双线核对',`先按${segment(s)}使用、${buyer}审批的假设分别核实。只记录职责和材料类型。`, `问使用者“上次交了什么？”再问${buyer}“审批需要什么？”并排列出已交材料、必需材料、仍缺材料。`)
  }},
  {id:3, title:'还原一次真实决策', gap:'询问未来意愿容易得到礼貌的肯定，缺少真实经过', apply(s){
    const [label,question] = Object.hasOwn(task,s.goal) ? task[s.goal] : ['原始情境','是什么让你那一天开始处理？']
    return result('info',label,`围绕“${job(s)}”重放一件已经结束的事。先不展示${product(s)}的方案。`, `“请从最近一次说起。${question}后来发生了什么？”\n触发〔 〕  操作〔 〕  转折〔 〕  结果〔 〕`)
  }},
  {id:4, title:'选出优先访谈的一组', gap:'仅看总付费率会混淆首次使用问题与购买问题', apply(s){
    const g=groups(s)
    if(g==='invalid') return result('risk','口径冲突','已结束试用、完成首次任务、实际付款应逐级包含。当前输入不支持访谈分组。','按同一批机构去重，确认实付都在已完成首次任务的机构内，再重新选择样本。')
    if(g==='missing') return result('todo','待分组','缺少同批试用、首次完成或实付数。访问次数无法补足这些数据。','补齐同一批已结束试用的三个数字。暂时只访谈可复述最近一次任务的人。')
    if(g==='empty') return result('todo','暂无试用','本批没有已结束的试用，无法判断试用环节的障碍。','先请目标用户复现一次现有做法。记录他们愿意开始试用所需的最小条件。')
    const [first,next]=interviewOrder(g)
    if (!first) return result('info','实付组',`本批 ${g[2].n} 家完成任务且实付，尚无流失样本。可以先调查购买的触发事件。`,g[2].ask+' 再找其他批次的未购买者核实哪些条件缺失。')
    const split=`同批 ${s.trials} 家试用中，${g[0].n} 家未完成，${g[1].n} 家完成后未购买，${g[2].n} 家实付。`
    if (first.n===next?.n) return result('info','两组并列',split+'两段流失并列。','两组各找一家自愿参与者。分别重放卡住步骤和采购经过，保留不同解释。')
    return result('info',first.label,split+'优先了解流失较多的一组。',`先问${first.label}的团队“${first.ask}”再问谁决定了下一步。`)
  }},
  {id:5, title:'准备成对访谈样本', gap:'只访谈一种结果的团队容易误判共同原因', apply(s){
    const g=groups(s)
    if(!Array.isArray(g)) return result(g==='invalid'?'risk':'todo','配对待定','缺少有效的对照组规模，不能预设已有多少对愿意参加的机构。','先核对分组。按场景、团队阶段和试用时间匹配，再确认双方自愿参与。')
    const [a,b]=interviewOrder(g)
    const compare = g[2].n ? g[2] : b
    if(!a||!compare) return result('todo','仅一个结果组',`本批只有“${g.find(x=>x.n).label}”组。没有能说明差异的成对样本。`,'收集一条反例，等待下一批同类团队出现不同结果。暂不把共同表述解释为购买原因。')
    const n=Math.min(3,a.n,compare.n)
    return result('info',`最多先做 ${n} 对`,`从“${a.label}”和“${compare.label}”各选 ${n} 家作为首轮上限。实际数量取决于自愿参与情况。`, '匹配相同任务和相近规模，问同一组问题。若放宽规模，注明差异。任务不同就分开记录。')
  }},
  {id:6, title:'重放客户的替代做法', gap:'替代品名称无法揭示用户不愿迁移的关键步骤', apply(s){
    const alt = subject(s.alternative,'')
    return alt ? result('info','切换成本',`把${alt}当作现有做法来核实。区分能替换的步骤和必须保留的资产。`,`“能用虚构数据演示一次${alt}吗？”换用${product(s)}做相同任务，记录重新录入步数、两次耗时和必留格式。`):
      result('todo','替代待查','现有做法尚未描述。手工流程、交给同事或搁置都值得记录。',`“上次要${job(s)}，当时选了哪种做法？如果先不处理，会影响哪项后续工作？”`)
  }},
  {id:7, title:'设计推翻假设的追问', gap:'只收集支持产品主张的例子，缺少反例', apply(s){
    if(!clean(s.proof))return result('todo','先定标准',`还没定义${product(s)}解决问题后的可见结果。`,'“如果这次只能保留一个结果，你会留下什么？哪一种错误会让你放弃使用？”把可验收条件写成一句话。')
    return result('info','反例问题',`“${subject(s.proof)}”是待核的证据。先确认客户用什么标准判断合格。`, '若无标准，先约定一个可验证的结果。若有，问“最近一次达到这个标准却仍沿用旧方法，发生了什么？”')
  }},
  {id:8, title:'区分异议和采购障碍', gap:'客户没有购买的多种可能被混成了价格问题', apply(s){
    const buyer=subject(s.buyer,'审批人')
    if(!count(s.quotes)||!s.quotes) return result('todo','先查报价前',count(s.quotes)?'本期没有有效报价。报价前的疑虑仍需向客户核实。':'报价数未知，暂不判断客户是否见过报价。',`“在把方案交给${buyer}之前，你还缺哪项证明？上次你在哪一步暂缓了决定？”`)
    return result('info','异议分流',`记录了 ${s.quotes} 次有效报价。报价与实付是独立汇总，无法相减推断流失。`,`逐份核实“${buyer}最后要求补什么？”每份只记一个首要反馈，再汇总。缺样例〔 〕缺流程〔 〕超预算〔 〕其他〔 〕未知〔 〕。`)
  }},
  {id:9, title:'识别实际使用频率', gap:'重复使用或口头好评被直接理解为真实续费', apply(s){
    const window=[7,14,30].includes(s.windowDays)?`近 ${s.windowDays} 天`:'本期'
    if(count(s.repeats)&&s.repeats>0) return result('info','查第二次',`${window}记录了 ${s.repeats} 家重复使用机构。付费是否延续仍要单独核对。`,'“第二次做什么？沿用了哪份结果？”区分返工、同类任务复用和全新需求。记录省掉的步骤。')
    return result('todo','查任务周期',count(s.repeats)?`${window}没有记录到重复使用。先排除工作周期比观察期更长的可能。`:'重复使用情况未知。先核实下一次任务出现的时间。',`“下一次需要${job(s)}大概在什么时候？谁会再次发起？”到任务自然出现时再核对行为。`)
  }},
  {id:10, title:'把访谈结论变成承诺', gap:'好的评价缺少可复查的下一步，未区分承诺与成交', apply(s){
    const next=({activate:'完成一次样例操作',reach:'提供一个脱敏任务',sell:'安排一次预算复核',retain:'在下次任务复用结果'})
    const proposal=Object.hasOwn(next,s.goal)?next[s.goal]:'核实一项判断'
    return result('info','结束记录',`给${segment(s)}一个可拒绝的下一步。口头同意只记意愿，实际完成后再更新行为。`,`“你愿意${proposal}吗？”拒绝后停止跟进。同意后记录匿名角色、约定日期、需交付的简报版本或复核表、实际结果。`)
  }}
]

export const probes = [
 {id:1,a:{audience:'所有企业'},b:{audience:'在试点客服系统的支持主管'}},
 {id:2,a:{audience:'分析员'},b:{audience:'分析员',buyer:'运营主管'}},
 {id:3,a:{goal:'reach'},b:{goal:'sell'}},
 {id:4,a:{trials:100,activated:15,paid:7},b:{trials:100,activated:70,paid:7}},
 {id:5,a:{trials:10,activated:3,paid:0},b:{trials:10,activated:3,paid:2}},
 {id:6,a:{},b:{alternative:'手工工作表'}},
 {id:7,a:{},b:{proof:'当天拿到三条带出处的建议'}},
 {id:8,a:{quotes:0},b:{quotes:2,buyer:'业务负责人'}},
 {id:9,a:{repeats:0,windowDays:7},b:{repeats:1,windowDays:7}},
 {id:10,a:{goal:'activate'},b:{goal:'retain'}}
]
