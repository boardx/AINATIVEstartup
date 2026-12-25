import {DatabaseSync} from 'node:sqlite'
import {strict as assert} from 'node:assert'
const base=process.argv[2]||'https://global-startup.org'
const db=new DatabaseSync('exports/venturescope.sqlite',{readOnly:true})
const get=async name=>{
  const res=await fetch(base+'/venturescope/api/'+name,{signal:AbortSignal.timeout(30000)})
  assert.equal(res.status,200)
  return res.json()
}
const [{companies},{leads,reviews},stats]=await Promise.all(['companies','incubators','health'].map(get))
assert.equal(companies.length,stats.companies)
assert.equal(leads.length,stats.leads)
assert.equal(reviews.length,stats.reviews)
assert.equal(companies.filter(c=>c.peers.length).length,stats.peerProfiles)
assert.equal(companies.filter(c=>c.facts.some(f=>f.kind==='team')).length,stats.teams)
assert.equal(companies.filter(c=>c.facts.some(f=>f.kind==='valuation')).length,stats.valuations)
assert.equal(companies.flatMap(c=>c.cohorts).length,stats.memberships)
const lookup=new Map(companies.map(c=>[c.slug,c]))
const memberships=db.prepare('SELECT program,year,batch,region,source,proof,aiBasis FROM memberships WHERE domain=?')
const event=db.prepare('SELECT date,text,url FROM events WHERE domain=? ORDER BY date DESC')
const facts=db.prepare("SELECT kind,value, NULLIF(as_of,'') AS date,detail,source,checked FROM company_facts WHERE domain=?")
const peers=db.prepare("SELECT matches FROM suggested_peers WHERE domain=?")
const sort=items=>items.map(x=>JSON.stringify(x,Object.keys(x).sort())).sort()
for(const {domain,added,...record} of db.prepare('SELECT * FROM companies').all()) {
  const found=lookup.get(record.slug)
  assert(found,record.slug)
  if(record.origin==='curated')for(const [key,value] of Object.entries(record))assert.equal(found[key],value,record.slug+' '+key)
  assert.deepEqual(sort(found.cohorts),sort(memberships.all(domain)),record.slug)
  assert.deepEqual(sort(found.facts),sort(facts.all(domain)),record.slug+' facts')
  assert.deepEqual(found.peers,JSON.parse(peers.get(domain).matches),record.slug+' peers')
  const expected=event.all(domain).map(e=>({...e}))
  assert.deepEqual(found.event,expected[0]??null,record.slug)
  assert.deepEqual(found.events,expected,record.slug+' all events')
}
assert.deepEqual(sort(leads),sort(db.prepare('SELECT * FROM incubator_leads').all()))
assert.deepEqual(sort(reviews.map(r=>({...r,programs:JSON.stringify(r.programs)}))),sort(db.prepare('SELECT * FROM incubator_reviews').all()))
db.close()
console.log('Verified profiles, enrollments, latest news, financial and team evidence, peer suggestions and institution reviews against SQLite',stats)
