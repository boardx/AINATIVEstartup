import { allowances, prices } from '../plans.ts'
import { invoiceGroup } from '../invoice-evidence.ts'
import { speedrunMore } from '../speedrun-more.ts'

type Segment = 'founder' | 'operator' | 'investor'
type Variant = 'problem' | 'proof' | 'value'
type Lang = 'zh' | 'en'
type Copy = readonly [zh:string, en:string]
type Card = {
  preset:string
  angles:Record<Variant,{title:Copy,lead:Copy}>
  sample:Copy
  decision:Copy
  counterexample:Copy
  paths:readonly [Copy,Copy,Copy]
  weeks:readonly [Copy,Copy]
  limitation:Copy
}

// Each experiment changes only the opening. Hold the case, terms, CTA and
// destination constant. No visitor data, referral token or free text in links.
const cards = {
  founder:{
    preset:'trial/value',
    angles:{
      problem:{
        title:['试用者完成了任务，为什么没买？','They finished the trial task. Why didn’t they buy?'],
        lead:['先查他们下一次用了什么，以及谁能批准这笔支出。','Find out what they used next and who could approve the purchase.']
      },
      proof:{
        title:['多看了样例，实付也增加了吗？','Did the sample win buyers or just clicks?'],
        lead:['把每组实付账户数除以该组全部试用账户数。只看点开样例的人，会漏掉中途离开的人。','Divide paying accounts by all trial accounts in each group. Looking only at sample viewers leaves out everyone who left early.']
      },
      value:{
        title:['先试一份交付样例，再决定是否降价','Test a sample report before cutting price'],
        lead:['让客户看到一份能交给主管的成品，用同价对照看它能否推动采购。','Show a finished report buyers can take to their manager. Hold the price fixed to test its effect.']
      }
    },
    sample:['假设案例 · 团队完成了首次分析，却迟迟没有订阅。','Illustrative case · Teams finish their first analysis but leave before subscribing.'],
    decision:['先测试一份可交给主管的样例。试用者已经完成任务，下一道难题可能是向预算负责人解释价值。','Try a sample the user can share with a manager. Once the task works, the next hurdle may be explaining the value to a budget owner.'],
    counterexample:['如果用户能解释价值，却没有审批权限，优先排查采购流程。若只增加点击，暂停推广样例。','If users can explain the benefit but lack approval, investigate purchasing first. Pause the sample rollout if only clicks rise.'],
    paths:[
      ['难以判断成品质量时，先展示一份完整样例。','If quality is unclear, show a completed example.'],
      ['用户需要转交主管时，提供一页交付范围与费用说明。','If a manager must approve, provide a one-page scope and cost summary.'],
      ['用户很少重复这项任务时，先核实下次使用场景，再做续用设计。','If the task rarely recurs, identify the next use case before building retention features.']
    ],
    weeks:[
      ['请 5 位自愿参与者复盘上次替代方案和审批人。预先约定样本量及最低改善幅度。','Ask five volunteers what they used instead and who approves spend. Set sample size and minimum improvement in advance.'],
      ['随机给一半新试用账户增加样例，其他条件不变。等两组试用全部结束后再比较实付率。','Randomly show only half of new trial accounts the sample. Keep everything else fixed. Compare payment rates after both trial windows close.']
    ],
    limitation:['公开资料仅说明研究方法。模拟回答不能证明购买意愿，样本不足时结论待定。','Public sources describe research methods. Simulated responses cannot establish purchase intent. Leave small-sample results open.']
  },
  operator:{
    preset:'invoice',
    angles:{
      problem:{
        title:['发票写了 10 件，只收到 8 件，谁会拦下？','Billed for 10, received 8. Who catches it?'],
        lead:['应付团队可用一份含两张发票的模拟文件，检查系统能否只拦下数量不符的那一张。','Give accounts payable a mock file with two invoices. Check whether the tool flags just the mismatch.']
      },
      proof:{
        title:['用两张模拟发票核对三家 YC 工具','Check three YC tools with two mock invoices'],
        lead:['让每家演示从读取到复核的每一步，再核对审批前有没有写入账本。','Ask each vendor to show extraction and review. Check the test ledger for entries before approval.']
      },
      value:{
        title:['发票处理到底能省多少复核时间？','How much invoice review time could you save?'],
        lead:['把准备、纠错和重复录入都算进去，再决定是采购工具还是沿用现有流程。','Count setup, corrections and re-entry before choosing a tool over the current process.']
      }
    },
    sample:['假设案例 · 一个 PDF 有两张发票，一张相符，另一张开票 10 件、实收 8 件。','Illustrative case · One PDF contains a matching invoice and a second billing for 10 units when only 8 arrived.'],
    decision:['先在隔离环境测试异常提示，保留人工审批。少录几行数据的收益可能被核查漏报的工时抵消。','Test exception flags in isolation and keep human approval. Time spent finding missed exceptions can erase data-entry savings.'],
    counterexample:['只要漏掉一笔数量差异，或出现未经批准的入账，就停止扩大测试并复查规则。','Stop expansion and inspect the rules if one discrepancy slips through or any entry precedes approval.'],
    paths:[
      ['票据格式多变时，先试字段提取，由人核对原件。','For varied formats, test extraction with a human checking the original.'],
      ['收货记录齐备时，比较发票、采购单与收货单的逐行匹配。','With complete records, test line matching across invoices, orders and receipts.'],
      ['收货记录不全时，沿用人工复核，先补齐异常处理记录。','With missing receipts, retain manual checks and document exceptions first.']
    ],
    weeks:[
      ['编制 20 对模拟发票，混入重复件和数量差异，封存答案，测量现行流程总工时。','Prepare 20 mock invoice pairs with duplicates and quantity mismatches. Seal the answer key and time the current process.'],
      ['打乱顺序重放同一批样本。逐家核对漏报、误报与返工时间，全部使用模拟账本。','Replay the batch in a different order in a mock ledger. Compare misses, false alarms and rework time for each tool.']
    ],
    limitation:['YC 批次用于核对公司身份。厂商描述不能证明能通过你的验收。仅用虚构单据测试。','YC batches identify companies. Product descriptions do not establish test performance. Use fictitious documents only.']
  },
  investor:{
    preset:'user-simulation',
    angles:{
      problem:{
        title:['AI 模拟用户能预判改版效果吗？','Can simulated users predict a redesign’s impact?'],
        lead:['尽调时，先问预测是在揭晓结果前还是之后生成的。','During diligence, ask when predictions were recorded relative to the release of actual results.']
      },
      proof:{
        title:['隐藏改版结果，复核三家 Speedrun 产品','Blind-test three Speedrun products'],
        lead:['让团队先写下可能流失的步骤，再揭晓历史实验。核对哪些判断确实比原方法更准。','Record predicted drop-off points before revealing past experiments. Compare accuracy with the original method.']
      },
      value:{
        title:['下一次尽调，该约哪家做演示？','Which company merits a second demo?'],
        lead:['优先约能说明预测适用范围、展示失败案例并接受盲测的团队。','Prioritize teams that explain the limits, show failed predictions and agree to a blind comparison.']
      }
    },
    sample:['假设案例 · 研究三家 a16z Speedrun 公司，判断界面模拟能否帮助产品团队挑选更好的结账页。','Illustrative case · Review three a16z Speedrun companies to see whether simulations can help teams choose a checkout design.'],
    decision:['先判断工具能否比原流程更准确地选出表现较好的版本。若只能解释已知结果，就缩小尽调范围。','First check whether the tool picks the better design more often than the current process. Narrow the review if it only explains known outcomes.'],
    counterexample:['若测试结果曾用于训练，舍弃那次测试。若盲测没有超过原方法，暂缓扩大验证。','Discard any case whose result was used for training. Pause expansion if blind predictions fail to beat the baseline.'],
    paths:[
      ['仅有设计稿时，先检查能否指出值得访谈的具体控件。','With mockups alone, check whether the tool identifies controls worth discussing in interviews.'],
      ['有分群依据时，要求分别解释新老用户的流失步骤。','With segment evidence, request separate explanations of where new and returning users leave.'],
      ['有独立留出的实验时，记录各版本预测再核对实际排名。','With held-out experiments, record predictions for each version before checking the actual order.']
    ],
    weeks:[
      ['选 6 个获准使用、胜负明确的历史实验，隐藏结果并封存原团队的预测。','Choose six authorized past tests with clear winners. Hide the results and seal the team’s original predictions.'],
      ['揭晓前记录各工具的判断和拒答。按全部 6 个实验统计命中数，单列无法判断的案例。','Record each tool’s choices and abstentions before unblinding. Count correct picks out of all six and list abstentions separately.']
    ],
    limitation:['入选加速器不代表融资到账。小样本仅供安排下一次产品核验，不能推断估值或投资回报。','Accelerator participation does not establish funding. A small sample can guide a follow-up demo but cannot establish valuation or returns.']
  }
} as const satisfies Record<Segment,Card>

// Public references corresponding to the three discovery methods in briefs.ts.
// Do not import the model, customer or billing handlers into the display layer.
const methods = [
  {name:'Decisions Lab',href:'https://appworks.tw/appworks-demo-day-32-x-wistron-demo-day-10/',
    detail:['上线前模拟潜在买家的反应。','Simulates potential buyers before launch.']},
  {name:'Conveo',href:'https://conveo.ai/insights/conveo-raises-5-3m-to-revolutionize-market-research-with-ai-powered-video-interviews',
    detail:['通过 AI 视频访谈研究购买决策。','Studies purchase decisions through AI video interviews.']},
  {name:'Feedback Intelligence',href:'https://skydeck.berkeley.edu/batch19/',
    detail:['从产品使用记录中分析用户需求和助手错误。','Uses product activity to identify user needs and assistant errors.']}
] as const

export function offer(segment:Segment,variant:Variant,lang:Lang) {
  if(typeof segment!=='string'||!Object.hasOwn(cards,segment)||
    typeof variant!=='string'||!Object.hasOwn(cards[segment].angles,variant)||
    (lang!=='zh'&&lang!=='en')) throw new TypeError('Invalid offer')
  const zh=lang==='zh'
  const local=(copy:Copy)=>copy[zh?0:1]
  const card=cards[segment]
  const angle=card.angles[variant]
  const group=segment==='operator'?invoiceGroup:speedrunMore.find(row=>row.key===card.preset)
  const sources=segment==='founder'
    ? methods.map(({name,href,detail})=>({name,href,detail:local(detail)}))
    : (group?.companies??[]).map(row=>({name:row.name,href:row.source,detail:zh?row.summary:row.englishSummary}))
  if(sources.length!==3)throw new Error('Incomplete public example')
  const price=prices.team/100
  const quota=allowances.team
  return {
    segment,variant,lang,
    title:local(angle.title),lead:local(angle.lead),sample:local(card.sample),
    decision:local(card.decision),counterexample:local(card.counterexample),
    paths:card.paths.map(local),weeks:card.weeks.map(local),sources,
    limitation:local(card.limitation),
    cta:zh?'编辑问题，免费预览与报价':'Edit your question for a free preview and quote',
    href:(zh?'/#briefs/':'/venturescope/buyer#')+card.preset,
    free:zh?'无需登录。手动提交问题，免费核对 3 家候选及来源。证据充足后按日用量报价，预览不保存问题、不扣款。':
      'No sign-in needed. Submit a question to preview 3 candidates and their sources for free. With sufficient evidence, see a quote based on daily usage. No question saved or payment taken.',
    paid:zh?'保存需求并开通订阅后，AI 为你的问题生成决策简报，附两周实验、调整条件和可下载的复核表。生成后登录同一账户领取。':
      'Save your request and activate a subscription for an AI brief tailored to your question, a two-week test, stop criteria and a downloadable worksheet. Retrieve it in the same account when ready.',
    terms:zh?`Team 每月 US$${price}，单账户每天最多 ${quota} 次深度分析尝试，含重试。UTC 00:00 重置。按月自动续费，可取消。订阅需另行确认。`:
      `Team · US$${price}/month for one account. Up to ${quota} analysis attempts a day including retries. Resets at 00:00 UTC. Renews monthly until cancelled. Subscription requires separate confirmation.`
  }
}
