// Describe the saved evidence only. Viewing or exporting a brief never
// refreshes its sources, and the device clock must not change this summary.
function stamp(value){
  if(typeof value!=='string')return null
  const iso=/^((?!0000)\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/.exec(value)
  if(!iso)return null
  // Date.parse can roll a nonexistent calendar day into the next month.
  const day=new Date(iso[1])
  if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==iso[1])return null
  const ms=Date.parse(value)
  if(!Number.isFinite(ms))return null
  const utc=new Date(ms).toISOString()
  if(!/^\d{4}-/.test(utc))return null
  return {day:utc.slice(0,10),instant:value.length===10?null:ms}
}

// Match the preview's source counting convention. Neither fragments nor
// tracking parameters make another citation to the same page independent.
function sourceKey(value){
  if(typeof value!=='string'||!/^https:\/\/[^/]/i.test(value)||/[\s<>\\\p{Cc}\p{Cf}]/u.test(value))return null
  try{
    const url=new URL(value)
    if(!url.hostname.includes('.')||url.username||url.password||url.port)return null
    for(const key of url.searchParams.keys())if(/token|secret|password|session|email|signature|api[-_]?key/i.test(key))return null
    return url.origin+url.pathname.replace(/\/+$/,'')
  }catch{return null}
}

export function proofFacts(report){
  const when=stamp(report?.time)
  const rows=Array.isArray(report?.matches)?report.matches:[]
  const pages=new Set()
  let first=null,last=null,duplicates=0,invalidLinks=0,unknownDates=0,futureDates=0
  for(const row of rows){
    const link=sourceKey(row?.source)
    if(!link)invalidLinks++
    else if(pages.has(link))duplicates++
    else pages.add(link)
    const checked=stamp(row?.checked)
    if(!checked){unknownDates++;continue}
    if(when&&(checked.day>when.day||
      (checked.instant!==null&&when.instant!==null&&checked.instant>when.instant))){
      futureDates++
      continue
    }
    if(first===null||checked.day<first)first=checked.day
    if(last===null||checked.day>last)last=checked.day
  }
  return {generated:when?.day??null,first,last,rows:rows.length,links:pages.size,duplicates,invalidLinks,unknownDates,futureDates}
}

export function proofText(report,english=false){
  const {generated,first,last,rows,links,duplicates,invalidLinks,unknownDates,futureDates}=proofFacts(report)
  const t=(zh,en)=>english?en:zh
  const issued=generated?t(`简报生成日 ${generated}（UTC）`,`Brief generated ${generated} (UTC)`):
    t('简报生成日未知','Brief generation date unknown')
  if(!rows)return [issued,t('未保存来源记录，无法核对资料日期。请另行查阅原始资料。','No source records are available to date the evidence. Check the original material.')]
  const range=first===last?first:first+t(' 至 ',' to ')+last
  const summary=[
    [issued,t(`${rows} 条记录`,`${rows} record${rows===1?'':'s'}`),
      t(`${links} 个不同来源链接`,`${links} distinct source link${links===1?'':'s'}`)].join(' · '),
    range?t('资料核对日（UTC） '+range,'Source checks (UTC) '+range):t('无可确认的资料核对日','No confirmed source check dates')
  ]
  const issues=[]
  if(unknownDates)issues.push(t(`${unknownDates} 条核对日缺失或无效`,`Missing or invalid check dates (${unknownDates})`))
  if(futureDates)issues.push(t(`${futureDates} 条核对时间晚于简报生成时间，已排除`,`Checks after generation excluded (${futureDates})`))
  if(invalidLinks)issues.push(t(`${invalidLinks} 条缺少可用链接`,`Missing or invalid links (${invalidLinks})`))
  if(duplicates)issues.push(t(`重复引用 ${duplicates} 次，不能相互印证`,`Repeated citations do not corroborate each other (${duplicates})`))
  if(issues.length)summary.push(issues.join(' · '))
  if(!generated)summary.push(t('无法确认核对时间与生成时间的先后，请复核原始资料。','The dates cannot be compared with the generation time. Recheck the original sources.'))
  else if(first&&first<generated)summary.push(t('部分资料在简报生成日前核对，决策前请确认来源有无更新。','Some checks predate the brief. Review the original sources for changes before deciding.'))
  else summary.push(t('资料可能已更新，决策前请复核原始来源。','Sources may have changed. Recheck the originals before deciding.'))
  return summary
}
