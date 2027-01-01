import type {Discovery} from './audience.ts'
import type {Founder,Path,RouteId} from './founder-contract.ts'

// An interview priority can change only on two direct, unambiguous claims.
// A conditional can span multiple clauses, so discard the whole hypothetical.
function interviewFacts(q:string){
  const clauses=q.split(/[。.!]|(?<=\?)/)
    .filter(s=>!/(?:若|如果|要是|假[设定如使]|一旦|万一|只要|除非|即使|的话|是否|可能|尚未核实|未确认|不确定|据说|比如|例如)/.test(s))
    .flatMap(s=>s.split(/[,、;]/))
    .filter(c=>!/[?吗么]|并非|其实没有|并没有|不成立|不属实|并不是/.test(c))
    .map(c=>c.replace(/^(?:而|但|同时|目前|已确认|已核实|补充:)/,''))
  const noMandate=clauses.some(c=>/^(?:售后)?主管(?:目前|自己|也)?(?:无权|没有权限|没有预算|不能批准|不能决定|不能拍板)/.test(c))
  const ownerPays=clauses.some(c=>/^店主(?:目前|自己|也)?(?:(?:已(?:经)?|正)在(?:为外包)?付费|已(?:经)?(?:付费|购买)|(?:已(?:经)?)?付过钱)/.test(c))
  return {noMandate,ownerPays}
}

// This playbook is for a team selling customer support software, not a company
// selling research services. Re-evaluate edited text instead of trusting a URL or client tag.
export function supportInterviews(raw:string, basis:Discovery['basis']){
  const q=raw.normalize('NFKC').replace(/\s+/g,'')
  if(!/(?:我们|我在|我想|我们要)(?:是|在做|做|开发|做的是)?(?:一家|一款)?(?:AI|智能)客服(?:创业|产品|团队|工具|公司)/i.test(q)
    ||!q.includes('店主')||!q.includes('售后主管')||!/访谈|约谈|采访/.test(q)
    ||!/试点|试用|付费/.test(q)||/(?:不再|不用|不是|不做|不要|排除|不含|不想|不采访|不访谈|不考虑)[^。,.!?;]{0,8}(?:店主|售后主管|客服)|(?:画像|用户研究)(?:产品|服务|平台)/.test(q))return
  const {noMandate,ownerPays}=interviewFacts(q)
  const ownerFirst=noMandate&&ownerPays
  const first=ownerFirst?'店主':'售后主管'
  const decision=ownerFirst?'先访谈店主，核对上一次外包支出和可替代的重复咨询。主管组保留作对照。':
    noMandate?'先和售后主管复盘退款，同时请真正的预算负责人参与。不要把使用者的认可当作采购承诺。':
    '先访谈售后主管，核对最近一笔退款的复核工时和审批权限。用店主的实际外包支出作对照。'
  const prep={
    unknown:'先请参与者自行回忆最近一笔售后任务。取得授权后再看脱敏记录。',
    observed:'用获授权的匿名记录按处理时间分组，先隐藏付款结果，访谈后再核对。',
    synthetic:'模拟画像只用于准备追问，不计入受访人数或付费证据。请真人复盘最近一笔售后任务。',
    starting:'没有数据时，从一次自愿的流程演示开始，手工记录耗时和现有支出。'
  }[basis]
  const ten=/(?:访谈|约谈|采访)(?:十|10)(?:人|位|名|个)/.test(q)
  const split=ten?'各约 5 位售后主管和 5 位店主，先从'+first+'组开始。':'给两组安排相同数量的名额，先从'+first+'组开始。'
  const gate='按同一报价和观察期比较每组实际付款的独立商户数，同时列出待审批和退款。若两组都没有真实付费试点，先核对痛点与预算。小样本只能决定下一轮访谈顺序。'
  const steps=[
    '第 1–3 天，'+prep+split+'每家商户只计一次，事先写明报价、可试用的任务和截止日。',
    '第 4–10 天，用同一份提纲分别复盘客服任务，展示同样的只读原型。请有预算的人确认试点范围、验收方式与最晚决定日。',
    '第 11–14 天，按组记录受邀商户、已访谈、试用、审批中、已实付和已退款。未到截止日的决策单列，到期后再比较。'
  ]
  return {ownerFirst,decision,gate,steps,experiment:prep+split,
    headline:ownerFirst?'先访谈店主，查清哪笔支出可以替代':noMandate?'先找售后主管和预算负责人一起复盘':'先访谈售后主管，再用店主组检验判断',
    example:'如果主管每周花半天复核退款，但无权启动试点，而店主正在花钱外包重复咨询，就优先验证店主的付费意愿。',
    ask:['最近一次需要人工接手的售后问题是什么？从收到消息到处理完，谁做了什么，花了多久？',
      '店主现在每月为重复咨询付多少外包费？售后主管上次复核退款时哪一步最耗时，出错由谁承担？',
      '上次购买类似工具时谁批准预算？如果先试一周，什么结果值得付钱，谁能确认下一步？']}
}

type Plan=NonNullable<ReturnType<typeof supportInterviews>>
export function applySupportInterviews(f:Founder,d:Discovery,plan:Plan){
  const {ownerFirst,decision,headline,experiment,example,gate}=plan
  f.discovery={...d,decision,experiment,example,gate,scenario:'support-interviews'}
  f.headline=headline
  f.conclusion=decision
  f.unknown='两组的工作量、预算和购买权限都要核实。所列工具用于比较研究方法，无法证明这两组客户有购买意愿。'
  Object.assign(f.context,{task:'验证 AI 客服的首个付费场景',buyer:'售后主管与店主',buyerKnown:true,questions:[]})
  f.market.scope='用户研究工具样本 · '+f.market.scope
  f.design={input:'经授权的脱敏咨询记录、复核时长及现有支出',ai:'分出重复咨询和需人工复核的退款，标出证据与缺项',
    approval:'退款和对外回复由商户确认。试点仅提供草稿和核对清单。',feedback:'按商户分别回填复核耗时、错误、付款及退款'}
  f.economics={unit:'每家试点商户',formula:'每户贡献 = 实收 − 退款 − 推理、接入及复核成本',metric:'同一观察期内启动付费试点的独立商户数',counter:'退款、错误建议及超时待审批数'}
  const phases=(a:string,b:string,c:string,condition:string)=>[
    {period:'第 1–14 天',action:a,gate},
    {period:'第 15–45 天',action:b,gate:condition},
    {period:'第 46–90 天',action:c,gate:'再有一家独立商户按同一标准付费，首家续用且扣除复核成本后贡献为正。'}]
  function path(id:RouteId){return f.paths.find(p=>p.id===id)!}
  Object.assign(path('service'),{
    title:'售后主管的退款复核',offer:'先做只读的退款核对清单，逐笔标出订单、金额与政策依据，保留人工批准。',
    why:'复核耗时和差错都有记录可查，能把试点价值换算成节省的工时。先找到有权批准的人。',
    tradeoff:'主管使用工具，预算可能在财务或运营负责人手中。',
    milestones:phases(experiment,'对照相似退款工单，比较现行流程与核对清单的复核时长和漏项。','在第二家商户复验，逐项计算接入与人工复核成本。','有实付试点，复核更快，错退和越权操作为零。'),
    stop:'找不到预算负责人或核对成本不降，暂停集成，转查店主的现有支出。',moveTo:'product'} satisfies Partial<Path>)
  Object.assign(path('product'),{
    title:'店主的重复咨询',offer:'选一类高频咨询起草回复，由店主确认后发送。以减少的外包工时验证价值。',
    why:'正在支付外包费的店主可以直接比较现有支出，也更容易决定小额试点。',
    tradeoff:'小店的咨询量会随促销波动，短期节省不一定持续。',
    milestones:phases(ownerFirst?experiment:'请店主复盘上周最常见的咨询，确认谁承担费用，并和主管组比较。','用相近营业日对照草稿采纳、修改时长与转人工比例。','在没有集中促销的一周复测，核对是否愿意续用。','店主实际付费，扣除修改时间仍节省成本。'),
    stop:'店主没有稳定咨询量或外包支出，就回到有专职售后的商户。',moveTo:'service'} satisfies Partial<Path>)
  Object.assign(path('partner'),{
    title:'通过客服外包团队试点',offer:'若已有服务商愿意协作，在获准的商户中验证同一套工单分流规则。',
    why:'服务商能帮助核对同类问题是否跨店重复，但要逐家确认商户授权与购买意愿。',
    tradeoff:'服务商可能按工时收费，节省工时未必符合它的利益。',
    milestones:phases('先向服务商确认收费模式、授权边界和实际付款方，再决定是否试点。','用获准的两组商户独立复核分流建议，隔离每家的数据。','核对续费、分成和交付成本，与直销试点对比。','最终付款方已付费，服务商能够复用同一流程。'),
    stop:'缺少逐户授权或双方收益不一致，暂停渠道验证，直接验证店主需求。',moveTo:'product'} satisfies Partial<Path>)
  const preferred=ownerFirst?'product':'service'
  f.choices=f.choices.map(c=>{
    const first=c.key==='reach'?'partner':c.key==='control'?'product':preferred
    const order:RouteId[]=first==='partner'?['partner','service','product']:first==='product'?['product','service','partner']:['service','product','partner']
    const p=path(first)
    return {...c,order,why:p.why,condition:p.milestones[1].gate}
  })
  return f
}
