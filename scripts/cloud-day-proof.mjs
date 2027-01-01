// Validate two real directory snapshots without starting or forcing a cloud job.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const feeds=['yc','portfolio','speedrun','market','funding','india','investment']
const day=86400
const iso=t=>new Date(t*1000).toISOString()
export function dayProof(first,last){
  assert(first.revision&&first.revision===last.revision,'Directory revision changed')
  const t0=Date.parse(first.at)/1000,t=Date.parse(last.at)/1000
  assert(t>t0,'Need a later observation')
  const byName=snapshot=>{
    const map=new Map(snapshot.sources.map(s=>[s.feed,s]))
    assert.equal(map.size,snapshot.sources.length,'Duplicate source')
    for(const feed of feeds)assert(map.has(feed),'Missing source '+feed)
    return map
  }
  const a=byName(first),b=byName(last)
  const sources=feeds.map(feed=>{
    const baseline=a.get(feed),s=b.get(feed),start=baseline.checked
    assert(Number.isSafeInteger(start)&&start>0&&start<=t0&&baseline.fresh&&!baseline.issue,'Invalid first reading')
    assert(Number.isSafeInteger(s.checked)&&s.checked>=start&&s.checked<=t,'Invalid latest reading')
    const delta=s.checked-start
    const continuous=delta>=day&&delta<day+3600&&s.previousChecked===start
      &&s.dailyVerified===true&&iso(s.checked).slice(0,10)!==iso(start).slice(0,10)
    const current=s.status==='current'&&s.fresh===true&&!s.issue&&t-s.checked<day+3600
    const state=!current?'needs_review':continuous?'verified':delta===0&&t<start+day?'not_due':
      delta===0&&t<start+day+3600?'in_window':delta>=day+3600?'unverified_gap':'needs_review'
    return {feed,state,baseline:iso(start),latest:iso(s.checked),due:iso(start+day),deadlineExclusive:iso(start+day+3600)}
  })
  const verified=sources.filter(s=>s.state==='verified').length
  return {at:last.at,revision:last.revision,verified,required:feeds.length,passed:verified===feeds.length,sources}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [a,b]=process.argv.slice(2).map(file=>JSON.parse(readFileSync(file,'utf8')))
  const proof=dayProof(a,b)
  console.log(JSON.stringify(proof,null,2))
  if(!proof.passed)process.exitCode=proof.sources.every(s=>['not_due','in_window','verified'].includes(s.state))?2:1
}
