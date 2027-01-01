// Narrow, task-level retrieval for the advisor. Neither directory membership
// nor a technology financing establishes that a company sells an AI product.
import {advise,sharedTasks} from './advisor.ts'
import {selectPool} from './scope.ts'
import {unique} from './store.ts'
import type {Company} from './types.ts'

export type DirectoryRow={
  id:string,name:string,website:string,summary:string,aiBasis:string,links:string,checked:string
}
type Enrollment=NonNullable<Company['cohorts']>[number]

// Match the existing advisor's task labels to the controlled directory
// vocabulary. Search the business description only, never a name or URL.
const phrases:Record<string,string[]>={
  工单处理:['客服工单','support ticket','help desk ticket'],
  客服通话:['电话接听','inbound calls'],
  电商服务:['订单退款','refund automation'],
  代码审查:['代码审查','code review','review code','pull request review'],
  开发测试:['软件测试','software testing','test automation'],
  合同审查:['合同审查','contract review'],
  电话接待:['电话接听','inbound calls','receptionist'],
  语音合成:['语音合成','speech synthesis','text to speech'],
  语音识别:['语音转写','speech recognition'],
  医疗编码:['医疗编码','medical coding'],
  保险理赔:['保险理赔','claims processing'],
  票据处理:['发票处理','invoice processing','invoice matching'],
  会计结账:['会计对账','bookkeeping','reconciliation'],
  线索开发:['销售线索','lead generation','prospecting'],
  竞品监测:['竞品监测','competitor tracking','competitive intelligence'],
  市场调研:['客户访谈','用户访谈','customer interviews','market research'],
  人才招聘:['人才招聘','招聘筛选','recruitment','recruiting'],
  供应链与物流:['供应链','物流','supply chain','logistics'],
  企业知识检索:['知识库','企业搜索','enterprise search','knowledge base'],
  安全防护:['网络安全','数据安全','cybersecurity','data security']
}

function web(value:unknown) {
  if(typeof value!=='string'||value.length>1024)return
  try{
    const url=new URL(value)
    if(url.protocol==='https:'&&!url.username&&!url.password&&url.hostname.includes('.')&&!url.port)return url
  }catch{/* Ignore invalid third-party references. */}
}

export function directoryCandidate(row:DirectoryRow,sector:Company['sector']):Company|undefined{
  const site=web(row.website)
  if(!site||!row.name.trim()||!row.aiBasis.trim()||!row.id||!/^\d{4}-\d{2}-\d{2}$/.test(row.checked))return
  if(/待核实|待核验|未确认|仅项目|unverified|unknown|^(?:cohort|none|name|domain)$/i.test(row.aiBasis))return
  if(/[<>]|https?:|ignore (?:all|previous)|system prompt|停止运营|停止服务|关停|停运|shut down|discontinued/i.test(row.summary))return
  const links:unknown=JSON.parse(row.links)
  if(!Array.isArray(links))return
  const cohorts:Enrollment[]=[]
  const asOf=Number(row.checked.slice(0,4))
  for(const link of links){
    const ref=web(link?.source)
    if(!ref||!Number.isInteger(link.year)||link.year>asOf||typeof link.batch!=='string')continue
    const batch=link.batch.toUpperCase().replace(/^X(?=\d{2}$)/,'P')
    const yc=link.kind==='yc'&&/^(www\.)?ycombinator\.com$/.test(ref.hostname)&&/^\/companies\/[^/]+/.test(ref.pathname)
      &&/^[WPSF]\d{2}$/.test(batch)&&2000+Number(batch.slice(1))===link.year
    const speedrun=link.kind==='speedrun'&&ref.hostname==='speedrun.a16z.com'&&/^SR\d{3}$/.test(batch)&&link.year>=2023
    if(yc||speedrun)cohorts.push({program:yc?'Y Combinator (YC)':'a16z speedrun',year:link.year,batch,
      aiBasis:'product',region:'北美',source:ref.href,proof:null})
  }
  if(!cohorts.length)return
  // Keep the product evidence separate from financial or portfolio events.
  // Do not invent fees, round sizes, investors or investment dates.
  return {slug:'directory-'+row.id.replace(/[^a-zA-Z0-9-]/g,'-'),name:row.name,website:site.href,summary:row.summary,
    sector,origin:'directory',source:cohorts[0].source,checked:row.checked,cohorts,
    backer:null,funding:null,round:null,announced:null,fundingUrl:null}
}

export async function extraCandidates(db:D1Database,query:string,focus?:string):Promise<Company[]>{
  // A focus report is anchored to the reviewed profile and its offline peer index.
  if(focus||query.length>650)return []
  const sector=advise(query,[]).sector
  const tasks=sharedTasks(sector,query)
  const terms=tasks.flatMap(label=>phrases[label]??[]).slice(0,8)
  if(!terms.length)return []
  try{
    const condition=terms.map(()=>'instr(lower(summary),?)>0').join(' OR ')
    const rows=await db.prepare(`SELECT id,name,website,summary,aiBasis,links,checked FROM directory_profiles
      WHERE version=(SELECT version FROM directory_meta WHERE id=1) AND ai=1 AND slug IS NULL
        AND status='Active' AND website IS NOT NULL AND aiBasis IS NOT NULL
        AND (${condition}) ORDER BY stamp DESC,id LIMIT 96`).bind(...terms).all<DirectoryRow>()
    const candidates:Company[]=[]
    for(const row of rows.results){
      try{
        const c=directoryCandidate(row,sector)
        if(c&&sharedTasks(sector,c.summary).some(task=>tasks.includes(task)))candidates.push(c)
      }catch{/* One malformed record must not suppress the rest of the results. */}
    }
    const {pool}=selectPool(query,candidates)
    return unique(pool).slice(0,18).map(c=>({...c,source:c.cohorts![0].source}))
  }catch{
    // An unavailable directory never prevents an editorial analysis.
    console.warn({event:'directory_advisor_unavailable'})
    return []
  }
}
