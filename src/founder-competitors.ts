import {caseEvidence,decisionFor} from './acquisition.ts'
import {sharedTasks,type advise} from './advisor.ts'
import {audienceTask,audiencePeer,comparison} from './audience.ts'
import type {Company} from './types.ts'

type Check={label:string,check:string,url?:string}
type Panel='refunds'|'coding'|'contracts'|'research'
type Identity=[name:string,host:string,panel:Panel]
const identities=new Map<string,Identity>([
  ['gorgias',['Gorgias','gorgias.com','refunds']],
  ['org-gominimal-ai',['Minimal AI','gominimal.ai','refunds']],
  ['yuma-ai',['Yuma AI','yuma.ai','refunds']],
  ['legalon',['LegalOn','legalontech.com','contracts']],
  ['luminance',['Luminance','luminance.com','contracts']],
  ['general-legal',['General Legal','general.legal','contracts']],
  ['codeant-ai',['CodeAnt AI','codeant.ai','coding']],
  ['coderabbit',['CodeRabbit','coderabbit.ai','coding']],
  ['greptile',['Greptile','greptile.com','coding']],
  ['dealroom',['Dealroom','dealroom.co','research']],
  ['tracxn',['Tracxn','tracxn.com','research']],
  ['crunchbase',['Crunchbase','crunchbase.com','research']],
  ['harmonic',['Harmonic','harmonic.ai','research']],
  ['trissino',['Trissino','hiresteve.ai','research']],
  ['extruct-ai',['Extruct AI','extruct.ai','research']]
])

// Each check is a proposed experiment. The source covers the existing product,
// not the outcome of the experiment. Never accept a replacement citation.
const research=new Map<string,[url:string,question:string]>([
  ['dealroom',['https://dealroom.co/for-agents/','按相同地区和融资阶段筛选，逐家核对漏收的公司和轮次。']],
  ['tracxn',['https://w.tracxn.com/tracxn-ai-suite/ai-assistant','挑一家有多轮融资的公司，核对单轮金额是否与累计金额分列。']],
  ['crunchbase',['https://support.crunchbase.com/hc/en-us/articles/38656377875347-Crunchbase-Scout-Overview-Navigation','对照原公告，逐条检查 Scout 摘要中的事件日期和出处。']],
  ['harmonic',['https://harmonic.ai/blog/harmonic-vs-crunchbase','限定同一买家和工作流程，统计前五个结果中真正可替换的产品。']],
  ['trissino',['https://www.hiresteve.ai/about','把 Steve 的竞品提醒与厂商发布记录逐条核对，标出漏报和延迟。']],
  ['extruct-ai',['https://www.extruct.ai/blog/lookalike-extension/','从同一家公司的网站出发，检查相似企业中有多少只同行业却服务不同买家。']]
])
const cases={
  refunds:'用模拟订单测试累计退款超过 50 美元须审批的规则。人工先退 30 美元，再申请退 25 美元。',
  contracts:'在同一份模拟合同中删掉一条必备条款，再改写另一条。',
  coding:'在同一次合并请求中，给受管目录和豁免目录各放一处相同违规。'
}
const tags:Record<Panel,string[]>={
  refunds:['电商服务'],coding:['代码审查'],contracts:['合同审查'],research:['公司与投融资情报','融资跟踪','竞品监测']
}
const refund=/退货|退款|\b(?:returns?|refunds?)\b/i

function host(url:string){
  try{
    const u=new URL(url)
    return u.protocol==='https:'&&!u.port&&!u.username&&!u.password?u.hostname.replace(/^www\./,''):''
  }catch{return ''}
}

export function competitorCheck(query:string,brief:ReturnType<typeof advise>,c:Company):Check{
  const text=query.normalize('NFKC')
  const tasks=sharedTasks(brief.sector,text)
  const requestedRefund=brief.sector==='support'&&refund.test(text)&&
    !/(?:不(?:做|处理|涉及)|无需|不含|排除).{0,5}(退款|退货)|(?:without|excluding|not) (?:returns?|refunds?)\b/i.test(text)
  const site=host(c.website)
  const unknown={label:'待核实',check:'先核对公司官网、当前产品和资料日期，确认属于同一主体后再比较。'}
  if(!site||!host(c.source)||c.currentListing||c.inactiveListing)return unknown
  if(c.origin==='wikidata'||c.slug.startsWith('wd-'))return {label:'开放线索',check:requestedRefund?
    '先查 '+site+' 的退款操作文档，再用一笔模拟订单核实能否读取已退金额和拦截重复退款。':
    '先在 '+site+' 找到具体功能文档，再核对同一份输入能否得到可验收的结果。'}
  if(c.origin==='directory')return {label:'目录线索',check:'从机构档案核对 '+site+' 的当前产品，再用同一案例验证使用权限和交付结果。'}
  if(c.origin!=='curated')return unknown
  const identity=identities.get(c.slug)
  if(identity?(identity[0]!==c.name||identity[1]!==site):
    [...identities.values()].some(([name,domain])=>name===c.name||domain===site))return unknown
  const same=c.sector===brief.sector
  if(same&&tasks[0]===audienceTask&&audiencePeer.test(c.summary))return {label:'相邻产品',check:comparison(c.summary)}
  const found=sharedTasks(brief.sector,c.summary)
  const overlap=tasks.filter(t=>found.includes(t))
  const full=same&&tasks.length>0&&overlap.length===tasks.length&&(!requestedRefund||refund.test(c.summary))
  const label=full?'同任务候选':same&&overlap.length?'部分匹配':'相邻产品'
  const panel=identity?.[2]
  if(panel&&same&&tasks.some(t=>tags[panel].includes(t))&&(panel!=='refunds'||requestedRefund)){
    if(panel==='research'){
      const item=research.get(c.slug)
      if(!item||c.source!==item[0])return unknown
      return {label,check:'用同一份 10 家公司名单，'+item[1],url:item[0]}
    }
    const group=caseEvidence[panel]
    const i=group.findIndex(e=>e.name===c.name)
    const question=decisionFor(group.map(e=>e.name))?.ask[i]
    const sourceHost=i>=0?host(group[i].source):''
    if(question&&(sourceHost===site||sourceHost.endsWith('.'+site))){
      const proof=group[i]
      return {label:tasks.every(t=>found.includes(t)||tags[panel].includes(t))?'同任务候选':'部分匹配',
        check:proof.summary+cases[panel]+question,url:proof.source}
    }
    return unknown
  }
  const needed=requestedRefund?'累计退款审批':tasks.filter(t=>!found.includes(t)).join('、')||tasks.join('、')||'目标任务'
  const checks=[
    '记录从输入到验收的总耗时和人工介入次数。',
    '删去一个必填项，检查是否会要求补充资料。',
    '重复提交同一请求，核对两次结果和额外费用。',
    '换成只读账号，检查权限不足时能否暂停并说明原因。',
    '加入一条例外规则，检查转交人工时保留了哪些依据。',
    '让第二位使用者独立复跑，记录差异和返工成本。'
  ]
  const index=brief.matches.findIndex(m=>m.company.slug===c.slug)
  return {label,check:'请 '+site+' 用同一案例演示「'+needed+'」，'+checks[Math.max(index,0)%checks.length]}
}
