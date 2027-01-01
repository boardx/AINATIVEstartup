import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {directory} from '../src/directory.ts'
import {invoiceGroup} from '../src/invoice-evidence.ts'
import {speedrunGroups} from '../src/speedrun-evidence.ts'
import {directoryView} from '../public/catalog.js'

const products=[invoiceGroup,...speedrunGroups].flatMap(({key,task,companies})=>companies.map(c=>({...c,key,task})))
const projection=({key,task,check,summary,source,checked,profile})=>({key,task,summary,check,source,checked,profile})

function setup(t,snapshot=false){
  const db=snapshot?new DatabaseSync('exports/directory.sqlite',{readOnly:true}):new DatabaseSync(':memory:')
  t.after(()=>db.close())
  if(!snapshot){
    for(const file of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+file,'utf8'))
    const add=db.prepare(`INSERT INTO directory_profiles(version,id,name,website,summary,status,ai,aiBasis,tags,links,
      checked,search,kinds,stamp,priority) VALUES('v',?,?,?,'original description',?,1,'original signal','["AI"]',?,
      '2026-12-25',?,?,?,?)`)
    for(const [i,c] of [...products,{...products[0],id:'same-name'}].entries()){
      const yc=c.key==='invoice'
      const link={kind:yc?'yc':'speedrun',batch:c.cohort,source:c.profile,year:c.year,externalId:yc?c.externalId:'sr:'+c.cohort+':'+c.profile.split('/').at(-1)}
      // A profile can also serve as a core reference. Only the enrollment proves the cohort.
      const links=[{kind:'core',source:c.profile},link]
      add.run(c.id,c.name,'https://www.'+c.host+'/',yc?'Active':null,JSON.stringify(links),c.name.toLowerCase(),
        yc?1:2,link.year,i%2)
    }
    db.exec(`INSERT INTO directory_meta VALUES(1,'v','{"revision":"v","total":7,"ai":7,"yc":4,"speedrun":3,"batches":[]}')`)
  }
  const queries=[]
  const DB={prepare(sql,...args){
    const s=db.prepare(sql)
    return {bind:(...values)=>DB.prepare(sql,...values),first:async()=>{queries.push(sql);return s.get(...args)},
      all:async()=>{queries.push(sql);return {results:s.all(...args)}}}
  }}
  async function get(query={}){
    const res=await directory(DB,new URL('https://example.test/directory?'+new URLSearchParams(query)))
    assert.equal(res.status,200)
    return res.json()
  }
  return {db,get,queries}
}

test('Only the six identities in this fixture receive the minimal annotation, with original fields, order, counts and pages intact',async t=>{
  const {db,get,queries}=setup(t)
  const all=await get()
  assert.equal(queries.length,2)
  assert.equal(all.total,7)
  const expected=db.prepare('SELECT id FROM directory_profiles ORDER BY priority,stamp DESC,name COLLATE NOCASE,id').all().map(r=>r.id)
  assert.deepEqual(all.items.map(c=>c.id),expected)
  const pages=await Promise.all([1,2,3,4].map(page=>get({page,limit:2})))
  assert.deepEqual(pages.flatMap(r=>r.items),all.items)
  assert.equal((await get({group:'yc',ai:1,year:'recent'})).total,4)
  assert.equal((await get({group:'speedrun',batch:'SR006'})).total,2)
  for(const c of all.items){
    const product=products.find(p=>p.id===c.id)
    if(product)assert.deepEqual(c.productReview,projection(product))
    else assert.equal(Object.hasOwn(c,'productReview'),false)
    assert.deepEqual([c.summary,c.checked,c.aiBasis,c.ai,c.tags,c.links.length],
      ['original description','2026-12-25','original signal',true,['AI'],2])
  }
})

test('Changed identity, invalid website, unavailable status or mismatched enrollment suppresses just the card',async t=>{
  const {db,get}=setup(t)
  for(const c of [products[1],products[3]]){
    for(const change of ["name='Renamed'","website=NULL","website='https://"+c.host+".example/'",
      "website='https://user@"+c.host+"/'","website='http://"+c.host+"/'",'ai=0',
      "status='Inactive'","status='Acquired'",...(c.key==='invoice'?['status=NULL']:[]),
      "links=json_set(links,'$[1].externalId','other')","links=json_set(links,'$[1].kind','portfolio')","links=json_set(links,'$[1].batch','S24')",
      "links=json_insert(links,'$[#]',json_set(json_extract(links,'$[1]'),'$.batch','S24'))",
      "links=json_set(links,'$[1].year',2024)","links=json_set(links,'$[1].source','https://example.test/different')"]){
      db.exec('SAVEPOINT changed')
      db.prepare('UPDATE directory_profiles SET '+change+' WHERE id=?').run(c.id)
      const data=await get()
      assert.equal(data.total,7)
      assert.equal(data.items.filter(row=>row.productReview).length,5,change)
      assert.equal(Object.hasOwn(data.items.find(row=>row.id===c.id),'productReview'),false,change)
      db.exec('ROLLBACK TO changed; RELEASE changed')
    }
  }
})

test('A directory page shows dated, untested evidence, a vendor link, an enrollment link and a fixed task route',async t=>{
  const {get}=setup(t)
  const data=await get()
  const old=globalThis.document
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old})
  const element=()=>({addEventListener(){},setAttribute(){},replaceChildren(){}})
  const output=element()
  const form={...element(),elements:{group:{value:'all'},batch:{}}}
  const root={...element(),isConnected:true,querySelectorAll:()=>[],
    querySelector:s=>s==='form'?form:s==='#dir-results'?output:element()}
  globalThis.document={getElementById:()=>root}
  t.mock.method(globalThis,'FormData',function(){return [['group','all']]})
  t.mock.method(globalThis,'fetch',async()=>Response.json(data))
  const view=directoryView({health:{directory:{total:7,ai:7}},esc:String,lookup:()=>null,icon:()=>'',brand:()=>''})
  view.mount()
  await new Promise(resolve=>setImmediate(resolve))
  view.close()
  const cards=output.innerHTML.match(/<section class="dir-product"[^]*?<\/section>/g)
  assert.equal(cards.length,6)
  for(const c of products){
    const html=cards.find(s=>s.includes('aria-label="'+c.name+' 的同一任务对照"'))
    for(const value of [c.summary,c.check,c.task,c.cohort,c.checked,'未实测','厂商原文',
      'href="'+c.source+'"','href="'+c.profile+'"','href="#briefs/'+c.key+'"'])assert.ok(html.includes(value),value)
    assert.equal(html.includes('营业状态待核实'),c.key==='industrial-quotes')
    assert.equal(html.match(/rel="noopener noreferrer"/g).length,2)
  }
})

test('The current directory snapshot exposes the correct card for all six source records',
  {skip:!existsSync('exports/directory.sqlite')},async t=>{
    const {get}=setup(t,true)
    for(const c of products){
      const data=await get({q:c.name,group:c.key==='invoice'?'yc':'speedrun',batch:c.cohort,ai:1})
      const row=data.items.find(r=>r.id===c.id)
      assert.deepEqual(row?.productReview,projection(c),c.name)
    }
  })
