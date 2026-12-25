import type { Company } from './types.ts'

export function domain(site: string) {
  return new URL(site).hostname.toLowerCase().replace(/^www\./, '')
}
export function nameKey(name:string) {
  return name.normalize('NFKC').toLowerCase().replace(/\s+(inc\.?|ltd\.?|limited|corp\.?|llc)$/u, '').replace(/[^\p{L}\p{N}]+/gu,'')
}

export function unique<T extends Pick<Company,'slug'|'website'|'name'>>(records:T[]): T[] {
  const sites = new Set<string>(), slugs = new Set<string>(), names = new Set<string>()
  return records.filter(c => {
    // Anysphere is represented by Cursor. Swiss AI is a research initiative.
    if (['wd-q135683783','wd-q136155476'].includes(c.slug)) return false
    const host = domain(c.website), name = nameKey(c.name)
    if (!name || sites.has(host) || slugs.has(c.slug) || names.has(name)) return false
    sites.add(host)
    slugs.add(c.slug)
    names.add(name)
    return true
  })
}

// Only the editorial import may promote a candidate to a reviewed profile.
// "checked" records a source check. It is not the date of a financing event.
export const importDiscovered = `INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
 SELECT json_extract(value,'$.slug'), json_extract(value,'$.name'), json_extract(value,'$.website'),
 json_extract(value,'$.domain'), json_extract(value,'$.summary'), json_extract(value,'$.sector'),
 json_extract(value,'$.source'), 'wikidata', CURRENT_DATE FROM json_each(?) WHERE true
 ON CONFLICT(domain) DO UPDATE SET name=excluded.name, website=excluded.website, summary=excluded.summary,
 sector=excluded.sector, checked=excluded.checked
 WHERE companies.origin='wikidata' AND companies.slug=excluded.slug
 ON CONFLICT(slug) DO NOTHING`

export async function refresh(db:D1Database, rows:Company[]) {
  if (!rows.length) throw new Error('No rows')
  const old = (await db.prepare('SELECT slug,domain,name FROM companies').all<{slug:string,domain:string,name:string}>()).results
  const hosts = new Map(old.map(c=>[c.domain,c.slug]))
  const names = new Map(old.map(c=>[nameKey(c.name),c.slug]))
  const slugs = new Map(old.map(c=>[c.slug,c.domain]))
  const ready = unique(rows).map(c=>({...c,domain:domain(c.website)})).filter(c=>
    (!names.has(nameKey(c.name)) || names.get(nameKey(c.name))===c.slug) &&
    (!hosts.has(c.domain) || hosts.get(c.domain)===c.slug) &&
    (!slugs.has(c.slug) || slugs.get(c.slug)===c.domain))
  const added = ready.filter(c=>!hosts.has(c.domain)).length
  const batch = []
  for(let i=0; i<ready.length; i+=50)
    batch.push(db.prepare(importDiscovered).bind(JSON.stringify(ready.slice(i,i+50))))
  batch.push(db.prepare("INSERT INTO syncs(state,seen,added) VALUES ('ok',?,?)").bind(rows.length,added))
  await db.batch(batch)
  return {seen:rows.length, added}
}

export async function catalog(db:D1Database): Promise<Company[]> {
  const data = await db.prepare(`SELECT c.slug,c.name,c.website,c.summary,c.sector,c.source,c.backer,c.funding,
    c.round,c.announced,c.fundingUrl,c.origin,c.checked,
    (SELECT json_group_array(json_object('date',e.date,'text',e.text,'url',e.url))
      FROM events e WHERE e.domain=c.domain) AS eventsJson,
    (SELECT json_group_array(json_object('kind',f.kind,'value',f.value,'date',NULLIF(f.as_of,''),
      'detail',f.detail,'source',f.source,'checked',f.checked))
      FROM company_facts f WHERE f.domain=c.domain) AS factsJson,
    COALESCE((SELECT matches FROM suggested_peers p WHERE p.domain=c.domain),'[]') AS peersJson,
    (SELECT json_group_array(json_object('program',m.program,'region',m.region,'year',m.year,
      'batch',m.batch,'source',m.source,'proof',m.proof,'aiBasis',m.aiBasis))
      FROM memberships m WHERE m.domain=c.domain) AS groupsJson FROM companies c
    ORDER BY c.origin, c.announced DESC, c.name COLLATE NOCASE`)
    .all<Company & {groupsJson:string,factsJson:string,peersJson:string,eventsJson:string}>()
  return data.results.map(({groupsJson,factsJson,peersJson,eventsJson,...c})=>{
    const events:NonNullable<Company['events']>=JSON.parse(eventsJson)
    events.sort((a,b)=>b.date.localeCompare(a.date))
    return {...c,cohorts:JSON.parse(groupsJson),facts:JSON.parse(factsJson),peers:JSON.parse(peersJson),events,event:events[0]??null}
  })
}
