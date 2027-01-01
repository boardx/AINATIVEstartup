import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {decisions} from '../src/staff.ts'

// Only render known counters, dates and local role actions. Do not forward
// arbitrary rows, Wrangler metadata, error details or staff text to the console.
const labels={
  strategy:'商业战略',brand:'品牌',architecture:'AI 架构',ux:'用户体验',marketing:'市场',
  sales:'销售',research:'数据研究',success:'客户成功',revenue:'收入运营',reliability:'运行保障'
}
const founderFields={
  founderRefundVisits:'退款创业指南访问',founderCodeVisits:'代码审查创业指南访问',
  founderRefundReports:'退款指南来源报告',founderCodeReports:'代码审查指南来源报告',
  founderReports:'可用免费创业者报告',founderClarifications:'创业题目需澄清',
  founderRechecks:'免费复查请求',founderDeep:'含模型补充的创业者报告'
}
const fields={
  ...founderFields,
  flags:'待核实标记',decisionsLogged:'自报决定',pilotVisits:'复核页访问',
  measured:'预览',insufficient:'缺证据',intent:'自报意向',guideVisits:'指南访问',guidePreviews:'指南预览',
  en:'英文预览',zh:'中文预览',scans:'筛选条次',discovered:'新增',liveSignals:'有效信号',
  failedSources:'异常来源',saved:'已保存',qualified:'自报符合',orders:'订单',paid:'已付票',
  active:'生效',renewing:'多票订阅',delivered:'已交付',stalled:'停滞',review:'异常',
  failedTicks:'失败调度',healthySources:'健康来源',expectedSources:'计划来源',total:'公司',ai:'AI 线索',missing:'缺资料',staleDays:'资料天数'
}
const requireValid=condition=>{if(!condition)throw new Error('无效的经营汇总')}
const n=(value,min=0)=>{
  requireValid(Number.isSafeInteger(value)&&value>=min)
  return value
}
function day(value,withTime=false){
  const pattern=withTime?/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/:/^\d{4}-\d\d-\d\d$/
  requireValid(typeof value==='string'&&pattern.test(value))
  return value
}

export function readStaff(data){
  requireValid(Array.isArray(data)&&data.length===3&&data.every(r=>r.success===true&&Array.isArray(r.results)))
  const [roles,previews,payments]=data.map(r=>r.results)
  requireValid(previews.length===1&&payments.length===1&&roles.length<=10&&new Set(roles.map(r=>r.role)).size===roles.length)
  const p=previews[0], b=payments[0]
  const checked=day(p.checked_utc,true)
  const latest=roles.length?day(roles[0].day):null
  const founder=[]
  for(const [field,label] of Object.entries(founderFields)){
    const key=field.replace(/[A-Z]/g,c=>'_'+c.toLowerCase())
    if(Object.hasOwn(p,key))founder.push(label+' '+n(p[key]))
  }
  const lines=[
    `Global Startup · 经营核对 · ${checked} UTC`,
    `近 7 个 UTC 日期，数据库评分表访问 ${n(p.scorecard)}，带标记进入核对页 ${n(p.scorecard_match)}，全部名单核对 ${n(p.lists)} 次。记录到唯一匹配 ${n(p.hits)}、歧义 ${n(p.ambiguous)}、未找到 ${n(p.missing)}、格式无效 ${n(p.invalid)}、重复 ${n(p.duplicates)} 行。`,
    `同期指定名单预览 ${n(p.selected)}，证据或版本不足 ${n(p.rejected)}。当前保留指定名单需求 ${n(p.retained)} 份，其中付款链和三家公司来源均吻合的交付 ${n(b.pinned_deliveries)} 份。独立计数，不能推算个人转化率。`,
    `从 ${day(p.since_utc)} 起 7 个 UTC 日期，${n(p.days_with_attempts)} 天有测量。成功预览 ${n(p.previews)}，证据不足 ${n(p.insufficient)}，自报符合条件 ${n(p.intent)}。指南访问 ${n(p.guide_visits)}，带入预览 ${n(p.guide_previews)}。均为事件次数。`,
    ...(founder.length?['同期创业者匿名事件，'+founder.join('，')+'。报告总数含直接入口和两个指南来源。模型补充与复查不另计为新报告，不能据此推断人数、购买意向或收入。']:[]),
    `本应用正式订单记录 ${n(b.order_records)}，已付签名发票 ${n(b.signed_paid)}。当前匹配的有效订阅 ${n(b.active_chains)}，关联历史与当期发票 ${n(b.linked_invoices)}。异常订单 ${n(b.flagged_orders)}。`,
    `待核实的跨期多票订阅 ${n(b.renewal_subscriptions)}，可能跨订单重复的现行订单 ${n(b.possible_repeat_orders)}。保留期内符合条件的自动交付 ${n(b.retained_deliveries)} 份，涉及 ${n(b.delivered_accounts)} 个账户，收件箱取回 ${n(b.retrieved_accounts)} 个账户。`,
    '尚未核验独立性、退款净额或服务归属。无法据此确认实收、复购、已读或客户数。',
    latest?`岗位快照 ${latest} UTC，${roles.length}/10。与即时核对的范围和时间不同。`:'暂无岗位快照。'
  ]
  for(const row of roles){
    requireValid(row.day===latest&&Object.hasOwn(labels,row.role)&&row.policy===1)
    const input=typeof row.evidence==='string'?JSON.parse(row.evidence):row.evidence
    const local=decisions(input).find(d=>d.role===row.role)
    requireValid(local&&local.priority===row.priority)
    // Keep unavailable measurements absent when rendering older snapshots.
    const facts=Object.entries(local.evidence).filter(([k])=>Object.hasOwn(input,k)||
      (!Object.hasOwn(founderFields,k)&&!['flags','pilotVisits','decisionsLogged','expectedSources'].includes(k))).map(([k,v])=>{
      requireValid(Object.hasOwn(fields,k))
      return fields[k]+' '+n(v,k==='staleDays'?-1:0)
    })
    lines.push(`- ${labels[row.role]} · ${['常规','优先','异常'][local.priority]}　${facts.join('，')}。${local.action}`)
  }
  return lines.join('\n')
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    requireValid(process.argv.length===3)
    console.log(readStaff(JSON.parse(readFileSync(process.argv[2],'utf8'))))
  }catch{
    console.error('请提供 staff-audit.sql 成功执行后生成的三组 JSON 汇总，核对脚本及岗位版本。')
    process.exitCode=1
  }
}
