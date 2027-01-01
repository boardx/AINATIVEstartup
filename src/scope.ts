import type { Company } from './types.ts'

const programs:[string,RegExp,RegExp][]=[
  ['YC', /\byc(?:\b|(?=20\d\d|[wpsfx]\d\d\b))|Y\s*Combinator/i, /^Y Combinator/],
  ['a16z', /a\s*1\s*6\s*z|安德森·霍洛维茨|speedrun/i, /^a16z /],
  ['Google', /Google for Startups|谷歌加速器|Google\s*(?:孵化|加速)/i, /^Google for Startups/],
  ['AWS', /AWS\s*(?:Gen|加速|孵化)|亚马逊加速器/i, /AWS/],
  ['Techstars', /Techstars/i, /Techstars/],
  ['奇绩创坛', /奇绩|MiraclePlus/i, /MiraclePlus/],
  ['Antler', /\bAntler\b/i, /Antler/],
  ['EIC', /\bEIC\b/i, /^EIC /],
  ['Berkeley SkyDeck', /SkyDeck/i, /SkyDeck/],
]
const areas:[string,RegExp][]=[
  ['欧洲',/欧洲|European?/i],['北美',/北美|North Americ/i],['拉丁美洲',/拉美|拉丁美洲|Latin America/i],
  ['中东与北非',/中东|北非|MENA/i],['非洲',/非洲|African?/i],['大洋洲',/大洋洲|Oceania/i],['亚洲',/亚洲|Asian?/i],
]

// A founder may specify an admission year and a different business horizon.
// Mask the latter before extracting both seasons and years, and keep the
// literal year on uncertainty (an unavailable cohort must not broaden results).
function enrollmentText(query:string){
  const text=query.normalize('NFKC')
    .replace(/(?:孵化器|加速器)的?(?:研究|投资|采购|运营)?(?:负责人|主管|经理|总监)|\baccelerator (?:research |investment |operations )?(?:leads?|heads?|directors?|managers?)\b/gi,' ')
  const dates=/(?<!\d)(?:\b(?:winter|spring|summer|fall|autumn)\s+)?20\d\d(?!\d)(?:\s*年(?:[春夏秋冬]季?)?)?(?:\s*(?:[-~至到–—]|to)\s*20\d\d(?!\d)(?:\s*年)?)?/gi
  return text.replace(dates,(date,index)=>{
    const left=text.slice(0,index).trimEnd()
    const right=text.slice(index+date.length).trimStart()
    if(/^(?:(?:计划)?(?:入选|入营|入围)|孵化|批次|届|cohorts?\b|batch(?:es)?\b|intake\b)/i.test(right)||
      /(?:入营|批次|入选|\b(?:class of|batch|cohort))$/i.test(left))return date
    // Also preserve "YC 2025 revenue" and "YC 2024 至 2026 年底".
    if(programs.some(([,pattern])=>{
      const program=left.match(pattern)
      return program&&left.endsWith(program[0])
    }))return date
    const deadline=/(?:截至|截止到?|目标(?:是|为)?[在到]?|计划[在于]?|希望在|要在|力争|实现|做到|\b(?:as of|by(?: the end of)?|(?:plan(?:ning)?|target|goal) for|(?:launch|release|revenue|arr) in)|\$[\d.]+\s*(?:m|k|million)? in)$/i.test(left)
    const business=/^(?:底|末|初|全年|年底|的?(?:收入|营收|创收|盈利|回款|实现|赚|做到|达到|计划|目标收入)|[\d.]+\s*[万亿]?\s*(?:美元|美金|元)|(?:revenue|arr|mrr|sales target|launch|budget|goals?|targets?)\b)/i.test(right)
    return deadline||business?' ':date
  })
}

// A product name such as Galaxy S25 is not by itself a request for YC companies.
export function requestedBatches(query:string) {
  query=query.normalize('NFKC')
  const codes=new Set<string>()
  const named=programs[0][1].test(query)||/批次|入营|\bbatch(?:es)?\b/i.test(query)
  // A restriction can label a list ("only from W24 and S24") without
  // spelling out YC. Keep that context local to the list, not every number.
  const list=/\b(?:yc)?[wpsfx]\d{2}\b(?:\s*(?:[,、&+/]|and|or|和|或|与|及)\s*(?:yc)?[wpsfx]\d{2}\b)*/gi
  for(const group of query.matchAll(list)){
    const before=query.slice(0,group.index).trimEnd()
    const after=query.slice(group.index+group[0].length).trimStart()
    const limited=/\b(?:only(?: from| in)?|limited to|restricted to|exclusively from|cohorts?)(?: the)?[:\s]*$/i.test(before)||
      /(?:(?:仅|只)(?:限于?|从|选|看|要|考虑|比较|对比)|限定[为在]?|限制在|限于)[:\s]*$/.test(before)||
      /^(?:only\b(?!\s+(?:from|in)\b)|cohorts?\b|限定|为限)/i.test(after)
    if(!named&&!limited)continue
    if(/(?:\b(?:galaxy|samsung|model|phone)|型号|三星|手机)[\s-]*$/i.test(before)||/^(?:ultra|plus|phone|smartphone)\b/i.test(after))continue
    for(const m of group[0].matchAll(/(?:yc)?([wpsfx]\d{2})/gi))
      codes.add(m[1].toUpperCase().replace(/^X/,'P'))
  }
  if(named) {
    const seasons:Record<string,string>={winter:'W',spring:'P',summer:'S',fall:'F',autumn:'F',冬:'W',春:'P',夏:'S',秋:'F'}
    for(const m of query.matchAll(/\b(winter|spring|summer|fall|autumn)\s+20(\d{2})\b/gi))
      codes.add(seasons[m[1].toLowerCase()]+m[2])
    for(const m of query.matchAll(/20(\d{2})\s*年?\s*([冬春夏秋])/g))codes.add(seasons[m[2]]+m[1])
  }
  for(const m of query.matchAll(/\bSR(\d{3})\b/gi))codes.add('SR'+m[1])
  return [...codes]
}

export function selectPool(query:string,companies:Company[],focus?:string) {
  const pool=companies.filter(c=>
    !c.currentListing && !c.inactiveListing &&
    (!c.cohorts?.length || c.cohorts.some(m=>m.aiBasis==='product')) &&
    (c.slug===focus || !/停止运营|停止服务|停止提供(?:托管)?服务|停运|关停|终止运营/.test(c.event?.text||'')))
  if(focus)return {pool,scope:''}
  query=enrollmentText(query)
  const batches=requestedBatches(query)
  const requested=programs.filter(([,pattern])=>pattern.test(query))
  if(!requested.length&&batches.some(code=>!code.startsWith('SR')))requested.push(programs[0])
  if(/speedrun/i.test(query)||batches.some(code=>code.startsWith('SR'))) {
    const i=requested.findIndex(([label])=>label==='a16z')
    requested[i<0?requested.length:i]=['a16z speedrun',/speedrun/i,/^a16z speedrun$/]
  }
  // A distribution channel is not an enrollment filter. Keep explicit
  // programme names, batches and any other cohort language in the query.
  const scopeText=query.replace(/(?:接入|卖给|面向|服务于?|嵌入|通过)(?:创业)?(?:孵化器|加速器)(?!里|中|的(?:项目|企业|公司|团队))|(?:与|跟|和)(?:创业)?(?:孵化器|加速器)(?:联合|合作)|(?:孵化器|加速器)(?:渠道|合作伙伴)|\b(?:partner(?:ing)? with|integrate(?:d)? (?:with|into)|sell(?:ing)? to|embed(?:ded)? in|through|via)\s+(?:startup\s+)?(?:accelerators?|incubators?)\b|\b(?:accelerator|incubator)\s+(?:partners?|channels?|operators?)\b/gi,'')
  const searchCohort = requested.length>0||/孵化|加速器|入选|入营|入围|cohorts?|accelerator/i.test(scopeText)
  if(!searchCohort) return {pool,scope:''}
  const years=[...new Set(query.match(/(?<!\d)20\d\d(?!\d)/g)?.map(Number) || [])]
  if(years.includes(2024)&&years.includes(2026)&&/2024\s*年?\s*[-~至到–—]\s*2026/.test(query)&&!years.includes(2025))years.splice(1,0,2025)
  const regions=areas.filter(([,pattern])=>pattern.test(query)).map(([area])=>area)
  const scope=[...requested.map(([label])=>label),...regions,...years,...batches].join(' / ')||'孵化器与加速器'
  // All constraints must refer to the same enrollment. Hide unrelated cohorts
  // from the result so that the cited evidence also obeys the requested scope.
  const filtered=pool.flatMap(c=>{
    const cohorts=c.cohorts?.filter(m=>m.aiBasis==='product'&&
      (!requested.length||requested.some(([, ,pattern])=>pattern.test(m.program)))&&
      (!batches.length||batches.includes(m.batch.toUpperCase().replace(/^X(?=\d{2}$)/,'P')))&&
      (!years.length||years.includes(m.year))&&(!regions.length||regions.includes(m.region)))
    return cohorts?.length?[{...c,cohorts}]:[]
  })
  return {pool:filtered,scope}
}
