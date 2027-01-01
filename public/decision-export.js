import {assess,reviewDates} from './decision-engine.js'
import {interviewGuide} from './decision-interview.js'

const stages=[14,45,90]
const actions=[
  '核对原始基线、样本和风险红线。',
  '比较实际结果与目标，检查异常。',
  '复核证据，决定继续、调整或停止。'
]
const actionsEn=[
  'Verify baseline, sample count and guardrails.',
  'Compare observed metric vs target and anomalies.',
  'Audit evidence to continue, adjust or stop.'
]
const list=value=>Array.isArray(value)?value.filter(Boolean):[]
const clean=value=>typeof value==='string'?value.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu,' ').trim():''
const shown=(value,en=false)=>clean(value)||(en?'Not entered':'未填写')
const decisions={continue:'继续',adjust:'调整',switch:'切换路径',stop:'停止',undecided:'尚未决定'}
const decisionsEn={continue:'Continue',adjust:'Adjust',switch:'Switch route',stop:'Stop',undecided:'Undecided'}
const safety={clear:'未触及红线',failed:'触及红线',unknown:'尚未核实'}
const safetyEn={clear:'No guardrail breach',failed:'Guardrail breached',unknown:'Unverified'}
const routes={service:'先卖交付结果',partner:'嵌入现有渠道',product:'做独立产品'}
const routesEn={service:'Start with a paid pilot service',partner:'Embed into an existing channel',product:'Ship a standalone product'}
const label=(table,key,en=false)=>typeof key==='string'&&Object.hasOwn(table,key)?table[key]:(en?'Unconfirmed':'未确认')

function reference(raw) {
  if(typeof raw!=='string'||!/^https:\/\/[^/?#@\s]+(?:[/?#]|$)/i.test(raw)||/[\s<>"\\\p{Cc}\p{Cf}]/u.test(raw))return ''
  try {
    const url=new URL(raw)
    return url.username||url.password?'':raw
  } catch {return ''}
}

export function decisionText(report,log,en=false) {
  if(!log?.plan)return ''
  const {plan}=log, founder=report?.founder
  const route=list(founder?.paths).find(p=>p.id===plan.path)
  const dates=reviewDates(plan.start)
  if(en){
    const rows=['Startup Validation & Review Memo','Contains self-reported pilot logs. Review for sensitive details before sharing.']
    const field=(name,value)=>{if(clean(value))rows.push(name+': '+clean(value))}
    const section=title=>rows.push('','['+title+']')
    field('Original Prompt',report?.query)
    field('Original Report Time',report?.time)
    field('Dataset Revision',founder?.market?.revision)
    section('Preset Validation Terms')
    field('Selected Route',route?.title||label(routesEn,plan.path,true))
    field('Core Hypothesis',shown(plan.assumption,true))
    field('Validation Metric',shown(plan.metric,true))
    field('Metric Direction',label({up:'Higher is better',down:'Lower is better'},plan.direction,true))
    field('Baseline',shown(plan.baseline,true))
    field('Target',shown(plan.target,true))
    field('Minimum Sample Size',shown(plan.min,true))
    field('Safety Guardrail',shown(plan.guard,true))
    field('Day 1 Start',shown(plan.start,true))
    if(dates.length===3)field('Scheduled Checkpoints',dates.map((date,i)=>'Day '+stages[i]+' '+date).join('  '))
    else rows.push('Start date unverified; checkpoints not scheduled.')

    section('Checkpoint Results & Decisions')
    rows.push('Samples, values, safety checks, evidence and decisions are self-reported and evaluated per checkpoint without pooling samples.')
    const entries=list(log.entries).sort((a,b)=>clean(a.date).localeCompare(clean(b.date)))
    if(!entries.length){
      rows.push('No checkpoint logs recorded yet.')
      const pending=assess(plan,undefined,true)
      for(const error of pending.errors)field('To Verify',error)
      field('Recommended Next Step',pending.next)
    }
    for(const [i,entry] of entries.entries()){
      const stage=stages.includes(entry.stage)?'Day '+entry.stage:'Stage unconfirmed'
      rows.push('',(i+1)+'. '+stage+' Review · Logged '+shown(entry.date,true))
      field('Self-Reported Sample Size',shown(entry.n,true))
      field('Self-Reported Metric Value',shown(entry.value,true))
      field('Self-Reported Guardrail Status',label(safetyEn,entry.safety,true))
      field('Self-Reported Evidence',shown(entry.evidence,true))
      field('Founder Decision',label(decisionsEn,entry.decision,true))
      const advice=assess(plan,entry,true)
      field('Rule Verdict',advice.title)
      field('Basis',advice.reason)
      for(const error of list(advice.errors))if(error!==advice.reason)field('To Verify',error)
      field('Recommended Next Step',advice.next)
    }

    section('Reference & Evidence from Original Report')
    rows.push('Reference evidence informs pilot design and never proves pilot outcomes or customer payment.')
    field('Route Offer',route?.offer)
    field('Preset Stop / Pivot Trigger',route?.stop)
    field('Market Sample',founder?.market?.summary)
    field('Scope Limitations',founder?.market?.limitation)
    const urls=new Set()
    function evidenceEn(name,detail,date,source){
      const url=reference(source)
      field([name,date].map(clean).filter(Boolean).join(' · ')||'Reference',detail)
      if(url&&!urls.has(url)){rows.push(url);urls.add(url)}
    }
    for(const s of list(founder?.market?.signals))evidenceEn(s.title,s.detail,s.date,s.url)
    const trend=list(founder?.trends).find(t=>t.id===route?.trendId)
    if(trend)evidenceEn(trend.title,trend.observation,trend.date,trend.url)
    for(const {company,reason,validation} of list(report?.matches)){
      if(company?.name)evidenceEn('Candidate · '+clean(company.name),validation?.check||reason||company.summary,
        company.checked,reference(validation?.url)||company.source)
    }

    if(route){
      const guide=interviewGuide(report,plan.path,true)
      if(guide){
        section('Customer Interview Guide')
        field('Who to Interview',guide.who)
        list(guide.questions).forEach((q,i)=>field('Question '+(i+1),q))
        field('Evidence Rubric',guide.proof)
        field('Boundaries',guide.avoid)
      }
    }
    section('Next Actions')
    const next=stages.findIndex(stage=>!entries.some(entry=>entry.stage===stage))
    if(next>=0&&dates.length===3)field('First Unlogged Checkpoint','Day '+stages[next]+' · '+dates[next])
    rows.push('Owner __________  Review Date __________','Missing Evidence ____________________','Action & Deadline ____________________')
    return rows.join('\n')
  }
  const rows=['创业验证复盘备忘','本备忘含自报记录。转发前请核对敏感内容。']
  const field=(name,value)=>{if(clean(value))rows.push(name+'　'+clean(value))}
  const section=title=>rows.push('','【'+title+'】')
  field('原始问题',report?.query)
  field('原报告时间',report?.time)
  field('数据版本',founder?.market?.revision)
  section('验证前的预设条件')
  field('所选路径',route?.title||label(routes,plan.path))
  field('关键假设',shown(plan.assumption))
  field('验证指标',shown(plan.metric))
  field('指标方向',label({up:'越高越好',down:'越低越好'},plan.direction))
  field('基线',shown(plan.baseline))
  field('目标',shown(plan.target))
  field('最小样本量',shown(plan.min))
  field('风险红线',shown(plan.guard))
  field('第 1 天',shown(plan.start))
  if(dates.length===3)field('计划复盘日',dates.map((date,i)=>'第 '+stages[i]+' 天 '+date).join('　'))
  else rows.push('起始日期待核实，暂不排定复盘日。')

  section('历次验证结果与决策')
  rows.push('样本、结果、风险、证据和决定均由用户自报，未经独立核验。规则按每次记录单独判断，不累计样本。')
  const entries=list(log.entries).sort((a,b)=>clean(a.date).localeCompare(clean(b.date)))
  if(!entries.length){
    rows.push('尚无验证记录，无法判断是否达标。')
    const pending=assess(plan)
    for(const error of pending.errors)field('待核实',error)
    field('下一步建议',pending.next)
  }
  for(const [i,entry] of entries.entries()){
    const stage=stages.includes(entry.stage)?'第 '+entry.stage+' 天':'阶段待确认'
    rows.push('',(i+1)+'. '+stage+'复盘 · 记录日期 '+shown(entry.date))
    field('自报样本量',shown(entry.n))
    field('自报指标值',shown(entry.value))
    field('自报风险',label(safety,entry.safety))
    field('自报证据',shown(entry.evidence))
    field('用户决定',label(decisions,entry.decision))
    const advice=assess(plan,entry)
    field('规则建议',advice.title)
    field('判断依据',advice.reason)
    for(const error of list(advice.errors))if(error!==advice.reason)field('待核实',error)
    field('下一步建议',advice.next)
  }

  section('原报告中的参照与证据')
  rows.push('以下资料用于设计验证，不能证明本次实验结果或客户付款。')
  field('路径假设',route?.offer)
  field('原建议的切换条件',route?.stop)
  field('市场样本',founder?.market?.summary)
  field('范围限制',founder?.market?.limitation)
  const urls=new Set()
  function evidence(name,detail,date,source){
    const url=reference(source)
    field([name,date].map(clean).filter(Boolean).join(' · ')||'参考资料',detail)
    if(url&&!urls.has(url)){
      rows.push(url)
      urls.add(url)
    }
  }
  for(const s of list(founder?.market?.signals))evidence(s.title,s.detail,s.date,s.url)
  const trend=list(founder?.trends).find(t=>t.id===route?.trendId)
  if(trend)evidence(trend.title,trend.observation,trend.date,trend.url)
  for(const {company,reason,validation} of list(report?.matches)){
    if(company?.name)evidence('候选 · '+clean(company.name),validation?.check||reason||company.summary,
      company.checked,reference(validation?.url)||company.source)
  }

  if(route){
    const guide=interviewGuide(report,plan.path)
    if(guide){
      section('访谈提纲 · 建议')
      field('访谈对象',guide.who)
      list(guide.questions).forEach((q,i)=>field('问题 '+(i+1),q))
      field('证据记录',guide.proof)
      field('访谈边界',guide.avoid)
    }
  }
  section('下一步安排')
  const next=stages.findIndex(stage=>!entries.some(entry=>entry.stage===stage))
  if(next>=0&&dates.length===3)field('尚无记录的首个节点','第 '+stages[next]+' 天 · '+dates[next])
  rows.push('负责人 __________　复核日期 __________','待补证据 ____________________','行动与期限 ____________________')
  return rows.join('\n')
}

// Only a random v4 identifier is eligible for a stable event key. The checksum
// is for matching repeat exports, not authentication. Never use the query as a key.
function calendarKey(id) {
  if(typeof id!=='string'||!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id))return crypto.randomUUID()
  let key=0xcbf29ce484222325n
  for(const ch of id.toLowerCase())key=BigInt.asUintN(64,(key^BigInt(ch.charCodeAt(0)))*0x100000001b3n)
  return key.toString(36)
}

// Fixed UTF-8 lines fit the 75-octet limit without folding. Unlike the memo,
// the calendar must never contain report, plan or entry text.
export function decisionCalendar(_report,log,en=false) {
  const dates=reviewDates(log?.plan?.start)
  // A DATE end must still fit the four-digit year after adding the exclusive day.
  if(dates.length!==3||dates[2]==='9999-12-31')return ''
  const uid=calendarKey(log.id)
  const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
  const rows=['BEGIN:VCALENDAR','VERSION:2.0',en?'PRODID:-//Decision Review//Calendar 1.0//EN':'PRODID:-//Decision Review//Calendar 1.0//ZH','CALSCALE:GREGORIAN']
  for(const [i,date] of dates.entries()){
    const end=new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString().slice(0,10)
    rows.push(
      'BEGIN:VEVENT','UID:'+uid+'-'+stages[i]+'@global-startup.org','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+date.replaceAll('-',''),'DTEND;VALUE=DATE:'+end.replaceAll('-',''),
      'CLASS:PRIVATE','TRANSP:TRANSPARENT',en?'SUMMARY:Startup Validation Review - Day '+stages[i]:'SUMMARY:创业复盘 · 第 '+stages[i]+' 天',
      'DESCRIPTION:'+(en?actionsEn[i]:actions[i]),'URL:https://global-startup.org/#history','END:VEVENT'
    )
  }
  rows.push('END:VCALENDAR','')
  return rows.join('\r\n')
}
