import assert from 'node:assert/strict'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'
import {advise} from '../src/advisor.ts'
import {extraCandidates} from '../src/directory-advisor.ts'
import {founderMarket} from '../src/founder-market.ts'
import {selectPool} from '../src/scope.ts'
import {catalog} from '../src/store.ts'

function reader(t,path=':memory:'){
  const db=new DatabaseSync(path,{readOnly:path!==':memory:'})
  t.after(()=>db.close())
  const calls=[]
  function prepare(sql,...params){
    return {bind:(...args)=>prepare(sql,...args),
      all:async()=>{calls.push({sql,params});return {results:db.prepare(sql).all(...params)}}}
  }
  return {db,calls,DB:{prepare}}
}
const query='面向研发团队做代码审查，客户代号 secret-buyer-521'
const source='https://review.example/release'
const company=(slug,patch={})=>({slug,name:slug,origin:'curated',website:'https://'+slug+'.example/',
  source:'https://'+slug+'.example/about',sector:'coding',summary:'帮助研发团队做代码审查。',checked:'2026-12-20',
  funding:null,round:null,announced:null,fundingUrl:null,backer:null,...patch})
const result=(db,pool,q=query,scope='')=>founderMarket(db,q,advise(q,pool),pool,scope)

test('Task coverage uses the reviewed sector only and counts a company, not its rounds or duplicate names',async t=>{
  const {DB,calls}=reader(t)
  const c=company('review',{funding:10,announced:'2025-01-01',fundingUrl:source,facts:[
    {kind:'funding',value:10,date:'2025-01-01',source},
    {kind:'funding',value:40,date:'2026-05-07',source:source+'-2'}]})
  const pool=[c,{...c,slug:'same-host',name:'Same host'},company('another',{name:'Review Inc.'}),
    company('miss',{summary:'开发团队的编程辅助工具。'}),company('no-financing',{facts:[
      {kind:'valuation',value:5000000,date:'2026-03-01',source}]}),company('wiki',{origin:'wikidata'}),
    company('directory-yc-1',{origin:'directory'}),company('inactive',{inactiveListing:{status:'Inactive'}}),
    company('renamed',{currentListing:{name:'New Name'}}),company('other',{sector:'legal'})]
  const m=await result(DB,pool)
  assert.deepEqual([m.pool,m.comparable,m.knownFunding],[3,2,1])
  assert.match(m.summary,/50%/)
  assert.match(m.limitation,/暂不可用.*不代表零融资/)
  assert.deepEqual([m.revision,m.checked],['',''])
  assert.equal(m.signals.length,2)
  assert.equal(m.signals[0].url,source+'-2')
  assert.match(m.signals[0].detail,/40 美元/)
  assert.equal(calls.length,1)
  assert.deepEqual(JSON.parse(calls[0].params[0]),['review','no-financing'])
  assert.doesNotMatch(JSON.stringify({m,calls}),/secret-buyer-521/)
})

test('Only an active, company-bound disclosure with a date, USD amount and working URL shape counts',async t=>{
  const {db,DB}=reader(t)
  db.exec("CREATE TABLE directory_meta(id INTEGER,version TEXT,stats TEXT); CREATE TABLE directory_profiles(version TEXT,id TEXT,slug TEXT,name TEXT,website TEXT,status TEXT,checked TEXT,links TEXT)")
  const meta=db.prepare('INSERT INTO directory_meta VALUES(1,?,?)')
  meta.run('v1',JSON.stringify({revision:'v1',checked:'2026-12-22',total:50}))
  const row=db.prepare('INSERT INTO directory_profiles VALUES(?,?,?,?,?,?,?,?)')
  const selected=company('review')
  const link={kind:'other',provider:'presspool',combined:false,reportedUSD:5000,externalId:'review.example',date:'2026-12-21',source}
  const insert=(version,links,website=selected.website)=>row.run(version,'review','review','review',website,null,'2026-12-22',JSON.stringify(links))
  insert('staging',[{...link,reportedUSD:6000}])
  insert('v1',[link,link])
  const m=await result(DB,[selected])
  assert.deepEqual([m.revision,m.checked,m.knownFunding,m.signals.length],['v1','2026-12-22',1,1])
  assert.match(m.signals[0].detail,/5,000/)
  for(const diff of [{provider:'SEC'},{combined:true},{externalId:'different.example'},{date:'2026-12-23'},
    {date:'2026-02-30'},{reportedUSD:0},{reportedUSD:null},{source:'javascript:bad'},{source:'https://user@example.org/info'}]){
    db.exec("DELETE FROM directory_profiles WHERE version='v1'")
    insert('v1',[{...link,...diff}])
    assert.equal((await result(DB,[selected])).knownFunding,0,JSON.stringify(diff))
  }
  db.exec("DELETE FROM directory_profiles WHERE version='v1'")
  insert('v1',[link],'https://different.example')
  assert.equal((await result(DB,[selected])).knownFunding,0)
  db.exec("UPDATE directory_meta SET version='staging'")
  const invalid=await result(DB,[selected])
  assert.deepEqual([invalid.revision,invalid.knownFunding],['',0])
})

test('A broad topic, absent task or partial match never becomes a market signal',async t=>{
  const {DB}=reader(t)
  for(const text of ['AI 软件开发','给公司找一个 AI 产品','编程助手与代码审查','开发测试用例']){
    const m=await result(DB,[company('review')],text)
    assert.deepEqual([m.comparable,m.knownFunding,m.signals.length],[0,0,0])
    assert.doesNotMatch(m.summary,/%|NaN|Infinity/)
  }
  const bad=company('bad',{checked:'2026-02-30',funding:100,announced:'2099-01-01',fundingUrl:source,
    events:[{text:'代码审查',url:'http://bad.example/',date:'2025-02-02'},{text:'公司获奖',url:source,date:'2026-01-01'}]})
  assert.deepEqual((await result(DB,[bad])).signals,[])
})

const corePath=new URL('../exports/venturescope.sqlite',import.meta.url)
const directoryPath=new URL('../exports/directory.sqlite',import.meta.url)
test('Real catalog, constrained cohort and founder focus agree with the active read-only directory',{
  skip:!(existsSync(corePath)&&existsSync(directoryPath))&&process.env.GS_MATCH_SNAPSHOT!=='1'
},async t=>{
  const {db,DB}=reader(t,corePath)
  db.prepare('ATTACH DATABASE ? AS dir').run(directoryPath.href+'?mode=ro')
  db.exec('PRAGMA query_only=ON')
  const cat=await catalog(DB)
  const run=async(q,focus)=>{
    const {pool,scope}=selectPool(q,cat.concat(await extraCandidates(DB,q,focus)),focus)
    return founderMarket(DB,q,advise(q,pool,focus),pool,scope)
  }
  const {version}=db.prepare('SELECT version FROM directory_meta WHERE id=1').get()
  const code=await run('代码审查')
  assert.equal(code.revision,version)
  assert.deepEqual([code.pool,code.comparable,code.knownFunding],[64,6,4])
  assert.match(code.summary,/66\.7%/)
  assert.equal(new Set(code.signals.map(s=>s.url)).size,3)
  assert.equal(code.signals[0].url,'https://www.greptile.com/blog/greptile-v6')
  assert.equal(code.signals[0].date,'2026-12-23')
  assert.ok(code.signals.every(s=>s.date<=code.checked&&s.url.startsWith('https://')))
  const invoice=await run('YC 2025 AI 发票处理')
  assert.match(invoice.scope,/YC \/ 2025/)
  assert.deepEqual([invoice.pool,invoice.comparable,invoice.knownFunding],[10,2,0])
  assert.ok(invoice.signals.some(s=>s.title.startsWith('Cifrato')&&s.detail.includes('未计入比例')))
  // An unrelated company update changes the dataset date, never this company's review date.
  for(const s of invoice.signals){
    const records=db.prepare(`SELECT p.checked, json_extract(l.value,'$.batch') AS batch
      FROM directory_profiles p, json_each(p.links) l
      WHERE p.version=? AND json_extract(l.value,'$.kind')='yc' AND json_extract(l.value,'$.source')=?`).all(version,s.url)
    assert.equal(records.length,1)
    assert.equal(s.date,records[0].checked)
    assert.ok(s.date<=invoice.checked&&/YC [WPSF]25.*档案核对日/.test(s.detail)&&s.detail.includes(records[0].batch))
  }
  const focus=await run('找同类产品','cursor')
  assert.match(focus.scope,/排除目标公司/)
  assert.ok(focus.comparable>0&&!focus.signals.some(s=>s.title.startsWith('Cursor')))
})
