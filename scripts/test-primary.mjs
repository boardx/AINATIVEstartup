import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {primary,issuers} from '../src/cloud-primary.ts'
import {cloudRead} from '../src/cloud-cycle.ts'
import assert from 'node:assert/strict'
const db=new DatabaseSync(':memory:')
db.exec("attach database 'file:exports/directory.sqlite?mode=ro' as base;create table directory_meta as select * from base.directory_meta;create table directory_profiles as select * from base.directory_profiles")
for(const n of ['0021_enrichment','0022_primary_sources'])db.exec(readFileSync('migrations/'+n+'.sql','utf8'))
const api={prepare(sql){const q=db.prepare(sql);return {bind(...args){return {first:async()=>q.get(...args),run:async()=>q.run(...args),all:async()=>({results:q.all(...args)})}},first:async()=>q.get()}}}
const at=Math.floor(Date.now()/1000),html=readFileSync('.local/daily/yc-page.html','utf8')
await primary(api,at,async url=>{assert.match(url,/companies\/furtherai$/);return html})
let calls=0
await issuers(api,at,async url=>{calls++;return url.startsWith('https://cursor.com/')?'Cursor Series D of $2.3B, crossed $1B in annualized revenue':'absent'})
await issuers(api,at,async()=>{calls++;throw Error()})
assert.equal(calls,4)
const read=async q=>(await cloudRead(api,new URL('https://example.org/'+q))).json()
const card=(await read('?id=org-furtherai-com')).sources[0].card
assert(card.fields.some(x=>x[0]==='融资'))
assert(card.fields.some(x=>x[0]==='团队'))
assert.doesNotMatch(JSON.stringify(card),/founder_bio|user_id|linkedin|has_email|@/)
assert.equal((await read('?id=cursor')).sources[0].card.fields.length,2)
await primary(api,at+300,async()=>html)
await primary(api,at+600,async()=>{throw Error('http_429')})
await primary(api,at+900,async()=>{calls++})
assert.equal(calls,4)
assert.equal((await read('?index=1')).rows.length,2)
assert.equal((await read('')).primary.find(r=>r.feed==='profile').issues,2)
console.log('PASS primary, press dates, mismatch, throttle, search, no raw profile, retry gate')
