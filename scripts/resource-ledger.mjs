// Offline projection for the eventual central resource schema. No provider calls,
// reservations, business state, account IDs or export transports.
const units=new Map([['research','neurons'],['compute','requests'],['database','rows_read'],['receipts','messages']])
export function simulateLedger(batch,cap){
  if(!Array.isArray(batch))throw Error('need synthetic rows')
  const keys=new Map(),totals=new Map()
  for(const row of batch){
    if(!row||Object.keys(row).sort().join()!=='amount,counter,mode,sequence,usd'||row.mode!=='synthetic'||row.usd!==0||
       !units.has(row.counter)||!Number.isSafeInteger(row.sequence)||row.sequence<1||
       !Number.isSafeInteger(row.amount)||row.amount<1)throw Error('invalid local fixture')
    const key=row.counter+'/'+row.sequence
    if(keys.has(key)){
      if(keys.get(key)!==row.amount)throw Error('conflicting replay')
      continue
    }
    const n=(totals.get(row.counter)??0)+row.amount
    const limit=Object.hasOwn(cap??{},row.counter)?cap[row.counter]:null
    if(!Number.isSafeInteger(limit)||!Number.isSafeInteger(n)||n>limit)throw Error('missing or exceeded allowance')
    totals.set(row.counter,n)
    keys.set(key,row.amount)
  }
  return {project:'global-startup',mode:'synthetic',live:false,totals:[...totals].map(([counter,amount])=>({counter,unit:units.get(counter),amount}))}
}
