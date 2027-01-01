import {caseEvidence,caseEvidenceChecked,decisionFor} from './acquisition.ts'
import {advise} from './advisor.ts'
import {reviewed} from './buyer.ts'
import {domain,unique} from './store.ts'
import {ycCovered,ycCoverageFor} from './yc-coverage.ts'
import {speedrunEvidence} from './speedrun-coverage.ts'
import {reviewFor,productGroups} from './reviewed-products.ts'
import {sectors,type Company,type Sector} from './types.ts'

type Advice=ReturnType<typeof advise>
type Profile={id:string,slug:string|null,name:string,website:string|null,summary:string|null,ai:number,
  status:string|null,links:string,tags:string,checked:string}
type Link={kind:string,source:string,label:string,externalId:string,batch?:string,year?:number}

// A name alone cannot transfer reviewed product claims to another directory ID.
const identities:Record<string,[string,string]>={
  'CodeAnt AI':['codeant-ai','codeant.ai'],CodeRabbit:['coderabbit','coderabbit.ai'],Greptile:['greptile','greptile.com'],
  Gorgias:['gorgias','gorgias.com'],'Minimal AI':['org-gominimal-ai','gominimal.ai'],'Yuma AI':['yuma-ai','yuma.ai'],
  LegalOn:['legalon','legalontech.com'],Luminance:['luminance','luminance.com'],'General Legal':['general-legal','general.legal'],
  Harmonic:['harmonic','harmonic.ai'],Crunchbase:['crunchbase','crunchbase.com'],Dealroom:['dealroom','dealroom.co'],
  Tracxn:['tracxn','tracxn.com'],Trissino:['trissino','hiresteve.ai'],'Extruct AI':['extruct-ai','extruct.ai']
}

// Only narrow, translated activity labels from scripts/catalog-yc.py. The AI
// flag, investor list, industry and fundraising fields provide no product proof.
const activities:Record<string,[string,Sector]>={
  客服工单:['customer support tickets','support'],电话接听:['inbound calls','voice'],
  代码审查:['code review','coding'],合同审查:['contract review','legal'],
  发票处理:['invoice processing','finance'],会计对账:['account reconciliation','finance'],
  保险理赔:['insurance claims','finance'],客户访谈:['customer interviews','research'],
  语音合成:['speech synthesis','voice'],销售线索:['sales leads','sales'],
  订单退款:['order refunds','support'],客户调研:['customer research','research'],
  竞品监测:['competitor research','research'],融资研究:['funding research','research'],
  医疗编码:['medical coding','health'],招聘筛选:['candidate screening','operations'],
  运输调度:['transport dispatch','operations']
}
const unsafe=/[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]|https?:|www\.|system prompt|ignore (?:all|previous)|系统提示|忽略|待核实|待核验|未确认|已转型|停止运营|停止服务|关停|停运|已关闭|已停业|不再提供|暂停服务|不支持|没有提供|不提供|未覆盖|曾经|shut down|discontinued|inactive|unverified/i
function web(value:unknown):value is string{
  if(typeof value!=='string'||value.length>1024||/[\s<>"\\\x00-\x1f]/.test(value)||
    !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?:\/|$)/i.test(value))return false
  const url=new URL(value)
  return !url.search&&!url.hash&&!/\.(?:local|internal|localhost|invalid)$/.test(url.hostname)
}
function product(row:Profile,english:boolean){
  const {name,summary,website,id,checked}=row
  if(!web(website)||!name.trim()||name.length>100||!summary||summary.length>160||
    unsafe.test(name)||unsafe.test(summary)||(english&&/\p{Script=Han}/u.test(name))||
    ![null,'Active','Unknown'].includes(row.status)||!/^20\d\d-\d\d-\d\d$/.test(checked)||
    new Date(checked).toISOString().slice(0,10)!==checked)return
  const links:Link[]=JSON.parse(row.links)
  if(!Array.isArray(links))return
  const verified=reviewFor(row,links)
  if(verified){
    const {product:p,sector,yc,year}=verified
    const program=yc?'Y Combinator (YC)':'a16z speedrun'
    return {checked:p.checked,source:p.profile,documentation:p.source,sector,summary:english?p.englishSummary:p.summary,
      ask:(yc?'YC ':'a16z Speedrun ')+p.cohort+' · '+(english?p.englishCheck:p.check),
      cohorts:[{program,region:'',year,batch:p.cohort,aiBasis:'product',source:p.profile,proof:p.source}]}
  }
  if(productGroups.some(g=>g.companies.some(p=>p.id===id||p.name===name)))return
  // A single institutional profile supports a manual shortlist, never an
  // automatic product group or a vendor documentation badge.
  const covered=ycCovered(row)
  const sr=speedrunEvidence(row,links,english)
  if(covered||sr!==undefined){
    if(covered&&sr!==undefined)return
    const fact=covered?ycCoverageFor(row,links,english):sr
    if(!fact||fact.summary.length>160)return
    const {batch,year,...evidence}=fact
    return {...evidence,cohorts:[{program:covered?'Y Combinator (YC)':'a16z speedrun',region:'',
      year,batch,aiBasis:'product',source:fact.source,proof:null}]}
  }
  const host=domain(website)
  const yc=links.find(l=>l?.kind==='yc'&&web(l.source)&&
    /^https:\/\/(?:www\.)?ycombinator\.com\/companies\/[a-z0-9_-]+\/?$/i.test(l.source)&&
    l.batch&&/^[WPSFX]\d\d$/.test(l.batch)&&l.year===2000+Number(l.batch.slice(1))&&l.year<=Number(checked.slice(0,4)))
  const ask=english?'Ask for a demonstration of an exception and the approval record.':'请厂商演示一条例外情况，并核对审批记录。'
  if(row.slug===null){
    if(!yc||id!=='yc-'+yc.externalId||!/^yc-\d+$/.test(id)||Object.hasOwn(identities,name))return
    const label=summary.split(' · ').find(s=>Object.hasOwn(activities,s))
    if(!label)return
    const [task,sector]=activities[label]
    return {checked,source:yc.source,sector,ask,summary:english?
      'The YC profile mentions '+task+'. Product capabilities need verification.':
      'YC 公开资料提及'+label+'。具体产品能力待演示确认。'}
  }

  const core=links.find(l=>l?.kind==='core'&&l.label==='精研资料'&&l.externalId===id&&web(l.source))
  if(!core||row.slug!==id||summary.length<12||!summary.endsWith('。')||summary.includes('·')||
    !/审查|处理|检索|核对|识别|查找|发现|对接|分析|协助|检查|生成|接入|追踪|跟踪|管理|筛选|记录|提取|搭建|评估|训练|检测|预测|验证|监测|对账|查询|数据库/.test(summary))return
  const firstParty=(url:string)=>domain(url)===host||domain(url).endsWith('.'+host)
  const profile=/^https:\/\/(?:www\.ycombinator\.com|speedrun\.a16z\.com)\/companies\/[a-z0-9_-]+\/?$/i
  if(!firstParty(core.source)&&!profile.test(core.source)&&
    !(id==='org-gominimal-ai'&&yc?.source==='https://www.ycombinator.com/companies/minimal-ai'))return
  const tags=JSON.parse(row.tags)
  if(!Array.isArray(tags)||!sectors.includes(tags[0]))return
  const sector:Sector=tags[0]
  if(!Object.hasOwn(identities,name)){
    if(english||Object.values(identities).some(([knownId,knownHost])=>id===knownId||host===knownHost))return
    return {summary,source:core.source,checked,sector,ask}
  }
  const [expectedId,expectedHost]=identities[name]
  if(expectedId!==id||expectedHost!==host||!Object.hasOwn(reviewed,name))return
  const [description,check]=reviewed[name]
  for(const group of Object.values(caseEvidence)){
    const index=group.findIndex(item=>item.name===name)
    if(index<0)continue
    const detail=group[index]
    if(!web(detail.source)||!firstParty(detail.source))return
    return {sector,source:detail.source,checked:caseEvidenceChecked,summary:english?description:detail.summary,
      ask:english?check:decisionFor(group.map(c=>c.name))?.ask[index]??ask}
  }
  if(!firstParty(core.source))return
  return {sector,checked,source:core.source,summary:english?description:summary,ask:english?check:ask}
}

export async function selectedResearch(db:D1Database,question:string,english:boolean,
  selection:{revision:string,ids:string[]},manual=true):Promise<ReturnType<typeof advise>|null>{
  const {revision,ids}=selection??{}
  if(typeof revision!=='string'||!/^[-\w.:]{1,80}$/.test(revision)||!Array.isArray(ids)||ids.length!==3||
    new Set(ids).size!==3||!Array.from(ids).every(id=>typeof id==='string'&&/^[-\w:]{1,80}$/.test(id)))return null
  // Match the active manifest and all IDs in one SQLite statement. Never read
  // a retired version or widen an incomplete selection to the advisor pool.
  const {results}=await db.prepare(`SELECT p.id,p.slug,p.name,p.website,p.summary,p.status,p.links,p.tags,p.checked,p.ai
    FROM directory_meta m JOIN directory_profiles p ON p.version=m.version
    WHERE m.id=1 AND m.version=? AND json_extract(m.stats,'$.revision')=m.version
    AND json_type(m.stats,'$.total')='integer' AND json_extract(m.stats,'$.total')>=3
    AND p.id IN (?,?,?)`).bind(revision,...ids).all<Profile>()
  if(results.length!==3)return null
  const matches:Advice['matches']=[]
  const sources=new Set<string>()
  for(const id of ids){
    const row=results.find(p=>p.id===id)
    if(!row?.website)return null
    let fact
    try{fact=product(row,english)}catch{return null}
    if(!fact)return null
    const {ask,...evidence}=fact
    const key=domain(fact.source)+new URL(fact.source).pathname.replace(/\/$/,'')
    if(sources.has(key))return null
    sources.add(key)
    const company:Company={slug:id,name:row.name,website:row.website,origin:'directory',...evidence,
      backer:null,funding:null,round:null,announced:null,fundingUrl:null}
    const caveat=manual?(english?'User-selected. Direct competition is unverified. ':'用户指定，尚未核实是否为直接竞品。'):
      (english?'Test fit before switching. ':'能否替代现有流程仍需实测。')
    const status=row.status==='Active'?'':english?'Operating status unknown. ':'当前营业状态待核实。'
    matches.push({company,kind:'adjacent',reason:caveat+status+ask})
  }
  if(unique(matches.map(m=>m.company)).length!==3)return null
  const querySector=advise(question,[]).sector
  const categories=new Set(matches.map(m=>m.company.sector))
  const sector=[querySector,...categories].find(s=>['legal','finance','health'].includes(s))??
    (categories.size===1?matches[0].company.sector:querySector)
  const advice:Advice={matches,sector,subject:!manual?
    (english?'Assess task fit separately. Require a human to approve external actions.':'分别验证业务适用性，涉及外部操作须交由人工确认。'):english?
    'Three user-selected suppliers. Assess fit, risks and acceptance tests separately. Direct competition is unverified.':
    '用户指定三家供应商。分别核查适用性、风险和验收条件，不预设为直接竞品。',
    strategy:english?{
      position:'Check each supplier against the required task before considering a purchase. The suppliers may serve different markets.',
      workflow:'Use synthetic inputs and record the result, exception handling and audit trail. Require qualified human approval for sensitive decisions.',
      experiment:'Over two weeks compare 20 cases with the current process. Record missed exceptions, incorrect actions and review time.',
      pivot:'If even 1 critical exception is missed, pause the trial and narrow the task to read-only review.'
    }:{
      position:'指定的供应商可能跨行业。先逐家核对实际任务与交付条件，再决定是否进入采购试用。',
      workflow:'输入模拟样本，逐项记录处理结果、异常去向和操作凭据。敏感决策须由专业人员复核批准。',
      experiment:'两周内用 20 个案例与现有流程对照，记录漏报、误操作和复核时间。',
      pivot:'如遗漏 1 个关键异常，暂停试用并缩小到只读核查。'
    }}
  return new TextEncoder().encode(JSON.stringify(advice)).length<=4900?advice:null
}
