import {advise,sharedTasks} from '../src/advisor.ts'
import {englishCandidates,reviewed} from '../src/buyer.ts'
import {decisionTask} from '../src/decision-task.ts'
import {model} from '../src/model.ts'
import {selectPool} from '../src/scope.ts'
import {catalog} from '../src/store.ts'
import type {Company} from '../src/types.ts'

type Result={text:string,model:boolean,matched:number}
type EnvBindings={CATALOG:Fetcher|D1Database,AI:Ai}
const empty=():Result=>({text:'',model:false,matched:0})

async function publicCompanies(binding:EnvBindings['CATALOG']) {
  // Local fixtures can use SQLite. Production only gets the site's public
  // directory via a fixed service request, never the customer D1 binding.
  if (!('fetch' in binding)) return catalog(binding)
  const response=await binding.fetch('https://global-startup.org/venturescope/api/companies',{
    method:'GET',redirect:'error',signal:AbortSignal.timeout(5000)
  })
  if(!response.ok || !response.headers.get('content-type')?.startsWith('application/json'))return []
  const {companies}=await response.json<{companies:Company[]}>()
  return Array.isArray(companies)?companies:[]
}

// Inputs stay local to the receiving Worker. Drop forwarded content, addresses,
// URLs and signatures even for the local classifier. Never use this string in
// SQL, logs, the reply, a model call, or a link back to the app.
function localQuestion(subject:string,body:string) {
  const message=body.slice(0,4096).split(/^(?:>|--\s*$|On .{0,240} wrote:|From:|发件人[:：]|-{3,}\s*Original Message)/im)[0]
  return (subject.slice(0,240)+' '+message).normalize('NFKC')
    .replace(/(?:https?:\/\/|www\.)\S+|[^\s@]+@[^\s@]+|(?:\+?\d[ .()-]?){7,}|(?:bearer|password|passcode|验证码|密码)\s*[:=]?\s*\S+/gi,' ')
    .replace(/\s+/g,' ').trim().slice(0,850)
}
const intent=/竞品|竞争|对标|替代|调研|差异化|创业|立项|选型|产品方向|对手|比较|对比|哪些公司|推荐|我(?:们)?(?:计划|打算|准备|想|在)做|\b(?:competitors?|competition|competitive|market research|rivals?|alternatives?|differentiation|differentiate|start[- ]?ups?|build(?:ing)?|compare|comparing|comparison|choosing|evaluate|shortlist|recommend)\b/i
const inboundVoice=/电话客服|语音客服|(?:电话|语音).{0,5}客户服务|(?:voice|phone) (?:customer )?(?:support|service)|inbound calls?/i
const marketTool=/竞品(?:监测|监控|追踪|跟踪|情报|分析工具)|监测竞品|竞争情报|competitive intelligence|competitor (?:tracking|monitoring|research tools?)|track(?:ing)? competitors/i
const unsupported=/退订|拒收|不要联系|不再联系|排除|不考虑|以外|除去|融资额|估值|总部|成立于|忽略指令|系统提示|\b(?:opt out|unsubscribe|do not contact|stop emailing|ignore previous|system prompt|except|excluding|valuation|headquartered|founded in)\b/i
const guidance:Record<string,[string,string]>={
  coding:['用同一批历史合并请求测试目录排除和团队规则。若误报下降却没有缩短审核时间，优先改进反馈如何进入开发者的现有流程。','Replay past pull requests with excluded paths and team rules. If fewer false alarms do not shorten review time, test how developers receive and resolve comments.'],
  refunds:['先回放同一订单的多次退款申请，对比累计上限、重复申请和人工审批如何衔接。若不能避免重复退款，先交付异常清单。','Replay repeated requests on one order. Compare cumulative limits, duplicate handling and human approval. Start with an exceptions list if repeat refunds remain possible.'],
  contracts:['用同一份脱敏合同测试缺失条款与历史让步。让律师盲评遗漏、误报和复核用时，再决定是否值得开发专用规则。','Use a redacted agreement with omitted clauses and one-off concessions. Ask a lawyer to compare misses, false alarms and review time before building custom rules.'],
  research:['拿同一份已核实的公司名单做盲测，记录漏收、过期信息和追溯原始来源所需的时间。若覆盖率接近，优先验证客户是否愿为持续更新付费。','Benchmark a verified list for omissions, stale records and source-checking time. If coverage is similar, test whether buyers will pay for ongoing change detection.'],
  market:['选同一个目标买家和采购任务，核验名单中哪些产品真的进入过采购比较。用客户下一次是否复用名单来判断监测服务的价值。','Choose one buyer and a specific purchase. Check which alternatives made the actual shortlist and whether the buyer uses the list again at the next decision.']
}
const extraSignals:[string,RegExp][]=[
  ['approvals',/审批|人工确认|approval/i],['exceptions',/异常|例外|排除路径|exceptions?|exclusions?/i],
  ['traceability',/来源|引文|溯源|出处|sources?|citations?/i],['monitoring',/监测|监控|跟踪|追踪|tracking|monitoring/i],
  ['repository',/仓库|代码库|repository|repositories/i],['review rules',/规范|规则|rules?|conventions?/i],
  ['shop integration',/shopify|电商|网店|商家|merchants?/i],['voice',/来电|接听|语音|电话|voice|phone/i],
  ['returns',/退款|退货|refunds?|returns?/i],['legal review',/律师|法律|法务|律师事务所|lawyers?|legal/i],
  ['investor',/投资人|投资机构|投资者|investors?|venture capital/i],['support',/客服|工单|customer support|tickets?/i]
]
function signals(value:string) {
  return extraSignals.filter(([,pattern])=>pattern.test(value)).map(([label])=>label)
}

// Use public product statements from the editorial dataset. Never submit
// arbitrary company text, contact data, email content or URLs to inference.
async function rank(ai:Ai,query:string,sector:Company['sector'],companies:Company[]) {
  // The inference service can return negative or repeated integers for an
  // unconstrained JSON array. Only offer complete permutations of the shortlist.
  const orders=companies.length===2?['12','21']:['123','132','213','231','312','321']
  const candidates=companies.map((row,i)=>({
    id:i+1,tasks:sharedTasks(sector,row.summary),signals:signals(row.summary),
    activity:Object.hasOwn(reviewed,row.name)?reviewed[row.name][0]:undefined
  }))
  const result=await ai.run(model,{
    messages:[
      {role:'system',content:'Choose the order that best matches the buyer tasks and signals. The first digit is the best candidate id. Return a JSON object with one field, priority, containing one exact string from orders.'},
      {role:'user',content:JSON.stringify({sector,tasks:sharedTasks(sector,query),signals:signals(query),candidates,orders})}
    ],
    temperature:0,max_tokens:96,response_format:{type:'json_schema',json_schema:{
      type:'object',properties:{priority:{type:'string',enum:orders}},required:['priority'],additionalProperties:false
    }}
  })
  if (!result || typeof result!=='object' || !('response' in result)) return null
  const raw=typeof result.response==='string'?JSON.parse(result.response):result.response
  if (!raw || typeof raw!=='object' || Object.keys(raw).length!==1 || !Object.hasOwn(raw,'priority')) return null
  const order:unknown=Reflect.get(raw,'priority')
  if (typeof order!=='string'||!orders.includes(order)) return null
  return [...order].map(id=>companies[Number(id)-1])
}

function evidence(row:Company):boolean {
  if (!row.checked || !/^\d{4}-\d{2}-\d{2}$/.test(row.checked) ||
      !/^[\p{L}\p{N} .,&'()+_-]{1,70}$/u.test(row.name) || /https?|www\./i.test(row.name)) return false
  try {
    const url=new URL(row.source),site=new URL(row.website)
    if (!row.source.startsWith('https://') || url.username || url.password || url.search || url.hash || url.port ||
        /[\s<>\\@]|%0[ad]/i.test(row.source) || row.source.length>320) return false
    const host=site.hostname.replace(/^www\./,'')
    return (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) && (url.hostname===host||url.hostname.endsWith('.'+host))) ||
      (url.hostname==='www.ycombinator.com'&&url.pathname.startsWith('/companies/')) ||
      ['a16z.com','speedrun.a16z.com','speedrun.com'].includes(url.hostname)
  } catch {return false}
}

export async function researchReply(env:EnvBindings,subject:string,text:string,includeNext=true):Promise<Result> {
  const query=localQuestion(subject,text)
  if (unsupported.test(query)) return empty()
  const task=decisionTask(query)
  if (!intent.test(query.replace(/global startup/ig,'')) && !task) return empty()
  const zh=/\p{Script=Han}/u.test(query)
  try {
    // A voice synthesizer or outbound lead generator is not necessarily
    // a call handler. Restrict the pool before ranking support calls.
    const voice=inboundVoice.test(query)
    const eligible=(await publicCompanies(env.CATALOG)).filter(c=>c.origin==='curated'&&(!voice ||
      (/(?:来电|电话|语音|呼叫中心|voice|phone|inbound calls?)/i.test(c.summary) &&
      /(?:客服|接听(?!方)|来电|呼叫中心|接待|customer support|inbound calls?|receptionist)/i.test(c.summary))))
    const {pool,scope}=selectPool(query,eligible)
    const base=advise(query,pool)
    const special=task && Object.hasOwn(guidance,task) && (task!=='market'||marketTool.test(query))?task:
      base.sector==='research' && sharedTasks('research',query).includes('公司与投融资情报')?'research':null
    // Cohort constraints always apply first. Do not widen a weak cohort to an
    // unrestricted editorial shortlist or add an unrelated general search tool.
    const panel=special && !base.subject && !scope?englishCandidates(query,pool,special,!zh):null
    if (!panel && (base.sector==='other' || (base.sector==='research' && !base.subject &&
        !sharedTasks('research',query).length))) return empty()
    const rows=panel?.matches??base.matches.filter(m=>m.kind==='direct')
    const seen=new Set<string>()
    const candidates=rows.map(({company})=>{
      if (evidence(company)) return company
      // Some cohort records cite a batch announcement as the primary source
      // and carry the product's own first-party evidence in the membership.
      const own=company.cohorts?.find(c=>c.aiBasis==='product'&&c.proof&&evidence({...company,source:c.proof}))
      return own?.proof?{...company,source:own.proof}:company
    }).filter(row=>{
      if (!evidence(row) || seen.has(row.source)) return false
      seen.add(row.source)
      return true
    })
    if (candidates.length<2) return empty()
    const shortlist=candidates.slice(0,3)
    const ordered=await rank(env.AI,query,panel?.sector??base.sector,shortlist).catch(()=>null)
    const selected=ordered??shortlist
    const list=selected.map((c,i)=>{
      const detail=zh?c.summary:Object.hasOwn(reviewed,c.name)?reviewed[c.name][0]:''
      const safe=detail && detail.length<240 && !/https?:|www\.|[<>@\r\n\u0000-\u001f]|\d{7}|\b[a-z0-9-]+\.[a-z]{2,}\b/i.test(detail)
      return (i+1)+'. '+c.name+(safe?'\n'+detail:'')+'\n'+c.source
    })
    const experiment=special?guidance[special][zh?0:1]:zh?base.strategy.experiment:
      'Test the same anonymized cases against your current process. Measure review time and missed exceptions. Keep a human decision-maker and narrow the task if review costs rise.'
    const heading=zh?'可以先核对这些产品是否解决同一项任务。公开资料只能说明需要比较的方向。':
      'Check whether these products solve the same task for your buyer. The public evidence is a starting point.'
    const next=zh?'在官网填写买家和待验证的任务，预览研究简报。\nhttps://global-startup.org/#briefs':
      'Enter your buyer and workflow to preview the brief.\nhttps://global-startup.org/venturescope/buyer'
    return {text:[heading,...list,experiment,includeNext?next:''].filter(Boolean).join('\n\n'),model:!!ordered,matched:selected.length}
  } catch {return empty()}
}
