import {WorkerEntrypoint} from 'cloudflare:workers'
import {sendReceipt} from './receipts.ts'
import type {Receipt} from '../src/receipt-contract.ts'
export {default} from './worker.ts'

// Named service binding only. No HTTP route or caller-supplied message body.
export class Receipts extends WorkerEntrypoint<Env & {TRANSACTIONAL:SendEmail}> {
  async notify(input:Receipt){return sendReceipt(this.env,input)}
}
