import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,day} from './autonomy-fixture.mjs'
import {acquisition} from '../src/acquisition.ts'
import {autonomous,status} from '../src/autonomy/adapter.ts'
import {card} from '../src/autonomy/surface.ts'
const dir='/venturescope/research/', host='https://global-startup.org'
const path=dir.slice('/venturescope'.length)
const read=(db,url='')=>autonomous({fetch:async()=>acquisition(path)}).fetch(new Request(host+dir+url),{DB:db},{})
const base=await acquisition(path).text()
function seed(t){
 const ctx=fixture(t)
 const {db,tick,policy}=ctx
 policy()
 db.prepare("INSERT INTO gs_stages VALUES(?,2,'ok','idle','ok','applied',unixepoch())").run(tick)
 db.prepare(`INSERT INTO gs_choices VALUES(?,2,0,?,?,'founder','proof','show','first','example','{"message":"private phrase"}')`).run(tick,tick+day,tick+7*day)
 return ctx
}
test('R6 render both languages, preserve security and all unrelated paths, no data reflection',async t=>{
 const {DB,db}=seed(t)
 const result=await read(DB)
 assert.equal(result.headers.get('Cache-Control'),'private, no-store')
 assert.equal(result.headers.get('Content-Security-Policy'),acquisition(path).headers.get('Content-Security-Policy'))
 const text=await result.text()
 assert.equal(text.match(/<h1/g).length,1)
 assert.match(text,/href="\/#briefs\/trial\/value"/)
 assert.match(text,/US\$199/)
 assert.doesNotMatch(text,/private phrase|<script|account_id|gs_daily/)
 assert.match(await (await read(DB,'?lang=en')).text(),/href="\/venturescope\/buyer#trial\/value"/)
 for(const name of ['operator','investor','founder'])for(const v of ['problem','proof','value'])for(const lang of ['en','zh'])
  assert.equal(card({segment:name,variant:v},lang).match(/<details>/g).length,3)
 assert.equal((await status(DB)).project_id,'global-startup')
 db.exec("UPDATE gs_stages SET strategy='failed'")
 assert.equal(await (await read(DB)).text(),base)
})
test('R6 a stop, stale data, incident, expiry, revoke and missing migration restore original immediately',async t=>{
 const {DB,db,policy}=seed(t)
 for(const sql of ["UPDATE gs_choices SET action='stop'","UPDATE gs_stages SET core='risk'",
 "UPDATE gs_policy SET revision=3,mode='off'","UPDATE gs_choices SET review_at=tick+1, tick=tick-1800",
 "UPDATE gs_stages SET tick=tick-1500","UPDATE gs_choices SET action='protect'","DROP TABLE gs_choices"]){
   db.exec('BEGIN;'+sql)
   assert.equal(await (await read(DB)).text(),base,sql)
   db.exec('ROLLBACK')
 }
 policy('observe')
 assert.equal(await (await read(DB)).text(),base)
})
test('R6 original Worker wins on other domains, controls, assets and payment endpoints',async t=>{
 const {DB}=seed(t)
 for(const url of [host+'/venturescope/api/briefs',host+'/venturescope/api/billing/webhook',host+'/',host+'/venturescope/buyer','https://staging.example'+dir]){
   const sentinel=new Response('original')
   const w=autonomous({fetch:async()=>sentinel})
   assert.equal(await w.fetch(new Request(url),{DB},{}),sentinel)
 }
})
test('R10 base scheduler errors retained and unapproved timers never run decisions',async t=>{
 const {DB,db,now}=fixture(t);let count=0
 const app=autonomous({scheduled:async()=>{count++;throw Error('base')}})
 await assert.rejects(()=>app.scheduled({cron:'test',scheduledTime:now*1000},{DB},{}),/base/)
 assert.equal(count,1)
 assert.equal(db.prepare('SELECT count(*) n FROM gs_choices').get().n,0)
})
