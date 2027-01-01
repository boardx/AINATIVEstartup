import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {advise} from '../src/advisor.ts'
import {founderMarket} from '../src/founder-market.ts'
import {selectPool} from '../src/scope.ts'
import {catalog} from '../src/store.ts'

const query='创业公司数据库，跟踪融资和竞品动态'
function profile(slug,summary,extras={}){
  return {slug,name:slug,sector:'research',origin:'curated',summary,checked:'2026-11-01',
    website:'https://'+slug+'.example/',source:'https://'+slug+'.example/product',
    funding:5000,announced:'2025-03-03',fundingUrl:'https://'+slug+'.example/funding',...extras}
}
const partials=[profile('tracker','跟踪融资动态。'),profile('watch','跟踪竞品并筛选竞品。')]
function run(text,companies,ids=[]){
  const db={prepare:()=>({bind:raw=>({all:async()=>{ids.push(...JSON.parse(raw));return {results:[]}}})})}
  return founderMarket(db,text,advise(text,companies),companies,'')
}

test('Partial coverage counts distinct curated firms only, leaving disclosure and signals strictly scoped',async()=>{
  const ids=[]
  const m=await run(query,[...partials,{...partials[0],slug:'another',name:'Another'},
    profile('directory-yc-123','跟踪融资动态。',{origin:'directory'}),
    profile('wd-q1','跟踪竞品。',{origin:'wikidata'}),
    profile('other','跟踪融资动态。',{sector:'sales'}),
    profile('all',query),profile('second',query,{funding:null}),profile('none','检索学术论文。')],ids)
  assert.deepEqual([m.pool,m.comparable,m.partial,m.knownFunding],[5,2,2,1])
  assert.deepEqual(ids,['all','second'])
  assert.match(m.summary,/披露率 50%.*2 家仅部分匹配.*公司与投融资情报 3 家、融资跟踪 3 家、竞品监测 3 家.*不能相加/)
  assert.deepEqual(m.signals.map(s=>new URL(s.url).hostname),['all.example','second.example'])
})

test('No complete matches still shows category counts, without a percentage or an inferred signal',async()=>{
  const ids=[]
  const m=await run(query,partials,ids)
  assert.deepEqual([m.pool,m.comparable,m.partial,m.knownFunding],[2,0,2,0])
  assert.match(m.summary,/披露率无法计算.*公司与投融资情报 1 家、融资跟踪 1 家、竞品监测 1 家/)
  assert.doesNotMatch(m.summary,/%|NaN|Infinity/)
  assert.deepEqual([ids,m.signals],[[],[]])
  for(const text of ['跟踪竞品','研究']){
    const single=await run(text,partials)
    assert.equal(single.partial,undefined)
    assert.doesNotMatch(single.summary,/部分匹配|不能相加/)
  }
})

test('Four visible task counts never relax the all-task condition',async()=>{
  const firstFour=query+'，匹配投资人'
  const m=await run(firstFour+'，支持知识库检索和市场调研',[profile('four',firstFour)])
  assert.deepEqual([m.comparable,m.partial,m.signals.length],[0,1,0])
  assert.match(m.summary,/按前四项统计，.*竞品监测 1 家/)
  assert.doesNotMatch(m.summary,/企业知识检索 \d 家|市场调研 \d 家/)
})

const core=new URL('../exports/venturescope.sqlite',import.meta.url)
const directory=new URL('../exports/directory.sqlite',import.meta.url)
test('The Global Startup three-task search shows overlapping specialist coverage in the active snapshot',{
  skip:!(existsSync(core)&&existsSync(directory))&&process.env.GS_MATCH_SNAPSHOT!=='1'
},async t=>{
  const sqlite=new DatabaseSync(core,{readOnly:true})
  t.after(()=>sqlite.close())
  sqlite.prepare('ATTACH DATABASE ? AS dir').run(directory.href+'?mode=ro')
  sqlite.exec('PRAGMA query_only=ON')
  const prepare=(sql,...params)=>({bind:(...p)=>prepare(sql,...p),all:async()=>({results:sqlite.prepare(sql).all(...params)})})
  const db={prepare}
  const {pool,scope}=selectPool(query,await catalog(db))
  const m=await founderMarket(db,query,advise(query,pool),pool,scope)
  // The new radar-analysis profile is in the research pool, not a market-intelligence competitor.
  assert(pool.some(c=>c.slug==='org-groundzero-space'&&c.sector==='research'))
  assert.deepEqual([m.pool,m.comparable,m.partial,m.knownFunding,m.signals.length],[149,0,6,0,0])
  assert.match(m.summary,/公司与投融资情报 4 家、融资跟踪 2 家、竞品监测 2 家/)
})
