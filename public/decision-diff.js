// Compare the two saved responses only. The current catalog, model, and clock
// have no bearing on what either report actually showed.
const list=v=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object'):[]
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().replace(/\s+/gu,' '):''
function display(value,limit=62){
  const chars=Array.from(norm(value).replace(/[<>\p{Cc}\p{Cf}]/gu,''))
  return chars.length>limit?chars.slice(0,limit).join('')+'…':chars.join('')
}
function link(value){
  if(typeof value!=='string'||value.length>2048||!/^https:\/\/[^/?#@\s]+(?:[/?#]|$)/i.test(value)||
    /[<>"'\\\s\p{Cc}\p{Cf}]/u.test(value))return
  try{
    const u=new URL(value)
    if(!u.username&&!u.password&&!u.port&&/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname)&&
      !/\.(?:local|internal|localhost|invalid|onion)$/i.test(u.hostname))return value
  }catch{/* Keep the change visible without an unsafe citation. */}
}
function item(title,detail,source){
  const url=link(source)
  return url?{title,detail,url}:{title,detail}
}
function date(value){
  return typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value)?value:''
}
function identity(c){
  if(norm(c.slug))return 'id/'+norm(c.slug)
  const url=link(c.website)
  if(url)return 'host/'+new URL(url).hostname.replace(/^www\./,'')
}
function candidates(report){
  if(!Array.isArray(report.matches))return
  const map=new Map()
  for(const match of report.matches){
    const c=match?.company
    if(!display(c?.name))return
    const id=identity(c)
    if(!id||map.has(id))return
    map.set(id,match)
  }
  return map
}
const changed=(a,b,keys)=>keys.some(k=>norm(a?.[k])!==norm(b?.[k]))
const values=(items,fields)=>list(items).map(x=>JSON.stringify(fields.map(k=>x[k]??null))).sort().join('\n')
const amount=c=>Number.isSafeInteger(c.funding)&&c.funding>0?c.funding:null
function round(c,en=false){
  if(!amount(c))return en?'No amount listed':'未列金额'
  return [date(c.announced),display(c.round,24),en?'US$'+amount(c).toLocaleString('en-US'):amount(c).toLocaleString('en-US')+' 美元'].filter(Boolean).join(' · ')
}
function profile(old,current,en=false){
  const a=old.company,b=current.company
  const edits=[]
  let url
  if(changed(a,b,['name']))edits.push(en?`Name changed from ${display(a.name)} to ${display(b.name)}`:'名称由 '+display(a.name)+' 调整为 '+display(b.name))
  if(changed(a,b,['summary','source','website','documentation'])){
    edits.push(changed(a,b,['summary'])?(en?`Updated summary: "${display(b.summary)}"`:'本次业务描述为「'+display(b.summary)+'」'):(en?'Product source URLs changed':'业务资料链接有调整'))
    url=link(b.source)||link(b.documentation)||link(b.website)
  }
  const fields=['program','batch','year','source','proof']
  if(values(a.cohorts,fields)!==values(b.cohorts,fields)){
    const prior=new Set(list(a.cohorts).map(x=>values([x],fields)))
    const entry=list(b.cohorts).find(x=>!prior.has(values([x],fields)))
    edits.push(entry?(en?`Verify cohort record ${display(entry.program)} ${display(entry.batch)}`:'核对项目记录 '+display(entry.program)+' '+display(entry.batch)):(en?'Fewer cohort records listed':'本次列出的机构记录减少'))
    url??=link(entry?.source)
  }
  if(changed(a.event,b.event,['date','url','text'])){
    edits.push(b.event?(en?`Operating update changed — check source dated ${date(b.event.date)}`:'档案动态有调整，请核对 '+date(b.event.date)+' 的原文'):(en?'Prior operating update no longer listed':'本次未列此前的经营动态'))
    url??=link(b.event?.url)
  }
  if(changed(old.validation,current.validation,['label','url','check'])){
    edits.push(en?'Candidate classification or validation check updated':'候选分类或对照方法调整')
    url??=link(current.validation?.url)
  }
  if(date(a.checked)!==date(b.checked))edits.push(en?`Checked date ${date(a.checked)||'unlisted'} → ${date(b.checked)||'unlisted'}`:'资料核对日 '+(date(a.checked)||'未列')+' → '+(date(b.checked)||'未列'))
  if(edits.length)return item(display(b.name)+(en?' · Profile change':' · 资料变动'),edits.join(en?'. ':'。')+(en?'.':'。'),url||b.source)
}
function sample(before,after,en=false){
  const changes=[]
  const labels=en
    ?[['count','Searched'],['pool','Curated sector'],['comparable','Full match'],['partial','Partial match'],['knownFunding','With funding']]
    :[['count','检索样本'],['pool','同领域精研'],['comparable','全部匹配'],['partial','部分匹配'],['knownFunding','有融资金额']]
  for(const [key,label] of labels){
    const a=key==='count'?before.count:before.founder.market[key]
    const b=key==='count'?after.count:after.founder.market[key]
    if(a!==b&&[a,b].every(n=>Number.isSafeInteger(n)&&n>=0))changes.push(en?`${label} ${a} → ${b} profiles`:label+' '+a+' → '+b+' 家')
  }
  if(changes.length)return en
    ?item('Curated sample shift',changes.join(', ')+'. Counted per snapshot; undisclosed funding does not mean zero funding.')
    :item('精研样本变化',changes.join('，')+'。按各自快照统计，未披露金额不等于零融资。')
}
function evidence(before,after,technical,en=false){
  const key=x=>norm(technical?x.id:x.title)||link(x.url)
  const a=new Map(list(before).map(x=>[key(x),x]))
  const b=new Map(list(after).map(x=>[key(x),x]))
  const changes=[]
  const field=technical?'observation':'detail'
  const label=en?(technical?'Technical signal':'Market evidence'):(technical?'技术观察':'市场资料')
  for(const [id,v] of b){
    const old=a.get(id)
    if(!id||!display(v.title)||old&&!changed(old,v,['title','publisher','date','url',field]))continue
    changes.push(item(label+(en?(old?' updated':' added'):(old?'更新':'本次列入'))+' · '+display(v.title),
      [date(v.date),display(v[field],100)].filter(Boolean).join(' · ')||(en?'Verify primary source and applicability.':'请核对原文和适用范围。'),v.url))
  }
  for(const [id,v] of a)if(id&&!b.has(id)&&display(v.title))
    changes.push(item(label+(en?' omitted':'本次未列')+' · '+display(v.title),en?'Cited in the original report; review primary link if still relevant.':'此前报告引用了这条资料，可回看原始出处。',v.url))
  return changes
}
function routeChanges(a,b,en=false){
  const result=[]
  const paths=f=>new Map(list(f.paths).map(p=>[p.id,p]))
  const old=paths(a),current=paths(b)
  const order=f=>list(f.choices).find(x=>x.key==='fit')?.order
  const titles=(ids,map)=>Array.isArray(ids)?ids.map(id=>display(map.get(id)?.title||id,22)).join(' → '):''
  const prior=titles(order(a),old),next=titles(order(b),current)
  if(prior&&next&&prior!==next)result.push(en
    ?item('Recommended route order changed',`Previously ${prior}. Now ${next}. Re-verify pilot prerequisites.`)
    :item('建议路径排序调整','此前为 '+prior+'。本次为 '+next+'。请复核试点条件。'))
  for(const [id,p] of current){
    const was=old.get(id)
    const title=display(p.title)
    if(!title)continue
    if(!was)result.push(item((en?'Route added · ':'本次列入路径 · ')+title,display(p.offer)||(en?'Check delivery and acceptance terms.':'请核对交付和验收条件。')))
    else if(changed(was,p,['offer','stop','moveTo','tradeoff'])||
      values(was.milestones,['period','action','gate'])!==values(p.milestones,['period','action','gate'])){
      const gate=list(p.milestones).find((m,i)=>changed(list(was.milestones)[i],m,['period','action','gate']))
      const focus=gate?.gate||(changed(was,p,['stop','moveTo'])?p.stop:p.offer)
      result.push(item((en?'Route terms updated · ':'路径条件调整 · ')+title,(en?'Re-check deliverables and continuation gates. ':'请重新核对交付内容和继续条件。')+display(focus,90)))
    }
  }
  for(const [id,p] of old)if(!current.has(id))result.push(item((en?'Route omitted · ':'本次未列路径 · ')+display(p.title),en?'Compare against your original pilot gates before switching.':'请对照此前的试点条件再决定是否切换。'))
  return result
}

export function researchDiff(before,after,en=false){
  const skip=summary=>({comparable:false,summary,items:[]})
  const a=before?.founder,b=after?.founder
  if(!a?.context||!b?.context||!a.market||!b.market||[a,b].some(f=>f.version!==1))
    return skip(en?'Missing comparable strategy snapshot. Keep your original report and inspect the new run separately.':'报告缺少可比的创业研究快照，请保留原报告并单独查看本次结果。')
  if(!norm(before.query)||norm(before.query)!==norm(after.query))return skip(en?'Prompts differ or are missing — cannot compare directly.':'两次问题不同或缺失，不能直接比较。')
  if(!norm(a.context.task)||changed(a.context,b.context,['task'])||a.context.ready===false||b.context.ready===false)
    return skip(en?'Workflow tasks differ or are incomplete — clarify the exact task first.':'任务不同或尚未明确，请先确认要比较的具体任务。')
  if(changed(before,after,['subject','sector','scope'])||changed(a.market,b.market,['scope'])||
    (a.context.buyerKnown&&b.context.buyerKnown&&changed(a.context,b.context,['buyer']))||
    typeof before.scope!=='string'||typeof after.scope!=='string')
    return skip(en?'Subject, sector or search scope changed — cannot compare directly.':'研究对象、领域或检索范围不一致，不能直接比较。')
  const old=candidates(before),current=candidates(after)
  if(!old||!current)return skip(en?'Candidate identifiers are missing or duplicated — unable to pair reliably.':'候选标识缺失或重复，无法可靠配对。')

  const added=[],removed=[],funding=[],profiles=[]
  for(const [id,m] of current){
    const previous=old.get(id),c=m.company
    if(!previous){
      added.push(item((en?'Newly matched · ':'本次入选 · ')+display(c.name),en?'Not in the original candidate set. Verify whether its target buyer and workflow match yours.':'此前未在候选名单中。请核对其客户和任务是否与你的需求相符。',c.source))
      continue
    }
    const prev=previous.company
    if((amount(prev)||amount(c))&&(amount(prev)!==amount(c)||changed(prev,c,['announced','round','fundingUrl']))){
      const detail=en
        ?(round(prev,true)===round(c,true)?`Citation updated: ${round(c,true)}`:`${round(prev,true)} → ${round(c,true)}`)+'. Compares single historical rounds only; missing amounts do not mean zero funding.'
        :(round(prev)===round(c)?'引用来源调整，记录为 '+round(c):round(prev)+' → '+round(c))+'。只比较报告列出的历史单轮记录，缺少金额不代表零融资。'
      funding.push(item(display(c.name)+(en?' · Funding record change':' · 历史融资记录变动'),detail,amount(c)?c.fundingUrl:prev.fundingUrl))
    }
    const edit=profile(previous,m,en)
    if(edit)profiles.push(edit)
  }
  for(const [id,m] of old)if(!current.has(id))
    removed.push(item((en?'No longer matched · ':'本次未入选 · ')+display(m.company.name),en?'Listed in the original report. Review its primary source to check scope or ranking changes.':'上次报告曾列为候选。可以回看原资料，核对范围与排序。',m.company.source))

  const counts=sample(before,after,en)
  const signals=evidence(a.market.signals,b.market.signals,false,en)
  const trends=evidence(a.trends,b.trends,true,en)
  const routes=routeChanges(a,b,en)
  // Reserve room for each kind of change before adding more examples.
  const groups=[added,removed,funding,profiles,counts?[counts]:[],signals,routes,trends]
  const items=[]
  for(let i=0;items.length<8&&groups.some(g=>i<g.length);i++)
    for(const group of groups)if(group[i]&&items.length<8)items.push(group[i])
  const total=groups.reduce((sum,g)=>sum+g.length,0)
  const summary=en
    ?(total
      ?`Compared with the original snapshot: ${added.length} newly matched, ${removed.length} no longer listed, ${funding.length} funding record change(s), ${profiles.length} profile update(s), ${Number(!!counts)+signals.length} market sample/evidence shift(s), ${routes.length} route change(s), and ${trends.length} technical signal update(s). `
        +(total>items.length?`Showing 8 of ${total} changes. `:'')
        +'Candidate churn does not imply incorporation or shutdown, nor do profile edits prove market growth.'
      :'No verifiable changes across candidates, historical funding rounds, profiles, routes or technical signals between the two snapshots.')
    :(total?
      '与上次名单相比，'+added.length+' 家新入选，'+removed.length+' 家未再入选。历史融资记录变动 '+funding.length+
      ' 家，候选资料变动 '+profiles.length+' 家，市场样本及资料 '+(Number(!!counts)+signals.length)+
      ' 项，路径建议 '+routes.length+' 项，技术观察 '+trends.length+' 项。'+
      (total>items.length?'共 '+total+' 项，列出其中 8 项。':'')+
      '名单进出不能说明公司成立或停业，资料变化也不能证明市场增长。':
      '两份报告的候选名单、历史融资、资料、路径和技术观察未见可核对的变化。结果仅限两次快照。')
  return {comparable:true,summary,items}
}
