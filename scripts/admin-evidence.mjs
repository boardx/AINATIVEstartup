// Offline only. Uses the public clock and a synthetic fixture, never an admin credential.
import {syntheticExample} from '../src/nerve.ts'

const day=86400000, whole=n=>Number.isSafeInteger(n)&&n>=0
const project='global-startup'
export function cloudReview(record,now=Date.now()){
 const time=Date.parse(record?.utc), ops=record?.ops
 const unknown={project_id:project,state:'unknown',as_of:null,days:null,next_possible_utc:null,
   last_finished_utc:null,errors_today:null,source_failures:null,latency_p95_ms:null,agent_runs:null}
 if(!whole(now)||!whole(time)||time>now||now-time>300000||ops?.intervalMinutes!==5||
    !Array.isArray(ops.days)||!whole(ops.lastFinished)||ops.lastFinished*1000>time||
    !whole(ops.feeds?.failed)||!whole(ops.feeds?.sources)||!whole(ops.feeds?.healthy)||
    ops.feeds.healthy+ops.feeds.failed!==ops.feeds.sources)return unknown
 const start=Math.floor(time/day)*day, byDate=new Map()
 for(const d of ops.days){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(d?.day)||!Number.isFinite(Date.parse(d.day)))return unknown
   const epoch=Date.parse(d.day)
   if(epoch>start||new Date(epoch).toISOString().slice(0,10)!==d.day||byDate.has(epoch)||
      ![d.ticks,d.successful,d.failures].every(whole)||d.successful+d.failures>d.ticks)return unknown
   byDate.set(epoch,d)
 }
 let days=0
 for(let i=1;i<=7;i++){
  const d=byDate.get(start-i*day)
  if(d?.ticks!==288||d.successful!==288||d.failures!==0)break
  days++
 }
 const today=byDate.get(start)
 const unhealthy=ops.ok!==true||ops.fresh!==true||now-ops.lastFinished*1000>=900000||
   ops.feeds.failed>0||ops.feeds.sources<9||today?.failures>0
 const missed=!!today&&(today.failures>0||today.ticks>288)
 return {...unknown,state:unhealthy?'attention':'healthy',as_of:new Date(time).toISOString(),
  last_finished_utc:new Date(ops.lastFinished*1000).toISOString(),
  errors_today:today?.failures??null,source_failures:ops.feeds.failed,days,
  next_possible_utc:new Date(start+(days===7?0:missed?8:7-days)*day).toISOString()}
}

// Explicitly simulated, in-memory cohorts. Aggregate unique stage reach, not transactions.
// No identifiers, storage, credentials, outbound transport, business or billing counters.
const route={visit:'landing',signup:'signup',activation:'report',qualified_lead:'product',
 checkout:'checkout',paid:'checkout',delivered:'delivery',repeat:'workspace'}
const stages=Object.keys(route)
export function journeyFixture(cohorts){
 if(!Array.isArray(cohorts)||cohorts.length>500)return null
 const reached=Object.fromEntries(stages.map(k=>[k,0]))
 for(const row of cohorts){
  if(!row||Object.getPrototypeOf(row)!==Object.prototype||
     Object.keys(row).sort().join()!=='basis,events,origin,project_id'||
     row.project_id!==project||row.basis!=='synthetic'||!['demo','qa','internal'].includes(row.origin)||
     !Array.isArray(row.events)||row.events.length>64||
     row.events.some(k=>!['grant','withdraw',...stages].includes(k)))return null
  if(row.origin!=='demo')continue
  let consent=false
  const seen=new Set()
  for(const event of row.events){
   if(event==='withdraw'){seen.clear();consent=false;continue}
   if(event==='grant'){consent=true;continue}
   if(consent)seen.add(event)
  }
  if(!seen.size)continue
  const batch=syntheticExample([...seen].map(stage=>({type:'journey',stage,channel:'other',route:route[stage]})))
  if(!batch)return null
  for(const e of batch.events)reached[e.stage]++
 }
 return {project_id:project,basis:'synthetic',reached}
}
