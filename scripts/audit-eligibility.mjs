// Offline. Optional CLI arguments are public directory IDs to explain individually.
// The real selector decides eligibility. Diagnostics below only group failures.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { selectedResearch } from '../src/selection.ts'
import { productGroups } from '../src/reviewed-products.ts'
import { domain, nameKey } from '../src/store.ts'
import { sectors } from '../src/types.ts'

const directory=new DatabaseSync(new URL('../exports/directory.sqlite',import.meta.url),{readOnly:true})
directory.exec('PRAGMA query_only=ON; BEGIN')
const {version:revision,stats}=directory.prepare('SELECT version,stats FROM directory_meta WHERE id=1').get()
const meta=JSON.parse(stats)
const profiles=directory.prepare(`SELECT id,slug,name,website,status,checked,ai,summary,links,tags
  FROM directory_profiles WHERE version=? ORDER BY id`).all(revision)
assert.equal(revision,meta.revision)
assert.equal(profiles.length,meta.total)
const wanted=new Set(process.argv.slice(2))
const statements=new Map()
const db={prepare(sql){
  if(!statements.has(sql))statements.set(sql,directory.prepare(sql))
  return {bind:(...values)=>({all:async()=>({results:statements.get(sql).all(...values)})})}
}}

// Independently repeat every observation with a different pair. Exclude the
// target itself and replace either control on a name, host or source collision.
const panels=[['yc-30243','yc-30685','yc-30877'],['codeant-ai','coderabbit','greptile']]
const questions=['这三家公司能否满足我们的业务流程要求？','Which suppliers could fit our business workflow?']
function sourceKey(source){return domain(source)+new URL(source).pathname.replace(/\/$/,'')}
function host(site){try{return domain(site)}catch{return null}}
function identity(company){
  return {id:company.slug,name:nameKey(company.name),host:domain(company.website),source:sourceKey(company.source)}
}
async function probe(ids,locale){
  const data=await selectedResearch(db,questions[locale],!!locale,{revision,ids})
  if(!data)return null
  assert.deepEqual(data.matches.map(m=>m.company.slug),ids)
  return data.matches.map(m=>m.company)
}
const controls=[]
for(const ids of panels){
  const fixtures=await probe(ids,0)
  assert(fixtures)
  assert.deepEqual((await probe(ids,1)).map(identity),fixtures.map(identity))
  controls.push(fixtures.map(identity))
}

// A first obstacle is an audit category, not a diagnosis of every condition.
// Upper bounds assume that every missing claim could actually be verified.
// Keep fields fixed except the evidence change identified for each scenario.
function web(url){
  return typeof url==='string'&&url.length<=1024&&!/[\s<>"\\\x00-\x1f]/.test(url)&&
    /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?:\/|$)/i.test(url)&&
    !/[?#]/.test(url)&&!/\.(?:local|internal|localhost|invalid)$/.test(host(url))
}
const unsafe=/[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]|https?:|www\.|system prompt|ignore (?:all|previous)|系统提示|忽略|待核实|待核验|未确认|已转型|停止运营|停止服务|关停|停运|已关闭|已停业|不再提供|暂停服务|不支持|没有提供|不提供|未覆盖|曾经|shut down|discontinued|inactive|unverified/i
function diagnostic(p,links,english=false){
  if(!/^[-\w:]{1,80}$/.test(p.id))return 'id'
  if(!p.website)return 'noWebsite'
  if(!web(p.website))return 'invalidWebsite'
  if(!nameKey(p.name)||p.name.length>100||unsafe.test(p.name))return 'name'
  if(!p.summary)return 'noSummary'
  if(p.summary.length>160||unsafe.test(p.summary))return 'summaryFlag'
  if(english&&/\p{Script=Han}/u.test(p.name))return 'nameLanguage'
  if(![null,'Active','Unknown'].includes(p.status))return 'status'
  if(!/^20\d\d-\d\d-\d\d$/.test(p.checked)||!Number.isFinite(Date.parse(p.checked))||
    new Date(p.checked).toISOString().slice(0,10)!==p.checked)return 'date'
  if(p.slug===null){
    const yc=links.find(l=>l.kind==='yc'&&web(l.source)&&
      /^https:\/\/(?:www\.)?ycombinator\.com\/companies\/[a-z0-9_-]+\/?$/i.test(l.source)&&
      /^[WPSFX]\d\d$/.test(l.batch)&&l.year===2000+Number(l.batch.slice(1))&&l.year<=Number(p.checked.slice(0,4)))
    return yc&&p.id==='yc-'+yc.externalId&&/^yc-\d+$/.test(p.id)?'ycTask':'noYcIdentity'
  }
  const core=links.find(l=>l.kind==='core'&&l.label==='精研资料'&&l.externalId===p.id&&web(l.source))
  if(!core||p.id!==p.slug)return 'noEditorialIdentity'
  const website=host(p.website),source=host(core.source)
  const trusted=source===website||source.endsWith('.'+website)||
    /^https:\/\/(?:www\.ycombinator\.com|speedrun\.a16z\.com)\/companies\/[a-z0-9_-]+\/?$/i.test(core.source)
  if(!sectors.includes(JSON.parse(p.tags)[0]))return 'invalidSector'
  if(p.summary.length<12||!p.summary.endsWith('。')||p.summary.includes('·')||
    !/审查|处理|检索|核对|识别|查找|发现|对接|分析|协助|检查|生成|接入|追踪|跟踪|管理|筛选|记录|提取|搭建|评估|训练|检测|预测|验证|监测|对账|查询|数据库/.test(p.summary))
    return trusted?'editorialTask':'taskAndSource'
  return trusted?'furtherReview':'unapprovedSource'
}

// Boundary for additional bilingual records under the two current cohort
// templates. A directory enrollment only identifies a possible research task.
function documentedCohort(p,links,first){
  if(!p.ai||['id','noWebsite','invalidWebsite','name','noSummary','summaryFlag','status','date'].includes(first))return false
  return links.some(l=>web(l.source)&&(
    l.kind==='yc'&&p.status==='Active'&&l.year===2025&&/^[WPSFX]25$/.test(l.batch)&&
      /^https:\/\/(?:www\.)?ycombinator\.com\/companies\/[a-z0-9_-]+\/?$/i.test(l.source)||
    l.kind==='speedrun'&&((l.year===2025&&l.batch==='SR005')||(l.year===2026&&/^SR00[67]$/.test(l.batch)))&&
      /^https:\/\/speedrun\.a16z\.com\/companies\/[a-z0-9_-]+\/?$/i.test(l.source)))
}

// Narrow terms are leads for a future evidence review, never eligibility rules.
const taskSignals={
  '销售线索筛选':/销售线索|潜在客户|潜客|采购信号|购买意向/,
  '客服工单分流':/客服工单|客服.{0,12}工单|工单.{0,12}(?:客服|分流|分派|路由)/,
  '电话接听':/电话接听|接听.{0,5}电话|接听来电|来电接听/,
  '客户访谈':/客户访谈|用户访谈|消费者访谈|访谈.{0,8}(?:客户|用户|消费者)/,
  '代码审查':/代码审查|代码评审|审查代码|代码审核|合并请求/,
  '软件测试':/软件测试|端到端测试|回归测试|自动化测试|测试用例/,
  '发票处理':/发票/,
  '财务对账':/会计对账|银行对账|交易对账|自动对账|财务对账|核对账簿/,
  '合同审查':/合同审查|合同审核|审查合同|审核合同|合同条款/,
  '保险理赔':/保险理赔|理赔申请|理赔审核/,
  '招聘筛选':/招聘筛选|简历筛选|筛选简历|筛选候选人|候选人筛选/,
  '语音合成':/语音合成|文字转语音|文本转语音/,
  '临床记录':/临床记录|病历.{0,5}(?:整理|记录|生成)|(?:生成|整理).{0,5}病历/,
  '竞品监测':/竞品监测|竞品跟踪|竞争对手.{0,6}(?:跟踪|追踪|监测)/,
  '客户调研':/客户调研|市场调研|用户调研/,
  '会议纪要':/会议纪要|会议记录|会议摘要/
}
const counts={},reasons={zh:{},en:{}},englishByGroup={},tasks={},individual=[],conflicts=[]
const add=(bucket,key,n=1)=>bucket[key]=(bucket[key]??0)+n
const recent=link=>link.year>=2024&&link.year<=2026
let probeCount=0
for(const p of profiles){
  const links=JSON.parse(p.links)
  const sources=new Set(links.filter(l=>web(l.source)).map(l=>sourceKey(l.source)))
  const results=[]
  for(const panel of controls){
    const pair=panel.filter(c=>c.id!==p.id&&c.name!==nameKey(p.name)&&c.host!==host(p.website)&&!sources.has(c.source))
    assert(pair.length>=2,'Not enough independent controls for '+p.id)
    const ids=[p.id,pair[0].id,pair[1].id]
    results.push([(await probe(ids,0))?.[0],(await probe(ids,1))?.[0]])
    probeCount+=2
  }
  const [zh,en]=results[0]
  if(!!zh!==!!results[1][0]||!!en!==!!results[1][1])conflicts.push(p.id)
  assert(!en||zh,'English-only identity requires separate treatment')
  const first=diagnostic(p,links),han=/\p{Script=Han}/u.test(p.name)
  const why={zh:zh?'eligible':first,en:en?'eligible':zh&&!han?'englishReview':han?diagnostic(p,links,true):first}
  for(const locale of ['zh','en'])add(reasons[locale],why[locale])
  if(wanted.has(p.id))individual.push({id:p.id,...why})
  const eligibleUpper=!!(zh||en)||['ycTask','editorialTask'].includes(first)
  const englishUpper=!!en||(!han&&eligibleUpper)
  const sameRules=!!en||(!han&&first==='ycTask'&&!zh)
  const cohort=(!han&&documentedCohort(p,links,first))
  const translation=!!zh&&!en&&!han
  const direct=zh&&(domain(zh.source)===domain(p.website)||domain(zh.source).endsWith('.'+domain(p.website)))
  const groups=new Set(['all',p.slug?'core':'nonCore'])
  if(p.ai)groups.add('AI')
  if(links.some(recent))groups.add('recentAny')
  for(const l of links){
    if(!['yc','speedrun','portfolio','txo'].includes(l.kind))continue
    groups.add(l.kind)
    if(l.kind!=='yc')groups.add('a16z')
    if(recent(l)){
      groups.add(l.kind+'Recent')
      groups.add(l.kind+'-'+l.year)
      if(l.kind!=='yc')groups.add('a16zRecent')
      if(l.batch)groups.add(l.kind+'-'+l.batch)
    }
  }
  if(p.ai)for(const g of [...groups])if(g.endsWith('Recent')||g==='recentAny')groups.add(g+'AI')
  for(const key of groups){
    const c=counts[key]??={n:0,zh:0,en:0,unknownEn:0,translate:0,firstParty:0,upperZh:0,upperEn:0,fixedRulesEn:0,
      officialPool:0,officialEn:0,officialGap:0,documented:0}
    c.n++
    c.zh+=Number(!!zh)
    c.en+=Number(!!en)
    c.unknownEn+=Number(!!en&&p.status!=='Active')
    c.translate+=Number(translation)
    c.firstParty+=Number(translation&&direct)
    c.upperZh+=Number(eligibleUpper)
    c.upperEn+=Number(englishUpper)
    c.fixedRulesEn+=Number(sameRules)
    c.officialPool+=Number(cohort)
    c.officialEn+=Number(cohort&&!!en)
    c.officialGap+=Number(cohort&&!en)
    c.documented+=Number(!!en?.documentation)
    if(['yc','portfolio','speedrun','core','ycRecent','speedrunRecent','AI'].includes(key))
      add(englishByGroup[key]??={},why.en)
  }
  for(const [task,pattern] of Object.entries(taskSignals)){
    if(!pattern.test(p.summary??'')||!englishUpper&&!cohort)continue
    const c=tasks[task]??={n:0,en:0,translate:0,firstParty:0,review:0,recentAI:0,publicIds:[]}
    c.n++
    if(en){c.en++;continue}
    c.review++
    if(translation){c.translate++;c.publicIds.push(p.id)}
    if(translation&&direct)c.firstParty++
    if(p.ai&&['ycRecent','speedrunRecent','portfolioRecent'].some(g=>groups.has(g)))c.recentAI++
  }
}
directory.close()
assert.deepEqual(conflicts,[],'Control-dependent results need manual review')
assert.equal(individual.length,wanted.size,'Unknown directory ID')
for(const key of ['total','yc','speedrun','portfolio','a16z','ycRecent','speedrunRecent','portfolioRecent','ai'])
  assert.equal(counts[key==='total'?'all':key==='ai'?'AI':key].n,meta[key],key)
for(const lang of ['zh','en'])assert.equal(Object.values(reasons[lang]).reduce((a,b)=>a+b),profiles.length)
const priority=Object.entries(tasks).sort((a,b)=>b[1].translate-a[1].translate||b[1].review-a[1].review)
console.log(JSON.stringify({revision,checked:meta.checked,probeCount,controlConflicts:conflicts.length,
  reviewedGroups:productGroups.map(g=>({key:g.key,companies:g.companies.length})),
  reasons,englishByGroup,counts:Object.fromEntries(Object.keys(counts).sort().map(k=>[k,counts[k]])),
  tasks:Object.fromEntries(priority),individual},null,2))
