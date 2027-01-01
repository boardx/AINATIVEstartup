// Server-side projection only. No storage, database, customer data or external calls.
import {prices} from '../src/plans.ts'
import {empty,keys,validate} from '../.local/gs-admin-v2/contract.mjs'
import {modules,views} from '../.local/gs-admin-v2/views.mjs'
import {order} from '../scripts/admin-reader.mjs'

export const project='global-startup'
export const root='/venturescope/admin'
const check=ok=>{if(!ok)throw Error('Invalid Global Startup evidence')}
const valid=n=>Number.isSafeInteger(n)&&n>=0
const plans=()=>Object.entries(prices).map(([key,cents])=>({name:key[0].toUpperCase()+key.slice(1),mode:'monthly',cents}))
const blank=()=>Object.fromEntries(keys.map(key=>[key,null]))
// A single observation per render. Never put the date of a recent deployment on an older metric.
export function projection(input=null,now=Date.now()){
 check(modules.join()===order.join()&&views.length===20&&new Set(keys).size===keys.length)
 const data={...empty(project,'Global Startup'),currency:'USD',targetCents:100_000_000,plans:plans(),metrics:blank()}
 if(input===null)return validate(data,project,now)
 check(valid(now)&&input.project_id===project&&['fixture','service','ledger'].includes(input.source))
 const {source,observed,counts}=input
 check(Object.getPrototypeOf(input)===Object.prototype&&Reflect.ownKeys(input).sort().join()==='counts,observed,project_id,source')
 check(counts&&Object.getPrototypeOf(counts)===Object.prototype)
 for(const key of Reflect.ownKeys(counts))check(valid(Object.getOwnPropertyDescriptor(counts,key).value))
 const fields=Reflect.ownKeys(counts).sort().join()
 if(source==='service'||(source==='fixture'&&Object.hasOwn(counts,'sources'))){
   check(fields==='failed,healthy,sources'&&counts.healthy+counts.failed===counts.sources&&counts.sources>0)
   Object.assign(data.metrics,{healthy:counts.healthy,checks:counts.sources,errors:counts.failed})
 }else{
   check(fields==='active,canceled,delivered,retrieved,shared'&&counts.retrieved<=counts.delivered&&counts.shared<=counts.active)
   // Active invoice chains are not cash, independent customers, repeat purchases or a unique member count.
   Object.assign(data.metrics,{subscriptions:counts.shared?null:counts.active,cancelled:counts.canceled,
     delivered:counts.delivered,retrieved:counts.retrieved})
 }
 return validate({...data,observed,source,basis:source==='fixture'?'synthetic':'historical'},project,now)
}

// Closed, project-owned copy. No interpolation from evidence, headers or URLs.
export const notes=[
 'Request totals need comparable time windows. No visitor tracking is enabled here.|请求趋势需要可比较的时间窗口。后台未启用访客追踪。',
 'Founder question → report preview → saved brief. A preview does not identify a buyer.|创业者提问 → 报告预览 → 保存研究需求。不能凭预览识别买家。',
 'Verify an independent buyer, a settled payment and a report for the same order.|首单需核对独立买家、到账和同一订单下的报告。',
 'Checks cover public data sources. Request latency is measured separately.|此处检查公开数据源的健康状况。请求延迟需单独计量。',
 'The first useful result is a report with cited competitors and a recommended experiment.|首次有效成果是附有竞品出处和验证建议的报告。',
 'Cancellations count cancelled orders. A scheduled cancellation still has an active term.|取消数按已取消的订单计。期末退订的订单在到期前仍有效。',
 'A scheduled run is not a user request.|定时任务与用户请求分开计数。',
 'Conversion requires one defined cohort with a valid denominator.|转化率需要同一批用户和有效的分母。',
 'Public guides and private research reports are counted separately.|公开指南与客户的私有研究报告分开核算。',
 'Team and Studio are monthly subscriptions in USD. The count uses verified active billing chains.|Team 和 Studio 均按月收取美元订阅费。订阅数仅计核验有效的付款链。',
 'Delivery counts verified reports in retained briefs over 30 days. Retrieval does not prove reading.|交付统计近 30 天保留需求中的有效报告。取回记录无法证明客户已阅读。',
 'Model 12 full months at list price. Excludes churn, discounts, fees and refunds.|按标价模拟完整 12 个月，不含流失、折扣、费用和退款。',
 'Task completion needs an agreed scope and a fixed denominator.|任务完成率需先确定范围和分母。',
 'A configured model does not establish a successful inference.|模型配置和实际推理成功分开核验。',
 'Only verified customer cases count. Owner probes are excluded.|仅计核实的客户工单，排除自有测试。',
 'Service replies and payment notices do not confer marketing consent. Outreach is paused.|服务回复和付款通知不代表营销许可。外联已暂停。',
 'Shared account allowances have no verified project allocation.|共享账户额度尚无核实后的项目分摊。',
 'Verified costs, credits and net contribution require separate reconciliation.|费用、抵扣和净贡献需要分别对账。',
 '2027 targets · Jan 24 first paid delivery · Feb 23 three customers and one repeat · Mar 25 six customers and three repeats.|2027 年目标 · 1 月 24 日首单付费交付 · 2 月 23 日三客一复购 · 3 月 25 日六客三复购。',
 'Owner only. Read-only API values expire after five minutes. No live collection.|仅限本项目管理员。只读接口的指标超过五分钟即失效。实时采集关闭。'
]

