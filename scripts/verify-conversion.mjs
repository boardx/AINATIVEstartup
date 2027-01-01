// Browser regression. Only synthetic questions, public-check, no auth writes or billing.
import {chromium} from 'playwright'
import {DatabaseSync} from 'node:sqlite'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {founderExample} from './m3-input.mjs'
import worker from '../src/index.ts'
const live=process.argv.includes('--live')
const origin=live?'https://global-startup.org':'http://127.0.0.1:8787'
const prefix='/venturescope'
const tag=live?'production':'isolated'
const limit={limit:async()=>({success:true})}
const db=live?null:new DatabaseSync('exports/venturescope.sqlite',{readOnly:true})
db?.exec("CREATE TEMP TABLE syncs(id INTEGER,finished TEXT,state TEXT,seen INTEGER,added INTEGER); ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS snap; PRAGMA query_only=ON")
const DB={prepare(sql,...p){return {bind:(...a)=>DB.prepare(sql,...a),first:()=>db.prepare(sql).get(...p),all:()=>({results:db.prepare(sql).all(...p)})}}}
globalThis.caches={default:{match:async()=>null,put:async()=>{}}}
const evidence={tag,started:new Date().toISOString(),runs:[],payment:false,qa:true}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 for(const width of [375,1440]){
 const page=await browser.newPage({viewport:{width,height:960},locale:'zh-CN',serviceWorkers:'block',extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
 page.setDefaultTimeout(live?25000:8500)
 const errors=[]
 let previews=0,analyses=0
 page.on('pageerror',e=>errors.push(e.name))
 await page.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url()),path=url.pathname.replace(/^\/venturescope/,'')
  try{
   assert.equal(url.origin,origin)
   assert.equal(r.headers()['x-gs-verification'],'public-check')
   if(r.method()!=='GET'){
    assert.equal(r.method(),'POST')
    if(path==='/api/analyze'){
     assert.equal(r.postDataJSON().localOnly,true)
     assert.equal(r.postDataJSON().query,founderExample.question)
     assert(++analyses<=1)
    }else{
     assert.equal(path,'/api/briefs/preview')
     assert.equal(r.postDataJSON().buyer,'exploring')
     assert(++previews<=1)
    }
   }
   if(live)return route.continue()
   if(path==='/api/account')return route.fulfill({json:{user:null,active:false}})
   if(path.startsWith('/api/')||path==='/research/first-users/'){
    const res=await worker.fetch(new Request(url,{headers:{'X-GS-Verification':'public-check',origin,'content-type':'application/json'},method:r.method(),body:r.postData()}),{DB,READ_LIMIT:limit,WRITE_LIMIT:limit},{waitUntil(){}})
    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})
   }
   assert(/^\/[\w.-]*$/.test(path))
   return route.fulfill({path:'public'+(path==='/'?'/index.html':path)})
  }catch(e){console.log(path,e.message.slice(0,110));errors.push(path);return route.abort()}
 })
 await page.goto(origin+'/')
 await page.fill('#idea',founderExample.question)
 await page.click('#ask .primary')
 await page.click('.fr-next [data-brief-advisor]')
 assert.equal(await page.inputValue('#brief-question'),founderExample.question)
 assert.equal(new URL(page.url()).hash,'#briefs')
 assert.equal(previews,0)
 await page.goto(origin+prefix+'/research/first-users/')
 await page.click('a[href="/#briefs/first-users"]')
 assert.match(await page.inputValue('#brief-question'),/店主还是售后主管/)
 assert.equal(await page.inputValue('#brief-form [name=buyer]'),'exploring')
 assert.equal(previews,0)
 const [resp]=await Promise.all([page.waitForResponse(r=>r.url()===origin+prefix+'/api/briefs/preview'),page.click('#brief-form button[type=submit]')])
 assert.equal(resp.status(),200)
 const q=await resp.json()
 assert(q.discovery&&q.examples.length===3&&q.usd===199&&!q.qualified)
 await page.waitForSelector('.bf-price')
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 await page.locator('#brief-quote').screenshot({path:'planning/conversion/'+tag+'-'+width+'.png'})
 await page.click('#brief-quote a.primary[href="#plans/briefs"]')
 await page.waitForSelector('[data-member=login]')
 assert.equal(previews,1)
 assert.deepEqual(errors,[])
 evidence.runs.push({width,previews,analyses,quote:q.usd,examples:q.examples.length,login:true,carried:true,errors})
 await page.close()
 }
 evidence.passed=true
}finally{
 await browser.close()
 evidence.finished=new Date().toISOString()
 writeFileSync('planning/conversion/'+tag+'.json',JSON.stringify(evidence,null,2))
 console.log(evidence)
}
