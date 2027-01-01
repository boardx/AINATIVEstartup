import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const fields=('active ending same_period different_ends crossed reports loaded accounts repeat_accounts pinned '+
  'same_day later_days later_reports later_accounts unchanged changed replaced unavailable d7_eligible d7 d14_eligible d14').split(' ')
const check=value=>{if(!value)throw Error('无效的复用汇总')}
function timestamp(value){
  check(typeof value==='string'&&/^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value))
  const t=Date.parse(value.replace(' ','T')+'Z')
  check(Number.isFinite(t)&&new Date(t).toISOString().slice(0,19).replace('T',' ')===value)
}
export function readRetention(data){
  check(Array.isArray(data)&&data.length===1&&data[0]?.success===true&&
    Array.isArray(data[0].results)&&data[0].results.length===1)
  const r=data[0].results[0]
  check(r&&typeof r==='object'&&Object.keys(r).length===fields.length+2)
  timestamp(r.checked_utc)
  check(typeof r.first_day==='string')
  timestamp(r.first_day+' 00:00:00')
  for(const k of fields)check(Object.hasOwn(r,k)&&Number.isSafeInteger(r[k])&&r[k]>=0)
  check(Math.max(r.ending,r.same_period,r.different_ends,r.accounts)<=r.active&&r.crossed<=r.different_ends&&
    !!r.accounts===!!r.reports&&r.repeat_accounts<=r.accounts&&
    Math.max(r.pinned,r.loaded,r.accounts+r.repeat_accounts)<=r.reports&&r.same_day<=r.pinned)
  check(r.later_accounts<=Math.min(r.accounts,r.later_reports)&&r.later_reports<=Math.min(r.pinned,r.later_days)&&
    !!r.later_accounts===!!r.later_days&&r.same_day+r.later_days===r.unchanged+r.changed+r.replaced+r.unavailable)
  check(Math.max(r.d7_eligible,r.d14_eligible)<=r.pinned&&r.d7+r.d14<=r.later_days)
  const day=n=>{
    const yes=r['d'+n],all=r['d'+n+'_eligible']
    check(yes<=Math.min(all,r.later_reports))
    return all?'D'+n+' 当天复查 '+yes+' / '+all+' 份':'D'+n+' 暂无完整观察样本'
  }
  return [
    'Global Startup · 复用与续费核查 · '+r.checked_utc+' UTC',
    '有效付款关联、未过期交付 '+r.reports+' 份，涉及 '+r.accounts+' 个账户。收件箱加载 '+r.loaded+' 份，无法证明阅读。另日新建并交付第二份简报的账户 '+r.repeat_accounts+' 个。',
    '可复查名单 '+r.pinned+' 份。主动复查按每份每日最后一次计，交付当日 '+r.same_day+' 条，跨日 '+r.later_days+' 条，跨日涉及 '+r.later_reports+' 份和 '+r.later_accounts+' 个账户。',
    '全部复查结果中，未变 '+r.unchanged+' 条，变化 '+r.changed+' 条，替换 '+r.replaced+' 条，无法核实 '+r.unavailable+' 条。',
    '按 '+r.first_day+' UTC 起交付的名单计算，'+day(7)+'，'+day(14)+'。',
    '当前有效签名付款链 '+r.active+' 条，其中期末退订 '+r.ending+' 条。同截止日多票 '+r.same_period+' 条，多个截止日 '+r.different_ends+' 条，两组可能重叠。后者中，旧账期结束后已有当期已付凭证 '+r.crossed+' 条。',
    '账户复用与付款凭证分开核对。客户独立性、实际收入和真实续费均未确认。'
  ].join('\n')
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    check(process.argv.length===3)
    console.log(readRetention(JSON.parse(readFileSync(process.argv[2],'utf8'))))
  }catch{
    console.error('请核对 retention-audit.sql 的单组 JSON 汇总和脚本版本。')
    process.exitCode=1
  }
}
