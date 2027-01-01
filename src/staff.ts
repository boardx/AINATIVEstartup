// Small, deterministic decisions for each role. No external communication, prompts,
// customer identities, prices, or payment mutations. Keep results off public endpoints.
import {monitored} from './refresh.ts'
type Signals={
  measured:number,insufficient:number,intent:number,guideVisits:number,guidePreviews:number,
  en:number,zh:number,scans:number,discovered:number,liveSignals:number,failedSources:number,
  saved:number,qualified:number,orders:number,paid:number,active:number,renewing:number,
  delivered:number,stalled:number,review:number,failedTicks:number,healthySources:number,expectedSources?:number,
  total:number,ai:number,missing:number,staleDays:number,flags:number,decisionsLogged:number,pilotVisits:number
  founderRefundVisits?:number,founderCodeVisits?:number,founderRefundReports?:number,founderCodeReports?:number,
  founderReports?:number,founderClarifications?:number,founderRechecks?:number,founderDeep?:number
}
type Evidence=Record<string,number>
const task=(role:string,priority:0|1|2,action:string,evidence:Evidence)=>({role,priority,action,evidence})
// Keep a quiet role's original evidence shape. If it acts on a new signal,
// retain the entire group, including measured zeros, for reproducible decisions.
const observed=(facts:Evidence)=>Object.values(facts).some(v=>v!==0)?facts:{}
export function decisions(s:Signals){
  const {measured,insufficient,intent,guideVisits,guidePreviews,en,zh,scans,discovered,liveSignals,failedSources,
    saved,qualified,orders,paid,active,renewing,delivered,stalled,review,failedTicks,healthySources,expectedSources=6,total,ai,missing,staleDays,flags=0,decisionsLogged=0,pilotVisits=0}=s
  const {founderRefundVisits=0,founderCodeVisits=0,founderRefundReports=0,founderCodeReports=0,
    founderReports=0,founderClarifications=0,founderRechecks=0,founderDeep=0}=s
  const guides={founderRefundVisits,founderCodeVisits,founderRefundReports,founderCodeReports}
  const gaps=[founderRefundVisits&&s.founderRefundReports===0?'电商退款':'',
    founderCodeVisits&&s.founderCodeReports===0?'代码审查':''].filter(Boolean)
  const brand=gaps.length?'复测'+gaps.join('和')+'创业指南的示例与报告入口。本期有访问，未记录同来源可用报告。':
    founderRefundReports||founderCodeReports?'用公开示例对照创业指南和免费报告，核实页面承诺与可交付内容。':
    zh+en?'分别核查两种语言的预览内容与首页承诺。':'从两种语言的入口分别走到三家公司证据，验证首屏承诺。'
  const sales=failedSources?'恢复到期的需求来源，只筛选。':liveSignals?'复核有效期、买方和预算，只筛选。':'测试新主题的公开需求召回，只筛选。'
  const success=stalled?'检查停滞与交付失败，复核重试队列。':active&&!delivered?'核对订阅与待交付任务的匹配。':
    decisionsLogged?'核对决策原因与纠错分类。不要将自报决定当作实际采纳。':delivered?'检查自愿反馈入口与删除路径，不催促用户。':
    pilotVisits?'核对公开试用复核表和简报入口，不推断访客身份。':'检查交付后能否重开报告并复用验收条件。'
  return [
    task('strategy',!paid?1:0,!paid?!qualified?'验证一位有时限的负责人是否愿意保存真实需求。':'复查保存需求到首笔付款的落差。':'逐单核验证据能否证明独立付款和自动交付。',{qualified,orders,paid}),
    task('brand',gaps.length||!(zh+en)?1:0,brand,{zh,en,...observed(guides)}),
    task('architecture',insufficient?1:0,insufficient?'复验缺证据主题，核对召回和拒答。':
      founderDeep?'用固定创业案例对照模型补充与基础报告，检查引用、假设和拒答。':
      founderReports?'复验不调用模型时创业者报告的三条路径与验证条件。':'维护历史更名、批次与业务任务回归测试。',
      {measured,insufficient,...observed({founderReports,founderDeep})}),
    task('ux',founderClarifications||measured&&!saved?1:0,
      founderClarifications?'用模糊创业题目重放澄清步骤，检查补充买家和任务后能否生成可用报告。':
      measured&&!saved?'复验移动端免费预览到登录和保存的交接。':'检查未登录用户能否先读来源再查看费用。',
      {measured,intent,saved,...observed({founderReports,founderClarifications})}),
    task('marketing',!guidePreviews?1:0,!guideVisits?'检查采购指南的内部链接和站点地图。':!guidePreviews?'核对采购指南带入的试验标准和英文预览。':'复核指南带来的预览是否继续保存。',{guideVisits,guidePreviews}),
    task('sales',failedSources?2:liveSignals||founderReports?1:0,
      sales+(founderReports&&!failedSources?'用样例核对创业者报告中的试单范围、验收条件与报价依据。免费报告不代表采购意向，不外联。':''),
      {scans,discovered,liveSignals,failedSources,...observed({founderReports})}),
    task('research',total===0||staleDays<0?2:flags||staleDays>7?1:0,!total||staleDays<0?'检查目录激活状态与资料日期。':flags?'按待核实类别复查机构原文与产品来源，未经证实不更改档案。':staleDays>7?'复查 YC 和 Speedrun 的来源日期及增量。':'核对缺官网和简介的机构记录，优先补选型证据。',{total,ai,missing,staleDays,flags}),
    task('success',stalled?2:active&&!delivered||delivered&&!decisionsLogged||founderRechecks?1:0,
      success+(founderRechecks&&!stalled?'复测创业者免费复查的版本对照与失败提示。请求次数不代表复购。':''),
      {active,delivered,stalled,decisionsLogged,pilotVisits,...observed({founderRechecks})}),
    task('revenue',review?2:paid?1:0,review?'核对异常账单，暂停将相关交易计入实收。':paid?'按正式账单逐项核对独立客户、支付、退款和跨期归属。':'暂无正式已付发票，保持收入证据为空。',{orders,paid,active,renewing,review}),
    task('reliability',failedTicks||healthySources<expectedSources?2:0,failedTicks||healthySources<expectedSources?'检查运行失败与超时来源。':'验证下一次自然触发和跨日恢复演练。',{failedTicks,healthySources,expectedSources})
  ]
}

// Count a founder report once at its entry point. Model supplements and recheck
// requests are independent observations, never extra reports or buyer intent.
const signals=`WITH
 activity AS (SELECT * FROM acquisition_daily WHERE day BETWEEN date('now','-6 days') AND CURRENT_DATE
   AND source NOT IN ('qa','test','fixture')),
 a AS (SELECT * FROM activity WHERE source NOT LIKE 'founder-%'),
 f AS (SELECT
   total(CASE WHEN source='founder-refunds' THEN visits END) founderRefundVisits,
   total(CASE WHEN source='founder-code-review' THEN visits END) founderCodeVisits,
   total(CASE WHEN source='founder-refunds' THEN previews END) founderRefundReports,
   total(CASE WHEN source='founder-code-review' THEN previews END) founderCodeReports,
   total(CASE WHEN source IN ('founder-first-users','founder-refunds','founder-code-review','founder-direct') THEN previews END) founderReports,
   total(CASE WHEN source IN ('founder-first-users','founder-refunds','founder-code-review','founder-direct') THEN insufficient END) founderClarifications,
   total(CASE WHEN source='founder-recheck' THEN previews END) founderRechecks,
   total(CASE WHEN source='founder-deep' THEN previews END) founderDeep
   FROM activity WHERE source LIKE 'founder-%'),
 d AS (SELECT * FROM demand_history WHERE day>=date('now','-6 days')),
 b AS (SELECT * FROM agent_briefs WHERE scope LIKE '%/live' AND expires>unixepoch()),
 o AS (SELECT * FROM billing_orders WHERE scope LIKE '%/live'),
 i AS (SELECT scope,sub,invoice FROM link_invoices WHERE scope LIKE '%/live' AND status='paid'),
 m AS (SELECT stats FROM directory_meta WHERE id=1)
SELECT f.*,
 (SELECT total(measured) FROM a) measured,(SELECT total(insufficient) FROM a) insufficient,
 (SELECT total(intent) FROM a) intent,(SELECT total(visits) FROM a WHERE source='guide-coding') guideVisits,
 (SELECT total(measured) FROM a WHERE source='organic-en-guide-coding') guidePreviews,
 (SELECT total(measured) FROM a WHERE source LIKE '%-en-%' OR source='en-shortlist') en,
 (SELECT total(measured) FROM a WHERE source NOT LIKE '%-en-%' AND source!='en-shortlist') zh,
 (SELECT total(clean_candidates) FROM d) scans,(SELECT total(first_seen) FROM d) discovered,
 (SELECT count(*) FROM demand_signals WHERE expires>unixepoch() AND (deadline IS NULL OR deadline>unixepoch())) liveSignals,
 (SELECT count(*) FROM demand_checks WHERE failures>0 OR next_run<unixepoch()-1800) failedSources,
 (SELECT total(visits) FROM a WHERE source='pilot') pilotVisits,
 (SELECT count(*) FROM b WHERE status='delivered' AND delivered IS NOT NULL AND json_extract(outcome,'$.decision') IN ('advance','narrow','stop','undecided')) decisionsLogged,
 (SELECT count(*) FROM b WHERE status='delivered' AND delivered IS NOT NULL AND json_extract(outcome,'$.issue') IN ('identity','status','source','capability','other')) flags,
 (SELECT count(*) FROM b) saved,(SELECT count(DISTINCT account_id) FROM b WHERE qualified=1) qualified,
 (SELECT count(*) FROM o) orders,(SELECT count(*) FROM i) paid,
 (SELECT count(*) FROM o WHERE status='active' AND paid_until>unixepoch()) active,
 (SELECT count(*) FROM (SELECT 1 FROM i WHERE sub!='' GROUP BY scope,sub HAVING count(*)>1)) renewing,
 (SELECT count(*) FROM b WHERE status='delivered' AND delivered IS NOT NULL) delivered,
 (SELECT count(*) FROM b WHERE status='failed' OR (status='running' AND lease_until<unixepoch()-300)) stalled,
 (SELECT count(*) FROM o WHERE status='review' OR (status='processing' AND updated<unixepoch()-1800))+(SELECT count(*) FROM link_exceptions WHERE scope LIKE '%/live' AND created>=unixepoch()-86400) review,
 (SELECT count(*) FROM operating_runs WHERE tick>=unixepoch()-86400 AND (state='failed' OR (state='running' AND tick<unixepoch()-900))) failedTicks,
 (SELECT count(*) FROM source_status WHERE source IN (SELECT value FROM json_each(?)) AND failures=0 AND last_ok>=unixepoch()-172800) healthySources,
 coalesce((SELECT json_extract(stats,'$.total') FROM m),0) AS total,
 coalesce((SELECT json_extract(stats,'$.ai') FROM m),0) ai,
 coalesce((SELECT json_extract(stats,'$.namesOnly') FROM m),0) missing,
 coalesce((SELECT CAST(julianday('now')-julianday(json_extract(stats,'$.checked')) AS INTEGER) FROM m),-1) staleDays
FROM f`
export async function reviewTeam(db:D1Database){
  const current=await db.prepare('SELECT CURRENT_DATE AS day, count(*) AS n FROM staff_reviews WHERE day=CURRENT_DATE').first<{day:string,n:number}>()
  if(!current||current.n===10)return 0
  const snapshot=await db.prepare(signals).bind(JSON.stringify(monitored)).first<Signals>()
  if(!snapshot)throw Error('No operating evidence')
  const jobs=decisions({...snapshot,expectedSources:monitored.length})
  if(jobs.some(j=>Object.values(j.evidence).some(n=>!Number.isSafeInteger(n))))throw Error('Invalid operating evidence')
  // Exactly one row per role/day. One atomic insert, safe to repeat after interruptions.
  const result=await db.prepare(`INSERT INTO staff_reviews(day,role,priority,action,evidence,policy)
    SELECT ?,json_extract(value,'$.role'),json_extract(value,'$.priority'),json_extract(value,'$.action'),json_extract(value,'$.evidence'),1
    FROM json_each(?) WHERE true ON CONFLICT(day,role) DO NOTHING`).bind(current.day,JSON.stringify(jobs)).run()
  return result.meta.changes
}
