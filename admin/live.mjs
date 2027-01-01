import {project,projection} from './v2-adapter.mjs'
import {validate} from '../.local/gs-admin-v2/contract.mjs'
const requireValid=ok=>{if(!ok)throw Error('Unverified aggregate')}
const integer=n=>Number.isSafeInteger(n)&&n>=0
const schema=(o,names)=>{
 requireValid(o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).sort().join()===names.split(' ').sort().join())
}
export function liveSnapshot(record,now=Date.now()){
 schema(record,'project_id version observed counts health days')
 const {observed,counts:c,health:h,days}=record
 requireValid(record.project_id===project&&record.version===1&&integer(now)&&integer(observed)&&
  observed*1000<=now&&now-observed*1000<=300000)
 schema(c,'active canceled shared delivered retrieved signed_notices self_reported saved_accounts orders retained previews intent failed_jobs stalled_jobs retried_jobs linked_invoices unmatched flagged')
 schema(h,'sources failing last_ok successful failures profiles')
 for(const n of Object.values(c)) requireValid(integer(n))
 for(const n of Object.values(h)) requireValid(n===null||integer(n))
 requireValid(integer(h.sources)&&integer(h.failing)&&h.failing<=h.sources&&h.last_ok<=observed&&
  c.active<=c.orders&&c.saved_accounts<=c.retained&&c.self_reported<=c.retained&&c.delivered<=c.retained&&
  c.linked_invoices<=c.signed_notices&&c.active<=c.linked_invoices)
 const {active,canceled,shared,delivered,retrieved}=c
 const data=projection({project_id:project,source:'ledger',observed:new Date(observed*1000).toISOString(),
   counts:{active,canceled,shared,delivered,retrieved}},now)
 requireValid(Array.isArray(days)&&days.length<=14)
 const today=data.observed.slice(0,10)
 for(const d of days){
  schema(d,'day requests')
  requireValid(typeof d.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(d.day)&&d.day<=today&&integer(d.requests))
  const epoch=Date.parse(d.day)
  requireValid(new Date(epoch).toISOString().slice(0,10)===d.day&&observed*1000-epoch<=14*86400000)
  if(d.day<today)data.trend.push({at:d.day+'T00:00:00Z',requests:d.requests})
  else {requireValid(data.metrics.dailyRequests===null);data.metrics.dailyRequests=d.requests}
 }
 const m=data.metrics
 m.requests=m.dailyRequests
 if(h.sources>0){m.healthy=h.sources-h.failing;m.checks=h.sources;m.errors=h.failing}
 if(h.last_ok)m.heartbeatAgeSec=observed-h.last_ok
 const extra={profiles:h.profiles,ticks:h.successful,failedTicks:h.failures,previews:c.previews,saved:c.saved_accounts,
    intents:c.self_reported,orders:c.orders,invoices:c.signed_notices,failed:c.failed_jobs,stalled:c.stalled_jobs,retried:c.retried_jobs}
 const areas={overview:c.delivered,customers:m.subscriptions,gtm:c.self_reported,finance:c.signed_notices,agents:m.errors}
 return {data:validate(data,project,now),extra,areas}
}
export async function readLive(env){
 if(!env.OPERATIONS?.summary)return null
 let timer
 try{
  const raw=await Promise.race([env.OPERATIONS.summary(),new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('Unavailable')),6000)})])
  return liveSnapshot(raw)
 }catch{return null}finally{clearTimeout(timer)}
}
