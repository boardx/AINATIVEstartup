const stages = {idea:'构思', pilot:'试点', selling:'销售', scale:'规模化', unknown:'待确认'}
const stagesEn = {idea:'Idea', pilot:'Pilot', selling:'Selling', scale:'Scaling', unknown:'Unconfirmed'}
const parts = [
  ['position','产品切入点'], ['workflow','AI 原生工作流'],
  ['experiment','两周验证计划'], ['pivot','何时调整方向']
]
const partsEn = [
  ['position','Product Wedge'], ['workflow','AI-Native Workflow'],
  ['experiment','Two-Week Validation Plan'], ['pivot','When to Pivot']
]

const list = value => Array.isArray(value) ? value.filter(Boolean) : []
const text = value => typeof value === 'string' ? value.trim() : Number.isFinite(value) ? String(value) : ''
const join = (...items) => [...new Set(items.map(text).filter(Boolean))].join(' · ')
const count = (n, en = false) => Number.isInteger(n) && n >= 0 ? (en ? n + ' profiles' : n + ' 家') : (en ? 'Unverified' : '待核实')

// Export the saved snapshot only. A later catalogue refresh must not change the evidence.
export function founderText(report, english) {
  const f = report?.founder
  if (f?.version !== 1 || !f.context || !f.market) return ''
  const en = Boolean(english ?? (report?.locale === 'en'))
  const {context, market, design, economics} = f
  const paths = context.ready === false ? [] : list(f.paths)
  const choices = paths.length ? list(f.choices) : []
  const trends = paths.length ? list(f.trends) : []
  const fit = choices.find(choice => choice.key === 'fit')
  const order = list(fit?.order)
  const rank = path => order.includes(path.id) ? order.indexOf(path.id) : order.length
  paths.sort((a,b) => rank(a) - rank(b))
  const names = new Map(paths.map(path => [path.id, path.title]))
  const sources = new Map()
  function cite(value) {
    const url = text(value)
    if (!/^https:\/\/[^/?#@\s]+(?:[/?#]|$)/i.test(url) || /[\s<>"\\\p{Cc}\p{Cf}]/u.test(url)) return ''
    try {
      const parsed = new URL(url)
      if (parsed.username || parsed.password) return ''
    } catch { return '' }
    if (!sources.has(url)) sources.set(url, sources.size + 1)
    return '[' + sources.get(url) + ']'
  }

  if (en) {
    const rows = ['Global Startup AI · Startup Agent · Startup Strategy Report']
    const section = title => rows.push('', '[' + title + ']')
    const field = (label, value) => { if (text(value)) rows.push(label + ': ' + text(value)) }
    const rules = {clarify:'Awaiting clarification (no quota used)', quota:'Daily model quota reached', unavailable:'Model temporarily unavailable'}
    field('Generated', report.time)
    field('Dataset Revision', market.revision || 'Not provided')
    field('Evidence Checked', market.checked || 'Not provided')
    field('Prompt', report.query)
    field('Subject Company', report.subject)
    section('Recommended Decision')
    if (text(f.headline)) rows.push(text(f.headline))
    if (f.conclusion !== f.headline) field('Recommendation', f.conclusion)
    field('Rationale', fit?.why)
    field('To Verify', f.unknown)
    const d = f.discovery
    if (d) {
      field('Persona Basis', new Map([['observed','Consented behavioral data'],['synthetic','AI synthetic personas'],['starting','Starting with no data']]).get(d.basis) || 'Unconfirmed')
      field('First Step', d.experiment)
      field('Example Hypothesis', d.example)
      field('Gate to Continue', d.gate)
      for (const c of list(d.checks)) field('Adjacent Tool', join(c.name, cite(c.source), c.summary, c.angle))
    }
    if (paths.length) field('Route Analysis', f.aiUsed === true ? 'Rule analysis + Workers AI stress-test notes' : 'Deterministic rule analysis')
    const engine = report.engine === 'rules' ? join('Rule analysis', rules[report.fallback])
      : report.engine?.startsWith?.('@cf/') ? 'Workers AI deep analysis' : ''
    field('Peer Ranking & Strategy Engine', engine)

    section('Input Constraints & Open Assumptions')
    field('Workflow Task', context.task)
    field(context.buyerKnown ? 'Target Buyer' : 'Assumed Buyer', context.buyer)
    field('Startup Stage', stagesEn[context.stage] || stagesEn.unknown)
    for (const item of list(context.signals)) field(item.label, item.quote)
    for (const question of list(context.questions)) field('Open Question', question)
    if (!paths.length && !f.conclusion) rows.push('Insufficient context. Add buyer and workflow details before selecting a route.')

    section('Comparable Market & Funding Scope')
    if (Number.isInteger(report.count)) field('Profiles Searched', count(report.count, true))
    if (report.scope && !text(market.scope).includes(report.scope)) field('Search Filter', report.scope)
    field('Market Sample Scope', market.scope)
    field('Curated Profiles', count(market.pool, true))
    field('Comparable Profiles', count(market.comparable, true))
    if (market.partial != null) field('Partial Task Matches', count(market.partial, true))
    field('With Verifiable Single Round', market.comparable ? count(market.knownFunding, true) : 'No comparable sample')
    field('Market Summary', market.summary)
    field('Scope Limitations', market.limitation)
    rows.push('Funding amounts reflect single historical round disclosures in USD.')
    for (const signal of list(market.signals)) {
      rows.push('', join(signal.title, signal.date, cite(signal.url)))
      field('Evidence', signal.detail)
    }

    if (paths.length && list(report.alternatives).length) {
      section('Other Workflow Substitutes')
      rows.push('Separately checked substitutes excluded from startup sample counts. Verify live substitutability against primary documentation.')
      for (const item of list(report.alternatives).slice(0,5)) {
        rows.push('', join(item.name, item.checked, cite(item.url)))
        field('Workflow Fit', item.job)
        field('Same-Task Check', item.comparison)
      }
    }
    if (trends.length) {
      section('Technical Shifts & Scenarios')
      rows.push('Citations correspond to published observations. Future scenarios and implications remain hypotheses.')
    }
    for (const [i, trend] of trends.entries()) {
      rows.push('', (i+1) + '. ' + join(trend.title, trend.publisher, trend.date, cite(trend.url)))
      field('Observed', trend.observation)
      field('Future Scenario', trend.scenario)
      field('Implication', trend.implication)
      field('Watch Signal', trend.watch)
    }

    if (paths.length) section('Commercialization Routes & 90-Day Gates')
    for (const [i, path] of paths.entries()) {
      rows.push('', (i+1) + '. ' + text(path.title))
      field('Offer', path.offer)
      field('Why', path.why)
      field('Trade-off', path.tradeoff)
      field('Linked Shift', trends.find(t => t.id === path.trendId)?.title)
      if (f.aiUsed === true) field('Workers AI Stress-Test Note', path.aiNote)
      for (const step of list(path.milestones)) {
        field('  ' + text(step.period), step.action)
        field('  Gate to Continue', step.gate)
      }
      field('Stop / Pivot Trigger', path.stop)
      field('Fallback Route', names.get(path.moveTo))
    }

    if (choices.length) section('Route Ranking by Decision Priority')
    for (const choice of choices) {
      rows.push('')
      field(choice.label, list(choice.order).map(id => names.get(id)).filter(Boolean).join(' → '))
      if (choice !== fit) field('Ranking Rationale', choice.why)
      field('Prerequisite', choice.condition)
    }

    if (paths.length && design) {
      section('AI Delivery & Review Architecture')
      field('Input', design.input)
      field('AI Action', design.ai)
      field('Human Review & Sign-off', design.approval)
      field('Feedback & Regression', design.feedback)
    }
    if (paths.length && economics) {
      section('Unit Economics')
      field('Unit', economics.unit)
      field('Formula', economics.formula)
      field('Primary Metric', economics.metric)
      field('Guardrail Metric', economics.counter)
    }

    section('Competitor & Peer Candidates')
    const unclear = context.ready === false && !report.subject
    const matches = unclear ? [] : list(report.matches).filter(m => m?.company?.name)
    if (!matches.length) rows.push('Insufficient sample evidence to confirm direct competitors.')
    for (const [i, {company:c, kind, reason, validation:v}] of matches.entries()) {
      const label = v?.label || (kind === 'direct' ? 'Direct peer candidate' : 'Adjacent product')
      rows.push('', (i+1) + '. ' + join(c.name, label, c.checked))
      const shown = list(market.signals).some(s => s.detail === c.summary && s.url === c.source)
      field('Summary', join(shown ? 'See market evidence above' : c.summary, cite(c.source)))
      if (v?.check) field('Same-Task Check', join(v.check, cite(v.url)))
      else field('Match Basis', reason)
      field('Product Links', join(cite(c.website), cite(c.documentation)))
      for (const cohort of list(c.cohorts)) {
        field('Cohort Record', join(cohort.year, cohort.program, cohort.batch, cite(cohort.source), cite(cohort.proof)))
      }
      if (Number.isFinite(c.funding) && c.funding > 0) {
        field('Historical Single Round', join('$' + c.funding.toLocaleString('en-US'), c.round, c.announced, cite(c.fundingUrl)))
      }
    }
    if (!unclear && (report.engine !== 'rules' || !report.founder.unified)) {
      section(report.founder.unified ? 'Model-Suggested Alternative Experiments' : 'Strategy & Validation')
      for (const [key, label] of partsEn) field(label, report.strategy?.[key])
    }

    if (sources.size) section('Source Citations')
    for (const [url, id] of sources) rows.push('[' + id + '] ' + url)
    section('Decision Review Worksheet')
    rows.push(
      'Meeting Date __________  Owner __________  Next Review Date __________',
      'Selected Route __________  Deferred Routes & Why ____________________',
      'Core Hypothesis ____________________  Validation Action ____________________',
      'Sample Size ______  Baseline ______  Continue Gate ______  Stop Gate ______',
      'Observed Outcome ____________________  Evidence Link ____________________',
      'Collected Revenue ______  Unit Cost ______  Repeat Purchase Log ____________________',
      'Review Decision: [ ] Continue  [ ] Adjust  [ ] Switch Route  [ ] Stop',
      'Decision Basis ____________________  Next Action & Deadline ____________________'
    )
    return rows.join('\n')
  }

  const rows = ['Global Startup AI · Startup Agent · 创业决策报告']
  function section(title) {
    rows.push('', '【' + title + '】')
  }
  function field(label, value) {
    if (text(value)) rows.push(label + '　' + text(value))
  }
  const rules = {clarify:'请补充问题，未扣次数', quota:'模型额度已用完', unavailable:'模型暂不可用'}
  field('生成时间', report.time)
  field('数据版本', market.revision || '未提供')
  field('资料核对日期', market.checked || '未提供')
  field('分析问题', report.query)
  field('研究对象', report.subject)
  section('本次决策')
  if (text(f.headline)) rows.push(text(f.headline))
  if (f.conclusion !== f.headline) field('建议', f.conclusion)
  field('选择依据', fit?.why)
  field('待核实', f.unknown)
  const d=f.discovery
  if(d){
    field('画像来源',new Map([['observed','已获授权的行为数据'],['synthetic','AI 模拟画像'],['starting','暂时没有数据']]).get(d.basis)||'待确认')
    field('第一步',d.experiment)
    field('假设示例',d.example)
    field('继续投入的条件',d.gate)
    for(const c of list(d.checks))field('相邻产品',join(c.name,cite(c.source),c.summary,c.angle))
  }
  if (paths.length) field('路径分析', f.aiUsed === true ? '规则推演，另含 Workers AI 补充判断' : '规则推演')
  const engine = report.engine === 'rules' ? join('规则分析', rules[report.fallback])
    : report.engine?.startsWith?.('@cf/') ? 'Workers AI 参与分析' : ''
  field('竞品排序与验证建议', engine)

  section('输入约束与待核实假设')
  field('任务', context.task)
  field(context.buyerKnown ? '目标客户' : '假设客户', context.buyer)
  field('创业阶段', stages[context.stage] || stages.unknown)
  for (const item of list(context.signals)) field(item.label, item.quote)
  for (const question of list(context.questions)) field('待确认', question)
  if (!paths.length && !f.conclusion) rows.push('信息不足，补全关键条件后再选择路径。')

  section('当前竞争与融资口径')
  if (Number.isInteger(report.count)) field('竞品检索样本', count(report.count))
  if (report.scope && !text(market.scope).includes(report.scope)) field('检索范围', report.scope)
  field('市场统计范围', market.scope)
  if (![market.pool, market.comparable, market.knownFunding].every(n => text(market.summary).includes(n + ' 家'))) {
    field('精研档案', count(market.pool))
    field('可比公司', count(market.comparable))
    if(market.partial!=null)field('部分匹配',count(market.partial))
    field('有可追溯融资金额', market.comparable?count(market.knownFunding):'无可比样本')
  }
  field('市场观察', market.summary)
  field('范围限制', market.limitation)
  rows.push('融资金额按历史单轮公告记录，单位为美元。')
  for (const signal of list(market.signals)) {
    rows.push('', join(signal.title, signal.date, cite(signal.url)))
    field('证据', signal.detail)
  }

  if (paths.length && list(report.alternatives).length) {
    section('其他替代工具')
    rows.push('额外核对的工作方式，不计入公司样本。产品能力以原文为准，实际替代性需实测。')
    for(const item of list(report.alternatives).slice(0,5)){
      rows.push('',join(item.name,item.checked,cite(item.url)))
      field('适用任务',item.job)
      field('同题验证',item.comparison)
    }
  }
  if (trends.length) {
    section('技术大趋势与未来情景')
    rows.push('引文对应已公开的观察。未来情景和业务影响仍需验证。')
  }
  for (const [i, trend] of trends.entries()) {
    rows.push('', (i+1) + '. ' + join(trend.title, trend.publisher, trend.date, cite(trend.url)))
    field('已观察到', trend.observation)
    field('未来情景', trend.scenario)
    field('业务影响', trend.implication)
    field('跟踪信号', trend.watch)
  }

  if (paths.length) section('创业路径与阶段门槛')
  for (const [i, path] of paths.entries()) {
    rows.push('', (i+1) + '. ' + text(path.title))
    field('交付物', path.offer)
    field('理由', path.why)
    field('代价', path.tradeoff)
    field('相关趋势', trends.find(t => t.id === path.trendId)?.title)
    if (f.aiUsed === true) field('Workers AI 补充判断', path.aiNote)
    for (const step of list(path.milestones)) {
      field('  ' + text(step.period), step.action)
      field('  继续条件', step.gate)
    }
    field('停止或切换阈值', path.stop)
    field('触发后转向', names.get(path.moveTo))
  }

  if (choices.length) section('按决策偏好排序')
  for (const choice of choices) {
    rows.push('')
    field(choice.label, list(choice.order).map(id => names.get(id)).filter(Boolean).join(' → '))
    if (choice !== fit) field('排序理由', choice.why)
    field('适用条件', choice.condition)
  }

  if (paths.length && design) {
    section('AI 技术流程')
    field('输入', design.input)
    field('AI 处理', design.ai)
    field('审核与放行', design.approval)
    field('反馈与纠错', design.feedback)
  }
  if (paths.length && economics) {
    section('单位经济性')
    field('计量单位', economics.unit)
    field('计算方式', economics.formula)
    field('关键指标', economics.metric)
    field('反向检验', economics.counter)
  }

  section('竞品候选')
  const unclear=context.ready===false&&!report.subject
  const matches = unclear?[]:list(report.matches).filter(m => m?.company?.name)
  if (!matches.length) rows.push('当前样本不足以确定竞品。')
  for (const [i, {company:c, kind, reason, validation:v}] of matches.entries()) {
    const label = v?.label||(kind === 'direct' ? '直接竞品候选' : '相邻产品')
    rows.push('', (i+1) + '. ' + join(c.name, label, c.checked))
    const shown = list(market.signals).some(s => s.detail === c.summary && s.url === c.source)
    field('业务', join(shown ? '详见上文市场证据' : c.summary, cite(c.source)))
    if(v?.check)field('同题核对',join(v.check,cite(v.url)))
    else field('入选理由', reason)
    field('产品资料', join(cite(c.website), cite(c.documentation)))
    for (const cohort of list(c.cohorts)) {
      field('项目记录', join(cohort.year, cohort.program, cohort.batch, cite(cohort.source), cite(cohort.proof)))
    }
    if (Number.isFinite(c.funding) && c.funding > 0) {
      field('历史单轮融资', join('$' + c.funding.toLocaleString('en-US'), c.round, c.announced, cite(c.fundingUrl)))
    }
  }
  if(!unclear && (report.engine!=='rules'||!report.founder.unified)){
    section(report.founder.unified?'模型建议的备选实验':'建议与验证')
    for (const [key,label] of parts) field(label, report.strategy?.[key])
  }

  if (sources.size) section('引用链接')
  for (const [url, id] of sources) rows.push('[' + id + '] ' + url)
  section('决策会与复盘记录')
  rows.push(
    '会议日期 __________　负责人 __________　下次复盘日期 __________',
    '本次选择 __________　暂缓的路径及理由 ____________________',
    '关键假设 ____________________　验证动作 ____________________',
    '样本量 ______　基线 ______　继续门槛 ______　停止门槛 ______',
    '实际结果 ____________________　证据链接 ____________________',
    '实际收款 ______　单次成本 ______　复购记录 ____________________',
    '复盘决定 □ 继续　□ 调整　□ 切换路径　□ 停止',
    '决定依据 ____________________　下一步与期限 ____________________'
  )
  return rows.join('\n')
}
