import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'

// A directory can be activated separately from the core snapshot. Always pin
// visibility to that exact release, never to status labels from the public API.
export function inactiveProfiles(directory, file){
  const result=new Map()
  if(directory==null)return result // Legacy core-only deployment.
  assert(directory.revision,'Missing directory revision')
  // A weekly data-only update can precede the next directory activation.
  // A pin must be an independently verified local release, never a URL.
  if(file===undefined){
    const pinned=typeof directory.revision==='string'&&/^gs-[0-9a-f]{14}$/.test(directory.revision)
      ?'.local/scale/published/'+directory.revision+'.sqlite':null
    file=pinned&&existsSync(pinned)?pinned:'exports/directory.sqlite'
  }
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    const meta=db.prepare('SELECT version,stats FROM directory_meta WHERE id=1').get()
    assert.equal(meta?.version,directory.revision,'Directory snapshot differs from live revision')
    assert.equal(JSON.parse(meta.stats).revision,meta.version,'Directory metadata mismatch')
    const rows=db.prepare("SELECT slug,checked,links FROM directory_profiles WHERE version=? AND id=slug AND status='Inactive'").all(meta.version)
    for(const {slug,checked,links} of rows){
      const yc=JSON.parse(links).find(link=>link?.kind==='yc'&&/^https:\/\/www\.ycombinator\.com\/companies\/.+/.test(link.source))
      result.set(slug,{status:'Inactive',checked,source:yc?.source??null})
    }
  }finally{db.close()}
  return result
}

export function auditPeers(db,companies,stats,directoryFile){
  const inactive=inactiveProfiles(stats.directory,directoryFile)
  const raw=new Map()
  for(const {slug,matches} of db.prepare('SELECT slug,matches FROM companies LEFT JOIN suggested_peers USING(domain)').all()){
    assert(matches,slug+' missing peer evidence')
    const peers=JSON.parse(matches)
    assert(Array.isArray(peers),slug+' invalid peer evidence')
    if(peers.length)raw.set(slug,peers)
  }
  // Health counts the unfiltered editorial table. Public profiles must omit
  // both outgoing and incoming suggestions for inactive companies.
  assert.equal(raw.size,stats.peerProfiles,'Raw peer profiles')
  const visible=new Map()
  for(const [slug,peers] of raw){
    if(inactive.has(slug))continue
    const allowed=peers.filter(p=>!inactive.has(p.slug))
    if(allowed.length)visible.set(slug,allowed)
  }
  assert.equal(companies.filter(c=>c.peers.length).length,visible.size,'Visible peer profiles')
  for(const company of companies){
    assert.deepEqual(company.inactiveListing,inactive.get(company.slug),company.slug+' inactive evidence')
    assert.deepEqual(company.peers,visible.get(company.slug)??[],company.slug+' peers')
  }
  return {raw:raw.size,visible:visible.size,inactive:inactive.size}
}

async function audit(base='https://global-startup.org',directoryFile){
  const db=new DatabaseSync('exports/venturescope.sqlite',{readOnly:true})
  try{
    const get=async name=>{
      const res=await fetch(base+'/venturescope/api/'+name,{signal:AbortSignal.timeout(30000),headers:{'X-GS-Verification':'public-check'}})
      assert.equal(res.status,200)
      return res.json()
    }
    const [{companies},{leads,reviews},stats]=await Promise.all(['companies','incubators','health'].map(get))
    assert.equal(companies.length,stats.companies)
    assert.equal(leads.length,stats.leads)
    assert.equal(reviews.length,stats.reviews)
    const peerAudit=auditPeers(db,companies,stats,directoryFile)
    assert.equal(companies.filter(c=>c.facts.some(f=>f.kind==='team')).length,stats.teams)
    assert.equal(companies.filter(c=>c.facts.some(f=>f.kind==='valuation')).length,stats.valuations)
    assert.equal(companies.flatMap(c=>c.cohorts).length,stats.memberships)
    const lookup=new Map(companies.map(c=>[c.slug,c]))
    assert.equal(lookup.size,companies.length,'Duplicate company slug')
    const memberships=db.prepare('SELECT program,year,batch,region,source,proof,aiBasis FROM memberships WHERE domain=?')
    const event=db.prepare('SELECT date,text,url FROM events WHERE domain=? ORDER BY date DESC')
    const facts=db.prepare("SELECT kind,value, NULLIF(as_of,'') AS date,detail,source,checked FROM company_facts WHERE domain=?")
    const sort=items=>items.map(x=>JSON.stringify(x,Object.keys(x).sort())).sort()
    for(const {domain,added,...record} of db.prepare('SELECT * FROM companies').all()) {
      const found=lookup.get(record.slug)
      assert(found,record.slug)
      if(record.origin==='curated')for(const [key,value] of Object.entries(record))assert.equal(found[key],value,record.slug+' '+key)
      assert.deepEqual(sort(found.cohorts),sort(memberships.all(domain)),record.slug)
      assert.deepEqual(sort(found.facts),sort(facts.all(domain)),record.slug+' facts')
      const expected=event.all(domain).map(e=>({...e}))
      assert.deepEqual(found.event,expected[0]??null,record.slug)
      assert.deepEqual(found.events,expected,record.slug+' all events')
    }
    assert.deepEqual(sort(leads),sort(db.prepare('SELECT * FROM incubator_leads').all()))
    assert.deepEqual(sort(reviews.map(r=>({...r,programs:JSON.stringify(r.programs)}))),sort(db.prepare('SELECT * FROM incubator_reviews').all()))
    console.log('Verified profiles, enrollments, latest news, financial and team evidence, peer suggestions and institution reviews against SQLite',peerAudit,stats.companies,stats.directory?.revision)
  }finally{db.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await audit(process.argv[2],process.argv[3])
