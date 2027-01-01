import test from 'node:test'
import assert from 'node:assert/strict'
import {dayProof} from '../scripts/cloud-day-proof.mjs'
const t=Date.UTC(2026,11,20)/1000
const snap=delta=>({at:new Date(1000*(t+delta+10)).toISOString(),revision:'test',sources:
 ['yc','portfolio','speedrun','market','funding','india','investment'].map(feed=>({
  feed,previousChecked:delta?t:null,checked:t+delta,dailyVerified:delta>0,status:'current',fresh:true
 }))})
test('independent comparison requires both days and all seven distinct sources',()=>{
 const a=snap(0), b=snap(86400)
 assert.equal(dayProof(a,b).verified,7)
 b.sources[0].previousChecked--
 assert.equal(dayProof(a,b).verified,6)
 b.sources[1].issue='format'
 assert.equal(dayProof(a,b).verified,5)
 assert.throws(()=>dayProof(a,{...b,sources:[...b.sources,b.sources[2]]}),/Duplicate/)
 assert.throws(()=>dayProof(a,{...b,sources:b.sources.slice(1)}),/Missing/)
 assert.throws(()=>dayProof(a,{...b,revision:'other'}),/revision/)
})
test('a second read is not a second run, and successful late recovery misses the window',()=>{
 const a=snap(0)
 const later={...a,at:new Date((t+200)*1000).toISOString()}
 assert(dayProof(a,later).sources.every(s=>s.state==='not_due'))
 assert.equal(dayProof(a,snap(86399)).passed,false)
 assert.equal(dayProof(a,snap(89999)).passed,true)
 assert.equal(dayProof(a,snap(90000)).passed,false)
})
