import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const directions={advance:'继续',narrow:'缩小范围',stop:'停止',undecided:'未决定'}
const reasons={reason_quality:'质量',reason_time:'时间',reason_cost:'成本',reason_risk:'风险',
  reason_fit:'适用性',reason_evidence:'证据',reason_other:'其他'}
const issues={issue_identity:'身份',issue_source:'来源',issue_status:'状态',issue_capability:'能力',issue_other:'其他'}
const keys=['reports','accounts','unanswered','malformed','responses','respondents','with_choice','with_subject',
  ...Object.keys(directions),...Object.keys(reasons),...Object.keys(issues)]
const check=value=>{if(!value)throw Error('无效的交付反馈汇总')}
const total=(r,set)=>Object.keys(set).reduce((n,k)=>n+r[k],0)
const list=(r,set)=>Object.entries(set).map(([k,v])=>v+' '+r[k]).join('，')
function validate(r){
  check(r&&typeof r==='object'&&Object.keys(r).length===keys.length+2)
  for(const k of keys)check(Object.hasOwn(r,k)&&Number.isSafeInteger(r[k])&&r[k]>=0)
  const votes=total(r,directions),flags=total(r,issues)
  check(r.reports===r.unanswered+r.malformed+r.responses&&r.accounts<=r.reports&&
    !!r.accounts===!!r.reports&&r.respondents<=Math.min(r.accounts,r.responses)&&!!r.respondents===!!r.responses)
  check(r.responses>=Math.max(votes,flags)&&r.responses<=votes+flags&&votes===total(r,reasons)&&
    r.with_choice===r.advance+r.narrow&&r.with_subject===flags)
}
function describe(r,title){
  const lines=[`${title}共 ${r.reports} 份，涉及 ${r.accounts} 个账户。有效反馈 ${r.responses} 份，来自 ${r.respondents} 个账户。当前无反馈 ${r.unanswered} 份（含已清除），未通过核验 ${r.malformed} 份。`]
  if(total(r,directions))lines.push(`自报方向包括${list(r,directions)}。其中 ${r.with_choice} 份指明候选。原因包括${list(r,reasons)}。`)
  if(r.with_subject)lines.push(`收到 ${r.with_subject} 份待核纠错，涉及${list(r,issues)}。`)
  return lines.join('\n')
}

export function readOutcomes(data){
  check(Array.isArray(data)&&data.length===1&&data[0]?.success===true&&
    Array.isArray(data[0].results)&&data[0].results.length===2)
  const [live,paid]=data[0].results
  check(live?.category==='live'&&paid?.category==='paid'&&live.checked_utc===paid.checked_utc)
  const date=live.checked_utc
  check(typeof date==='string'&&/^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/.test(date))
  const time=Date.parse(date.replace(' ','T')+'Z')
  check(Number.isFinite(time)&&new Date(time).toISOString().slice(0,19).replace('T',' ')===date)
  validate(live)
  validate(paid)
  check(keys.every(k=>paid[k]<=live[k]))
  const action=live.malformed?'先核对异常反馈的格式和时间。':
    live.with_subject?'优先核实纠错涉及的公开依据，尚不能认定原资料有误。':
    !live.reports?'当前没有可统计的已交付简报。':
    !live.responses?'尚无有效反馈，不能推断买家是否采用建议。':
    !paid.responses?'尚无关联有效付款的反馈，先核实订单归属。':
    '下一步核实是否存在独立的试用或采购结果。'
  return [
    'Global Startup · 交付反馈 · '+date+' UTC',
    describe(live,'站内正式范围未过期交付'),
    describe(paid,'其中与有效付款链关联的交付'),
    '同一份反馈可以同时包含方向和纠错。账户按记录去重，独立客户、实际采纳、复购和收入均未核实。',
    action
  ].join('\n')
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    check(process.argv.length===3)
    console.log(readOutcomes(JSON.parse(readFileSync(process.argv[2],'utf8'))))
  }catch{
    console.error('请核对 outcome-audit.sql 的汇总文件和脚本版本。')
    process.exitCode=1
  }
}
