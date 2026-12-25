import type { Company } from './types.ts'

const programs:[string,RegExp,RegExp][]=[
  ['YC', /\byc\b|Y\s*Combinator/i, /^Y Combinator/],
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

export function selectPool(query:string,companies:Company[],focus?:string) {
  const pool=companies.filter(c=>
    (!c.cohorts?.length || c.cohorts.some(m=>m.aiBasis==='product')) &&
    (c.slug===focus || !/停止运营|停止服务|停止提供(?:托管)?服务|停运|关停|终止运营/.test(c.event?.text||'')))
  const requested = focus?[]:programs.filter(([,pattern])=>pattern.test(query))
  if(/speedrun/i.test(query)) {
    const i=requested.findIndex(([label])=>label==='a16z')
    if(i>=0)requested[i]=['a16z speedrun',/speedrun/i,/^a16z speedrun$/]
  }
  const searchCohort = requested.length>0||/孵化|加速器|入选|入营|入围|cohorts?|accelerator/i.test(query)
  if(!searchCohort || focus) return {pool,scope:''}
  const years=[...new Set(query.match(/202[456]/g)?.map(Number) || [])]
  if(years.includes(2024)&&years.includes(2026)&&/2024\s*年?\s*[-~至到–—]\s*2026/.test(query)&&!years.includes(2025))years.splice(1,0,2025)
  const regions=areas.filter(([,pattern])=>pattern.test(query)).map(([area])=>area)
  const scope=[...requested.map(([label])=>label),...regions, ...years].join(' / ')||'孵化器与加速器'
  const filtered=pool.filter(c=>c.cohorts?.some(m=>m.aiBasis==='product'&&
      (!requested.length||requested.some(([, ,pattern])=>pattern.test(m.program)))&&
      (!years.length||years.includes(m.year))&&(!regions.length||regions.includes(m.region))))
  return {pool:filtered,scope}
}
