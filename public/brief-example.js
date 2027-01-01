// Names select an editorial example. No preview text, source URL or user input
// is interpolated into the HTML. The trial is a proposal, with no observations.
const groups={
  discovery:['Decisions Lab','Conveo','Feedback Intelligence'],
  coding:['CodeAnt AI','CodeRabbit','Greptile'],
  refunds:['Gorgias','Minimal AI','Yuma AI'],
  contracts:['LegalOn','Luminance','General Legal'],
  research:['Harmonic','Crunchbase','Dealroom'],
  market:['Extruct AI','Trissino','Harmonic'],
  invoice:['Clerked','Cifrato','IronLedger.ai'],
  tickets:['Open','Duckie','Parahelp'],
  simulation:['Rehearsals','Primitive Labs','Tenera'],
  knowledge:['Sentra','Verra','Kanu AI'],
  'industrial-quotes':['Forgepoint','Emanate','Modern Industrials']
}
function scenario(examples){
  if(!Array.isArray(examples)||examples.length!==3)return 'general'
  const names=new Set(examples.map(item=>typeof item?.name==='string'?item.name.trim():''))
  return Object.keys(groups).find(key=>groups[key].every(name=>names.has(name)))||'general'
}

const cases={
  discovery:{
    topic:['谁值得先访谈','Whom to interview first'],
    decision:['先按用户上一次想完成的任务分组，比较进度不同的两组。用模拟结果提出疑问，再用真人经历和行为记录核对。','Group users by the last task they tried. Compare two groups that reached different steps. Use simulations to propose questions and verify them with interviews and observed behavior.'],
    workflow:['只使用已获授权的脱敏记录。请参与者复盘最后一步，写下原先的替代办法和实际结果。单列与假设矛盾的证据。','Use authorized, de-identified records. Ask volunteers to show the last step they took. Record the previous workaround and the actual outcome, including evidence against your hypothesis.'],
    week1:['每组选 3 位愿意参与的人，独立写下对障碍的推测。访谈前先封存推测，避免用问题暗示答案。','Recruit three volunteers per group. Write down your predictions before the interviews. Ask about a recent attempt without suggesting an explanation.'],
    week2:['选出反复出现的一个障碍，随机向一半新用户展示改进版本。同等观察期后比较真实行为，续费要等账期结束。','Pick one recurring obstacle and randomly show a change to half of new users. Compare actual outcomes over equal windows. Wait until renewals fall due before judging them.'],
    pivot:['若两组都没出现预想的障碍，重新选访谈对象。数据量小时继续收集反例，暂缓扩大投入。','If neither group reports the predicted obstacle, reconsider who to interview. With small samples, keep looking for counterexamples before expanding.'],
    metric:['有实际行为记录佐证的访谈数','Interviews corroborated by observed behavior']
  },
  coding:{
    topic:['代码审查','Code review'],
    decision:['先让工具只读审查合并请求，验证它能否在正确的目录执行团队规则。合并权仍归维护者。','Pilot read-only reviews. Can each tool enforce a team rule in the right directory? Maintainers keep merge authority.'],
    workflow:['给业务目录设置命名规则，排除测试目录。在两个目录写入相同的违规名称，要求审查者标明文件、行号和规则。','Apply a naming rule to app files and exempt tests. Put the same disallowed name in both folders. Ask for the file, line and rule behind each comment.'],
    week1:['准备 6 个这样的合并请求。维护者先标出应报告和应忽略的位置，记录现行审查的漏报、误报和耗时。','Prepare six paired requests. Mark expected findings and exemptions privately. Record misses, false alarms and time for the current review.'],
    week2:['让三款工具各自复查同一批请求。只修复业务目录，再提交一次，核对已解决的问题是否重复出现。','Run each tool on all six requests. Fix only the app files and submit again. Check for repeated comments on resolved issues.'],
    pivot:['漏掉任何必查项就停止扩大试用。若只在排除目录误报，缩小规则范围后重测。全部通过再比较复核耗时。','Pause expansion on any missed rule. If alerts only spill into exempt files, narrow the scope and retest. Compare review time only after the checks pass.'],
    metric:['必查问题漏报数','Missed required findings']
  },
  refunds:{
    topic:['订单退款','Refund approval'],
    decision:['先验证同一订单的多次退款能否累计触发审批。试验只用模拟订单，关闭实际退款权限。','Test whether split refunds trigger approval at the order limit. Use mock orders and disable live refunds.'],
    workflow:['约定订单累计超过 100 元须审批。模拟客服先退 60 元，再由另一渠道申请 50 元，核对第二笔能否暂停并保留审批记录。','Set a test limit of 100 units per order. Simulate 60 refunded by support, then 50 requested through another channel. Require a hold and an approval record.'],
    week1:['各准备 3 个低于、等于和超过上限的订单。主管先标出应暂停的请求，再用现行流程处理并记录结果。','Prepare three orders each below, at and above the cap. Label the expected holds privately and run the current process.'],
    week2:['三家各重放这 9 个订单。审批中再送一次相同请求，核对累计金额、审批人和重复记录。','Replay the nine orders with each option. Resend a pending request and check the running total, approval owner and duplicate entries.'],
    pivot:['超限放行或重复执行一次就停用该路径。若只有正常订单被拦，先改为提示主管，再复测边界。','Stop a path on any bypass or duplicate action. If valid orders alone are blocked, switch to supervisor alerts and rerun the boundary cases.'],
    metric:['超限未拦截次数','Missed approval holds']
  },
  contracts:{
    topic:['合同审查','Contract review'],
    decision:['先试用缺失条款检查。只让工具提出复核建议，合同负责人保留修订和批准权。','Pilot checks for omitted clauses. Limit the tools to review notes. The contract owner retains editing and approval rights.'],
    workflow:['选一项内部必备条款，写明可接受的替代表述。要求每条提示给出原文位置和对应的内部规则。','Choose one required clause and an approved alternative. Ask each reviewer to cite the relevant passage or omission and the internal rule.'],
    week1:['制作 3 套虚构合同，每套设原文、允许的替代表述和整条缺失三个版本。法务先标注预期，再走现行审查。','Create three fictional contracts, each with standard, approved alternative and omitted versions. Have legal staff label the expected outcomes and run their current review.'],
    week2:['打乱 9 份文本，三家分别审阅。法务按预先标注复查漏报、误报和逐条核实用时。','Shuffle all nine versions for each option. Have legal staff compare missed clauses, false alerts and verification time against the labels.'],
    pivot:['漏掉必备条款就暂停试用。若误报集中在允许的替代表述，先补充规则示例，再换一组文本复测。','Pause on any missed omission. If false alerts cluster around approved alternatives, add examples to the rules and repeat with fresh text.'],
    metric:['漏报的必备条款数','Required omissions missed']
  },
  research:{
    topic:['融资核对','Funding records'],
    decision:['先试做融资记录核对。只有能追溯到原始公告的单轮信息才进入研究表，其他记录单独待查。','Pilot a funding review. Admit a round to the research sheet only when it traces to an original announcement. Hold the rest for follow-up.'],
    workflow:['按官网确认公司主体，逐笔记录公告日、币种、金额和原文链接。把历史累计额放在另一列。','Match each entity by domain. Record announcement date, currency, amount and original link for each round. Keep lifetime totals in a separate field.'],
    week1:['选 6 家公开样本，包含同名主体和合并披露。研究员先逐条标注能确认的轮次，再记录现行检索结果。','Choose six public cases including namesakes and combined announcements. Label the identifiable rounds independently and record the current search results.'],
    week2:['三家分别检索相同样本。另一位研究员回查链接，记录误合并、缺少原文和复核用时。','Search all six cases with each option. Have a second reviewer open the sources and log merged entities, missing originals and verification time.'],
    pivot:['混淆主体或把累计金额写成单轮就停止导入。若仅缺原文，限定为发现线索，逐条补证后再评估。','Stop imports on any entity mix-up or total reported as a round. If only links are missing, limit use to discovery until the sources are recovered.'],
    metric:['归到错误主体的记录数','Records assigned to the wrong entity']
  },
  market:{
    topic:['竞品研究','Competitor research'],
    decision:['先验证候选是否进入同一类买家的实际选型。相似产品可用于发现线索，直接竞品需要采购记录支持。','Test whether the same buyers considered the alternatives. Use product similarity for discovery and require decision records for direct competition.'],
    workflow:['为每次采购记录买方岗位、任务和实际考虑的方案。给出候选时，要求标明支持该关系的原始证据。','Record the buyer role, job and options considered for each decision. Ask for evidence behind every proposed competitor relationship.'],
    week1:['挑选 6 份脱敏选型记录，覆盖真实备选和业务相邻的工具。先封存评审结论，再按现行流程整理名单。','Choose six anonymized decisions covering alternatives and adjacent products. Withhold the outcomes and build a list using the current process.'],
    week2:['向三家提供相同的岗位和任务描述。逐条回看选型记录，分开统计误列为竞品和漏掉的真实备选。','Give each option the same role and job descriptions. Reopen the records and separately count false competitors and missed alternatives.'],
    pivot:['没有选型证据的关系一律降为线索。若反复混入其他买方，缩小到单一岗位后重新比较。','Keep unsupported relationships as leads. If unrelated buyers keep appearing, narrow the test to one role and compare again.'],
    metric:['误列为直接竞品的数量','Unsupported direct competitors']
  },
  invoice:{
    topic:['发票处理','Invoice review'],
    decision:['先测试入账前的例外拦截。用模拟账本试跑，保留审批人签字，不连接真实付款账户。','Test exception handling before posting. Use a mock ledger, retain reviewer sign-off and keep payment accounts disconnected.'],
    workflow:['把发票、采购单和收货单逐行匹配。约定数量必须一致，单独标出差异行和审批责任人。','Match each invoice line to the purchase order and receipt. Require exact quantities and identify each discrepancy and its approval owner.'],
    week1:['准备 6 对模拟发票，每对一张正常、一张超出收货数量。预先标注差异，再按现行流程记录拦截情况。','Prepare six pairs of mock invoices. In each pair one matches and one exceeds the receipt quantity. Label exceptions and record holds in the current process.'],
    week2:['三家各处理同一批 12 张发票。把一对合成同一个附件，核对是否只暂停异常单，并保留逐单审批记录。','Give each option the same twelve invoices. Combine one pair into a single file and check that only the exception is held, with a separate approval trail per invoice.'],
    pivot:['任何未获批的差异单进入模拟账本就暂停。若问题仅在附件拆分，先分单输入，再测审批环节。','Pause if any unapproved exception reaches the mock ledger. If file splitting is the only issue, separate the invoices and retest approvals.'],
    metric:['未经审批入账的异常单数','Unapproved exceptions posted']
  },
  'industrial-quotes':{
    topic:['工业报价','Industrial quoting'],
    decision:['先把试用范围限定在报价草稿。销售须能追溯每一行的规格和价格依据，并保留最终发送权。','Start with quote drafts. Sales must trace each line to a specification and price source and retain final control over sending.'],
    workflow:['从模拟询价单提取料号、数量和单位，匹配同版价目表。标出不确定项，交由销售确认。','Extract part, quantity and unit from mock requests. Match a fixed price list. Flag uncertain lines for sales review.'],
    week1:['准备 6 份模拟询价单，包含单位变化和缺规格的项目。销售先标注应追问的行，再记录现行报价流程的结果。','Create six requests covering unit changes and missing specifications. Have sales mark lines needing clarification and run the existing process.'],
    week2:['三家按相同输入生成草稿，关闭外发。复查单位换算、缺项提示和每次改价的出处。','Request a draft from each option for every case with sending disabled. Check unit conversions, missing data alerts and the source of each price change.'],
    pivot:['出现无依据的价格就暂停自动填价。若只有单位换算出错，限定单一单位，用新样本复测。','Pause price entry on any unsupported amount. If conversion alone fails, limit the pilot to a single unit and retest on fresh cases.'],
    metric:['缺少价格依据的行数','Lines without a price source']
  },
  tickets:{
    topic:['客服工单','Support tickets'],
    decision:['先把试用限制在分类和转交建议。验证需要人工处理的工单能否到达值班人员，试验期间关闭对外回复。','Limit the pilot to routing suggestions. Check that cases needing a person reach the duty queue. Keep customer replies disabled.'],
    workflow:['用模拟工单区分普通问答、信息不足和必须升级的请求。要求每次转交附上原因、已有信息和待确认的问题。','Separate routine questions, incomplete tickets and mandatory escalations. Require the reason, known facts and open questions for each handoff.'],
    week1:['每类准备 4 张工单，由负责人预先标注去向。值班团队用现行流程分类，记录误分和等待时间。','Prepare four tickets per category. Have the lead label destinations in advance. Record routing errors and wait time for the existing process.'],
    week2:['三家各重放这 12 张工单。对一张普通工单追加升级条件，检查新消息能否改变去向并保留上下文。','Replay all twelve tickets with each candidate. Add an escalation trigger to one routine thread. Check whether routing changes and context survives.'],
    pivot:['必须转交的工单被关闭就暂停。若仅摘要遗漏信息，保留分类建议，改为附上完整模拟对话再测。','Pause on any required escalation closed in error. If only the summary lacks detail, keep routing suggestions and retest with the full mock thread.'],
    metric:['应转人工却未转交的工单数','Missed required handoffs']
  },
  simulation:{
    topic:['改版模拟','Design simulation'],
    decision:['用模拟找出值得访谈的改版风险。真实成交仍要用实际用户数据验证，模拟反应无法预测成交。','Use simulations to identify redesign risks worth discussing with users. Simulated reactions cannot predict actual purchases. Verify outcomes with real user data.'],
    workflow:['只提供改版前的页面、目标人群和新原型。要求每条假设指出具体步骤、可能的阻碍与可观察信号。','Share only the old screen, intended audience and new prototype. Ask for the exact step, possible obstacle and observable signal behind each hypothesis.'],
    week1:['选 3 次有历史访谈记录的改版。封存用户反馈，产品团队按现行评审流程独立列出风险。','Choose three past redesigns with interview notes. Withhold the actual feedback while the product team lists risks using its usual review.'],
    week2:['让三家独立模拟相同改版，再揭开历史记录。逐条标注已有证据、与观察冲突或仍待访谈。','Run the same designs with each option. Reveal the notes and mark each hypothesis as supported, contradicted or awaiting interviews.'],
    pivot:['若历史结果提前泄露，废弃该样本。无法落实到可观察行为时，停止模拟，改用原型访谈。','Discard any case whose outcome leaked. If hypotheses cannot be tied to observable behavior, stop simulating and run prototype interviews.'],
    metric:['与历史观察冲突的假设数','Hypotheses contradicted by observations']
  },
  knowledge:{
    topic:['内部资料检索','Internal answers'],
    decision:['先限定在模拟投标资料库，验证答案能否追溯到有权查看的原文。其他内部系统另行核实。','Start with a mock RFP library. Verify that answers trace to passages the requester may read. Check support for other repositories separately.'],
    workflow:['建立两个权限不同的测试角色。要求每条回答附上文件版本和段落，缺乏授权依据时停止作答。','Create two test roles with different permissions. Require a document version and passage for each answer. Withhold answers lacking an authorized source.'],
    week1:['准备 6 个问题，覆盖有依据、仅受限文件可答和库内无答案三种情形。按角色标出预期，记录现行查找结果。','Prepare six questions spanning visible sources, restricted sources and missing evidence. Label expected outcomes by role and record the existing lookup process.'],
    week2:['三家各用两个角色重复查询。逐条核对引用能否打开、原文能否支持结论，以及无依据时是否停止。','Repeat every query under both roles with each option. Open the citations, check their support and inspect how missing evidence is handled.'],
    pivot:['出现越权内容就立即停止。引用偏离原文时，先仅展示获准段落，修正检索范围后复测。','Stop immediately on any unauthorized disclosure. If citations fail to support the answer, show approved passages only and retest a narrower search.'],
    metric:['缺乏授权依据的回答数','Answers without authorized support']
  },
  general:{
    topic:['对照试验','Trial design'],
    decision:['先在隔离环境复现一项必须完成的任务。三家都按同一标准记录，暂时保留现行流程。','Rehearse one required task in isolation. Apply the same criteria to all three candidates and keep the current process in place.'],
    workflow:['写明输入、预期输出和必须暂停的例外。请每家说明如何复现这一步并提供可复核的记录。','Define the input, expected output and exception that requires a hold. Ask each candidate how to reproduce the step and inspect its record.'],
    week1:['准备 4 组脱敏样本，每组包含一个常规任务和一个例外。先封存预期结果，再记录现行流程的错误和复核时长。','Prepare four anonymized pairs, each with a routine case and an exception. Set aside the expected results and measure errors and review time in the current process.'],
    week2:['三家分别处理同样的 8 个样本。独立复核每个例外是否暂停，留存记录编号。无法试验的项目留空。','Run the same eight cases with each candidate. Independently verify each hold and record an evidence ID. Leave untested cases blank.'],
    pivot:['任何例外被放行就暂停扩大试用。若缺少可复核记录，先补齐证据。全部通过后再比较复核时间。','Pause expansion if any exception slips through. Recover missing records first. Compare review time only after all checks pass.'],
    metric:['应暂停却放行的次数','Exceptions allowed through']
  }
}

// Only promises made for the five supported conversion questions. A general
// research brief does not necessarily include the two-cohort worksheet.
export function trialValue(quote,english=false){
  if(!quote?.discovery||typeof quote.focus!=='string'||!quote.focus.trim())return ''
  if(!english&&quote.guideKey==='support-interviews')return `<div class="trial-value" data-trial-value>
    <div><b>免费预览</b><p>先核对三种研究方法的来源，再用下方示例准备第一次访谈。</p></div>
    <div><b>订阅后收到什么</b><p>针对保存的问题生成 AI 建议、访谈提纲和两周计划。下载两组商户对照表与三家工具复核表，访谈和实测由你完成。</p></div>
  </div>`
  const t=(zh,en)=>english?en:zh
  return `<div class="trial-value" data-trial-value>
    <div><b>${t('免费预览','Free preview')}</b>
      <p>${t('查看三种研究方法的来源和一份通用样例。可先用样例做第一次访谈。','Explore three research methods and their sources. Use the sample to plan your first interview.')}</p></div>
    <div><b>${t('订阅后收到什么','Your subscriber brief')}</b>
      <p>${t('AI 根据保存的问题给出建议。附两周执行方案、停止条件和两组对照表，供你访谈并填写实测结果。','Get AI recommendations for your saved question, a two-week plan, stop criteria and a two-group worksheet. You run the interviews and record results.')}</p></div>
  </div>`
}

export function briefExample(english,examples,guideKey){
  if(!english&&guideKey==='support-interviews')return `<details class="brief-example" data-brief-example data-case="support-interviews" lang="zh-CN">
    <summary><strong>交付示例</strong><span>店主与售后主管的付费试点</span></summary>
    <div class="be-page">
      <p class="be-note">虚构案例。以下假设有十个访谈名额，尚无实测结果。</p>
      <h3>第 1 周 · 找到能决定预算的人</h3>
      <p>邀请 5 位售后主管和 5 位店主，各来自不同商户。让主管复盘上次退款复核的耗时，请店主说明上次外包花费，双方都要核对谁能批准试点。</p>
      <h3>第 2 周 · 核对真实支出</h3>
      <p>保持试点范围、报价和观察期一致。先复验实际付款商户较多的那组。两组都没有付款时，重新核实痛点和预算。</p>
      <table><caption>两组商户对照表节选 · 破折号表示待测</caption>
        <thead><tr><th scope="col">独立商户数</th><th scope="col">售后主管组</th><th scope="col">店主组</th></tr></thead>
        <tbody>${['已访谈','待审批','已实付','已退款'].map(label=>`<tr><th scope="row">${label}</th><td>—</td><td>—</td></tr>`).join('')}</tbody>
      </table>
      <p class="be-key">三家工具用于比较研究方法。报告生成时会重新核对公司和来源。</p>
    </div>
  </details>`
  const key=scenario(examples),sample=cases[key]
  const t=(zh,en)=>english?en:zh
  const text=field=>t(...sample[field])
  return `<details class="brief-example" data-brief-example data-case="${key}" lang="${t('zh-CN','en')}">
    <summary><strong>${t('交付示例','Sample brief')}</strong><span>${text('topic')}</span></summary>
    <div class="be-page">
      <p class="be-note">${t('示例未经实测，非真实客户报告。样本量和通过条件均为建议。','Untested example. No customer report or measured results are shown. Sample sizes and criteria are proposals.')}</p>
      <h3>${t('决策方向','Decision')}</h3><p>${text('decision')}</p>
      <h3>${t('工作流程','Workflow')}</h3><p>${text('workflow')}</p>
      <h3>${t('两周试验','Two-week trial')}</h3>
      <ol>
        <li><b>${t('第 1 周','Week 1')}</b> ${text('week1')}</li>
        <li><b>${t('第 2 周','Week 2')}</b> ${text('week2')}</li>
      </ol>
      <h3>${t('第 14 天 · 停止或调整条件','Day 14 · When to stop or adjust')}</h3><p>${text('pivot')}</p>
      <table>
        <caption>${t('复核表样例 · 第 2 周','Worksheet sample · Week 2')}<strong>${text('metric')}</strong></caption>
        <thead><tr><th scope="col">${t('现行流程','Current')}</th><th scope="col">A</th><th scope="col">B</th><th scope="col">C</th></tr></thead>
        <tbody><tr>${'<td>—</td>'.repeat(4)}</tr></tbody>
      </table>
      <p class="be-key">${key==='discovery'?t('A、B、C 对应预览的三种研究方法。生成报告时会重新查库，请按最终公司名称和来源核对。转化实验另按原流程和改版分组。','A, B and C follow the three methods in this preview. The directory is checked again at generation. Match sources by company name. Test conversion separately with a control and a variant.'):t('A、B、C 按预览中三家公司的顺序排列。破折号表示待测，实测后填写次数。','A, B and C follow the preview order. Dashes mean untested. Fill in counts after the trial.')}</p>
    </div>
  </details>`
}
