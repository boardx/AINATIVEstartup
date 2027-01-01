import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {existsSync,readdirSync,readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {catalog} from '../src/store.ts'
import {selectPool} from '../src/scope.ts'
import {advise} from '../src/advisor.ts'
import worker from '../src/index.ts'
import {compare} from '../public/compare.js'

function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const DB={prepare(sql,...args){
    const s=db.prepare(sql)
    return {bind:(...v)=>DB.prepare(sql,...v),first:()=>s.get(...args),
      all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}
  }}
  return {db,DB}
}
function small(t){
  const {db,DB}=setup(t)
  for(const m of readdirSync('migrations').filter(m=>m.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+m,'utf8'))
  for(const id of ['candidate','peer','other']){
    const domain=id+'.example.org'
    db.prepare(`INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
      VALUES(?,?,?,?,'帮助开发团队进行代码审查','coding','https://example.org','curated','2026-12-25')`)
      .run(id,id,'https://'+domain,domain)
    db.prepare("INSERT INTO suggested_peers VALUES(?,?,'task')").run(domain,
      JSON.stringify([{slug:id==='candidate'?'peer':'candidate',topic:'代码审查'}]))
  }
  const add=db.prepare(`INSERT INTO directory_profiles
    (version,id,name,slug,status,ai,tags,links,checked,search,kinds,stamp,priority)
    VALUES(?,?,'candidate',?,?,1,'[]','[{"kind":"yc","source":"https://www.ycombinator.com/companies/example"}]','2026-12-26','',1,100,1)`)
  add.run('current','candidate','candidate','Inactive')
  add.run('current','misleading','peer','Inactive')
  add.run('staged','candidate','candidate','Active')
  add.run('staged','peer','peer','Inactive')
  const activate=v=>db.prepare('INSERT OR REPLACE INTO directory_meta VALUES(1,?,?)').run(v,JSON.stringify({revision:v,total:2}))
  return {db,DB,activate}
}
const names=list=>list.map(c=>c.name).sort()
const query='有哪些 AI 代码审查工具？'
const analyze=(DB,focus,q=query)=>worker.fetch(new Request('https://example.org/venturescope/api/analyze',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:q,focus,localOnly:true})
}),{DB,WRITE_LIMIT:{limit:async()=>({success:true})}},{})

test('catalog uses a single active version and exact profile key, retaining history and missing rows',async t=>{
  const {db,DB,activate}=small(t)
  assert.deepEqual(names(selectPool(query,await catalog(DB)).pool),['candidate','other','peer'])
  activate('current')
  let plan
  const all=await catalog({prepare(sql){plan=db.prepare('EXPLAIN QUERY PLAN '+sql).all();return DB.prepare(sql)}})
  assert.match(plan.map(p=>p.detail).join(' '),/SEARCH d USING PRIMARY KEY \(version=\? AND id=\?\)/)
  assert.deepEqual(names(all),['candidate','other','peer'])
  const archived=all.find(c=>c.slug==='candidate')
  assert.deepEqual(archived.inactiveListing,{status:'Inactive',checked:'2026-12-26',source:'https://www.ycombinator.com/companies/example'})
  assert.ok(all.every(c=>!c.peers.length))
  for(const focus of [undefined,'candidate','peer'])assert.deepEqual(names(selectPool(query,all,focus).pool),['other','peer'])
  activate('staged')
  assert.deepEqual(names(selectPool(query,await catalog(DB)).pool),['candidate','other'])
  db.exec("UPDATE directory_profiles SET status='Acquired' WHERE id='peer'")
  assert.equal(selectPool(query,await catalog(DB)).pool.length,3)
  await assert.rejects(catalog({prepare(){throw Error('unrelated SQL failure')}}),/unrelated SQL failure/)
})
test('the advisor blocks inactive focus before counting analysis and excludes it from ordinary and adjacent matches',async t=>{
  const {DB,db,activate}=small(t)
  activate('current')
  const denied=await analyze(DB,'candidate')
  assert.equal(denied.status,409)
  assert.match((await denied.json()).error,/来源目录.*Inactive.*历史档案/)
  assert.equal(db.prepare('SELECT count(*) n FROM daily').get().n,0)
  for(const focus of [undefined,'peer']){
    const res=await analyze(DB,focus)
    assert.equal(res.status,200)
    const result=await res.json()
    assert.ok(result.matches.some(m=>m.company.slug==='other'))
    assert.ok(result.matches.every(m=>m.company.slug!=='candidate'))
  }
})
test('history remains accessible, with no analysis action or comparison via a shared URL',async t=>{
  const {DB,activate}=small(t)
  activate('current')
  const lang=await import('../public/lang.js')
  const source=readFileSync('public/app.js','utf8')
  const modal={showModal(){},setAttribute(){}}
  const app=runInNewContext(source.slice(source.indexOf('const $='),source.indexOf('document.addEventListener('))+
    '\ncompanies=rows;({open:id=>detail(lookup(id)),compare:(id,ids)=>compareCurrent({esc,icon,link,brand,money,facts,sectors:getSectors(),weak},id,ids).html})',
    {...lang,isEnglish:()=>false,t:z=>z,htmlLang:()=>'zh-CN',rows:await catalog(DB),document:{documentElement:{},querySelector:s=>s==='#modal'?modal:null,querySelectorAll:()=>[],getElementById:()=>null},membership:()=>({}),founderResume:()=>({}),reviewWorkspace:()=>({}),briefDesk:()=>({}),compare})
  app.open('candidate')
  assert.match(modal.innerHTML,/历史档案 · 来源标注 Inactive/)
  assert.match(modal.innerHTML,/2026-12-26/)
  assert.match(modal.innerHTML,/disabled data-focus="candidate"/)
  assert.doesNotMatch(modal.innerHTML,/倒闭|破产|href="#venturescope/)
  assert.match(app.compare('candidate','peer'),/#company\/candidate/)
  assert.doesNotMatch(app.compare('peer','candidate,other'),/candidate/)
  assert.match(app.compare('peer','candidate,other'),/other/)
})
test('local editorial and directory exports reproduce the four reported cases and preserve normal matches',
  {skip:!existsSync('exports/venturescope.sqlite')||!existsSync('exports/directory.sqlite')},async t=>{
    const {db,DB}=setup(t)
    db.exec("ATTACH DATABASE 'file:exports/venturescope.sqlite?mode=ro' AS core")
    const legacy=await catalog(DB)
    db.exec("ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS dir; PRAGMA query_only=ON")
    const all=await catalog(DB)
    assert.equal(all.length,legacy.length)
    const archived=all.filter(c=>c.inactiveListing)
    assert.deepEqual(names(archived),['Camfer','Lilac Labs','Remy AI','Tusk'])
    const blocked=new Set(archived.map(c=>c.slug))
    assert.ok(all.every(c=>!c.peers.some(p=>blocked.has(p.slug))))
    for(const c of archived){
      assert.match(c.inactiveListing.source,/^https:\/\/www\.ycombinator\.com\/companies\//)
      assert.equal((await analyze(DB,c.slug)).status,409)
      for(const q of [c.summary,'YC '+c.summary,c.name+' 有哪些竞品？'])
        assert.ok(selectPool(q,all).pool.every(p=>!blocked.has(p.slug)))
    }
    const picks=(list,q,focus)=>advise(q,selectPool(q,list,focus).pool,focus).matches.map(m=>m.company.name)
    const voice='餐厅语音点餐助手',peer='org-flownexai-com'
    assert.equal(picks(legacy,voice)[0],'Lilac Labs')
    assert.equal(picks(all,voice)[0],'VoiceBit')
    assert.ok(picks(legacy,'分析竞品',peer).includes('Remy AI'))
    assert.ok(!picks(all,'分析竞品',peer).includes('Remy AI'))
    assert.deepEqual(picks(all,'YC W24 代码开发测试工具'),picks(legacy,'YC W24 代码开发测试工具'))
  })
