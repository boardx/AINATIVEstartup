import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {auditIdentity} from '../scripts/audit-identity.mjs'

function row(id,name,website,kind='yc',batch='W24'){
  return {id,name,website,batch,source:'https://example.org/companies/'+id,
    ...(kind==='yc'?{}:{program:'a16z '+kind})}
}
function profile(id,items,extra={}){
  return {id,name:items[0].name,website:items[0].website,links:items.map(r=>({
    kind:r.program?.split(' ')[1]??'yc',externalId:r.id,source:r.source,batch:r.batch
  })),...extra}
}
function fixture(t,records,profiles,old=[],aliases={}){
  const sources=mkdtempSync(join(tmpdir(),'identity-'))
  t.after(()=>rmSync(sources,{recursive:true,force:true}))
  const snapshot=join(sources,'sample.sqlite')
  const db=new DatabaseSync(snapshot)
  db.exec(`CREATE TABLE directory_meta(id INTEGER PRIMARY KEY, version TEXT, stats TEXT);
    CREATE TABLE directory_profiles(version TEXT,id TEXT,name TEXT,website TEXT,links TEXT,PRIMARY KEY(version,id));`)
  db.prepare("INSERT INTO directory_meta VALUES(1,'current',?)").run(JSON.stringify({total:profiles.length}))
  for(const [version,rows] of [['current',profiles],['earlier',old]]){
    for(const p of rows)db.prepare('INSERT INTO directory_profiles VALUES(?,?,?,?,?)')
      .run(version,p.id,p.name,p.website,JSON.stringify(p.links))
  }
  db.close()
  for(const file of ['yc','a16z']){
    const lines=records.filter(r=>file===(r.program?'a16z':'yc')).map(r=>JSON.stringify(r))
    writeFileSync(join(sources,file+'.ndjson'),lines.join('\n')+'\n')
  }
  writeFileSync(join(sources,'identities.json'),JSON.stringify(aliases))
  return {sources,snapshot}
}

test('duplicate institution IDs never merge projects or cross agency namespaces',t=>{
  const a=row('100','Starlight','https://www.example.org/start')
  const b=row('100','Starlight','https://example.org/','speedrun','SR01')
  const c=row('101','A separate venture','https://EXAMPLE.ORG.')
  const input=fixture(t,[a,b,c],[profile('one',[a,b]),profile('two',[a]),profile('three',[c])])
  const before=readFileSync(input.snapshot)
  const result=auditIdentity(input)
  assert.deepEqual(readFileSync(input.snapshot),before)
  assert.deepEqual(auditIdentity(input),result)
  assert.deepEqual(result.summary['reused-institution-id'],{groups:1,profiles:2})
  assert.deepEqual(result.findings.find(f=>f.rule==='reused-institution-id').profileIds,['one','two'])
  assert.deepEqual(result.summary['same-host-separate-profiles'],{groups:1,profiles:3})
  assert.equal(result.summary['same-host-different-names'].groups,1)
  assert.equal(result.summary['cross-agency-name-different-hosts'].groups,0)
  assert.equal(result.summary['same-name-batch'].groups,0)
  assert.equal(result.scope.sourceHostsAcrossPrograms,1)
})

test('normalized cross-agency and same-batch names preserve both record sources and exclude missing hosts',t=>{
  const rows=[
    row('1','Ａcme, Inc.','https://acme.com/'),row('2','acme','https://example.com/'),
    row('3','Acme','https://shop.acme.com/','speedrun','SR002'),
    row('4','acme',null,'speedrun','SR003'),row('5','Acme AI','https://acme.ai/')
  ]
  const report=auditIdentity(fixture(t,rows,rows.map(r=>profile('p'+r.id,[r]))))
  const byRule=rule=>report.findings.find(f=>f.rule===rule)
  assert.deepEqual(byRule('cross-agency-name-different-hosts').profileIds,['p1','p2','p3'])
  assert.deepEqual(byRule('same-name-batch').profileIds,['p1','p2'])
  assert.deepEqual(byRule('shared-root').profileIds,['p1','p3'])
  for(const member of byRule('cross-agency-name-different-hosts').members){
    assert.equal(member.source,member.recordSource)
    assert.equal(member.source,'https://example.org/companies/'+member.externalId)
    assert.ok(member.recordLine)
  }
})

test('co.uk and com.br do not collapse, shared forms and hosted sites are advisory',t=>{
  const rows=['a.co.uk','b.co.uk','one.com.br','two.com.br','sales.a.co.uk','tally.so/r/project',
    'app.notion.site','github.com','github.com/example/project','forms.gle/abc','tally.so.example.org']
    .map((value,i)=>row(String(i),'Company '+i,'https://'+value))
  const report=auditIdentity(fixture(t,rows,rows.map(r=>profile(r.id,[r]))))
  const keys=rule=>report.findings.filter(f=>f.rule===rule).map(f=>f.key)
  assert.deepEqual(keys('shared-root'),['a.co.uk'])
  assert.deepEqual(keys('shared-service'),['app.notion.site','forms.gle','github.com','tally.so'])
  assert.deepEqual(keys('directory-redirect-or-form'),['forms.gle','tally.so'])
})

test('control markers, including embedded SQLite NUL, stay visible without credentials or query strings',t=>{
  const unsafe=row('7','Bad\u202eName','https://forms.gle/check?private=secret')
  unsafe.source='https://account:password@example.org/abc'
  const profileRow=profile('p7',[unsafe],{name:'One\x00Two',website:'https://forms.gle/check?private=secret'})
  profileRow.links[0].source='https://example.org/abc?query=secret#secret'
  profileRow.links[0].label='Sneaky\x1b[31m'
  const result=auditIdentity(fixture(t,[unsafe],[profileRow]))
  assert.equal(result.summary['missing-id-or-source'].groups,1)
  const member=result.findings.find(f=>f.rule==='control-characters').members[0]
  assert.deepEqual(member.controlFields,['directory.name','link.label','record.name'])
  assert.equal(member.directoryName,'One\\u{0}Two')
  assert.equal(member.source,'https://example.org/abc')
  assert.equal(member.recordSource,null)
  assert.doesNotMatch(JSON.stringify(result),/secret|password|\u202e|\x1b/)
})

test('version selection separates historical exposure, marked name-only links and alias evidence',t=>{
  const form=row('9','Company','https://tally.so/r/a')
  const disclosure={...row('10','Store','https://shop.com/','portfolio'),identityEvidence:'a16z disclosure + speedrun name'}
  const cohort=row('sr:SR001:store','Store','https://shop.com/','speedrun','SR001')
  const alias=row('11','New name','https://old.example.org/')
  const old=[profile('p9',[form]),profile('p10',[disclosure,cohort]),profile('p11',[alias])]
  const current=structuredClone(old)
  current[0].website=null
  current[1].links[0].identityConfirmed=false
  current[2].website='https://new.example.org/'
  current[2].links[0].identitySource='https://new.example.org/company'
  const input=fixture(t,[form,disclosure,cohort,alias],current,old,{yc:{11:'new.example.org'}})
  const a=auditIdentity({...input,version:'earlier'}),b=auditIdentity(input)
  assert.equal(a.version,'earlier')
  assert.equal(b.version,'current')
  assert.equal(a.summary['directory-redirect-or-form'].groups,1)
  assert.equal(b.summary['directory-redirect-or-form'].groups,0)
  assert.equal(b.summary['shared-service'].groups,1)
  assert.equal(a.summary['unmarked-name-only-association'].groups,1)
  assert.equal(b.summary['unmarked-name-only-association'].groups,0)
  assert.deepEqual(b.findings.find(f=>f.rule==='name-only-program-association').members.map(r=>r.kind),['portfolio','speedrun'])
  assert.equal(b.scope.explicitlyUnconfirmed,1)
  assert.equal(b.scope.recordedHostAliases,1)
  assert.equal(b.scope.identitySources,1)
  assert.throws(()=>auditIdentity({...input,version:'missing'}),/No directory profiles/)
})

test('unmatched records, repeated public IDs and independent historic links are accounted for',t=>{
  const a=row('1','First',null),b=row('2','Second',null),c=row('3','Third',null)
  const history=profile('historical',[row('historical','Past',null)])
  history.links[0].label='YC · 独立历史证据'
  const report=auditIdentity(fixture(t,[a,a,b,{...c,id:'4',nonprofit:true}],[profile('p',[a,c]),history]))
  assert.equal(report.scope.historyOnly,1)
  assert.equal(report.summary['missing-public-record'].groups,1)
  assert.equal(report.summary['missing-directory-link'].groups,1)
  assert.equal(report.summary['multiple-ids-one-program'].groups,1)
  assert.equal(report.summary['reused-institution-id'].groups,1)
  assert.equal(report.files[0].excludedNonprofit,1)
  const repeated=report.findings.find(f=>f.rule==='reused-institution-id')
  assert.deepEqual(repeated.members.map(m=>m.recordLine),[1,2])
})
