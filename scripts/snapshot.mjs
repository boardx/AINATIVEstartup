import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync,writeFileSync,mkdirSync,renameSync} from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('exports',{recursive:true})
// Rebuild solely from the public editorial files. Never copy operational D1 data.
const tmp='.local/snapshot-'+crypto.randomUUID()+'.sqlite'
const db=new DatabaseSync(tmp)
for(const migration of readdirSync('migrations').filter(s=>s.endsWith('.sql')).sort())
  db.exec(readFileSync('migrations/'+migration,'utf8'))
const seed=readFileSync('.local/seed.sql','utf8')
db.exec('BEGIN;'+seed+'COMMIT;')
db.exec('BEGIN;'+seed+'COMMIT;')
assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
// Migration 0020 seeds one disabled switch even in an empty, offline database.
// Never export notification controls, addresses, provider state or sync leases.
assert.deepEqual(db.prepare('SELECT * FROM receipt_controls').all().map(r=>({...r})),[{singleton:1,enabled:0}])
for(const t of ['receipt_outbox','receipt_contacts','enrich_primary','enrich_blocks','enrich_history','enrich_state']){
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM '+t).get().n,0,t)
  db.exec('DROP TABLE '+t)
}
db.exec('DROP TABLE receipt_controls')
for(const t of ['staff_reviews','directory_meta','directory_profiles','demand_history','demand_signals','demand_checks','recovery_probes','brief_rechecks','agent_briefs','source_news','source_status','operating_runs','acquisition_daily','interests','daily','syncs','link_sessions','link_subscriptions','link_invoices',
                'link_refs','link_holds','link_payments','link_exceptions','billing_events','billing_orders','billing_customers',
                'agent_usage','account_sessions','auth_challenges','account_passkeys','accounts']) {
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM '+t).get().n,0)
  db.exec('DROP TABLE '+t)
}
assert.deepEqual(db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all().map(r=>r.name),
  ['companies','company_facts','events','incubator_leads','incubator_reviews','memberships','suggested_peers'])
db.exec(`CREATE VIEW program_coverage AS SELECT program,region,
  SUM(year=2024) AS n2024, SUM(year=2025) AS n2025, SUM(year=2026) AS n2026,
  COUNT(*) AS memberships,COUNT(DISTINCT domain) AS companies,
  SUM(aiBasis='product') AS product_evidence,SUM(aiBasis='cohort') AS cohort_only,
  COUNT(DISTINCT source) AS sources
  FROM memberships GROUP BY program,region ORDER BY memberships DESC, program;
  CREATE VIEW company_evidence AS
  SELECT c.*, (SELECT group_concat(m.program || ' ' || m.year || ' ' || m.batch,' / ')
  FROM memberships m WHERE m.domain=c.domain) AS programs,
  e.text AS news,e.date AS newsDate,e.url AS newsSource
  FROM companies c LEFT JOIN events e ON e.domain=c.domain AND e.date=(SELECT max(x.date) FROM events x WHERE x.domain=c.domain);`)
const rows=q=>db.prepare(q).all()
const csvCell=x=>'"'+String(x??'').replace(/^\s*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"'
function exportCSV(name,sql) {
  const items=rows(sql)
  assert(items.length>0)
  const csv=[Object.keys(items[0]),...items.map(row=>Object.values(row))].map(r=>r.map(csvCell).join(',')).join('\r\n')
  writeFileSync('exports/'+name+'.csv','\ufeff'+csv+'\r\n')
  console.log(name,items.length)
}
exportCSV('programs',`SELECT program 项目,region 项目地区,n2024 AS "2024年",n2025 AS "2025年",n2026 AS "2026年", memberships 入选记录,companies 去重公司,product_evidence 产品依据,cohort_only 仅项目背景,sources 入选来源数 FROM program_coverage`)
const companiesInfo=`CREATE VIEW profiles AS SELECT c.*,
    (SELECT group_concat(f.value||CASE WHEN f.as_of='' THEN '' ELSE ' · '||f.as_of END||coalesce(' · '||f.detail,''),' / ')
     FROM company_facts f WHERE f.domain=c.domain AND f.kind='team') AS team,
    (SELECT group_concat(f.source,' / ') FROM company_facts f WHERE f.domain=c.domain AND f.kind='team') AS teamSources,
    v.value AS valuation, v.as_of AS valuationDate, v.detail AS valuationBasis, v.source AS valuationSource,
    (SELECT group_concat(b.name||'（'||p.shared_task||'）',' / ') FROM peer_links p JOIN companies b ON b.slug=p.rival_slug WHERE p.domain=c.domain) AS peers,
    (SELECT group_concat(b.source,' / ') FROM peer_links p JOIN companies b ON b.slug=p.rival_slug WHERE p.domain=c.domain) AS peerSources
  FROM company_evidence c LEFT JOIN company_facts v ON v.rowid=(SELECT rowid FROM company_facts f WHERE f.domain=c.domain AND f.kind='valuation' ORDER BY as_of DESC,source LIMIT 1);`
db.exec(companiesInfo)
const profileCols=`team 团队及资料日期,teamSources 团队来源,valuation 历史估值美元,valuationDate 估值日期,
  valuationBasis 估值口径,valuationSource 估值来源,peers 竞品候选与共同任务,peerSources 竞品依据`
const cohortQuery=`SELECT name 公司,website 官网,sector 赛道,summary 业务,program 项目,region 项目地区,year 记录年,batch 批次,
CASE aiBasis WHEN 'product' THEN '产品资料' ELSE '仅项目背景' END AS AI依据,m.source 入选来源,proof 补充来源,c.source 业务来源,
backer 部分投资背景,funding 单轮美元,round 轮次,announced 公告日期,fundingUrl 融资来源,m.checked 入选资料核对日期,
news 经营动态,newsDate 动态日期,newsSource 动态来源, ${profileCols}
FROM memberships m JOIN profiles c USING(domain)`
for(const [name,where] of [['cohorts-2024-2026',''],['yc-a16z-core'," WHERE program='Y Combinator (YC)' OR program LIKE 'a16z %'"]])
  exportCSV(name,cohortQuery+where+' ORDER BY year DESC,program,batch,name')
exportCSV('companies',`SELECT name 公司,website 官网,sector 赛道,summary 业务,programs 入选经历,backer 部分投资背景,
funding 单轮美元,round 轮次,announced 公告日期,fundingUrl 融资来源, news 经营动态,newsDate 动态日期,newsSource 动态来源,
CASE WHEN origin='wikidata' THEN '开放数据待复核' WHEN EXISTS(SELECT 1 FROM memberships m WHERE m.domain=c.domain)
 AND NOT EXISTS(SELECT 1 FROM memberships m WHERE m.domain=c.domain AND aiBasis='product') THEN '仅项目背景' ELSE '公开资料' END AS 资料类别,
source 业务来源,checked 资料核对日期, ${profileCols} FROM profiles c ORDER BY name COLLATE NOCASE`)
exportCSV('incubator-leads','SELECT name 机构线索,country 地区,kind 类型,website 官网,source 线索来源 FROM incubator_leads ORDER BY country,name')
exportCSV('incubator-reviews',`SELECT l.id 机构ID,l.name 机构,l.country 原条目地区,l.website 原条目网址,
 CASE r.result WHEN 'found' THEN '已关联项目' WHEN 'inactive' THEN '历史项目' WHEN 'other' THEN '其他类型'
 WHEN 'unresolved' THEN '身份待核' WHEN 'no-list' THEN '名单或证据不足' ELSE '待查' END 调查结果,
 r.note 调查说明,(SELECT group_concat(value,' / ') FROM json_each(r.programs)) 关联项目,
 (SELECT COUNT(DISTINCT domain) FROM memberships WHERE program IN (SELECT value FROM json_each(r.programs))) 关联项目公司数,
 r.source 调查依据,r.extra 补充依据,l.source 原始条目,r.checked 核对日期
 FROM incubator_leads l LEFT JOIN incubator_reviews r USING(id) ORDER BY l.name`)
exportCSV('facts',`SELECT name 公司,website 官网,
 CASE kind WHEN 'team' THEN '团队' WHEN 'funding' THEN '单轮融资' ELSE '历史估值' END 类型,
 value 记录值, CASE WHEN kind<>'team' THEN 'USD' END 币种,detail 口径,as_of 资料日期,f.source 来源,f.checked 核对日期
 FROM company_facts f JOIN companies USING(domain) ORDER BY name,kind,as_of DESC`)
exportCSV('competitors',`SELECT a.name 公司,a.website 官网,a.summary 业务,a.source 业务来源,p.rank 推荐顺序,b.name 竞品候选,
 b.website 候选官网,b.summary 候选业务,b.source 候选来源,p.shared_task 共同任务,p.method 方法
 FROM peer_links p JOIN companies a ON a.domain=p.domain JOIN companies b ON b.slug=p.rival_slug ORDER BY a.name,p.rank`)
exportCSV('coverage',`WITH scope(label,domain) AS(
  SELECT '全库',domain FROM companies UNION ALL
  SELECT '全部参与公司',domain FROM memberships GROUP BY domain UNION ALL
  SELECT '有 AI 产品依据',domain FROM memberships WHERE aiBasis='product' GROUP BY domain UNION ALL
  SELECT 'YC',domain FROM memberships WHERE program='Y Combinator (YC)' GROUP BY domain UNION ALL
  SELECT 'a16z 项目',domain FROM memberships WHERE program LIKE 'a16z %' GROUP BY domain UNION ALL
  SELECT program,domain FROM memberships GROUP BY program,domain)
  SELECT label 样本,COUNT(*) 公司数,COUNT(summary) 业务简介,COUNT(team) 具名团队,
  SUM(EXISTS(SELECT 1 FROM company_facts f WHERE f.domain=c.domain AND f.kind='team' AND f.source NOT LIKE '%wikidata.org/%')) 非开放条目团队,
  COUNT(funding) 单轮金额,COUNT(valuation) 历史估值,COUNT(news) 独立动态,COUNT(peers) 竞品候选,
  SUM(team IS NOT NULL AND funding IS NOT NULL AND valuation IS NOT NULL AND news IS NOT NULL AND peers IS NOT NULL) 六项均有记录
  FROM scope s JOIN profiles c USING(domain) GROUP BY label ORDER BY COUNT(*) DESC,label`)
exportCSV('gaps',`SELECT name 公司,website 官网,programs 参与项目,
  CASE WHEN EXISTS(SELECT 1 FROM memberships m WHERE m.domain=c.domain AND m.aiBasis='product') THEN '有产品依据' ELSE '待核实' END AI依据,
  rtrim(CASE WHEN team IS NULL THEN '团队、' ELSE '' END ||
    CASE WHEN funding IS NULL THEN '单轮融资、' ELSE '' END ||
    CASE WHEN valuation IS NULL THEN '历史估值、' ELSE '' END ||
    CASE WHEN news IS NULL THEN '经营动态、' ELSE '' END ||
    CASE WHEN peers IS NULL THEN '竞品候选、' ELSE '' END,'、') 缺少的记录,
  source 业务资料 FROM profiles c WHERE programs IS NOT NULL AND
  (team IS NULL OR funding IS NULL OR valuation IS NULL OR news IS NULL OR peers IS NULL)
  ORDER BY (programs LIKE '%(YC)%' OR programs LIKE '%a16z%') DESC, name`)

exportCSV('events','SELECT c.name 公司,e.date 公告日期,e.text 经营动态,e.url 来源 FROM events e JOIN companies c USING(domain) ORDER BY e.date DESC')
for(const by of ['year','region'])console.table(rows(`SELECT ${by}, COUNT(DISTINCT program) projects,COUNT(*) records, COUNT(DISTINCT domain) companies, SUM(aiBasis='product') product FROM memberships GROUP BY ${by}`))
console.log(rows(`SELECT count(*) n, count(distinct m.domain) companies, count(distinct m.program) programs, count(distinct m.source) documents,
 count(distinct case when m.aiBasis='product' then m.domain end) productCompanies,
 count(distinct case when c.funding is not null then c.domain end) funded,
 count(distinct case when c.news is not null then c.domain end) updated
 FROM memberships m JOIN company_evidence c ON m.domain=c.domain`))
db.exec('VACUUM')
db.close()
renameSync(tmp,'exports/venturescope.sqlite')
