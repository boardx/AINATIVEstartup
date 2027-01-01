// Questions and interview targets are editorial hypotheses. Evidence and strategy
// come only from this quote or saved report, never from a fresh catalogue lookup.
const topics=[
  ['有试用但付费转化低的创业团队','按完成的一轮选客验证','创始人的客户访谈复盘会',{
    'Decisions Lab':'模拟买家的反对意见中，哪些能在下一轮真人访谈中重现？',
    Conveo:'若只访谈近期流失的试用者，哪类购买障碍会被漏掉？',
    'Feedback Intelligence':'留出最近一批用户的使用结果后，原先的付费预测还能成立吗？'
  }],
  ['负责多仓库规范的工程经理','按活跃仓库','现有的代码评审会',{
    'CodeAnt AI':'换一个仓库后，哪些规则要重新配置？请记录维护时间。',
    CodeRabbit:'只改路径过滤器时，哪些评论会消失？请保留前后对照。',
    Greptile:'子目录触发多条规则时，维护者能追溯每条评论吗？'
  }],
  ['处理跨渠道退货的客服主管','按复核完成的异常订单','售后复盘会',{
    Gorgias:'多次退款横跨人工和自动流程时，谁能核实已退金额？',
    'Minimal AI':'撤销写入权限后，还能生成供主管复核的退款草稿吗？',
    'Yuma AI':'异常转人工时，主管能否看到触发规则和已执行动作？'
  }],
  ['负责合同初审的法务经理','按通过法务复核的合同','合同审批复盘会',{
    LegalOn:'更新内部标准后，能否追溯旧审查所用的版本？',
    Luminance:'同一条款在不同模板中出现时，能否按模板解释差别？',
    'General Legal':'哪些步骤计入律师服务范围，二次修改如何计费？'
  }],
  ['每周核对融资记录的基金研究负责人','按核验完成的公司','投研团队的周会',{
    Harmonic:'同名公司更换域名后，如何避免错并融资记录？',
    Crunchbase:'融资公告有补充更正时，能否还原前后两个数值？',
    Dealroom:'同一轮分批交割时，如何辨认重复计入的金额？'
  }],
  ['近期要调整产品定位的 B2B 创始人','按定期复查的产品线','输单复盘会',{
    'Extruct AI':'同一买家更换搜索起点后，哪些备选仍会出现？',
    Trissino:'一条变更提醒能否追溯到改变买家选择的原始公告？',
    Harmonic:'缩小到同一预算负责人后，哪些相邻产品应退出比较？'
  }],
  ['负责应付账款审批的财务主管','按复核完成的发票','月末对账复盘会',{
    Clerked:'收货记录晚于发票时，能否暂停并追踪补件？',
    Cifrato:'从直连改为手工导入后，重复单号会被标记吗？',
    'IronLedger.ai':'费用跨物业分摊后，谁能看见各方待批金额？'
  }],
  ['承担工单转派责任的客服主管','按成功交接的工单','客服交接会',{
    Open:'客户两次要求转人工，接手者会收到几份记录？',
    Duckie:'规则拦截一次操作后，主管能否回看触发条件？',
    Parahelp:'工单被重新指派时，如何核对上一位经办人的动作？'
  }],
  ['上线前验证结账流程的增长负责人','按真人复核的实验','产品发布评审会',{
    Rehearsals:'界面改版前后，真人反馈和模拟结果在哪些环节相反？',
    'Primitive Labs':'哪类人群的模拟路径和已知行为差距最大？',
    Tenera:'留出一次历史实验后，预测误差会改变发布决定吗？'
  }],
  ['负责跨部门知识库的运营主管','按通过引用核验的答复','内部知识库评审会',{
    Sentra:'撤销权限后，历史摘要里还能看到受限信息吗？',
    Verra:'文件无法读取时，能否找出受影响的答案？',
    'Kanu AI':'引用的旧提案已被替代时，谁能发现过期承诺？'
  }],
  ['处理多规格询盘的工业销售主管','按审核通过的报价单','销售报价评审会',{
    Forgepoint:'材料成本变化后，审批人能否看到受影响的报价行？',
    Emanate:'同一询价经电话和邮件到达时，如何排查重复报价？',
    'Modern Industrials':'订单规格与原报价不符时，谁能阻止自动录入？'
  }]
]
const fallback=[
  '最近一次为该任务批准预算的人','按验收通过的交付件','现有客户的工作复盘会',
  ['请用同一份脱敏样本演示，哪些步骤仍需人工完成？',
    '发生一次失败后，谁负责纠正，能否追溯原始记录？',
    '迁移或退出时，数据和历史结果能否完整导出？']
]
const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
function clean(value){
  return typeof value==='string'?value.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/gu,' ').trim():''
}
function link(value){
  if(typeof value!=='string'||value.length>2048||!/^https:\/\/[^/?#@\s]+(?:[/?#]|$)/i.test(value)||
    /[<>"'\\\s\p{Cc}\p{Cf}]/u.test(value))return ''
  try{
    const u=new URL(value)
    return u.username||u.password?'':u.href
  }catch{return ''}
}
function shortlist(examples){
  if(!Array.isArray(examples)||examples.length!==3)return
  const rows=[]
  for(const e of examples){
    const name=clean(e?.name),summary=clean(e?.summary),url=link(e?.documentation)||link(e?.source)
    if(!name||name.length>240||!summary||summary.length>640||!url)return
    const checked=/^\d{4}-\d{2}-\d{2}$/.test(clean(e.checked))?clean(e.checked):''
    rows.push({name,summary,url,checked})
  }
  if(new Set(rows.map(r=>r.name.normalize('NFKC').toLowerCase())).size!==3)return
  const topic=topics.find(t=>rows.every(r=>Object.hasOwn(t[3],r.name)))
  const [buyer,unit,channel,checks]=topic||fallback
  for(const [i,r] of rows.entries())r.check=topic?checks[r.name]:checks[i]
  return {buyer,unit,channel,rows,specific:!!topic}
}
function matrix(data){
  return `<table><caption>${data.specific?'三家候选的核对重点':'通用核对框架'} · 以下问题待验证</caption>
    <colgroup><col><col></colgroup>
    <thead><tr><th scope="col">候选与来源</th><th scope="col">资料摘要与待验证问题</th></tr></thead>
    <tbody>${data.rows.map(r=>`<tr>
      <th scope="row"><a href="${escape(r.url)}" target="_blank" rel="noopener noreferrer">${escape(r.name)} ↗</a>${r.checked?`<small>${r.checked}</small>`:''}</th>
      <td><span>${escape(r.summary)}</span>${escape(r.check)}</td>
    </tr>`).join('')}</tbody></table>`
}
const title='30 天竞品决策书'
export function launchPreview(examples){
  const data=shortlist(examples)
  if(!data)return ''
  return `<details class="launch-brief" data-launch-preview><summary>${title} · 免费查看三家对照</summary>
    ${matrix(data)}
    <p>下次复查时重开来源，核对关键条件是否改变。只有影响验收或成本的变化，才需要重做选择。完整简报附四个决策节点。</p>
  </details>`
}
function plan(item){
  if(!item?.report||item.status&&item.status!=='delivered')return
  const data=shortlist(item.report.matches)
  if(!data)return
  const {buyer,unit,channel,rows,specific}=data
  const {position,experiment,pivot}=item.report.strategy||{}
  // Keep the user's question and private account metadata out of the worksheet.
  // Preserve the complete recommendation or refer to it, never cut off a condition.
  function note(label,input){
    const s=clean(input)
    if(!s||s.length>320||/https?:|[<>]/i.test(s))return ''
    return label+'「'+s+'」'
  }
  const intro=(specific?'面向准备验证商业化的团队。':'三家公司未确认能互相替代，先用通用框架核实同一任务。')+
    '以下是基于本次简报的验证建议。买家、计费方式和样本门槛均为假设。'
  const steps=[
    [1,'确认谁有预算',`先向${buyer}核对最近一次采购。记录当时实际比较的方案、审批人和未选择的理由。三家中没有进入同一任务选型的，先单列为线索。`,note('核对简报中的切入点',position)],
    [7,'验证触达渠道',`以${channel}为候选入口，邀请 5 位同类买家自愿提供脱敏案例。用相同输入复核三家，记录每个答案的出处。若不足 2 位能提供案例，先调整渠道或缩小客群。`],
    [14,'对照价格和成本',`试算${unit}计费与按月订阅的差别。对同一批任务计入复核、返工和切换成本。记录预算上限、可接受的计费方式和拒绝理由。样本不足或出现越权时，暂停扩大试用。`,note('对照简报中的实验',experiment)],
    [30,'决定继续还是停止',`重新核对三家资料和实测记录。若有真实付费、再次使用且单次实收能覆盖交付成本，才扩大试点。若始终无人愿为结果付费，停止当前方案，先排查需求、价格或采购权限。临近保存期限请提前下载。`,note('复核简报中的调整条件',pivot)]
  ]
  return {data,intro,steps,rows}
}
export function launchPlan(item){
  const p=plan(item)
  if(!p)return ''
  return `<section class="launch-brief" data-launch-plan><h3>${title}</h3><p>${p.intro}</p>
    ${matrix(p.data)}<ol>${p.steps.map(([day,label,body,extra])=>`<li>
      <strong>第 ${day} 天 · ${label}</strong><p>${body}</p>${extra?`<p class="launch-note">${escape(extra)}</p>`:''}
    </li>`).join('')}</ol></section>`
}
export function launchText(item){
  const p=plan(item)
  if(!p)return ''
  return [title,p.intro,'三家候选 · 待验证问题',
    ...p.rows.map(r=>[r.name,r.summary,r.url,r.checked,r.check].filter(Boolean).join('\n')),
    ...p.steps.map(([day,label,body,extra])=>[`第 ${day} 天 · ${label}`,body,extra].filter(Boolean).join('\n')),
    '实际买家与渠道 ______ 预算上限 ______ 拒绝理由 ______',
    '实收 ______ 全部交付成本 ______ 再次使用记录 ______',
    '继续或停止的依据 ______ 负责人 ______ 下次复核日 ______'].join('\n\n')
}
