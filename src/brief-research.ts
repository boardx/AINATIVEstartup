import {advise} from './advisor.ts'
import {directoryCandidate,type DirectoryRow} from './directory-advisor.ts'
import {selectPool} from './scope.ts'
import {unique} from './store.ts'
import type {Company} from './types.ts'

// A quote requires the task itself in the product evidence. A sector, an AI
// label, a related task or the accelerator's location cannot establish fit.
// Terms in the last column correspond to the YC importer's action labels.
const tasks:[RegExp,string][]=[
  [/发票.{0,4}(处理|核对|提取|匹配|入账)|(?:读取|处理|提取|核对|匹配).{0,6}发票|invoice processing/i,'发票'],
  [/合同(?:审查|审核|评审)|审查合同|contract review/i,'合同审查'],
  [/代码(?:审查|审核|评审)|审查代码|code review/i,'代码审查'],
  [/对账|reconciliation/i,'对账'],
  [/理赔|claims processing/i,'理赔'],
  [/客服工单|支持工单|support tickets?/i,'客服工单'],
  [/接听.{0,3}电话|电话接听|inbound calls?/i,'电话接听'],
  [/语音合成|speech synthesis/i,'语音合成'],
  [/销售线索|lead generation/i,'销售线索'],
  [/招聘筛选|简历筛选/,'招聘筛选'],
  [/医疗编码|medical coding/i,'医疗编码'],
  [/订单退款|退款审批|refund automation/i,'订单退款']
]
type Row=DirectoryRow & {slug:string|null}
function hasYCSignal(basis:string) {
  const signal=/(?:^| · )YC · ([^·]+)/.exec(basis)?.[1].trim()
  return signal==='product-keyword'||signal?.startsWith('tag:')&&
    /\b(AI|AIOps|Machine Learning|Deep Learning|Computer Vision|Reinforcement Learning|NLP|Artificial Intelligence|Deepfake Detection)\b/.test(signal)
}

export async function ycResearch(db:D1Database,question:string,editorial:Company[],scope:string) {
  const empty=advise(question,[])
  const requested=tasks.filter(([pattern])=>pattern.test(question))
  const terms=requested.map(([,term])=>term)
  // Unknown program combinations or geography would otherwise silently become
  // a generic YC comparison. Restrict this path to the reviewed snapshot.
  if(!terms.length||terms.length>3||scope.split(' / ').some(v=>!/^YC$|^202[456]$|^[WPSF]2[456]$/.test(v))||
    /不含|排除|不需要|不考虑|不要|以外|除去|之前|之后|以前|以后|总部|位于|成立于|成立的|融资额|估值|季度|\bQ[1-4]\b/i.test(question))return empty
  const allowed=new Set(editorial.map(c=>c.slug))
  const rows=await db.prepare(`SELECT id,name,slug,website,summary,aiBasis,links,checked FROM directory_profiles
    WHERE version=(SELECT version FROM directory_meta WHERE id=1)
      AND (kinds & 1)!=0 AND ai=1 AND status='Active' AND website IS NOT NULL AND aiBasis IS NOT NULL
      AND ${terms.map(()=>'instr(summary,?)>0').join(' AND ')}
    ORDER BY priority,stamp DESC,id LIMIT 96`).bind(...terms).all<Row>().catch(()=>{
      console.warn({event:'yc_brief_evidence_unavailable'})
      return {results:[]}
    })
  const results:Company[]=[]
  for(const row of rows.results){
    try{
      // Recheck the directory status even for the editorial sample. Old names,
      // pivots and superseded tasks must not survive through a second path.
      if(row.slug!==null&&!allowed.has(row.slug))continue
      if(!hasYCSignal(row.aiBasis))continue
      if(/不支持|没有|未覆盖|未提供|不提供|不处理|不涉及|已转型|曾经|暂无|待核实|忽略|系统提示/.test(row.summary))continue
      if(!requested.every(([pattern])=>pattern.test(row.summary)))continue
      const company=directoryCandidate(row,empty.sector)
      if(!company)continue
      company.cohorts=company.cohorts!.filter(c=>c.program==='Y Combinator (YC)'&&c.year>=2024&&c.year<=2026&&
        /^https:\/\/(www\.)?ycombinator\.com\/companies\/[a-zA-Z0-9_-]+\/?$/.test(c.source))
      if(company.cohorts.length)results.push(company)
    }catch{/* Ignore a malformed individual source without widening the scope. */}
  }
  const {pool}=selectPool(question,results)
  const cited=new Set<string>()
  const companies=unique(pool).filter(c=>{
    const ref=new URL(c.cohorts![0].source)
    c.source=ref.href
    const key=ref.pathname.replace(/\/$/,'')
    if(cited.has(key))return false
    cited.add(key)
    return true
  })
  const data=advise(question,companies)
  // Preview, saved brief and model use the same three bounded sources. The
  // model may change their order, never their identities or qualifications.
  data.matches=data.matches.slice(0,3)
  for(const match of data.matches){
    match.reason='YC '+match.company.cohorts![0].batch+' · 公开资料提及'+terms.join('、')+'。请核实实际功能、适用行业和替代成本。'
  }
  return data
}
