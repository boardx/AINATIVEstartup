// Match the complete task in the saved report. Never repeat the query, buyer
// name, company matches or free-text notes in a guide shared with interviewees.
const jobs = {
  '验证开源智能体的首个付费场景': {
    role:'试过自行部署的开发者', partner:'开发工具平台运营人员', event:'开源智能体安装和复用',
    trace:'最近一次从哪里找到工具，哪一步需要求助，后来又独立完成过几次相同任务？',
    metric:'首次跑通、七天内复用和付费支持选择', private:'访问凭据、配置文件或内部运行记录'
  },
  '为创始人比较可试行的商业化路径': {
    role:'参与定方向的创始人', partner:'孵化器项目负责人', event:'商业化路径选择',
    trace:'最近一次，哪些选项进入了讨论，最后依据什么作了决定？',
    metric:'实际改变或保留的决定', private:'内部决策材料'
  },
  '每周跟踪竞品的产品与融资变化': {
    role:'跟踪竞品的研究员', partner:'创投平台运营人员', event:'竞品产品或融资动态核查',
    trace:'最近一次，你怎么核对消息来源，核对后有没有采取行动？',
    metric:'核查耗时和实际用途', private:'内部关注名单'
  },
  '复核电商售后退款申请': {
    role:'处理退款的售后人员', partner:'客服系统实施人员', event:'退款申请复核',
    trace:'最近一次，哪些信息影响了退款决定，结果是怎么确认的？',
    metric:'复核耗时和改判次数', private:'订单号或退款凭证'
  },
  '比对合同与公司条款范本': {
    role:'参与合同初审的法务人员', partner:'合同平台实施人员', event:'合同条款比对',
    trace:'最近一次，你依据哪个版本核对条款，最后是怎样决定是否修改的？',
    metric:'初审用时和退回次数', private:'合同原文或签约方名称'
  },
  '复核合并请求中的代码变更': {
    role:'审查代码的维护者', partner:'代码托管平台实施人员', event:'代码合并审查',
    trace:'最近一次，从提交变更到决定是否合并，哪些检查影响了结果？',
    metric:'审查用时和补改次数', private:'源代码或仓库地址'
  },
  '核对供应商发票与采购入库记录': {
    role:'核对发票的应付会计', partner:'财务软件实施人员', event:'发票与入库记录核对',
    trace:'最近一次，你怎样判断发票、采购单和入库记录能否对上，后来怎么处理？',
    metric:'核对用时和补件次数', private:'票据原件或银行账号'
  },
  '整理门诊记录供接诊医生核对': {
    role:'核对门诊记录的医生', partner:'病历系统实施人员', event:'门诊记录核对',
    trace:'只谈流程，最近一次从整理记录到确认完成，哪些步骤需要医生参与？',
    metric:'核对用时和修改次数', private:'病历、录音或患者信息'
  },
  '核验停车场进出车辆并分流放行异常': {
    role:'负责放行的停车场值班员', partner:'道闸系统实施人员', event:'停车场车辆放行核验',
    trace:'最近一次，车辆如何通过核验，有没有需要人工接手的步骤？',
    metric:'等待时间和人工接手次数', private:'车牌、轨迹或监控画面'
  },
  '给客服工单分类并分派处理队列': {
    role:'分派工单的客服人员', partner:'工单平台实施人员', event:'客服工单分派',
    trace:'最近一次，你怎样确定工单归属，后来有没有转交其他岗位？',
    metric:'首次分派用时和转交次数', private:'工单原文或聊天记录'
  },
  '按员工权限检索企业内部资料': {
    role:'查找内部资料的员工', partner:'企业文档平台实施人员', event:'企业内部资料检索',
    trace:'最近一次，查找结果怎样影响了下一步，有没有因权限而停止的情况？',
    metric:'查找用时和未找到的次数', private:'内部文档、链接或账号'
  }
}

const general = {
  role:'亲自做过这项工作的人', partner:'可能参与交接的服务方',
  trace:'最近一次，从开始到结束你实际做了什么，结果怎样？',
  metric:'实际用时和结果', private:'业务原件或账号'
}

const stages = {
  idea:'当时哪些地方用原来的做法就够了，还有什么没解决吗？',
  pilot:'最近有没有试过另一种做法，若有，你用什么标准比较两次结果？',
  selling:'这次哪些岗位实际投入了时间，各花了大约多久？',
  scale:'同类工作换过人或团队来做吗，若有，结果有什么异同？',
  unknown:'你当时怎么判断事情已经办妥，或者可以先不做？'
}

const routes = {
  service: {
    other:'能决定是否采购服务的人',
    questions:[
      '当时由谁验收结果，依据是什么？',
      '过去是否单独为这类结果付过费，付费或没付费的原因是什么？'
    ],
    evidence:'区分已付、未付和不清楚。若只能内部完成，先搁置外包设想。'
  },
  partner: {
    questions:[
      '那次有平台或外部服务商参与吗，若有，实际负责哪一步？',
      '过去考虑过接入外部服务吗，若有，最后依据什么决定接入或放弃？'
    ],
    evidence:'对照双方说法，若无法确认实际转交，渠道仍待验证。'
  },
  product: {
    other:'负责选择日常工具的人',
    questions:[
      '如果做过多次，哪些步骤可以照用，哪些每次都要重新处理？',
      '最近有没有考虑过换工具，若有，最后换了还是沿用原方法，为什么？'
    ],
    evidence:'对照两次做法。若每次都要重新设计，先别假定能共用一套工具。'
  },
  unknown: {
    other:'能说明决策过程的人',
    questions:[
      '当时哪些岗位参与了决定，各自负责什么？',
      '过去有没有为这件事投入时间以外的资源，若有，用在了哪里？'
    ],
    evidence:'单次经历不能证明有重复需求，先核实发生频率。'
  }
}

function lookup(table,key,fallback) {
  return typeof key==='string' && Object.hasOwn(table,key) ? table[key] : fallback
}

const jobsEn = {
  'Validate the first paid workflow for an open-source AI agent': {
    role:'developers who tried self-deploying an open-source agent', partner:'developer tool platform operators', event:'open-source agent installs and repeat runs',
    trace:'The last time you discovered a tool, where did setup stall, and how many times did you rerun that exact task independently afterward?',
    metric:'first-run completion, 7-day reuse and paid deployment choices', private:'credentials, config files or internal runtime logs'
  },
  'Compare testable commercialization paths for startup founders': {
    role:'founders deciding go-to-market scope', partner:'accelerator program leads', event:'commercialization path decisions',
    trace:'In your last decision, which options were on the table and what evidence settled the call?',
    metric:'decisions actually changed or confirmed', private:'confidential board or strategy docs'
  },
  'Track weekly competitor product and funding changes': {
    role:'analysts tracking competitors', partner:'venture intelligence platform operators', event:'competitor product or funding checks',
    trace:'The last time you verified an update, how did you check primary sources and did it trigger an action?',
    metric:'verification time and downstream use', private:'private watchlists'
  },
  'Review e-commerce post-purchase refund requests': {
    role:'post-purchase refund reviewers', partner:'helpdesk implementation specialists', event:'refund request reviews',
    trace:'In your most recent refund review, which order facts determined the outcome and who signed off?',
    metric:'review minutes and supervisor overrides', private:'order IDs or payout receipts'
  },
  'Compare incoming contracts against company playbook clauses': {
    role:'legal reviewers handling first-pass contracts', partner:'CLM implementation specialists', event:'contract playbook checks',
    trace:'On the last contract you reviewed, which standard template did you compare against and how were redlines approved?',
    metric:'first-pass review minutes and revision cycles', private:'raw contract text or counterparty names'
  },
  'Review pull request code changes against team rules': {
    role:'maintainers reviewing pull requests', partner:'Git/CI platform integrators', event:'merge request code reviews',
    trace:'On your last PR review, which checks between submission and merge changed the outcome?',
    metric:'review minutes and rework commits', private:'proprietary source code or repo URLs'
  },
  'Match supplier invoices against purchase orders and receipts': {
    role:'AP accountants matching invoices', partner:'ERP implementation consultants', event:'three-way invoice matching',
    trace:'On the last mismatched invoice, how did you reconcile PO, receipt and invoice lines and resolve the gap?',
    metric:'reconciliation minutes and vendor follow-ups', private:'raw invoices or bank account numbers'
  },
  'Draft clinical encounter notes for physician verification': {
    role:'physicians verifying encounter notes', partner:'EHR implementation specialists', event:'clinical note reviews',
    trace:'Focusing strictly on workflow steps, what required physician edits between draft generation and chart sign-off?',
    metric:'review minutes and edited fields', private:'patient charts, recordings or PHI'
  },
  'Verify parking gate vehicle passes and route access exceptions': {
    role:'attendants handling gate exceptions', partner:'parking gate integrators', event:'vehicle gate exception checks',
    trace:'During the last gate exception, how was the vehicle verified and when did a human step in?',
    metric:'wait time and manual interventions', private:'license plates, movement logs or camera footage'
  },
  'Verify parking-lot vehicle entries and triage gate exceptions': {
    role:'attendants handling gate exceptions', partner:'parking gate integrators', event:'vehicle gate exception checks',
    trace:'During the last gate exception, how was the vehicle verified and when did a human step in?',
    metric:'wait time and manual interventions', private:'license plates, movement logs or camera footage'
  },
  'Classify and route incoming customer support tickets': {
    role:'support agents triaging tickets', partner:'helpdesk integrators', event:'support ticket routing',
    trace:'On the last ticket batch, how did you assign queue ownership and were any tickets reassigned later?',
    metric:'first-triage minutes and reassignments', private:'raw ticket text or chat transcripts'
  },
  'Triage support tickets and route them to owning queues': {
    role:'support agents triaging tickets', partner:'helpdesk integrators', event:'support ticket routing',
    trace:'On the last ticket batch, how did you assign queue ownership and were any tickets reassigned later?',
    metric:'first-triage minutes and reassignments', private:'raw ticket text or chat transcripts'
  },
  'Answer internal knowledge queries under strict role permissions': {
    role:'employees searching internal documentation', partner:'enterprise content platform integrators', event:'internal document lookups',
    trace:'On your last lookup, how did the retrieved answer affect your next step and did permission boundaries block anything?',
    metric:'lookup minutes and unanswered queries', private:'internal documents, URLs or account IDs'
  },
  'Retrieve internal documents strictly within employee permissions': {
    role:'employees searching internal documentation', partner:'enterprise content platform integrators', event:'internal document lookups',
    trace:'On your last lookup, how did the retrieved answer affect your next step and did permission boundaries block anything?',
    metric:'lookup minutes and unanswered queries', private:'internal documents, URLs or account IDs'
  }
}

const zhToEnTask = {
  '验证开源智能体的首个付费场景': 'Validate the first paid workflow for an open-source AI agent',
  '为创始人比较可试行的商业化路径': 'Compare testable commercialization paths for startup founders',
  '每周跟踪竞品的产品与融资变化': 'Track weekly competitor product and funding changes',
  '复核电商售后退款申请': 'Review e-commerce post-purchase refund requests',
  '比对合同与公司条款范本': 'Compare incoming contracts against company playbook clauses',
  '复核合并请求中的代码变更': 'Review pull request code changes against team rules',
  '核对供应商发票与采购入库记录': 'Match supplier invoices against purchase orders and receipts',
  '整理门诊记录供接诊医生核对': 'Draft clinical encounter notes for physician verification',
  '核验停车场进出车辆并分流放行异常': 'Verify parking-lot vehicle entries and triage gate exceptions',
  '给客服工单分类并分派处理队列': 'Triage support tickets and route them to owning queues',
  '按员工权限检索企业内部资料': 'Retrieve internal documents strictly within employee permissions'
}

const generalEn = {
  role:'practitioners who personally execute this workflow', partner:'service or platform partners involved in handoffs',
  trace:'Walk through the most recent time you ran this end to end: what did you actually do and what happened?',
  metric:'actual elapsed time and outcome', private:'raw business records or account credentials'
}

const stagesEn = {
  idea:'Where was your current workaround already good enough, and what remained unresolved?',
  pilot:'Have you tried an alternative approach recently, and if so, how did you compare the two results?',
  selling:'Which roles actually spent time on that run, and roughly how long did each spend?',
  scale:'Has another person or team run this exact workflow, and how did outcomes differ?',
  unknown:'How did you tell the task was good enough to close — or safe to defer?'
}

const routesEn = {
  service: {
    other:'budget owners authorized to buy external services',
    questions:[
      'Who signed off on the final deliverable, and against what checklist?',
      'Have you paid separately for this outcome before — and why did you pay (or decline to pay)?'
    ],
    evidence:'Separate paid, unpaid and unknown cases. If work must stay strictly in-house, pause external service assumptions.'
  },
  partner: {
    questions:[
      'Was an external platform or service partner involved last time, and which exact step did they own?',
      'Have you evaluated third-party add-ons before, and what decided whether you integrated or walked away?'
    ],
    evidence:'Cross-check both sides; until live handoffs are confirmed, channel distribution remains unverified.'
  },
  product: {
    other:'owners responsible for selecting everyday team tools',
    questions:[
      'Across repeated runs, which steps stay identical and which require custom judgment every time?',
      'Have you considered switching tools recently — did you switch or stay put, and why?'
    ],
    evidence:'Compare two real runs; if rules change every time, do not assume teams can share one self-serve tool yet.'
  },
  unknown: {
    other:'stakeholders who can explain the approval process',
    questions:[
      'Which roles weighed in on that decision, and what did each own?',
      'Have you committed budget beyond staff time to this problem before, and where did it go?'
    ],
    evidence:'A one-off incident does not prove recurring demand — verify 30-day frequency first.'
  }
}

export function interviewGuide(report,path,en=false) {
  const founder=report?.founder
  const context=founder?.version===1 && founder.context?.ready===true ? founder.context : null
  if(en){
    const mappedTask=typeof context?.task==='string'&&Object.hasOwn(zhToEnTask,context.task)?zhToEnTask[context.task]:context?.task
    const job=lookup(jobsEn,mappedTask,generalEn)
    const route=lookup(routesEn,context && path,routesEn.unknown)
    const stage=lookup(stagesEn,context?.stage,stagesEn.unknown)
    const other=route===routesEn.partner ? job.partner : route.other
    const scope=job===generalEn ? 'Exact workflow task unverified. ' : context?.buyerKnown===true ? '' : 'Budget owner unverified. '
    return {
      who:`${scope}Interview both ${job.role} and ${other}, confirming how responsibilities split.`,
      questions:[
        job.event ? `Over the past 30 days, how many ${job.event} did you personally handle (0 is fine)?` :
          'Which concrete workflow task are we examining, and how many times did you personally do it in the last 30 days (0 is fine)?',
        job.trace,stage,...route.questions
      ],
      proof:`Record 0 if never done or unknown if forgotten — stop probing either way. When a real episode exists, log ${job.metric}. ${route.evidence}`,
      avoid:`Obtain consent first and record anonymized notes only — never collect names, contact details, or ${job.private}. Stated future intent never counts as payment.`
    }
  }
  const job=lookup(jobs,context?.task,general)
  const route=lookup(routes,context && path,routes.unknown)
  const stage=lookup(stages,context?.stage,stages.unknown)
  const other=route===routes.partner ? job.partner : route.other
  const scope=job===general ? '具体任务待核实。' : context?.buyerKnown===true ? '' : '付费方待核实。'
  return {
    who:scope+'可分别找'+job.role+'和'+other+'，先核实各自分工。',
    questions:[
      job.event ? '过去 30 天，你参与过几次'+job.event+'（可以是零）？' :
        '你想讨论的是哪项具体工作，过去 30 天亲自做过几次（可以是零）？',
      job.trace,stage,...route.questions
    ],
    proof:'没做过记零，想不起来记未知，两者都停问。有实例再记'+job.metric+'。'+route.evidence,
    avoid:'先征得同意，只记匿名摘要，不收姓名、联系方式、'+job.private+'。未来购买意愿不算实际付款。'
  }
}
