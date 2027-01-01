import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'

const base='https://global-startup.org/venturescope/'
const monitor=process.argv.includes('--watch-release')
const requireSeven=process.argv.includes('--seven-days')
assert(!process.argv.slice(2).some(o=>!['--watch-release','--seven-days'].includes(o)))
const end=Date.now()+25*60*1000
const get=async path=>{
  const r=await fetch(base+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)})
  assert.equal(r.status,200,path)
  return r
}
async function check(){
  const observed=new Date()
  const ops=await (await get('api/operations')).json()
  assert(ops.intervalMinutes===5&&Array.isArray(ops.days))
  assert(!/account_id|payment_flags|question|username|order_id|stripe|subscription|report|delivered/i.test(JSON.stringify(ops)))
  const today=observed.toISOString().slice(0,10)
  const full=ops.days.filter(d=>d.day<today&&d.successful===288&&d.ticks===288&&!d.failures)
  const complete=full.length===7&&Array.from({length:7},(_,i)=>new Date(+observed-(i+1)*86400000).toISOString().slice(0,10))
    .every(day=>full.some(d=>d.day===day))
  const fresh=ops.lastFinished && Math.abs(+observed/1000-ops.lastFinished)<900
  const recovered=ops.recoveryDrill?.matches>=3 && ops.recoveryDrill.recovered>=ops.recoveryDrill.started+180
  const healthy=!!(ops.ok&&ops.fresh&&fresh&&ops.feeds.sources>=9&&ops.feeds.failed===0&&ops.feeds.healthy===ops.feeds.sources)
  const updates=ops.feeds.items>0 && (ops.days.some(d=>d.additions>0)||ops.days.some(d=>d.syncs>0))
  const history={utc:observed.toISOString(),healthy,updates,recovered,complete,ops}
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/cloud-status.json',JSON.stringify(history,null,2)+'\n')
  console.log(history.utc,{healthy,updates,recovered,complete,last:ops.lastFinished,
    days:ops.completeDays,ticks:ops.days[0]?.ticks??0,sources:ops.feeds.healthy,items:ops.feeds.items})
  if(!healthy||!updates)return false
  const rss=await (await get('updates.xml')).text()
  const items=rss.match(/<item>/g)?.length??0
  assert.equal(items,Math.min(ops.feeds.items,30))
  assert(!/<script|<!DOCTYPE|<!ENTITY/i.test(rss))
  assert(rss.includes('https://github.com/')||rss.includes('https://pypi.org/'))
  const health=await (await get('api/health')).json()
  assert(health.ok && health.companies>1000 && health.modelBound)
  assert(health.directory?.total>=21490 && health.directory.ycRecent>=2065 && health.directory.speedrun>=321)
  const account=await (await get('api/account')).json()
  assert(account.billing==='live'&&!account.user)
  console.log({rss:items,catalog:health.directory.total,core:health.companies,revision:health.directory.revision,modelBound:health.modelBound,billing:account.billing})
  return recovered && (!requireSeven||complete)
}
for(;;){
  try{
    if(await check())break
  }catch(e){
    console.error('Public verification unavailable',e.message.slice(0,150))
  }
  if(!monitor||Date.now()>=end){process.exitCode=1;break}
  // Poll only after a future trigger could have completed, never simulate a run.
  const period=300000,offset=3*60000+20000
  await sleep(Math.min(Math.max(0,end-Date.now()),Math.max(15000,period-((Date.now()-offset)%period))))
}
