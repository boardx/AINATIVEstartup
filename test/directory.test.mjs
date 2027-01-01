import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {directory,manifest} from '../src/directory.ts'

// Exercise the deployed schema and actual SQLite JSON functions. The bindings
// adapter preserves the gap between the page query and its count query.
function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const migrations=new URL('../migrations/',import.meta.url)
  for(const name of readdirSync(migrations).filter(n=>n.endsWith('.sql')).sort())
    db.exec(readFileSync(new URL(name,migrations),'utf8'))
  const statement=db.prepare(`INSERT INTO directory_profiles
     (version,id,name,summary,ai,aiBasis,tags,links,checked,search,kinds,stamp,priority)
     VALUES (?,?,?,?,?,?,?,?,'2026-12-25',?,?,?,?)`)
  const add=(id,name,kinds,links,ai,stamp,priority,summary='',version='current')=>{
    statement.run(version,id,name,summary,ai,ai?'tag:AI':null,JSON.stringify(ai?['AI']:[]),
      JSON.stringify(links),[name,summary].join(' ').toLowerCase(),kinds,stamp,priority)
  }
  const yc={kind:'yc',year:2025,batch:'P25'}
  const sr={kind:'speedrun',year:2026,batch:'SR007'}
  const portfolio={kind:'portfolio',year:2024,date:'2024-01-17'}
  const sec={kind:'sec',year:2026,date:'2026-11-04',amount:55000}
  const txo={kind:'txo',year:2024,batch:'Spring 2024'}
  const old={kind:'yc',year:2023,batch:'W23'}
  const future={kind:'yc',year:2027,batch:'W27'}
  const core={kind:'core'}
  add('f1','Zed',1|2|4|16,[yc,sr,portfolio,sec],1,2026,0,'合同审查 Agent Studio')
  add('f2','Atlas',1|32,[yc,core],0,2025,0,'合同审查 Archive')
  add('f3','atlas',1|4,[old,{kind:'portfolio'}],1,2025,0,'AGENT labs')
  add('f4','Alpha',8,[txo],0,2024,0)
  add('f5','Not Yet',1,[future],1,2027,1)
  add('f6','AI Finance',16,[sec],0,2026,1,'rate 50% year_1')
  add('f1','Future Studio',1,[future],1,2027,0,'Agent','next')
  const batches=[yc,sr,txo,old,future].map(link=>({...link,n:link===yc?2:1}))
  const current={revision:'current',total:6,ai:3,yc:4,speedrun:1,portfolio:2,a16z:3,txo:1,sec:2,core:1,batches}
  const activate=(version,stats)=>db.prepare('INSERT OR REPLACE INTO directory_meta VALUES(1,?,?)').run(version,JSON.stringify(stats))
  activate('current',current)
  let afterRows
  function prepare(sql,...args){
    const prepared=db.prepare(sql)
    return {bind:(...values)=>prepare(sql,...values),
      first:async()=>prepared.get(...args)??null,
      all:async()=>{
        const results=prepared.all(...args)
        afterRows?.()
        return {results}
      }}
  }
  const DB={prepare}
  const request=(query={})=>directory(DB,new URL('https://example.test/api/directory?'+new URLSearchParams(query)))
  async function get(query){
    const response=await request(query)
    assert.equal(response.status,200,JSON.stringify(query))
    return response.json()
  }
  return {DB,db,get,request,activate,current,onRows:fn=>{afterRows=fn}}
}
const ids=data=>data.items.map(row=>row.id)

test('A group, year and batch must occur on a single evidence record',async t=>{
  const {get}=fixture(t)
  for(const query of [
    {group:'yc',year:2026},{group:'yc',year:2025,batch:'SR007'},
    {group:'speedrun',year:2024},{group:'portfolio',batch:'P25'},
    {group:'a16z',year:2024,batch:'SR007'},{year:2026,batch:'P25'},
    {group:'sec',year:2024},{group:'core',year:'recent'}
  ]){
    const result=await get(query)
    assert.equal(result.total,0,JSON.stringify(query))
    assert.deepEqual(result.items,[])
  }
  assert.deepEqual(ids(await get({batch:'x25',group:'yc',year:'recent'})),['f1','f2'])
  assert.deepEqual(ids(await get({group:'a16z',batch:'sr007',year:2026})),['f1'])
  assert.deepEqual(ids(await get({group:'portfolio',year:'recent'})),['f1'])
  assert.deepEqual(ids(await get({group:'yc',year:'2023'})),['f3'])
  assert.deepEqual(ids(await get({group:'yc',year:'2027'})),['f5'])
  assert.deepEqual(ids(await get({group:'sec',year:2026})),['f1','f6'])
  assert.deepEqual(ids(await get({group:'a16z'})),['f1','f3','f4'])
  assert.equal((await get({group:'a16z'})).total,3)
  assert.deepEqual((await get({group:'a16z'})).batches.map(b=>b.kind),['speedrun','txo'])
  assert.deepEqual((await get({group:'yc'})).batches.map(b=>b.batch),['P25','W23','W27'])
})

test('AI signal is explicit, independent of company name, enrollment and financing',async t=>{
  const {get}=fixture(t)
  const ai=await get({group:'ai'})
  assert.deepEqual(ids(ai),['f1','f3','f5'])
  assert.equal(ai.total,3)
  assert.deepEqual(ids(await get({ai:1})),ids(ai))
  assert.deepEqual(ids(await get({group:'yc',ai:1,year:'recent'})),['f1'])
  assert.deepEqual(ids(await get({group:'a16z',ai:1})),['f1','f3'])
  assert.equal((await get({group:'sec',ai:1})).total,1)
  const [row]=(await get({q:'AI Finance'})).items
  assert.equal(row.ai,false)
  assert.deepEqual(row.tags,[])
  assert.equal(row.aiBasis,null)
  assert.equal(row.links[0].amount,55000)
  assert.equal(ai.items[0].ai,true)
  assert.deepEqual(ai.items[0].tags,['AI'])
  for(const internal of ['priority','search','kinds','stamp','version'])assert(!(internal in row))
})

test('Pagination is stable across case-insensitive name ties, offsets and oversized pages',async t=>{
  const {get}=fixture(t)
  const all=await get()
  assert.deepEqual([all.page,all.limit,all.total],[1,25,6])
  assert.deepEqual(ids(all),['f1','f2','f3','f4','f5','f6'])
  const pages=await Promise.all([1,2,3,4].map(page=>get({limit:2,page})))
  assert(pages.every(p=>p.total===6&&p.limit===2))
  assert.deepEqual(pages.flatMap(ids),ids(all))
  assert.deepEqual(pages[3].items,[])
  const search=await get({group:'yc',q:'atlas',page:2,limit:1})
  assert.equal(search.total,2)
  assert.deepEqual(ids(search),['f3'])
})

test('Search normalizes terms, intersects them and treats SQL operators and wildcards literally',async t=>{
  const {get,request}=fixture(t)
  assert.deepEqual(ids(await get({q:'  ＡＧＥＮＴ   合同审查 agent  '})),['f1'])
  assert.deepEqual(ids(await get({q:'合同审查'})),['f1','f2'])
  assert.deepEqual(ids(await get({q:'%'})),['f6'])
  assert.deepEqual(ids(await get({q:'_'})),['f6'])
  assert.deepEqual(ids(await get({q:"' OR 1=1 --"})),[])
  assert.equal((await request({q:'合同审查'})).headers.get('cache-control'),'no-store')
  const headers=(await request({group:'yc'})).headers
  assert.match(headers.get('cache-control'),/public/)
  assert.equal(headers.get('x-content-type-options'),'nosniff')
})

test('Invalid controls fail closed with a non-cacheable response',async t=>{
  const {request}=fixture(t)
  for(const params of [{group:'constructor'},{group:'__proto__'},{group:'typo'},{ai:'yes'},
    {year:1999},{year:'2026 OR 1'},{batch:'%20'},{batch:'a'.repeat(36)},
    {q:'a'.repeat(101)},{q:'a\u0000b'},{q:'1 2 3 4 5 6 7 8 9 10'},
    {page:-1},{page:0},{page:100001},{page:1.5},{limit:0},{limit:101},{limit:'NaN'}]){
    const r=await request(params)
    assert.equal(r.status,400,JSON.stringify(params))
    assert.equal(r.headers.get('cache-control'),'no-store')
  }
})

test('Read consistency is pinned even if the active version changes before the count query',async t=>{
  const {get,onRows,activate}=fixture(t)
  const next={revision:'next',total:1,ai:1,yc:1,batches:[]}
  onRows(()=>activate('next',next))
  const first=await get({q:'agent',limit:1})
  assert.deepEqual([first.revision,first.total,first.items[0].name],['current',2,'Zed'])
  assert.equal(first.items[0].links.length,4)
  const second=await get({q:'agent'})
  assert.deepEqual([second.revision,second.total,second.items[0].name],['next',1,'Future Studio'])
  assert.deepEqual(ids(await get()),['f1'])
})

test('An empty, inconsistent or missing manifest cannot expose an unfinished import',async t=>{
  const {db,DB,request,activate,current}=fixture(t)
  assert.deepEqual(await manifest(DB),current)
  for(const state of [null,{...current,total:0},{...current,revision:'wrong'}]){
    if(state===null)db.exec('DELETE FROM directory_meta')
    else activate('current',state)
    assert.equal(await manifest(DB),null)
    const r=await request()
    assert.equal(r.status,503)
    assert.equal(r.headers.get('cache-control'),'no-store')
  }
})
