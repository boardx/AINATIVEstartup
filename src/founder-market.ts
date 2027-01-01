import {sharedTasks,type advise} from './advisor.ts'
import {audienceTask,audiencePeer} from './audience.ts'
import {domain,unique} from './store.ts'
import type {Company,Sector} from './types.ts'

type Signal={title:string,detail:string,url:string,date:string}
export type Market={
  revision:string,checked:string,scope:string,pool:number,comparable:number,partial?:number,knownFunding:number,
  summary:string,limitation:string,signals:Signal[]
}
type Profile={
  revision:string,checked:string,id:string,slug:string|null,website:string,name:string,
  status:string|null,links:string,reviewed:string
}
type Link={kind:string,source:string,externalId?:string,batch?:string,year?:number,
  provider?:string,combined?:boolean,reportedUSD?:number,date?:string}
const labels:Record<Sector,string>={
  coding:'软件开发',support:'客户服务',legal:'法律服务',finance:'金融财务',creative:'内容创作',
  research:'信息检索与研究',sales:'销售与获客',operations:'企业运营',health:'医疗健康',
  infra:'AI 基础设施',education:'教育学习',voice:'语音交互',other:'待明确领域'
}
function dated(value:unknown,cutoff:string):value is string{
  return typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)&&value<=cutoff&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value)
}
function web(value:unknown):value is string{
  if(typeof value!=='string'||value.length>1024||/[\s<>"\\\p{Cc}\p{Cf}]/u.test(value))return false
  try{
    const u=new URL(value)
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/\.[a-z]{2,}$/i.test(u.hostname)&&
      !/\.(?:invalid|internal|local|localhost)$/i.test(u.hostname)
  }catch{return false}
}
const safe=(s:string)=>!!s?.trim()&&!/[<>\p{Cc}\p{Cf}]|https?:|待核实|仅名称|停止运营|关停|停运|未确认/iu.test(s)
const key=(c:Company)=>c.origin==='directory'?c.slug.slice('directory-'.length):c.slug

// Only stable IDs enter SQL. A single statement pins both the manifest and
// the optional public evidence to the active revision, including an empty set.
async function snapshot(db:D1Database,ids:string[],today:string){
  const profiles=new Map<string,Profile>()
  try{
    const {results}=await db.prepare(`SELECT m.version revision,json_extract(m.stats,'$.checked') checked,
        p.id,p.slug,p.website,p.name,p.status,p.links,p.checked reviewed
      FROM directory_meta m LEFT JOIN directory_profiles p ON p.version=m.version
        AND p.id IN (SELECT value FROM json_each(?))
      WHERE m.id=1 AND m.version=json_extract(m.stats,'$.revision')
        AND json_type(m.stats,'$.total')='integer' AND json_extract(m.stats,'$.total')>0`)
      .bind(JSON.stringify(ids)).all<Profile>()
    const head=results[0]
    if(head&&typeof head.revision==='string'&&/^[-\w.:]{1,80}$/.test(head.revision)&&dated(head.checked,today)){
      for(const p of results)if(p.id&&p.revision===head.revision)profiles.set(p.id,p)
      return {revision:head.revision,checked:head.checked,profiles}
    }
  }catch{/* Legacy catalogs can be analyzed without directory tables. */}
  return {revision:'',checked:'',profiles}
}

function sources(c:Company,p:Profile|undefined,asOf:string):Link[]{
  if(!p||p.name!==c.name||p.slug!==(c.origin==='directory'?null:c.slug)||!web(p.website)||
    domain(p.website)!==domain(c.website)||!dated(p.reviewed,asOf)||p.status==='Inactive')return []
  try{
    const links=JSON.parse(p.links)
    if(Array.isArray(links))return links.filter(l=>l&&web(l.source))
  }catch{/* An unusable row does not disqualify independent catalog evidence. */}
  return []
}

function financing(c:Company,links:Link[],asOf:string){
  // One positive, dated disclosure per company. Never add rounds, combined
  // reports, valuations, filings or the value of a program's standard deal.
  const rows=[
    {value:c.funding,date:c.announced,source:c.fundingUrl},
    ...(c.facts??[]).filter(f=>f.kind==='funding'),
    ...links.filter(l=>l.kind==='other'&&l.provider==='presspool'&&l.combined===false&&l.externalId===domain(c.website))
      .map(l=>({value:l.reportedUSD,date:l.date,source:l.source}))
  ]
  let best:Signal|undefined
  for(const {value,date,source} of rows){
    if(typeof value!=='number'||!Number.isSafeInteger(value)||value<=0||!dated(date,asOf)||!web(source))continue
    if(!best||date>best.date)best={title:c.name+' · 融资披露',date,url:source,
      detail:'该次公开披露的融资金额为 '+value.toLocaleString('en-US')+' 美元。'}
  }
  return best
}

function profileSignal(c:Company,links:Link[],reviewed:string|undefined,asOf:string,scoped:boolean){
  for(const l of links){
    if(!l.batch||!l.year||l.year>Number(asOf.slice(0,4))||!dated(reviewed,asOf))continue
    const yc=l.kind==='yc'&&/^https:\/\/www\.ycombinator\.com\/companies\/[\w-]+$/.test(l.source)&&
      /^[WPSF]\d{2}$/.test(l.batch)&&l.year===2000+Number(l.batch.slice(1))
    const sr=l.kind==='speedrun'&&/^https:\/\/speedrun\.a16z\.com\/companies\/[\w-]+$/.test(l.source)&&/^SR\d{3}$/.test(l.batch)
    if(!yc&&!sr)continue
    if(c.origin==='directory'&&(!yc||'yc-'+l.externalId!==key(c)))continue
    const program=yc?'Y Combinator (YC)':'a16z speedrun'
    if((scoped||c.origin==='directory')&&!c.cohorts?.some(m=>m.program===program&&m.batch===l.batch&&
      m.year===l.year&&m.aiBasis==='product'&&(c.origin!=='directory'||m.source===l.source)))continue
    return {title:c.name+' · 机构档案核对',date:reviewed,url:l.source,
      detail:(yc?'YC':'a16z Speedrun')+' '+l.batch+' 收录。'+(c.origin==='directory'?'目录补充，未计入比例。':'')+
        (c.summary.length<=110?'库内业务描述为「'+c.summary.replace(/。$/,'')+'」。':'')+'日期为档案核对日。'}
  }
  if(c.origin==='directory'||!dated(c.checked,asOf)||c.summary.length>160)return
  const host=domain(c.website)
  const url=[c.source,...(c.cohorts??[]).map(m=>m.proof)].find(u=>web(u)&&(domain(u)===host||domain(u).endsWith('.'+host)))
  if(url)return {title:c.name+' · 产品资料核对',date:c.checked,url,detail:c.summary}
}

export async function founderMarket(db:D1Database,query:string,brief:ReturnType<typeof advise>,pool:Company[],scope:string):Promise<Market>{
  const {sector,subject}=brief
  const today=new Date().toISOString().slice(0,10)
  const target=subject?pool.find(c=>c.name===subject&&c.sector===sector):undefined
  const targetHost=target&&web(target.website)?domain(target.website):null
  const tasks=sharedTasks(sector,(target?.summary??query).normalize('NFKC'))
  const overlap=(s:string)=>{
    if(!tasks.length)return []
    if(tasks[0]===audienceTask)return audiencePeer.test(s)?[audienceTask]:[]
    const found=sharedTasks(sector,s)
    return tasks.filter(t=>found.includes(t))
  }
  const matched=new Set(brief.matches.map(m=>m.company.slug))
  // The query-dependent directory supplement is capped upstream. Counting it
  // in the denominator would bias both the task and funding proportions.
  const eligible=pool.filter(c=>c.sector===sector&&c.name!==subject&&!c.currentListing&&!c.inactiveListing&&
    web(c.website)&&(!targetHost||targetHost!==domain(c.website))&&web(c.source)&&safe(c.name)&&safe(c.summary)&&c.slug)
  const core=unique(eligible.filter(c=>c.origin==='curated'))
  const supplemental=eligible.filter(c=>c.origin==='directory'&&matched.has(c.slug)&&/^directory-yc-\d+$/.test(c.slug))
  const candidates:Company[]=[]
  const counts=new Map(tasks.map(t=>[t,0]))
  let partial=0
  for(const c of unique([...core,...supplemental])){
    const hits=overlap(c.summary)
    if(!hits.length)continue
    // A company contributes to each applicable task, but only once to the
    // partial group. Only full matches enter the evidence query below.
    if(c.origin==='curated'&&tasks.length>1){
      for(const t of hits)counts.set(t,counts.get(t)!+1)
      if(hits.length<tasks.length)partial++
    }
    if(hits.length===tasks.length)candidates.push(c)
  }
  const {revision,checked,profiles}=await snapshot(db,candidates.map(key),today)
  const asOf=checked||today
  const scopeLabel=[scope,labels[sector],'精研档案',subject?'排除目标公司':''].filter(Boolean).join(' · ')
  let knownFunding=0,comparable=0
  const ranked:{signal:Signal,rank:number}[]=[]
  for(const c of candidates){
    const p=profiles.get(key(c)),links=sources(c,p,asOf)
    let signal:Signal|undefined
    if(c.origin==='curated'){
      comparable++
      const funding=financing(c,links,asOf)
      if(funding)knownFunding++
      for(const e of c.events??(c.event?[c.event]:[])){
        if(!dated(e.date,asOf)||!web(e.url)||!safe(e.text)||e.text.length>160||overlap(e.text).length!==tasks.length)continue
        if(!signal||signal.date<e.date)signal={title:c.name+' · 业务动态',detail:e.text,date:e.date,url:e.url}
      }
      signal??=funding
    }
    const datedEvent=!!signal
    signal??=profileSignal(c,links,p?.reviewed,asOf,!!scope)
    if(signal)ranked.push({signal,rank:(matched.has(c.slug)?2:0)+(datedEvent?1:0)})
  }
  const seen=new Set<string>()
  const signals=ranked.sort((a,b)=>b.rank-a.rank||b.signal.date.localeCompare(a.signal.date))
    .map(x=>x.signal).filter(s=>!seen.has(s.url)&&seen.add(s.url)).slice(0,3)
  let summary=!tasks.length?'请说明要替谁完成哪项具体任务，暂不计算覆盖率或披露率。':
    !comparable?'在本次范围的 '+core.length+' 家精研档案中，暂未找到同时匹配「'+tasks.join('、')+'」的企业，披露率无法计算。':
    '同领域 '+core.length+' 家精研企业中，'+comparable+' 家的业务描述匹配「'+tasks.join('、')+'」。其中 '+
      knownFunding+' 家有可追溯的融资金额，样本披露率 '+Number((knownFunding/comparable*100).toFixed(1))+'%。'
  if(tasks[0]===audienceTask&&comparable)summary='同领域 '+core.length+' 家精研企业中，'+comparable+' 家涉及用户模拟、访谈或行为分析。其中 '+knownFunding+' 家有可追溯的融资金额。业务相关不代表能直接替代你的产品。'
  if(tasks.length>1){
    const breakdown=tasks.slice(0,4).map(t=>t+' '+counts.get(t)+' 家').join('、')
    summary+='另有 '+partial+' 家仅部分匹配。'+(tasks.length>4?'按前四项统计，':'按任务统计，')+breakdown+
      '。分项包含全部匹配的企业，同一家公司可出现多次，不能相加。'
  }
  const limitation=(checked?'历史快照，按企业去重。':'目录快照暂不可用，仅据历史精研档案去重。')+
    (scope?'按入营条件筛选企业，事件不限入营年份。':'')+
    '任务标签重合不保证可替代。入营不证明获投，融资空白不代表零融资。收录量和融资披露无法衡量市场份额、增长或客户付费意愿。'
  return {revision,checked,scope:scopeLabel,pool:core.length,comparable,...(tasks.length>1?{partial}:{}),
    knownFunding,summary,limitation,signals}
}
