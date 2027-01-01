import type {readOperations} from './read-operations.ts'
// Central read v1. Only project-wide counters, no breakdown, amount or customer data.
export function portfolio(x:Awaited<ReturnType<typeof readOperations>>,now=Date.now()){
 const {health:h,counts:c,observed}=x
 const empty={v:1,project_id:'global-startup',groups:[]}
 if(x.project_id!==empty.project_id||x.version!==1||typeof observed!=='number'||!Number.isSafeInteger(observed)||
    observed*1000>now||now-observed*1000>300000) return empty
 const iso=new Date(observed*1000).toISOString()
 const numeric=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
 const aggregate=(n:unknown)=>numeric(n)&&(n===0||n>=5)?n:null
 const groups=[]
 if(numeric(h.sources)&&h.sources>0&&numeric(h.failing)&&h.failing<=h.sources){
  groups.push({source:'service',observed:iso,metrics:{checks:h.sources,errors:h.failing,healthy:h.sources-h.failing,
    heartbeatAgeSec:numeric(h.last_ok)&&h.last_ok<=observed?observed-h.last_ok:null}})
 }
 const dailyRequests=aggregate(x.days.find(r=>r.day===iso.slice(0,10))?.requests)
 if(numeric(c.active)&&numeric(c.linked_invoices)&&numeric(c.orders)&&c.active<=c.linked_invoices&&c.active<=c.orders&&
    numeric(c.retrieved)&&numeric(c.delivered)&&numeric(c.retained)&&c.retrieved<=c.delivered&&c.delivered<=c.retained){
  groups.push({source:'ledger',observed:iso,metrics:{dailyRequests,subscriptions:c.shared===0?aggregate(c.active):null,
    cancelled:aggregate(c.canceled),delivered:aggregate(c.delivered),retrieved:aggregate(c.retrieved)}})
 }
 return {...empty,groups}
}
