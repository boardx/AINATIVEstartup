// CC0 entity statements only. This is a discovery queue, not evidence of
// program activity, cohort dates, geographic reach, or company participation.
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const file = new URL('../data/incubators.json', import.meta.url)
const query = `SELECT DISTINCT ?item ?itemLabel ?base ?website ?countryLabel ?hqCountryLabel WHERE {
  VALUES ?base { wd:Q1132207 wd:Q4086495 }
  ?item wdt:P31 ?base .
  # The accelerator tag on COVAX refers to vaccine access.
  FILTER (?item != wd:Q99360983)
  FILTER NOT EXISTS { ?item wdt:P576 ?dissolution }
  OPTIONAL { ?item wdt:P856 ?website }
  OPTIONAL { ?item wdt:P17 ?country }
  OPTIONAL { ?item wdt:P159/wdt:P17 ?hqCountry }
  SERVICE wikibase:label {
    bd:serviceParam wikibase:language "en,mul,zh,es,pt,fr,de,it,ja,ko,ar,ru,uk,he,hi,nl,pl,sv,no,da,fi,ca,cs,tr,id,vi,ro,th,et,fa,el,hu,bn,bg,lt,lv,sk,sl,ms,ta,hr,sr,ur,ka,uz,sw".
  }
}`

const entity = raw => /^https?:\/\/www\.wikidata\.org\/entity\/(Q[1-9]\d*)$/.exec(raw)?.[1]
const label = raw => {
  const s = raw?.trim()
  return !s || s.length > 220 || /^Q\d+$/.test(s) || /[\p{Cc}\p{Cf}<>]|https?:\/\//iu.test(s) ? null : s
}
function official(raw) {
  if (!raw || raw.length > 400 || !/^https?:\/\//i.test(raw)) return null
  try {
    const site = new URL(raw)
    if (site.username || site.password || site.port || !/^(?:[a-z0-9-]+\.)+[a-z]{2,24}$/.test(site.hostname)) return null
    if (/(?:^|\.)(?:local|localhost|test|internal|invalid|example|example\.com|example\.net|example\.org|t\.co|bit\.ly|onion)$/.test(site.hostname)) return null
    return site.href
  } catch { return null }
}

function normalize(rows) {
  const candidates = new Map()
  for (const row of rows) {
    const id = entity(row.item?.value)
    const type = entity(row.base?.value)
    const name = label(row.itemLabel?.value)
    if (!id || !name || !['Q1132207','Q4086495'].includes(type)) continue
    const entry = candidates.get(id) || {id, name, sites:new Set(), countries:new Set(), hq:new Set(), kind:'incubator'}
    // Some entities have both types. Use the more specific classification.
    if (type==='Q4086495') entry.kind='accelerator'
    const site = official(row.website?.value)
    if (site) entry.sites.add(site)
    const country = label(row.countryLabel?.value)
    const hq = label(row.hqCountryLabel?.value)
    if (country) entry.countries.add(country)
    if (hq) entry.hq.add(hq)
    candidates.set(id,entry)
  }
  const list = [...candidates.values()].map(({id,name,sites,countries,hq,kind})=>{
    const list = [...sites].sort()
    const website = list.find(url=>url.startsWith('https://')) || list[0] || null
    const choices = countries.size ? countries : hq
    const country = choices.size===1 ? [...choices][0] : null
    return {id,name,website,source:'https://www.wikidata.org/wiki/'+id,country,kind}
  })
  // Group repeat entries for the same program, including alternate campuses.
  // Different programs may share a host institution but use separate pages.
  const seen = new Set()
  return list.sort((a,b)=>(a.website?.length ?? Infinity)-(b.website?.length ?? Infinity)
    || a.name.length-b.name.length || a.id.localeCompare(b.id)).filter(row=>{
      if (!row.website) return true
      const url = new URL(row.website)
      const site = url.hostname.replace(/^www\./,'')
      const path = site + url.pathname.replace(/\/$/,'')
      const key = JSON.stringify([site,row.country,row.name.toLowerCase()])
      if (seen.has(path) || seen.has(key)) return false
      seen.add(path)
      seen.add(key)
      return true
    }).sort((a,b)=>a.name.localeCompare(b.name,'en') || a.id.localeCompare(b.id))
}

async function discover() {
  const endpoint = new URL('https://query.wikidata.org/sparql')
  endpoint.searchParams.set('format','json')
  endpoint.searchParams.set('query',query)
  const response = await fetch(endpoint, {
    headers: { Accept: 'application/sparql-results+json', 'User-Agent':'GlobalStartupBot/1.0 (https://global-startup.org/)' },
    redirect:'error', signal:AbortSignal.timeout(65_000)
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error('Wikidata query failed with HTTP '+response.status)
  }
  let size = 0
  const chunks = []
  for await (const chunk of response.body) {
    size+=chunk.byteLength
    if (size>16_000_000) throw new Error('Wikidata response too large')
    chunks.push(chunk)
  }
  const rows = JSON.parse(Buffer.concat(chunks).toString('utf8')).results?.bindings
  assert(Array.isArray(rows) && rows.length, 'Empty Wikidata result')
  return normalize(rows)
}

const update = process.argv.includes('--update')
const data = update ? await discover() : JSON.parse(await readFile(file,'utf8'))
assert(data.length>0 && new Set(data.map(item=>item.id)).size===data.length)
for (const row of data) {
  assert(/^Q[1-9]\d*$/.test(row.id) && row.source==='https://www.wikidata.org/wiki/'+row.id)
  assert(['incubator','accelerator'].includes(row.kind))
  assert(row.name && label(row.name)===row.name)
  assert(!row.country || label(row.country)===row.country)
  assert(row.website===null || official(row.website)===row.website)
}
if (update) await writeFile(file,JSON.stringify(data,null,2)+'\n')
console.log({updated:update, prospects:data.length, accelerators:data.filter(x=>x.kind==='accelerator').length,
  withWebsite:data.filter(x=>x.website).length, countries:new Set(data.map(x=>x.country).filter(Boolean)).size})
