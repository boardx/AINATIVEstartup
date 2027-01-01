import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {matchList,recordOutcomes} from '../src/match.ts'

// Exercise the real migration, generated column and expression indexes. Observe
// the production SQL rather than testing a separate, hand-written lookup.
function fixture(t) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const migrations=new URL('../migrations/',import.meta.url)
  for(const name of readdirSync(migrations).filter(n=>n.endsWith('.sql')).sort())
    db.exec(readFileSync(new URL(name,migrations),'utf8'))
  const statements=[],plans=[]
  const insert=db.prepare(`INSERT INTO directory_profiles
    (version,id,name,website,slug,summary,status,ai,aiBasis,tags,links,checked,search,kinds,stamp,priority)
    VALUES(?,?,?,?,'internal-slug','Public summary','Active',?,'internal-basis','["internal-tag"]',?,
           '2026-12-25','internal-search',1,20251225,0)`)
  const yc={kind:'yc',source:'https://www.ycombinator.com/companies/example',batch:'F25',year:2025,externalId:'1234'}
  const portfolio={kind:'portfolio',source:'https://a16z.com/portfolio/',externalId:'pf:9876'}
  function add(id,name,site=null,version='current',links=[yc],ai=0) {
    insert.run(version,id,name,site,ai,JSON.stringify(links))
  }
  add('org-a','Example Labs','https://www.Example.test/products','current',[yc,portfolio],1)
  add('org-b','Example EU','https://eu.example.test/')
  add('org-c','创业公司')
  add('org-d',"O'Neil & Sons")
  add('org-e','Variant','https://one.test/')
  add('org-f','variant','https://two.test/')
  add('old','Example Labs','https://example.test','previous')
  add('old-only','Archived Company','https://archive.test','previous')
  add('org-a','Next Labs','https://next.test','next')
  const activate=revision=>db.prepare('INSERT OR REPLACE INTO directory_meta VALUES(1,?,?)')
    .run(revision,JSON.stringify({revision,total:db.prepare('SELECT count(*) n FROM directory_profiles WHERE version=?').get(revision).n,checked:'2026-12-25'}))
  activate('current')
  let after
  function prepare(sql,...args) {
    const statement=db.prepare(sql)
    return {
      bind:(...values)=>prepare(sql,...values),
      first:async()=>{statements.push(sql);return statement.get(...args)??null},
      all:async()=>{
        statements.push(sql)
        plans.push(...db.prepare('EXPLAIN QUERY PLAN '+sql).all(...args).map(row=>row.detail))
        const results=statement.all(...args)
        after?.()
        return {results}
      }
    }
  }
  const request=body=>matchList({prepare},body)
  async function lookup(...items){
    const res=await request({items})
    assert.equal(res.status,200)
    return res.json()
  }
  return {db,prepare,add,activate,request,lookup,statements,plans,afterQuery:fn=>{after=fn}}
}

test('one fixed-size aggregate per list, no raw identities or URL strings',async t=>{
  const {db,prepare}=fixture(t)
  const values=[]
  for(const items of [['Example Labs','example.test','Variant','Private name','non@public.test'],['Example EU'],[]])
    await matchList({prepare},{items},v=>values.push(v))
  assert.deepEqual(values,[[1,1,1,1,1],[1,0,0,0,0]])
  const DB={prepare(sql){return {bind:(...v)=>({run:async()=>db.prepare(sql).run(...v)})}}}
  for(const v of values)await recordOutcomes(DB,v)
  const [record]=db.prepare('SELECT * FROM acquisition_daily').all()
  assert.equal(record.visits,2)
  assert.equal(record.exact_rows,2)
  assert.equal(record.source,'match-runs')
  assert.doesNotMatch(JSON.stringify(record),/private|example|@|variant/i)
})

const statuses=result=>result.rows.map(r=>r.status)
const ids=row=>row.candidates.map(c=>c.id)

test('Matching normalizes www and ASCII case, preserves subdomains, row order and source IDs',async t=>{
  const {lookup}=fixture(t)
  const result=await lookup('  HTTPS://WWW.EXAMPLE.TEST/ ','Example labs','example.test','http://eu.example.test','创业公司','unknown.example')
  assert.deepEqual(statuses(result),['matched','duplicate','duplicate','matched','matched','missing'])
  assert.deepEqual(result.rows.slice(1,3),Array(2).fill({status:'duplicate',duplicateOf:1,candidates:[]}))
  const [candidate]=result.rows[0].candidates
  assert.equal(candidate.id,'org-a')
  assert.equal(candidate.ai,true)
  assert.deepEqual(candidate.links.map(l=>[l.kind,l.externalId,l.batch]),[['yc','1234','F25'],['portfolio','pf:9876',undefined]])
  assert.deepEqual(ids(result.rows[3]),['org-b'])
  assert.equal(result.rows[4].candidates[0].ai,false)
  assert.equal(result.rows[4].candidates[0].website,null)
})

test('Ambiguous identities stay separate from exact domains, with a deterministic candidate limit',async t=>{
  const {add,lookup}=fixture(t)
  for(let n=7;n>=1;n--)add('dupe-'+n,'Same Company','https://shared.test')
  const result=await lookup('VaRiAnT','one.test','VARIANT','two.test','Same Company','https://shared.test','NOT IN CATALOG','not in catalog')
  assert.deepEqual(statuses(result),['ambiguous','matched','duplicate','matched','ambiguous','ambiguous','missing','duplicate'])
  assert.deepEqual(ids(result.rows[0]),['org-e','org-f'])
  assert.deepEqual(ids(result.rows[1]),['org-e'])
  assert.equal(result.rows[2].duplicateOf,1)
  assert.deepEqual(ids(result.rows[3]),['org-f'])
  for(const row of result.rows.slice(4,6))assert.deepEqual(ids(row),['dupe-1','dupe-2','dupe-3','dupe-4','dupe-5'])
  assert.equal(result.rows[7].duplicateOf,7)
})

test('A dotted company name never silently resolves to a different owner of the same domain',async t=>{
  const {add,lookup}=fixture(t)
  add('name-only','Brand.AI')
  add('domain-owner','Other Brand','https://www.brand.ai/')
  add('both','Shared.AI','https://shared.ai/')
  add('dotted','D.Sole','https://d-sole.test/')
  const result=await lookup('Brand.AI','brand.ai','https://brand.ai','www.brand.ai','shared.ai','D.Sole','https://d.sole')
  assert.deepEqual(statuses(result),['ambiguous','duplicate','matched','duplicate','matched','matched','missing'])
  assert.deepEqual(ids(result.rows[0]).sort(),['domain-owner','name-only'])
  assert.equal(result.rows[1].duplicateOf,1)
  assert.deepEqual(ids(result.rows[2]),['domain-owner'])
  assert.equal(result.rows[3].duplicateOf,3)
  assert.deepEqual(ids(result.rows[4]),['both'])
  assert.deepEqual(ids(result.rows[5]),['dotted'])
})

test('Shared form, short-link and profile paths never claim a platform host or become a company website',async t=>{
  const {lookup,add}=fixture(t)
  const paths=['tally.so/r/peV4Qq','forms.gle/random','docs.google.com/forms/d/1','lnkd.in/abc',
    'googleblog.blogspot.com/2007/06/post','itunes.apple.com/us/app/game','survey.typeform.com/to/id',
    'github.com/other/project','medium.com/@owner/blog']
  paths.forEach((value,i)=>add('shared-'+i,'Hosted '+i,'https://'+value))
  add('github','GitHub','https://github.com/')
  add('medium','Medium','https://www.medium.com/')
  add('own','Independent','https://notgithub.com/products')
  const hidden=await lookup(...paths.map((_,i)=>'Hosted '+i))
  assert(hidden.rows.every(r=>r.status==='matched'&&r.candidates[0].website===null))
  const roots=await lookup('tally.so','https://www.tally.so/','forms.gle','docs.google.com','lnkd.in','googleblog.blogspot.com',
    'itunes.apple.com','survey.typeform.com','github.com','https://www.medium.com','notgithub.com')
  assert.deepEqual(statuses(roots),[...Array(8).fill('missing'),'matched','matched','matched'])
  assert.deepEqual(roots.rows.slice(8).map(ids),[['github'],['medium'],['own']])
  assert.deepEqual(statuses(await lookup(...paths.map(p=>'https://'+p))),paths.map(()=>'invalid'))
  add('tally','Tally','https://tally.so/')
  assert.deepEqual(ids((await lookup('tally.so')).rows[0]),['tally'])
})

const toma={id:'org-toma-com',name:'Toma',site:'https://www.toma.com/',old:'toma.so',
  proof:{kind:'yc',batch:'W24',externalId:'29377',source:'https://www.ycombinator.com/companies/toma'}}
const roots={id:'org-therealroots-com',name:'RealRoots',site:'https://www.therealroots.com/',old:'realroots.com',
  proof:{kind:'yc',batch:'S25',externalId:'30805',source:'https://www.ycombinator.com/companies/realroots'}}
function seedAlias(add,c){add(c.id,c.name,c.site,'current',[c.proof])}

test('Only reviewed old hosts resolve to their current identities, with dated evidence and stable duplicate rows',async t=>{
  const {lookup,add,statements}=fixture(t)
  const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('No network expected')})
  for(const c of [toma,roots])seedAlias(add,c)
  add('gone','Old owner','https://www.toma.so/','previous')
  const result=await lookup('  HTTPS://WWW.TOMA.SO/ ','Toma','toma.com','realroots.com','https://www.realroots.com/',
    'therealroots.com','sub.toma.so','toma.so.example','https://realroots.com/unknown','ｔｏｍａ.so')
  assert.deepEqual(statuses(result),['matched','duplicate','duplicate','matched','duplicate','duplicate','missing','missing','invalid','missing'])
  assert.equal(statements.length,3)
  for(const [index,c] of [[0,toma],[3,roots]]){
    const row=result.rows[index]
    assert.deepEqual(row.alias,{host:c.old,website:c.site,id:c.id,source:c.proof.source,checked:'2026-12-26'})
    assert.deepEqual(ids(row),[c.id])
    assert.equal(row.candidates[0].website,c.site)
    assert.equal(result.rows[index+2].duplicateOf,index+1)
    assert(!('alias' in result.rows[index+2]))
  }
  assert.deepEqual(result.rows[4].alias,result.rows[3].alias)
  assert.equal(network.mock.callCount(),0)
})

test('A reassigned old host, competing brand or shared destination prevents aliasing',async t=>{
  const {lookup,add}=fixture(t)
  for(const c of [toma,roots])seedAlias(add,c)
  add('owner','Someone else','https://toma.so/')
  add('literal','RealRoots.COM','https://another.test/')
  const result=await lookup('toma.so','https://realroots.com/','realroots.com','toma.com')
  assert.deepEqual(result.rows.map(ids),[['owner'],[],['literal'],[toma.id]])
  assert(result.rows.every(r=>!('alias' in r)))
  const shared=fixture(t)
  seedAlias(shared.add,toma)
  shared.add('other','Other','https://www.toma.com/')
  assert.deepEqual(statuses(await shared.lookup('toma.so')),['missing'])
})

test('Alias validation requires the same ID, brand, website and YC evidence in one active revision',async t=>{
  const {db,add,lookup,activate,afterQuery}=fixture(t)
  for(const change of [{id:'other'},{name:'Different'},{site:'https://www.toma.com/blog'},{site:'https://toma.ai/'},
    ...[{kind:'other'},{externalId:'30805'},{source:roots.proof.source},{batch:'S25'}].map(x=>({proof:{...toma.proof,...x}}))]){
    db.exec("DELETE FROM directory_profiles WHERE version='current'")
    seedAlias(add,{...toma,...change})
    assert.deepEqual(statuses(await lookup('toma.so')),['missing'])
  }
  db.exec("DELETE FROM directory_profiles WHERE version='current'")
  seedAlias(add,toma)
  add('next-owner','Next owner','https://toma.so/','next')
  afterQuery(()=>activate('next'))
  assert.deepEqual(ids((await lookup('toma.so')).rows[0]),[toma.id])
  assert.deepEqual(ids((await lookup('toma.so')).rows[0]),['next-owner'])
})

test('Unusual registered names can resolve literally without admitting emails, formulas or unrecognized paths',async t=>{
  const {add,lookup}=fixture(t)
  const accepted=['B.O.R.I.S.','AI/ML Innovations Inc.','Entity, Inc. /DE/','Entity LLC\\DE','#influencer','Kris@Work','A&B + Partners','Current (prior: Old/Older)']
  const blocked=['a@host.test','=Formula.AI','<tag>.test','https://first.test/path']
  for(const [i,name] of [...accepted,...blocked].entries())add('label-'+i,name)
  const bad=[...blocked,'unlisted/path','unknown#label','Not-in-database.']
  const result=await lookup(...accepted,...bad)
  assert.deepEqual(statuses(result),[...accepted.map(()=>'matched'),...bad.map(()=>'invalid')])
  for(const [i] of accepted.entries())assert.deepEqual(ids(result.rows[i]),['label-'+i])
})

test('A manifest change between the host and name queries cannot mix releases',async t=>{
  const {db,activate,afterQuery,lookup,request}=fixture(t)
  afterQuery(()=>activate('next'))
  const initial=await lookup('https://example.test','Example Labs','Next Labs','Archived Company','archive.test')
  assert.equal(initial.revision,'current')
  assert.deepEqual(statuses(initial),['matched','duplicate','missing','missing','missing'])
  const next=await lookup('example.test','Example Labs','Next Labs','next.test')
  assert.equal(next.revision,'next')
  assert.deepEqual(statuses(next),['missing','missing','matched','duplicate'])
  db.exec("UPDATE directory_meta SET version='mismatch'")
  assert.equal((await request({items:['Example Labs']})).status,503)
  db.exec('DELETE FROM directory_meta')
  assert.equal((await request({items:['Example Labs']})).status,503)
})

test('A malformed or overlong list never reaches D1, and a 50-item mixed list uses the composite indexes',async t=>{
  const {request,lookup,plans,statements}=fixture(t)
  for(const body of [null,{}, {items:'abc'}, {items:[]}, {items:[null]}, {items:[{}]}, {items:[42]},
    {items:['name','X'.repeat(161)]},{items:Array(51).fill('invalid')}]){
    const res=await request(body)
    assert.equal(res.status,400)
    assert.match(res.headers.get('Cache-Control'),/no-store/)
  }
  assert.equal(statements.length,0)
  const items=Array.from({length:50},(_,i)=>i===0?'X'.repeat(160):i%2?'https://site-'+i+'.test':'Company '+i)
  const result=await lookup(...items)
  assert.equal(result.rows.length,50)
  assert.ok(result.rows.every(r=>r.status==='missing'))
  assert.ok(statements.length<=3,statements.join('\n'))
  const plan=plans.join('\n')
  assert.match(plan,/SEARCH directory_profiles USING (?:COVERING )?INDEX directory_hostname .*version=\? AND website_host=\?/)
  assert.match(plan,/SEARCH directory_profiles USING (?:COVERING )?INDEX directory_exact_name .*version=\? AND <expr>=\?/)
  assert.doesNotMatch(plan,/SCAN directory_profiles|PRIMARY KEY \(version=\?\)/)
})

test('Invalid input is never fetched, saved or reflected, and punctuation in a real name stays literal',async t=>{
  const {db,request,statements}=fixture(t)
  const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('No network expected')})
  const invalid=['','   ','=A1','+sum(A1)','-formula','person@example.test','a\0b','a\nb','<tag>',
    'https://x.test/company','https://x.test?code=123','https://x.test#fragment','127.0.0.1','a..test','ftp://x.test','example.test:8080']
  const secret="never-echo-this' OR 1=1 --"
  db.exec('PRAGMA query_only=ON')
  const response=await request({items:[...invalid,secret,"O'Neil & Sons",'Example Labs','xyz.test'],privateNote:'staff-only'})
  assert.equal(network.mock.callCount(),0)
  assert.equal(response.status,200)
  assert.equal(response.headers.get('Cache-Control'),'private, no-store')
  assert.equal(response.headers.get('Cross-Origin-Resource-Policy'),'same-origin')
  assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff')
  const result=await response.json()
  assert.deepEqual(statuses(result),[...invalid.map(()=>'invalid'),'missing','matched','matched','missing'])
  assert.deepEqual(ids(result.rows[invalid.length+1]),['org-d'])
  assert.ok(!statements.join(' ').includes(secret))
  assert.deepEqual(Object.keys(result).sort(),['checked','revision','rows'])
  assert.doesNotMatch(JSON.stringify(result),/never-echo-this|staff-only|person@|internal-|website_host|xyz\.test/)
  assert.deepEqual(Object.keys(result.rows.at(-2).candidates[0]).sort(),['ai','checked','id','links','name','status','summary','teamSize','website'])
})

// Optional full pass against the offline public catalog. Never read a remote D1.
// GS_MATCH_SNAPSHOT=1 node --experimental-strip-types --test test/match.test.mjs
if(process.env.GS_MATCH_SNAPSHOT==='1')test('Every exact catalog match points to its source identity',async t=>{
  const {db,request}=fixture(t)
  const columns=db.prepare('PRAGMA table_info(directory_profiles)').all().map(c=>c.name).join(',')
  db.exec(`ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS snapshot;
    DELETE FROM directory_profiles;
    DELETE FROM directory_meta;
    INSERT INTO directory_meta SELECT * FROM snapshot.directory_meta;
    INSERT INTO directory_profiles(${columns}) SELECT ${columns} FROM snapshot.directory_profiles;
    DETACH DATABASE snapshot;
    PRAGMA query_only=ON`)
  const {version,stats}=db.prepare('SELECT version,stats FROM directory_meta').get()
  const companies=db.prepare('SELECT id,name,website_host FROM directory_profiles WHERE version=? ORDER BY id').all(version)
  const summary=JSON.parse(stats)
  assert.equal(companies.length,summary.total)
  assert.ok(companies.length>0)
  const hosts=companies.filter(c=>c.website_host)
  assert.equal(hosts.length,summary.websites)
  for(const [mode,records,value] of [
    ['name',companies,c=>c.name],
    ['bare',hosts,c=>c.website_host],
    ['explicit',hosts,c=>'https://www.'+c.website_host+'/']
  ]){
    const counts={matched:0,duplicate:0,ambiguous:0,invalid:0}
    for(let i=0;i<records.length;i+=50){
      const batch=records.slice(i,i+50)
      const response=await request({items:batch.map(value)})
      assert.equal(response.status,200)
      const {revision,rows}=await response.json()
      assert.equal(revision,version)
      assert.equal(rows.length,batch.length)
      for(const [j,row] of rows.entries()){
        const company=batch[j]
        assert.ok(Object.hasOwn(counts,row.status),mode+' '+company.id+' '+row.status)
        counts[row.status]++
        const result=row.status==='duplicate'?rows[row.duplicateOf-1]:row
        if(mode==='explicit')assert.equal(result.status,'matched',company.id)
        if(result.status==='matched')assert.deepEqual(ids(result),[company.id])
        else {
          assert.equal(result.status,'ambiguous',mode+' '+company.id)
          assert.ok(result.candidates.length>=2&&result.candidates.length<=5)
          if(result.candidates.length<5)assert.ok(ids(result).includes(company.id),company.id)
        }
      }
    }
    t.diagnostic(JSON.stringify({version,mode,...counts}))
  }
})
