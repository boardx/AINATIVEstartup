// One anonymous QA list and public GETs. No account or analysis requests.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
const origin=process.argv[2]||'http://127.0.0.1:8794'
const live=origin==='https://global-startup.org'
assert(live||origin==='http://127.0.0.1:8794')
const stats=JSON.parse(readFileSync('exports/directory-stats.json'))
const path='.local/iterations/'+(live?'prod':'local')
const headers={'X-GS-Verification':'public-check',Origin:origin,'Content-Type':'application/json'}
async function read(route,body){
  const res=await fetch(origin+'/venturescope/api/'+route,{method:body?'POST':'GET',redirect:'error',headers,
    signal:AbortSignal.timeout(26000),cache:'no-store',body:body?JSON.stringify(body):undefined})
  assert.equal(res.status,200,route)
  return res.json()
}
const cases=['tally.so','https://itunes.apple.com/','lnkd.in','googleblog.blogspot.com',
    'https://github.com/','https://medium.com/','https://www.toma.so/','https://www.realroots.com/',
    'https://rivet.dev/','https://rivet.design/','Sidekick','Uthana','https://geospekter.com/']
const {rows,revision}=await read('match',{items:cases})
assert.equal(revision,stats.revision)
assert.deepEqual(rows.slice(0,4).map(r=>r.status),Array(4).fill('missing'))
assert.deepEqual(rows.slice(4,6).map(r=>r.candidates[0]?.name),['GitHub','Medium'])
assert.deepEqual(rows.slice(6,8).map(r=>r.alias?.id),['org-toma-com','org-therealroots-com'])
for(const i of [6,7])assert.equal(rows[i].candidates[0].website,rows[i].alias.website)
const rivet=rows[8].candidates[0]
assert.equal(rivet.id,'yc-28087')
assert.equal(rivet.links.find(l=>l.kind==='yc').batch,'W23')
const sr=rivet.links.find(l=>l.kind==='speedrun')
assert.equal(sr.batch,'SR002')
assert.equal(sr.identitySource,'https://rivet.dev/startups/')
assert.equal(rows[9].candidates[0].id,'yc-31013')
assert.equal(rows[9].candidates[0].links.some(l=>l.kind==='speedrun'),false)
assert.equal(rows[10].status,'ambiguous')
assert(rows[10].candidates.some(r=>r.id==='yc-33342'&&r.website===null))
assert.equal(rows[11].candidates[0].links.find(l=>l.kind==='portfolio').identityConfirmed,false)
assert(!/[\x80-\x9f]/.test(rows[12].candidates[0].summary))
const company=(await read('companies')).companies
const excluded=company.filter(c=>c.inactiveListing?.status==='Inactive').map(c=>c.name).sort()
assert.deepEqual(excluded,['Camfer','Lilac Labs','Remy AI','Tusk'])
const stale=new Set(company.filter(c=>c.inactiveListing).map(c=>c.slug))
assert(company.every(c=>!c.peers?.some(e=>stale.has(e.slug))))
const proof={origin,checked:new Date().toISOString(),revision,qaOnly:true,publicInputs:cases.length,
  sharedHostsRejected:4,aliases:2,crossProgram:sr.identitySource,designKeptSeparate:true,unconfirmedDisclosure:true,excluded}
mkdirSync(path,{recursive:true})
writeFileSync(path+'/identities.json',JSON.stringify(proof,null,2)+'\n')
console.log(proof)

