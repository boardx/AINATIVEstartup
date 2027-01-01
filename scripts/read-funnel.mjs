import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

// Never display arbitrary input, Wrangler metadata or the content of an exception.
const counts=`previews insufficient intent legacy retained saved_accounts self_reported waiting in_progress
  failed_jobs stalled_jobs retried_jobs attached orders pending stalled_orders inactive canceled flagged held_orders
  exceptions signed_notices unmatched unverifiable active ending linked_invoices same_period multiple_periods shared
  linked_briefs invalid_reports delivered fulfilled_orders delivered_accounts retried_deliveries retrieved retrieved_accounts`.split(/\s+/)
function check(condition){
  if(!condition)throw Error('无效的销售流程汇总')
}
function validate(data){
  check(Array.isArray(data)&&data.length===1&&data[0]?.success===true&&
    Array.isArray(data[0].results)&&data[0].results.length===1)
  const r=data[0].results[0]
  check(r&&typeof r==='object'&&Object.keys(r).length===counts.length+2)
  for(const key of counts)check(Object.hasOwn(r,key)&&Number.isSafeInteger(r[key])&&r[key]>=0)
  check(typeof r.checked_utc==='string'&&/^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/.test(r.checked_utc))
  const stamp=Date.parse(r.checked_utc.replace(' ','T')+'Z')
  check(Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,19).replace('T',' ')===r.checked_utc)
  check(r.since_utc===new Date(stamp-29*86400000).toISOString().slice(0,10))
  check(r.saved_accounts<=r.retained&&r.self_reported<=r.retained&&r.retried_jobs<=r.retained&&
    r.waiting+r.in_progress+r.failed_jobs<=r.retained&&r.stalled_jobs<=r.in_progress)
  check(r.held_orders<=r.orders&&r.stalled_orders<=r.pending&&r.ending<=r.active&&
    r.pending+r.inactive+r.canceled+r.flagged+r.active+r.unverifiable<=r.orders)
  check(r.unmatched+r.linked_invoices<=r.signed_notices&&r.active<=r.linked_invoices&&
    Math.max(r.same_period,r.multiple_periods,r.shared)<=r.active)
  check(r.delivered+r.invalid_reports<=r.linked_briefs&&r.linked_briefs<=r.attached&&r.attached<=r.retained&&
    r.fulfilled_orders<=Math.min(r.active,r.delivered)&&r.delivered_accounts<=Math.min(r.fulfilled_orders,r.saved_accounts)&&
    r.retried_deliveries<=Math.min(r.delivered,r.retried_jobs)&&r.retrieved<=r.delivered&&
    r.retrieved_accounts<=Math.min(r.delivered_accounts,r.retrieved))
  return r
}

function priority(r){
  if(r.held_orders||r.flagged||r.exceptions)
    return '先核对冻结、退款、争议和异常事件的处理结果。异常不证明已退款或已有人工处理。'
  if(r.unverifiable||r.unmatched||r.stalled_orders)
    return '先核对订单、会话、订阅、发票归属与授权截止时间，查明未关联或停滞原因。'
  if(r.failed_jobs||r.stalled_jobs||r.invalid_reports)
    return '先检查生成失败、队列停滞和未通过内容校验的报告，核对任务与有效订单的关联。'
  if(r.same_period||r.shared)
    return '先排查同账期多票与跨订单复用，按账户和付款主体核实是否重复。'
  if(r.delivered){
    if(!r.retrieved)return '已有关联交付，尚无收件箱取回记录。核对重新登录后的查收路径，再验证客户独立性。'
    return '优先独立核对付款主体、退款净额、服务期间和逐单人工操作。现有记录只支持候选案例。'
  }
  if(r.active)return r.linked_briefs?
    '核对付费任务的排队、生成与重试进度，确认是否在服务期内交付。':
    '核实有效订阅是否存在已保存并绑定的需求。删除或到期也会使过去的交付离开本视图。'
  if(r.pending)return '核对待付订单是否完成结账、签名通知是否到达。付款页跳转不能证明付款。'
  if(r.orders||r.signed_notices)return '核查历史订单和发票是否已取消、过期或未生效，再确认有无独立客户付款。'
  if(r.retained)return '已有保留需求，尚未观察到正式订单。优先核对报价、订阅同意与结账入口。'
  if(r.previews)return '观察到预览事件，尚无保留需求。优先检查登录和同意保存环节，并核实预览是否来自外部用户。'
  if(r.insufficient)return '只有证据不足事件。先核对三家候选的任务证据和目录版本。'
  return '尚未观察到可核实的首单路径。先验证是否有真实外部买家完成一次有效预览。'
}

export function readFunnel(data){
  const r=validate(data)
  return [
    `Global Startup · 首单核对 · ${r.checked_utc} UTC`,
    `自 ${r.since_utc} 起 30 个 UTC 日期，成功预览 ${r.previews} 次，证据不足 ${r.insufficient} 次，自报采购意向 ${r.intent} 次。另有旧口径预览 ${r.legacy} 次未纳入。匿名事件无法关联账户，各项不计算转化率。`,
    `近 30 天保留需求 ${r.retained} 份，涉及 ${r.saved_accounts} 个账户，自报符合 ${r.self_reported} 份，已明确绑定订单 ${r.attached} 份，绑定有效付款链 ${r.linked_briefs} 份。`,
    `本站正式范围累计订单 ${r.orders} 笔，待付或处理中 ${r.pending} 笔，未生效或失效 ${r.inactive} 笔，已取消 ${r.canceled} 笔。状态生效但付款链不全 ${r.unverifiable} 笔。`,
    `正式签名已付发票快照 ${r.signed_notices} 张，其中未找到结账会话 ${r.unmatched} 张。当前有效付款链 ${r.active} 条，含期末退订 ${r.ending} 条，关联历史及当期发票 ${r.linked_invoices} 张。`,
    `同账期多票 ${r.same_period} 条，跨账期多票 ${r.multiple_periods} 条，可能复用账户或付款主体 ${r.shared} 条。复购待核。`,
    `需复查订单 ${r.flagged} 笔，关联冻结 ${r.held_orders} 笔，处理停滞 ${r.stalled_orders} 笔。近 30 天正式支付异常通知 ${r.exceptions} 次。各类可能重叠。`,
    `保留任务待激活 ${r.waiting} 份，排队或运行中 ${r.in_progress} 份，停滞 ${r.stalled_jobs} 份，失败 ${r.failed_jobs} 份，曾多次尝试 ${r.retried_jobs} 份。有效付款链下未通过交付核验 ${r.invalid_reports} 份。`,
    `有效付款链下 AI 交付 ${r.delivered} 份，覆盖 ${r.fulfilled_orders} 笔订单和 ${r.delivered_accounts} 个账户，其中多次尝试后交付 ${r.retried_deliveries} 份。收件箱取回 ${r.retrieved} 份，涉及 ${r.retrieved_accounts} 个账户，阅读情况未知。`,
    '已排除可识别的测试标记。客户独立性、实际净收入、退款金额和逐单人工介入情况均未知。不能将该汇总计作真实成交证明。',
    '下一步建议先做一项核对。'+priority(r)
  ].join('\n')
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    check(process.argv.length===3)
    console.log(readFunnel(JSON.parse(readFileSync(process.argv[2],'utf8'))))
  }catch{
    console.error('未读取到有效汇总。请核对 funnel-audit.sql 的单组 JSON 结果和脚本版本。')
    process.exitCode=1
  }
}
