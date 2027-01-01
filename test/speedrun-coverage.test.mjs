import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {briefRoute} from '../src/briefs.ts'
import {selectedResearch} from '../src/selection.ts'
import {speedrunEvidence} from '../src/speedrun-coverage.ts'
import {productGroups} from '../src/reviewed-products.ts'
import {sectors} from '../src/types.ts'

const snapshot=new URL('../exports/directory.sqlite',import.meta.url)
const options={skip:!existsSync(snapshot)&&process.env.GS_MATCH_SNAPSHOT!=='1'?'Run npm run snapshot for the public directory check':false}
const raw=readFileSync(new URL('../data/scale/a16z.ndjson',import.meta.url),'utf8').trim()
  .split('\n').map(line=>JSON.parse(line)).filter(r=>r.program==='a16z speedrun')
const byBatch={SR002:8,SR003:9,SR004:16,SR005:35,SR006:40,SR007:54}
const total=Object.values(byBatch).reduce((a,b)=>a+b)
const identity={id:'org-agentcat-com',name:'AgentCat',slug:'org-agentcat-com',website:'https://agentcat.com',status:null,ai:1}
const entry={kind:'speedrun',year:2026,batch:'SR007',externalId:'sr:SR007:agentcat',source:'https://speedrun.a16z.com/companies/agentcat'}
const rivet={id:'yc-28087',name:'Rivet',slug:null,website:'https://rivet.dev/',status:'Active',ai:1}
const oldRivet={...rivet,id:'speedrun-sr:SR002:rivet',website:'https://rivet.gg/',status:null}
const w23={kind:'yc',year:2023,batch:'W23',externalId:'28087',source:'https://www.ycombinator.com/companies/rivet'}
const sr002={kind:'speedrun',year:2024,batch:'SR002',externalId:'sr:SR002:rivet',source:'https://speedrun.a16z.com/companies/rivet'}
const confirmed={...sr002,identitySource:'https://rivet.dev/startups/'}
const f25={kind:'yc',year:2025,batch:'F25',externalId:'31013',source:'https://www.ycombinator.com/companies/rivet-design'}
const design={...rivet,id:'yc-31013',website:'https://rivet.design/'}

test('Rivet requires its own W23, SR002 and founder confirmation after the merge, with isolated pre-merge support',()=>{
  for(const english of [false,true]){
    const fact=speedrunEvidence(rivet,[w23,confirmed],english)
    assert.deepEqual([fact.source,fact.batch,fact.year],[sr002.source,'SR002',2024])
    assert.doesNotMatch(fact.summary+fact.ask,/active|YC|W23|在营|正常营业|投资/i)
    assert.deepEqual(speedrunEvidence(rivet,[confirmed,w23],english),fact)
    assert.deepEqual(speedrunEvidence(oldRivet,[sr002],english),fact)
    assert.equal(speedrunEvidence(rivet,[w23],english),undefined)
    assert.equal(speedrunEvidence(design,[f25],english),undefined)
    for(const links of [[],[confirmed],[w23,sr002],[f25,confirmed],[w23,w23,confirmed],
      [w23,confirmed,confirmed],[w23,confirmed,f25],[w23,{...confirmed,identitySource:confirmed.identitySource+'?bad'}]])
      assert.equal(speedrunEvidence(rivet,links,english),null)
    for(const key of ['source','externalId','year','batch']){
      assert.equal(speedrunEvidence(rivet,[{...w23,[key]:f25[key]},confirmed],english),null,key)
      assert.equal(speedrunEvidence(rivet,[w23,{...confirmed,[key]:entry[key]}],english),null,key)
    }
    assert.equal(speedrunEvidence(rivet,[{...w23,kind:'core'},confirmed],english),null)
    assert.equal(speedrunEvidence(rivet,[w23,{...confirmed,kind:'core'}],english),null)
    for(const diff of [{id:design.id},{id:'other'},{name:'Rivet Design'},{slug:'yc-28087'},{ai:0},
      {status:null},{status:'Unknown'},{status:'Inactive'},{website:design.website},{website:oldRivet.website},
      {website:'https://rivet.dev.invalid/'},{website:'https://rivet.dev/?product'}])
      assert.equal(speedrunEvidence({...rivet,...diff},[w23,confirmed],english),null,JSON.stringify(diff))
    for(const links of [[f25,confirmed],[w23],[sr002],[w23,confirmed]])
      assert.equal(speedrunEvidence(design,links,english),null)
    for(const links of [[confirmed],[w23,sr002],[w23,confirmed]])
      assert.equal(speedrunEvidence(oldRivet,links,english),null)
    for(const diff of [{website:rivet.website},{status:'Active'},{id:design.id}])
      assert.equal(speedrunEvidence({...oldRivet,...diff},[sr002],english),null)
    for(const spoofed of [rivet.website,oldRivet.website])
      assert.equal(speedrunEvidence({...design,website:spoofed},[f25],english),null)
    assert.equal(speedrunEvidence(identity,[entry,w23],english),null)
    assert.equal(speedrunEvidence(identity,[{...entry,identitySource:confirmed.identitySource}],english),null)
  }
})

test('A Speedrun profile binds one directory identity to one residency and rejects conflicting evidence',()=>{
  for(const en of [false,true]){
    const fact=speedrunEvidence(identity,[entry],en)
    assert.deepEqual([fact.source,fact.year,fact.batch,fact.sector],[entry.source,2026,'SR007','infra'])
    assert.deepEqual(speedrunEvidence({...identity,status:'Unknown'},[entry],en),fact)
    assert.match(fact.summary,en?/session.*MCP.*replay/i:/回放.*MCP/)
    assert.match(fact.ask,en?/failed tool call.*retry/:/失败.*重试/)
    for(const diff of [{id:'other',slug:'other'},{slug:null},{name:'Agent Cat'},{ai:0},{status:'Inactive'},
      {status:'Acquired'},{status:'Active'},{website:null},{website:'http://agentcat.com/'},
      {website:'https://agentcat.com.invalid/'},{website:'https://x@agentcat.com/'},{website:'https://agentcat.com/?other'}])
      assert.equal(speedrunEvidence({...identity,...diff},[entry],en),null,JSON.stringify(diff))
    for(const diff of [{kind:'portfolio'},{year:2025},{batch:'SR006'},{externalId:'sr:SR007:another'},
      {externalId:undefined},{source:entry.source+'/'},{source:'https://speedrun.a16z.com/companies/alia'}])
      assert.equal(speedrunEvidence(identity,[{...entry,...diff}],en),null,JSON.stringify(diff))
    for(const links of [[],[entry,entry],[entry,{...entry,batch:'SR005'}],[{...entry,year:2025},{...entry,batch:'SR006'}]])
      assert.equal(speedrunEvidence(identity,links,en),null)
    assert.equal(speedrunEvidence({...identity,id:'other',slug:'other',website:'https://unrelated.test'},[],en),undefined)
  }
})

function fixture(t){
  const db=new DatabaseSync(snapshot,{readOnly:true})
  t.after(()=>db.close())
  const revision=db.prepare('SELECT version FROM directory_meta WHERE id=1').get().version
  const prepare=(sql,...args)=>({bind:(...values)=>prepare(sql,...values),
    first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)})})
  return {db,revision,DB:{prepare}}
}

test('The active directory has one SR002 Rivet, with no duplicate or F25 substitution in either snapshot format',options,async t=>{
  const {db,revision,DB}=fixture(t)
  const row=id=>db.prepare('SELECT * FROM directory_profiles WHERE version=? AND id=?').get(revision,id)
  const current=row(rivet.id),legacy=row(oldRivet.id),namesake=row(design.id)
  const sourceLinks=p=>JSON.parse(p.links).map(({label,...fields})=>fields)
  const assertIdentity=(row,expected)=>{
    for(const [k,value] of Object.entries(expected))assert.equal(row[k],value,k)
  }
  assertIdentity(current,rivet)
  assertIdentity(namesake,design)
  assert.deepEqual(sourceLinks(namesake),[f25])
  if(legacy){
    assertIdentity(legacy,oldRivet)
    assert.deepEqual(sourceLinks(legacy),[sr002])
    assert.deepEqual(sourceLinks(current),[w23])
  }else assert.deepEqual(sourceLinks(current),[w23,confirmed])
  const active=legacy??current
  for(const english of [false,true]){
    const compare=id=>selectedResearch(DB,english?'Compare three suppliers.':'比较这三家供应商的业务范围。',english,
      {revision,ids:[id,'org-getcedar-ai','org-agentcat-com']})
    const result=await compare(active.id)
    const {company,reason}=result.matches[0]
    assert.deepEqual([company.slug,company.website,company.source,company.documentation],[active.id,active.website,sr002.source,undefined])
    assert.deepEqual(company.cohorts.map(c=>c.batch),['SR002'])
    assert.doesNotMatch(reason,/W23|F25|YC|\bActive\b|在营/i)
    if(!legacy)assert.equal(await compare(oldRivet.id),null)
    assert.equal(await compare(design.id),null)
  }
})

test('Every covered ID matches the original a16z row and the current directory with independent bilingual questions',options,t=>{
  const {db,revision}=fixture(t)
  const counts={},seen=new Set(),asks=[new Set(),new Set()]
  const reviewed=new Set(productGroups.flatMap(g=>g.companies.map(c=>c.id)))
  for(const p of db.prepare('SELECT * FROM directory_profiles WHERE version=? AND (kinds & 2)=2').all(revision)){
    const links=JSON.parse(p.links)
    const zh=speedrunEvidence(p,links,false),en=speedrunEvidence(p,links,true)
    assert.notEqual(zh,null,p.id)
    assert.equal(!!zh,!!en,p.id)
    if(!zh)continue
    assert.ok(!reviewed.has(p.id))
    const paired=p.id===rivet.id
    assert.equal(p.status,paired?'Active':null)
    const matching=raw.filter(r=>r.source===zh.source)
    assert.equal(matching.length,1,p.id)
    const [r]=matching
    assert.deepEqual([r.name,r.domain,r.batch,r.year,r.ai],[p.name,paired?'rivet.gg':new URL(p.website).hostname.replace(/^www\./,''),zh.batch,zh.year,true])
    assert.equal(links.find(l=>l.kind==='speedrun').externalId,r.id)
    assert.deepEqual([en.source,en.year,en.batch,en.sector],[zh.source,zh.year,zh.batch,zh.sector])
    counts[r.batch]=(counts[r.batch]??0)+1
    seen.add(r.id)
    for(const [locale,fact] of [zh,en].entries()){
      assert.ok(sectors.includes(fact.sector))
      assert.equal(fact.checked,'2026-12-26')
      assert.ok(fact.summary.length<=160&&fact.ask.length<=160,p.id)
      assert.doesNotMatch(fact.summary+fact.ask,/[$%<>]|https?:|funded|invested|backed by|verified customer|融资|投资|在营|实测通过/i)
      assert.match(fact.summary,locale?/^Speedrun profile · [^\p{Script=Han}]+\.$/u:/^据 Speedrun 档案，.*。$/)
      assert.ok(fact.ask.startsWith('a16z Speedrun '+r.batch+' · '))
      assert.match(fact.ask,locale?/^[^\p{Script=Han}]+\?$/u:/？$/)
      asks[locale].add(fact.ask.split(' · ')[1])
    }
  }
  assert.deepEqual(counts,byBatch)
  assert.deepEqual([seen.size,...asks.map(s=>s.size)],[total,total,total])
})

test('Same-name YC profiles do not inherit Speedrun evidence, and no single-profile selection claims vendor proof or investment',options,async t=>{
  const {db,revision,DB}=fixture(t)
  for(const name of ['Contrast','Nimble','Quinn','Dex','Rivet','Cedar']){
    const rows=db.prepare('SELECT * FROM directory_profiles WHERE version=? AND name=?').all(revision,name)
    assert.ok(rows.length>=2)
    const others=rows.filter(p=>!(p.kinds&2))
    assert.ok(others.some(p=>p.id.startsWith('yc-')))
    for(const other of others)assert.equal(speedrunEvidence(other,JSON.parse(other.links),true),undefined)
    assert.equal(rows.filter(p=>speedrunEvidence(p,JSON.parse(p.links),true)).length,1)
  }
  const rows=db.prepare('SELECT * FROM directory_profiles WHERE version=? AND (kinds & 2)=2 ORDER BY id').all(revision)
    .filter(p=>speedrunEvidence(p,JSON.parse(p.links),true))
  assert.equal(rows.length,total)
  for(const english of [false,true]){
    const question=english?'Which suppliers could fit our business workflow?':'这三家公司能否满足我们的业务流程要求？'
    for(let i=0;i<rows.length;i+=3){
      const ids=rows.slice(i,i+3).map(p=>p.id)
      const data=await selectedResearch(DB,question,english,{revision,ids})
      assert.deepEqual(data?.matches.map(m=>m.company.slug),ids)
      for(const {company:c,reason} of data.matches){
        if(c.slug===rivet.id)assert.doesNotMatch(reason,/operating status|active|营业状态|在营/i)
        else assert.match(reason,english?/Operating status unknown\./:/当前营业状态待核实/)
        assert.equal(c.documentation,undefined)
        assert.deepEqual([c.backer,c.funding,c.fundingUrl,c.round,c.announced],[null,null,null,null,null])
        const [event]=c.cohorts
        assert.deepEqual([event.program,event.source,event.region,event.proof],['a16z speedrun',c.source,'',null])
        assert.ok(reason.includes(event.batch))
      }
    }
  }
})

test('The two Speedrun Variants and the YC namesake cannot exchange websites, profiles or cohort IDs',options,async t=>{
  const {db,revision,DB}=fixture(t)
  const row=id=>db.prepare('SELECT * FROM directory_profiles WHERE version=? AND id=?').get(revision,id)
  const game=row('speedrun-sr:SR005:variant'),site=row('org-variantnow-com'),yc=row('yc-29577')
  const enrollment=p=>JSON.parse(p.links).find(l=>l.kind==='speedrun')
  assert.deepEqual([game.name,site.name,yc.name],['Variant','Variant','Variant'])
  for(const english of [false,true]){
    assert.equal(speedrunEvidence(yc,JSON.parse(yc.links),english),undefined)
    for(const [p,other,batch,year,word] of [[game,site,'SR005',2025,english?'interactive games':'互动游戏'],
      [site,game,'SR006',2026,english?'website content':'网页内容']]){
      const own=enrollment(p),foreign=enrollment(other)
      const fact=speedrunEvidence(p,[own],english)
      assert.deepEqual([fact.source,fact.batch,fact.year],[own.source,batch,year])
      assert.ok(fact.summary.includes(word))
      for(const alternate of [other,yc]){
        assert.equal(speedrunEvidence({...p,website:alternate.website},[own],english),null)
        assert.equal(speedrunEvidence(p,JSON.parse(alternate.links),english),null)
      }
      for(const field of ['source','externalId','year','batch'])
        assert.equal(speedrunEvidence(p,[{...own,[field]:foreign[field]}],english),null)
      const ids=[p.id,'org-getcedar-ai',row(oldRivet.id)?.id??rivet.id]
      const data=await selectedResearch(DB,english?'Compare these three suppliers.':'比较这三家供应商的适用范围。',english,{revision,ids})
      assert.deepEqual(data?.matches.map(m=>m.company.slug),ids)
      assert.equal(data.matches[0].company.source,fact.source)
      assert.equal(data.matches[0].company.summary,fact.summary)
    }
    // The selector intentionally requires three distinct normalized names.
    const ids=[game.id,site.id,'org-getcedar-ai']
    assert.equal(await selectedResearch(DB,english?'Compare these three suppliers.':'比较这三家供应商的适用范围。',english,{revision,ids}),null)
  }
})

test('Conflicting company details stay outside the reviewed set and similar names retain distinct evidence',options,t=>{
  const {db,revision}=fixture(t)
  function evidence(id){
    const p=db.prepare('SELECT * FROM directory_profiles WHERE version=? AND id=?').get(revision,id)
    return speedrunEvidence(p,JSON.parse(p.links),true)
  }
  for(const id of ['org-sekai-ai','org-codos-ai','speedrun-sr:SR004:checkmate','speedrun-sr:SR004:kitbash','org-quantobooks-com'])
    assert.equal(evidence(id),undefined,id)
  assert.match(evidence('org-joinoasis-com').summary,/workspace.*agents/)
  assert.match(evidence('org-oasiz-ai').summary,/distribution.*games/)
})

test('A buyer may explore three selected SR007 companies, but a conflicting residency gets no quote',options,async t=>{
  const {DB,revision}=fixture(t)
  const ids=['org-agentcat-com','speedrun-sr:SR007:embrasure','speedrun-sr:SR007:collabs-inc']
  for(const [locale,example] of [['en','Compare these three a16z Speedrun SR007 companies for an internal pilot.'],
    ['zh','比较这三家 a16z Speedrun SR007 公司的业务范围和试用风险。']]){
    for(const batch of ['SR007','SR006']){
      const origin='https://example.test',path='/api/briefs/preview'
      const req=new Request(origin+path,{method:'POST',headers:{origin,'X-GS-Verification':'public-check'}})
      const res=await briefRoute(req,{DB},{waitUntil:()=>assert.fail('Unexpected background operation')},path,{
        locale,role:'product',buyer:'owner',volume:1,days:30,source:'shortlist',selection:{revision,ids},question:example.replace('SR007',batch)})
      const body=await res.json()
      if(batch==='SR007'){
        assert.equal(res.status,200)
        assert.deepEqual(body.examples.map(r=>r.name),['AgentCat','Contrast','Cube Computer'])
        assert.ok(body.examples.every(r=>!r.documentation&&r.reason.includes(batch)))
      }else{
        assert.equal(res.status,422)
        assert.deepEqual(Object.keys(body),['error'])
      }
    }
  }
})
