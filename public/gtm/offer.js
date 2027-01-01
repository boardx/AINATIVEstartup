// Advisory only. The preview service verifies the question, evidence and price.
const validVolume = n => Number.isInteger(n) && n >= 1 && n <= 240
const goals = {
  reach:'找到首批愿意试用的客户',
  activate:'让试用者完成首次关键任务',
  sell:'验证哪些因素会影响试用后的实际付款',
  retain:'验证客户是否会再次使用并在到期时续费'
}

// Exclude obvious private material from suggested text. The user must still
// review free text before sharing it. Never serialize the whole workspace.
function privateText(text) {
  return /@|https?:\/\/|(?:^|\D)(?:\+?\d[ .()-]*){10,16}(?:$|\D)|bearer\s+\S|(?:token|password|api[_-]?key|密钥|验证码|密码|微信号|联系人)\s*[:=]|\bsk-[a-z\d_-]{12,}/i.test(text.normalize('NFKC'))
}
function field(value, fallback) {
  return typeof value==='string' && value.trim() && !privateText(value)
    ? value.trim().replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ') : fallback
}
export function handoffValid(question,volume) {
  if (!validVolume(volume) || typeof question!=='string') return false
  const q=question.trim()
  return q.length<=600 && [...q].length>=10 && !q.includes('\0') && !privateText(q)
}

function evaluation({hours,hourlyRate,trials,activated,paid,proof,alternative}, monthly) {
  const value=Number.isSafeInteger(hours) && hours>=0 && Number.isSafeInteger(hourlyRate) && hourlyRate>0
    ? hours*hourlyRate : null
  const cohort=[trials,activated,paid].every(Number.isSafeInteger) &&
    trials>0 && trials>=activated && activated>=paid && paid>=0
  if (!Number.isSafeInteger(value) || !cohort)
    return '暂不购买。先记录同批试用、首次完成和实付样本。用两次同类任务实测净省工时，扣除核验与返工，再按每小时价值复核。'
  if (value/2<=monthly)
    return '暂不购买。若节时估值只兑现一半，扣除月费后没有盈余。继续免费预览，等重复任务增加后再复核。'
  if (!field(proof,'') || !field(alternative,''))
    return '暂不购买。先写清现行做法和验收证据，用两次同类任务对照净耗时和结果质量。'
  return '用两次同类任务复核。仅当每月都需要、质量不降，且实测节时价值减半后仍能覆盖月费和切换成本时，再考虑订阅。一次性需求先用免费预览。'
}

export function offer(s={},volume=1) {
  const eligible=validVolume(volume)
  const studio=eligible && volume>24
  const plan=studio?'Studio':'Team'
  const monthly=studio?1490:199
  const breakEven=eligible && Number.isSafeInteger(s.hourlyRate) && s.hourlyRate>0 ? monthly/s.hourlyRate : null
  const product=field(s.product,'这款产品')
  const audience=field(s.audience,'目标用户')
  const pain=field(s.pain,'首次使用时遇到的困难')
  const goal=Object.hasOwn(goals,s.goal)?goals[s.goal]:'验证需求'
  const question=`我们的产品是“${product}”，面向${audience}。需要解决的问题是“${pain}”。为了${goal}，怎样按使用场景做用户分群，先访谈谁？请对比模拟、访谈和行为记录，给出可核对的依据和验证办法。`
  const limits=eligible?`单账户每天最多 ${studio?240:24} 次深度分析尝试，含重试，UTC 零点重置。`:'每天用量须为 1–240 的整数，暂不推荐方案。'
  const summary='免费预览可核对 3 家候选公司的业务与公开来源，证据不足不报价。预览不保存、不扣款。保存需求后，订阅有效且有额度时自动生成完整简报，含产品切入点、AI 工作流、两周实验和调整条件。同一账户可在提交后 30 天内领取。'+limits+'每份简报生成和重试合计最多占 3 次。订阅需另行确认，按月自动续费，可取消。'
  const advice=eligible?evaluation(s,monthly):'暂不购买。请先核对每天需要的深度分析次数。'
  return {question,summary,plan,monthly,breakEven,advice,eligible}
}

// The current decision is recalculated from local inputs on every open.
// No per-user data, research draft, authorizations or URL is stored here.
import {decide} from './strategy.js'
import {trialPrompt} from '../trial-prompts.js'
import {invalid,recordBasis,isoDate} from './engine.js'
const examples={
  setup:['Feedback Intelligence','https://skydeck.berkeley.edu/newsletter-march-5-2025/','通过分析大模型产品的使用记录，帮助开发团队发现用户需求和助手的失误。'],
  value:['Sourcera AI','https://sourcera.ai/','为企业间接采购团队提供 AI 寻源和招标文件起草工具。'],
  retain:['MemStore','https://memory.store/','原名 Memory Store，为团队的 AI 应用提供共享记忆，持续检索并复用项目上下文。'],
  hold:['SpaceFlow','https://spaceflow.tech/','在 2026 年夏季批次展示企业采购自动化，覆盖供应商报价、订单执行与交付跟进。'],
  reach:['Decisions Lab','https://appworks.tw/appworks-demo-day-32-x-wistron-demo-day-10/','用 AI 模拟潜在买家，帮助产品团队在上市前开展市场调研。']
}
// The Worker keeps the listing in company.source and the product evidence
// in cohorts[].proof. The offline subset uses the evidence URL directly.
const listings={
  setup:'https://skydeck.berkeley.edu/batch19/',
  value:'https://www.startplatz.de/accelerator/',
  retain:'https://www.teamignite.vc/blog/yc-spring-2026-companies-we-backed',
  hold:'https://runtimewire.com/article/yc-s26-s-top-decile-the-24-companies-runtimewire-would-call-first-after-demo-day'
}
// Display only a few labels from the existing cohort worksheet. Historical
// numbers are not randomized observations, so never populate the two arms.
const sheets={
  setup:{control:'原首次任务流程',change:'增加可编辑示例',rows:['分组总数','7 天内完成首次真实任务的账户','7 天完成率（%）']},
  value:{control:'原购买说明',change:'同价加交付样例',rows:['分组总数','实付数','试用实付率（%）']},
  full:{control:'原复做流程',change:'增加复用入口',rows:['7 天内再次完成任务的账户','已到续费日的账户','实付续费账户','续费率（%）']},
  tie:{control:'原试用流程',change:'只改已复现的一步',rows:['每组最低样本数','试用实付率（%）','差值与下一步']}
}
const takeaway={
  setup:'复盘一段未完成的任务，定位第一次停顿。',
  value:'把结果写成预算人可以核对的比较表。',
  retain:'核查下次任务是否还要重新输入同一份资料。',
  tie:'用同一记录方式比较两个阶段最后的动作。',
  reach:'把模拟异议改成问题，再用真实行为验证。',
  hold:'分开核对接单、交付与领取的时间。'
}
const play={
  tie:{
    heading:'两处流失同样多，先改哪一步？',label:'等量对照',
    hypothesis:'可能两组遇到了同一个障碍，也可能分别卡在首次任务和采购环节。',
    missing:'两组用户最后成功做了什么？哪一步的困难可以复现？',
    action:'第一周从两个阶段各选等量样本，复现最后一次尝试。第二周只改一个可复现的环节，保留对照组。',
    measure:'比较同批试用结束后的实付比例。如果流失只转移到了下一步，就回到原方案。',
    artifact:'两组流失对照与单变量实验',ask:'产品团队如何按使用场景做用户分群，分别访谈两组？'
  },
  setup:{
    heading:'怎样让新客户独立完成第一次任务？',label:'首次体验',
    hypothesis:'第一步可能缺少能直接修改的样例，也可能是任务本身不匹配。',
    missing:'首次停止在哪一步？有没有人只看完演示，没有完成自己的任务？',
    action:'先复做一次失败路径，记录第一次停顿。第二周只给实验组增加一个可编辑示例，价格和入口不动。',
    measure:'比较 7 天内独立完成真实任务的比例。只看示例不算完成。观察期结束后若实付率下降，暂停扩大。',
    artifact:'首次任务验收表与引导实验',ask:'产品团队如何按场景做用户分群，验证首次任务在哪里中断？'
  },
  value:{
    heading:'购买卡在价值判断，还是预算审批？',label:'采购交接',
    hypothesis:'试用者可能拿到了结果，却无法向预算人说明为何值得买。另一种可能是原有工具已经够用。',
    missing:'未付款者后来用了什么？谁批准预算，决策时缺少哪份材料？',
    action:'先把一项真实任务整理成一页交付样例，列明旧做法、可核对的差异和审批条件。第二周仅向实验组增加这份样例，价格不变。',
    measure:'等同批试用结束后比较实付比例。若只有点击增加，暂停扩大并核查审批环节。',
    artifact:'采购交接清单与同价样例实验',ask:'产品团队如何按使用场景做用户分群，区分交付价值不足与预算审批受阻？'
  },
  retain:{
    heading:'下次任务出现时，客户还会回来吗？',label:'复用与续费',
    hypothesis:'上期成果难以复用，客户可能重新回到原流程。也可能任务本就不高频。',
    missing:'下一次同类任务何时发生？复做是否成功？到期账户和实际续费是否分别计数？',
    action:'第一周核对上次成果能否复用。第二周只给实验组增加复用上次设置的入口，其他条件保持一致。',
    measure:'先看 7 天内再次完成任务的比例。到期后再算实际续费比例。无人到期时不判断续费。',
    artifact:'复用实验与到期复核表',ask:'产品团队如何按复用场景做用户分群，区分偶发任务与复用障碍，并核实续费？'
  },
  reach:{
    heading:'先验证哪类团队会主动提出需求？',label:'首批客户',
    hypothesis:'当前描述可能太宽，合适的团队没有认出自己的具体任务。',
    missing:'谁近期确实遇到过这个问题？现在用什么解决，最晚何时要做决定？',
    action:'列出两类备选客户。第一周分别写出实际任务，第二周只改变站内案例的场景，保持报价一致。',
    measure:'单列主动说明任务、期限与决策人的咨询。访问量和模拟回答都不能计作合格咨询。',
    artifact:'细分场景取舍与需求验证计划',ask:'产品团队如何按使用场景做用户分群，先验证哪一类首批用户的需求？'
  },
  hold:{
    heading:'先核清已付款客户是否收到了成果',label:'交付核验',
    hypothesis:'可能是交付记录延迟，也可能是生成、权限或领取环节中断。',
    missing:'还没有逐单核对约定期限、报告状态和原账户领取结果，不能判定逾期。',
    action:'仅在原授权系统内按同一订单核对付款、生成、交付与领取状态。状态不明时保留待核，不重复扣款或重发。',
    measure:'补齐交付记录并确认领取路径后，再评估下一次增长实验。这里不会发信或改动订单。',artifact:'交付异常核对单'
  }
}
const dayOK=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x
function reference(lane,list,today){
  const key=lane==='tie'?'setup':lane
  const [name,url,summary]=examples[key]
  const hits=Array.isArray(list)?list.filter(x=>x?.name===name):[]
  if(hits.length!==1||!dayOK(today))return null
  const x=hits[0]
  if(x.inactiveListing||x.summary!==summary)return null
  if((x.proof||x.source)!==url){
    if(x.proof||!listings[key]||x.source!==listings[key]||!Array.isArray(x.cohorts))return null
    const same=x.cohorts.filter(row=>row?.source===x.source)
    if(same.length!==1||same[0].proof!==url)return null
  }
  if(x.checked&&(!dayOK(x.checked)||x.checked>today))return null
  const stale=!x.checked||Date.parse(today)-Date.parse(x.checked)>90*86400000
  return {name,url,summary,checked:x.checked||null,stale,lesson:takeaway[lane]}
}
const promise=/保证.{0,12}(?:签单|成交|回报|收益|增长|收入|翻倍|提升|ROI|转化|获客)|承诺.{0,12}(?:收益|回报|签单|成交|增长|分成)|包(?:成交|获客|回本)|稳赚|保底|guarantee.{0,18}(?:sales|revenue|leads|growth|ROI)|代(?:发邮件|扣款|收款)|自动(?:发信|群发|下单|扣款|投放)/iu
// Reject common out-of-scope requests before handoff. The service makes
// the final decision on the edited question and available evidence.
const outside=/只看|仅限|仅看|限于|欧洲|亚洲|北美|美国|中国|拉美|中东|非洲|大洋洲|英国|日本|新加坡|加拿大|澳洲|入选|投过|投了|获投|融资轮|20\d{2}年|总部|位于|坐落于|成立于|成立的|融资额|估值|季度|市场份额|市场规模|\b(?:U\.?S\.?A?|UK|EU|European?|Asian?|American?|China|Canada|only|headquartered|based in|located in|founded in|valuation|Q[1-4])\b/i
// Common descriptions that would select a different product research
// workflow, or conflict with purchase intent. Never strip these constraints.
const otherTask=/(?:代码|合并请求|拉取请求|合同|协议|条款)(?:审查|评审|审核|审阅|复核)|发票(?:处理|识别|提取|录入|入账)|(?:电商|售后|审批|订单)退款|(?:竞品|竞对|竞争对手)(?:监控|分析|研究|追踪|对比|监测)|(?:初创|创业|未上市)(?:企业|公司)(?:数据库|数据平台|研究|检索|发现|查询|情报)|不买|不采购|不想买|不打算|销售线索|\b(?:yc|a16z|speedrun|code review|contract review|competitor monitoring|invoice processing)\b/i
export function safeDraft(q,n){
  if(!handoffValid(q,n))return false
  const text=q.normalize('NFKC')
  return !outside.test(text)&&!otherTask.test(text)&&!promise.test(text)&&!/[<>]/.test(text)
}
export function decisionPreview(s={},list=[],today=isoDate()){
  const blocked=reason=>({lane:'unknown',blocked:true,reason,question:'',source:null})
  if(!s||typeof s!=='object'||!['reach','activate','sell','retain'].includes(s.goal))return blocked('先选定本期目标。')
  const fields=[s.product,s.audience,s.pain]
  if(!fields.every(v=>typeof v==='string'&&v.trim()&&v.length<=150&&!privateText(v)))return blocked('请补齐产品、使用者和实际任务。只填公开描述，删除联系方式和凭据。')
  if(fields.some(v=>promise.test(v.normalize('NFKC'))))return blocked('无法保证收入或代发消息。请改写为可以验证的业务问题。')
  if(invalid(s)||!dayOK(today))return blocked('请先核对日期及同批数字，试用、完成、实付与交付应依次不增。')
  const {trials:t,activated:a,paid:p,delivered:d}=s
  const decision=decide(s)
  const complete=[t,a,p].every(Number.isSafeInteger)&&t>0
  let lane=decision.block?'hold':({reach:'reach',activate:'setup',sell:'value',retain:'retain'})[decision.key]
  if(complete&&['setup','value'].includes(lane)&&t-a===a-p&&p<t)lane='tie'
  if(lane!=='hold'&&fields.some(v=>outside.test(v.normalize('NFKC'))))
    return blocked('这项简报研究使用场景和行为，不提供地区、融资估值或市场规模筛选。请调整限定条件后再核对。')
  const ref=reference(lane,list,today)
  const state=play[lane]
  let fact=decision.why||decision.block?.detail
  if(complete){
    fact='试用结束 '+t+' 家，首次完成 '+a+' 家，实付 '+p+' 家。'+
      (lane==='hold'?'交付 '+d+' 家，差 '+(p-d)+' 家。':
       lane==='retain'?'付款不证明复用或续费。':lane==='reach'?decision.why:
       '未完成 '+(t-a)+' 家，完成后未付 '+(a-p)+' 家。')
  }
  const basis=s.recordSource&&typeof s.recordSource==='string'&&!privateText(s.recordSource)&&s.periodEnd<=today?recordBasis({...s,today}):null
  const stage=!complete||lane==='hold'||lane==='reach'?null:
    lane==='retain'?(p===t?'full':null):t-a===a-p?'tie':
    lane==='setup'&&t-a>a-p?'setup':lane==='value'&&t-a<a-p?'value':null
  let branch=stage?trialPrompt(stage,true):state.ask
  if(stage==='value'&&p===0)branch=branch.replace('访谈未付费和已付费用户','先访谈尚未付款的用户')
  // Only a third-party outcome is paraphrased. Never reinterpret a refusal
  // by the current user as evidence of purchase intent.
  const pain=field(s.pain,'首次体验').replace(/((?:用户|客户|买家)(?:试用后|试用结束后|体验后|激活后)?|^试用后)不买(?=$|[，。！？,!?])/g,'$1未购买')
  const context='产品为“'+field(s.product,'当前产品')+'”，面向'+field(s.audience,'目标用户')+'。待解决的任务是“'+pain+'”。'
  const question=lane==='hold'?'':branch+context+'请给出可核查的证据、反例与停止条件。'
  const common={...state,lane,stage,fact,basis,source:ref,question,sheet:sheets[stage]||null,blocked:lane==='hold'}
  if(lane==='hold')return common
  if(otherTask.test(question.normalize('NFKC')))return blocked('问题中包含专项选型、公司名录筛选或不采购的表述。请将用户研究和采购选型分开。若只想分析试用行为，可用产品简称，并说明用户在哪一步停止。')
  if(!safeDraft(question,1))return blocked('问题过长或含不支持的内容，请缩短公开描述后重试。')
  return common
}
// A receipt for local resumption, not a quote. Always rebuild from current
// counts and the current catalogue. Reject unknown fields and stale states.
export function previewMeta(view,volume){
  if(!view||view.blocked||!validVolume(volume))return null
  return {schema:1,kind:'gtm-decision',lane:view.lane,stage:view.stage,volume}
}
export function restorePreview(meta,s,list,today){
  if(!meta||Object.keys(meta).length!==5)return null
  const view=decisionPreview(s,list,today)
  const expected=previewMeta(view,meta.volume)
  if(!expected||!Object.keys(expected).every(k=>Object.hasOwn(meta,k)&&meta[k]===expected[k]))return null
  return {view,volume:meta.volume}
}
