import {WorkerEntrypoint} from 'cloudflare:workers'
import funnel from '../scripts/funnel-audit.sql'
import {readOperations} from './read-operations.ts'
import original from './index.ts'
import {autonomous,status} from './autonomy/adapter.ts'
export default autonomous(original)

// Only available via the dedicated service binding. No fetch route or variable SQL.
export class AdminRead extends WorkerEntrypoint<Env> {
  async autonomy(){return status(this.env.DB)}
  async summary(){ return readOperations(this.env.DB,funnel) }
}

import {portfolio} from './summary-projection.ts'
export class NerveSummary extends WorkerEntrypoint<Env> {
 async read(...args:unknown[]){
   if(args.length)throw Error('no arguments')
   return portfolio(await readOperations(this.env.DB,funnel))
 }
}
