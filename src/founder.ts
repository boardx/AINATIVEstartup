import type {Choice, Founder, Path, RouteId} from './founder-contract.ts'
import type {FounderContext} from './founder-context.ts'
import type {FounderPlaybook} from './founder-playbooks.ts'
import type {Market} from './founder-market.ts'
import type {Trend} from './founder-trends.ts'
import type {Company} from './types.ts'
import type {advise} from './advisor.ts'
import {founderContext} from './founder-context.ts'
import {founderMarket} from './founder-market.ts'
import {founderPlaybook} from './founder-playbooks.ts'
import {founderTrends} from './founder-trends.ts'
import {wedges} from './founder-wedges.ts'
import {refineAudience,audienceTask} from './audience.ts'

type Brief=ReturnType<typeof advise>
const first=(id:RouteId):RouteId[]=>id==='partner'?['partner','service','product']:
  id==='product'?['product','service','partner']:['service','partner','product']
const titles={service:'从付费试单切入',partner:'嵌入现有渠道',product:'做独立产品'}
const periods=['第 1–14 天','第 15–45 天','第 46–90 天']
const steps=(...v:[string,string][])=>v.map(([action,gate],i)=>({period:periods[i],action,gate}))

// Explicitly ordered constraints, not an estimated success probability. Requiring a
// repeatable channel or customers plus usable examples avoids ranking by funding.
function recommend(c:FounderContext,m:Market,b:FounderPlaybook):Choice[]{
  const has=(key:string)=>c.signals.some(s=>s.key===key)
  const cash=has('cash'),small=has('small'),data=has('data')&&!has('no-data')
  const channel=has('distribution')&&!has('no-distribution')
  const customers=(has('customers')||['selling','scale'].includes(c.stage))&&!has('no-customers')
  const lack=has('no-data')
  const reference=m.signals[0]?.title.split(' · ')[0]
  const market=m.comparable>0?`同领域 ${m.pool} 家精研企业中，有 ${m.comparable} 家业务描述与任务标签重合。`+
    (reference?`可先核对 ${reference} 的业务范围，用同一案例衡量替换成本。`:'用真实案例比较替换成本。'):
    m.partial?`在 ${m.pool} 家同领域精研企业里，${m.partial} 家只覆盖部分任务标签。先和买家现用工具的组合对照，验证整合后能否做出更好的决定。`:
    '样本不足以判断同类供给，先把客户现有的人工做法当作对照。'
  const partnerReady='先确认合作方愿意开放测试接口、引荐试点用户，并允许你获取经授权的纠错结果。'
  const productReady=`先核实至少两家客户能否共用同一套验收规则，以及能否合规留存${b.asset}。`
  const serviceReady='先找到愿意提供脱敏样本、有权验收结果并讨论试点价格的负责人。'
  let preferred:RouteId='service',why:string
  if(cash){
    why='你提到近期回款约束。先按一批已验收的结果收费，可以在承担整套产品开发成本前检验付费意愿。'
  }else if(lack){
    why='当前缺少可用样本。先在客户许可的范围内演示人工辅助交付，确认数据边界后再决定是否投入自动化。'
  }else if(channel&&(has('integration')||!customers||!data||small||m.comparable>=3)){
    preferred='partner'
    why='你已经有接触买家的渠道。借用现成的工作入口可以先验证真实使用频率，减少单独获客和说服用户更换系统的成本。'
  }else if(customers&&data){
    preferred='product'
    why='你同时提到了客户基础和可用数据。优先验证同一套工作流能否服务第二家客户，决定研发是否值得复用。'
  }else if(channel){
    preferred='partner'
    why='现成的客户入口是当前最容易验证的优势。先用一次联合试点测清渠道分成后的交付成本。'
  }else if(small){
    why='团队规模受限。先手工兜底关键判断，按客户愿意购买的结果决定优先开发哪个环节。'
  }else if(has('no-customers')||c.stage==='idea'){
    why='还在验证第一批需求。先用现有工具做出一个可以买到的结果，检验谁有预算以及是否愿意再次购买。'
  }else if(customers){
    why='先让现有客户提供一批可复核的工作样本。用服务试点识别共同步骤，避免把单家定制需求当成产品需求。'
  }else{
    why='现有输入不足以确认可持续的获客渠道和可复用数据。先拿到一次有验收标准的付费试单，试错成本较低。'
  }
  const fit=first(preferred)
  if(preferred==='service'&&!channel&&(customers||data))fit.splice(1,2,'product','partner')
  if(preferred==='partner'&&customers&&data)fit.splice(1,2,'product','service')
  const conditions={service:serviceReady,partner:partnerReady,product:productReady}
  return [
    {key:'fit',label:'按当前条件',order:fit,why:why+market,condition:conditions[preferred]},
    {key:'revenue',label:'尽快回款',order:first('service'),why:`以${b.deliverable}为最小交付物，按验收收费。这样可以提前看到支付意愿，代价是人工时间较多。`,
      condition:serviceReady},
    {key:'reach',label:'扩大覆盖',order:first('partner'),why:`优先试探${b.partner}。借用已有入口验证触达和激活，前提是渠道分成后仍有正贡献。`,
      condition:channel?partnerReady:'尚未确认可用渠道。'+partnerReady+'没有合作承诺时，暂缓接口开发。'},
    {key:'control',label:'掌握产品和数据',order:first('product'),why:`直接维护验收规则与${b.asset}，便于更换模型并追踪错误。代价是要自己获客、处理权限并维护系统。`,
      condition:(data?'':'数据使用权仍需确认。')+productReady}
  ]
}

function trendsFor(brief:Brief,query:string,distribution:boolean){
  // A report is a dated snapshot. Never smuggle a future observation into it.
  const today=new Date().toISOString().slice(0,10)
  const voice=brief.sector==='voice'||/语音|配音|多语|翻译|通话|来电|电话|voice|\bcalls?\b/i.test(query)
  const field=/断网|现场|设备|离线|端侧|移动端|offline|mobile|on.device/i.test(query)
  const trial=brief.sector==='coding'||/提速|生产力|工时|节约时间|productivity/i.test(query)
  // Pick one test per strategic decision, with a cross-sector fallback for
  // missing evidence. Mentioning ecommerce alone is not evidence of voice.
  const selected:Trend[]=[]
  for(const choices of [
    trial?['work-trials','repeatability']:['repeatability'],
    distribution?['agent-discovery','tool-interop']:voice?['voice-translation','tool-interop']:['tool-interop'],
    field?['on-device','small-model-cost']:['small-model-cost']
  ]){
    const t=choices.map(id=>founderTrends.find(x=>x.id===id&&x.date<=today&&x.url.startsWith('https://')&&
      (x.sectors.includes('all')||x.sectors.includes(brief.sector)||id==='tool-interop'||
        (id==='on-device'&&field)||(id==='voice-translation'&&voice)))).find(Boolean)
    if(t)selected.push(t)
  }
  return selected
}
const implications:Record<string,string>={
  'agent-discovery':'如果目录能带来稳定的首次运行，再投入渠道合作。若只有安装没有复用，先缩小到一个高频任务。',
  'repeatability':'如果客户要求每次都通过验收，就把稳定复现和错误复核写进交付标准。',
  'work-trials':'如果买家按全团队节省的工时决定续费，试点就要纳入难例和被放弃的任务。',
  'voice-translation':'若实时翻译可以承担首轮分流，先和渠道验证一个语种组合，再决定是否扩大覆盖。',
  'tool-interop':'若标准接口降低接入门槛，渠道优势将更依赖获客和反馈权限。先谈清这两项再投入开发。',
  'on-device':'若低配设备离线也能完成任务，可优先试售现场功能。仍需联网复核时，暂缓适配多种机型。',
  'small-model-cost':'若通用模型成本继续下降，单靠生成内容很难守住价格。应优先积累可复用的验收规则与纠错案例。'
}
function pathways(b:FounderPlaybook,c:FounderContext,m:Market,brief:Brief,trends:Trend[]):Path[]{
  const buyer=c.buyerKnown?c.buyer:'目标客户'
  const baseline=brief.matches.find(x=>x.kind==='direct'&&x.company.origin==='curated')
  const compare=baseline?`加入候选 ${baseline.company.name} 做同题对照，先核实它能否完成目标任务`:'和客户当前的人工流程做盲测'
  const topic=(...ids:string[])=>trends.find(t=>ids.includes(t.id))?.id??''
  const dataBoundary=c.signals.some(s=>s.key==='no-data')?'先用模拟样本演示，取得书面授权后才用真实材料。':
    c.signals.some(s=>s.key==='trust')?'先核实处理权限，在客户允许的环境内测试脱敏材料。':'仅使用取得授权的脱敏样本。'
  const strategy=b.deliverable.includes('商业战略简报')
  const refund=b.job.includes('退款')
  const gate=strategy?'至少 2 位创始人能指出因报告而调整的决策和下一次验证日期。所有关键事实都有出处。':
    refund?'同批工单复核耗时较人工流程下降至少 30%，错退和越权操作均为零。未达标就保留人工复核。':
    `在相同样本上比较${b.metric}，检查${b.counter}。任何关键错误都先暂停自动执行。`
  const firstStep=strategy?`找 5 位正在选市场或定产品范围的创始人，记录最近一次决策、用过的资料和仍拿不准的问题。${dataBoundary}`:
    `访谈 5 位实际执行者，还原最近一次任务并记录耗时。${dataBoundary}`
  const pilot=strategy?`用相同的公司资料，分别做候选清单和带三条路径的简报。交替展示给创始人，请他们写下会改变的决定。再${compare}。`:
    `用 20 个案例制作${b.deliverable}，${compare}。记录工具费用、复核和返工时间。`
  const paths:Path[]=[
    {id:'service',title:titles.service,offer:`为${buyer}提供${b.deliverable}，按批次报价和验收。`,
      why:`在“${b.job}”这一步保留人工把关。先确认买家愿意为哪种结果付费，再从反复返工的地方选自动化切入点。`,
      tradeoff:'起步所需的软件投入较少，每位新客户都可能增加人工成本。交付质量依赖复核人。',
      milestones:steps(
        [firstStep,'至少 2 位愿意提供案例，并能明确说出谁有预算。'],
        [pilot,`拿到至少 1 个真实付费试单。${gate}`],
        [`对第二批任务重复交付。把重复错误整理成${b.asset}，复算每次验收的贡献。`,'客户愿意再次购买，且计入人工后每件贡献为正，才扩大接单。']),
      stop:'连续两批仍靠逐单定制或没有复购，就暂停扩招。若瓶颈是触达预算负责人，先借已有渠道验证。',moveTo:'partner',trendId:topic('repeatability','work-trials')},
    {id:'partner',title:titles.partner,offer:`通过${b.partner}在现有系统内提供${b.deliverable}。按有效使用量结算并约定分成。`,
      why:m.comparable>0?'已有同任务线索。让买家在原工作界面比较是否省事，可以验证渠道优势能否抵消切换阻力。':
        '先观察买家在哪里启动和结束这项工作，借现有入口检验是否存在稳定需求。',
      tradeoff:'较快接触目标用户，但合作方控制流量与上线周期。接口、分成和数据回传都需要协商。',
      milestones:steps(
        [`向 3 家${b.partner}展示一个嵌入式原型，确认数据用途和试点客户归属。`,'至少 1 家同意测试，能引荐真实使用者并给出接口范围。'],
        [`只接一条只读流程。${b.ai}，${b.approval}。在原界面记录采纳与退回。`,'用同一组任务比较进入前后的耗时，并核实退回原因可追溯。'],
        [`核对 4 周的有效使用、支持工时与分成后收入。请第二家渠道独立评估接入工作量。`,'有重复使用和实际结算，扣除分成后单件贡献仍为正，才接第二家。']),
      stop:'合作方不开放验收反馈、无法触达真实用户或分成后持续亏损时停接接口。改用直接交付验证需求。',moveTo:'service',trendId:topic('tool-interop','voice-translation')},
    {id:'product',title:titles.product,offer:`让${buyer}独立完成“${b.job}”。按团队订阅，包含复核、纠错和历史追踪。`,
      why:`如果多家客户反复使用相同规则，就能复用${b.asset}。每次换模型或改流程时，都能检验收益和错误是否发生变化。`,
      tradeoff:'能积累自己的工作流和评测方法，前期要承担数据授权、交付、维护和独立获客成本。',
      milestones:steps(
        [`找 2 家试点客户对齐输入与验收标准。${dataBoundary}把典型案例和边界案例分开留存。`,'两家都能使用同一版验收清单，且明确允许的数据用途。'],
        [`只实现“${b.job}”的完整流程，保留纠错和回退。用未参与调试的样本对比两个模型和人工基线。`,gate],
        [`让第二家用户独立上手，连续 4 周记录复用频率、客服工时与${b.costUnit}的成本。`,'第二家无需创始人逐单处理，且至少 1 家自愿续用并付费，才增加功能。']),
      stop:'若第二家仍需重写核心规则，或人工复核抵消全部时间节省，暂停扩功能。回到单个付费交付任务。',moveTo:'service',trendId:topic('small-model-cost','on-device')}
  ]
  if(b.job==='验证开源智能体的首个付费场景'){
    const [service,partner,product]=paths
    service.why='下载只能说明有人尝试。把不愿配置和没有重复需求分开，才能判断能否卖部署、该改产品还是该换客户。'
    service.milestones=steps(
      ['比较两组自愿试用者，每组 5 人。独立开发者和负责团队部署的工程师各用同一任务试跑，记录从发现到卡住的具体步骤。','至少一组有 2 人近期重复做过这项任务，并能确认验收人和付费方。'],
      ['给有需求但卡在配置的团队提供一次付费部署，和只看文档自助安装对照。仅经授权记录完成情况。','至少 1 个团队真实付款并独立复跑，七天复用率优于基线。样本不足时继续验证。'],
      ['用第二批客户复测。单列配置支持、运行和排障工时，询问他们会再次购买哪项服务。','有第二次真实购买，扣除支持和运行成本后贡献为正。若多数人没有第二次任务，换场景。'])
    partner.trendId=topic('agent-discovery','tool-interop')
    partner.milestones[1]={...partner.milestones[1],action:'用相同版本的任务模板，比较工具目录和项目文档两个入口。仅收集已授权的汇总数据。',gate:'以每组全部开始试用者为分母，比较首次成功率和七天内的独立复用率。下载量不代表成功。'}
    product.milestones[1]={...product.milestones[1],action:'让试点团队在自托管和托管两个环境复跑同一任务，演示独立权限、运行记录、停用与导出。',gate:'确认有预算的团队会为托管单独付款，并核对每次运行成本。出现越权或泄露立即暂停。'}
  }
  const offers=wedges(b)
  return paths.map(p=>({...p,offer:offers[p.id]??p.offer,why:p.why+(implications[p.trendId]??'')}))
}

export async function founderResearch(db:D1Database,query:string,brief:Brief,pool:Company[],scope:string,basis?:unknown):Promise<Founder>{
  const context=founderContext(query,brief)
  const b=founderPlaybook(brief.sector,query)
  if(context.ready)context.task=b.job
  const market=await founderMarket(db,query,brief,pool,scope)
  const trends=context.ready?trendsFor(brief,query,b.job==='验证开源智能体的首个付费场景'):[]
  const paths=context.ready?pathways(b,context,market,brief,trends):[]
  const choices=context.ready?recommend(context,market,b):[]
  const best=paths.find(p=>p.id===choices[0]?.order[0])
  const design={input:b.input,ai:b.ai,approval:b.approval,feedback:b.feedback}
  const economics={unit:b.costUnit,formula:'每件贡献 = 每件实收 − 模型与工具费用 − 人工复核成本',metric:b.metric,counter:b.counter}
  const headline=best?({service:'从付费试单切入，先验证谁愿意买单',partner:'从现有渠道切入，先验证真实使用频率',
    product:'做独立产品，先验证第二家客户能否复用'}[best.id]):context.buyerKnown?'先选一个值得解决的具体场景':'先明确谁会为哪件事付费'
  const conclusion=best?best.offer+'第一步，'+best.milestones[0].action:context.buyerKnown?
    '你想服务的是'+context.buyer+'。可以先从最近一次他们花钱或花时间解决的问题入手，找出最费力的一步。':'请补充一个具体客户、工作任务和当前做法。'
  const unknown=best?'以下为待验证的经营假设。天数、样本量与门槛均为建议，需按实际基线调整。'
    +(context.buyerKnown?'':'买家尚未确认，请先核实付费人。')+
    (!brief.matches.length?'未找到可核对的同类产品，不能据此认定市场空白。':'竞品是否可以替换现有流程仍待核实。'):'暂不推荐路径或估计市场规模。'
  const result:Founder={version:1,unified:true,context,market,trends,paths,choices,headline,conclusion,unknown,design,economics,aiUsed:false}
  return best&&!brief.subject&&b.job===audienceTask?refineAudience(result,query,brief.matches.map(m=>m.company),basis):result
}
