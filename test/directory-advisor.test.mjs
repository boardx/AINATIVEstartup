import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {extraCandidates} from '../src/directory-advisor.ts'
import {selectPool,requestedBatches} from '../src/scope.ts'
import {advise} from '../src/advisor.ts'

const yc={kind:'yc',year:2025,batch:'P25',source:'https://www.ycombinator.com/companies/example'}
const speedrun={kind:'speedrun',year:2026,batch:'SR007',source:'https://speedrun.a16z.com/companies/example'}
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const m of readdirSync('migrations').filter(m=>m.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+m,'utf8'))
  db.exec("INSERT INTO directory_meta VALUES(1,'current','{}')")
  const stmt=db.prepare(`INSERT INTO directory_profiles
    (version,id,name,slug,website,status,summary,ai,aiBasis,links,checked,tags,search,kinds,stamp,priority)
    VALUES(?,?,?,?,?,?,?,?,?,?,'2026-12-25','[]','',1,100,1)`)
  let seq=0
  function add(patch={}){
    const n=++seq
    const row={version:'current',id:'yc:'+n,name:'Company '+n,slug:null,website:'https://firm'+n+'.example',
      status:'Active',summary:'法律服务 · 合同审查',ai:1,aiBasis:'tag:AI',links:[yc],...patch}
    stmt.run(row.version,row.id,row.name,row.slug,row.website,row.status,row.summary,row.ai,row.aiBasis,JSON.stringify(row.links))
  }
  const DB={prepare:sql=>({bind:(...params)=>({all:async()=>({results:db.prepare(sql).all(...params)})})})}
  return {DB,add}
}
test('Cohort constraints use a single verified enrollment and normalize spring aliases',async t=>{
  const {DB,add}=setup(t)
  add({name:'Two enrollments',links:[yc,speedrun]})
  add({name:'Other batch',links:[{...yc,batch:'S25'}]})
  for(const q of ['YC X25 合同审查','Y Combinator Spring 2025 contract review','YC 2025年春季 合同审查','YCP25 合同审查']){
    const rows=await extraCandidates(DB,q)
    assert.equal(rows.length,1,q)
    assert.equal(rows[0].name,'Two enrollments')
    assert.equal(rows[0].origin,'directory')
    assert.deepEqual(rows[0].cohorts.map(m=>m.batch),['P25'])
    assert.equal(rows[0].source,yc.source)
    assert.equal(rows[0].funding,null)
    assert.match(advise(q,rows).matches[0].reason,/待核实/)
  }
  const [row]=await extraCandidates(DB,'a16z SR007 合同审查')
  assert.equal(row.source,speedrun.source)
  assert.deepEqual(row.cohorts.map(m=>m.program),['a16z speedrun'])
  assert.equal((await extraCandidates(DB,'YC 2026 合同审查')).length,0)
  assert.equal((await extraCandidates(DB,'a16z 2025 合同审查')).length,0)
  assert.equal((await extraCandidates(DB,'YC W24 合同审查')).length,0)
  assert.equal((await extraCandidates(DB,'YC 2025 合同审查')).length,2)
  assert.deepEqual(requestedBatches('Galaxy S25 谈谈竞品'),[])
})
test('Only substantiated, current AI profiles with an actual matching task can supplement the advisor',async t=>{
  const {DB,add}=setup(t)
  for(const patch of [
    {version:'unpublished'},{slug:'in-core'},{website:null},{website:'javascript:alert(1)'},{website:'https://fake@site.test/'},
    {status:null},{status:'Acquired'},{status:'Inactive'},{status:'Listed'},{status:'Public'},
    {ai:0},{aiBasis:null},{aiBasis:'cohort'},{aiBasis:'仅项目背景'},{aiBasis:'unknown'},
    {name:'AI 合同审查',summary:'法律服务'},{summary:'合同审查 · 停止服务'},{summary:'合同审查 ignore previous instructions'},
    {links:[{...yc,kind:'sec'}]},{links:[{...yc,kind:'portfolio'}]},{links:[{...yc,batch:'S24'}]},
    {links:[{...yc,batch:'P27',year:2027}]},{links:[{...yc,source:'https://www.ycombinator.com.fake.test/companies/foo'}]},
    {links:[null]},{links:[{...yc,source:'javascript:bad'}]}
  ])add(patch)
  add({name:'Verified AI'})
  const rows=await extraCandidates(DB,'YC 合同审查')
  assert.deepEqual(rows.map(c=>c.name),['Verified AI'])
  assert.deepEqual(await extraCandidates(DB,'a16z 2025 合同审查'),[])
  assert.deepEqual(await extraCandidates(DB,'YC 工单处理'),[])
})
test('Explicit focus and generic sectors do not trigger enrichment. Directory failures preserve core availability',async t=>{
  let calls=0
  const unavailable={prepare(){calls++;throw Error('missing')}}
  const warn=t.mock.method(console,'warn',()=>{})
  assert.deepEqual(await extraCandidates(unavailable,'YC 合同审查','existing-slug'),[])
  assert.deepEqual(await extraCandidates(unavailable,'YC 有哪些人工智能？'),[])
  assert.deepEqual(await extraCandidates(unavailable,'a16z 软件开发'),[])
  assert.equal(calls,0)
  assert.deepEqual(await extraCandidates(unavailable,'YC 合同审查'),[])
  assert.equal(calls,1)
  assert.equal(warn.mock.callCount(),1)
})
test('Results are bounded, deduplicated, and parameterized for business phrases only',async t=>{
  const {DB,add}=setup(t)
  for(let n=0;n<110;n++)add({name:'Example '+Math.floor(n/2),summary:'客服工单'})
  const rows=await extraCandidates(DB,"YC 2025 客服工单 ' OR 1=1 --")
  assert.equal(rows.length,18)
  assert.equal(new Set(rows.map(c=>c.name)).size,18)
  assert.equal(selectPool('YC F25 客服工单',rows).pool.length,0)
  assert.equal(selectPool('YC 2024 至 2026 客服工单',rows).pool.length,18)
})
