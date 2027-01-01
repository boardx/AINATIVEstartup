import {recipient,type Receipt,type Result} from './receipt-contract.ts'
import {model} from './model.ts'
declare global { interface Env {RECEIPTS?:{notify(input:Receipt):Promise<Result>}} }

type Book={scope:string,team:string,studio:string}
type Row={order_id:string,kind:Receipt['kind'],resource:string,plan:Receipt['plan'],locale:Receipt['locale'],address:string}

// Called only after an exact Payment Link/order/customer/session match. The
// signed checkout address is a delivery destination, never a login identifier.
export async function remember(db:D1Database,order:string,scope:string,session:string,email:unknown){
  const mode=scope.endsWith('/live')?'live':'test'
  const address=recipient(email,mode)
  if(!address)return
  await db.prepare(`INSERT OR IGNORE INTO receipt_contacts(order_id,address,locale)
    SELECT o.id,?,coalesce((SELECT locale FROM agent_briefs b WHERE b.account_id=o.account_id AND b.scope=o.scope
      AND (b.status='waiting' OR b.order_id=o.id) ORDER BY b.created DESC LIMIT 1),'zh')
    FROM billing_orders o JOIN link_sessions s ON s.order_id=o.id AND s.scope=o.scope
    WHERE o.scope=? AND o.id=? AND s.session=? AND s.failed=0
    AND o.status NOT IN ('expired','failed','canceled','review') AND o.consent_at>=unixepoch()-86400`)
    .bind(address,scope,order,session).run()
}

const eligible=`WITH grants AS (SELECT * FROM receipt_eligible WHERE scope=?
    AND price=CASE plan WHEN 'team' THEN ? WHEN 'studio' THEN ? END),
  events AS (
    SELECT order_id,'payment' AS kind,invoice AS resource,plan,locale,address,invoice FROM grants
      WHERE stamp>=unixepoch()-86400
    UNION ALL
    SELECT g.order_id,'report',a.id,g.plan,a.locale,g.address,g.invoice FROM grants g
      JOIN agent_briefs a ON a.order_id=g.order_id AND a.account_id=g.account_id AND a.scope=g.scope
    WHERE a.status='delivered' AND a.delivered>=unixepoch()-86400 AND a.expires>unixepoch()
      AND CASE WHEN json_valid(a.report) THEN json_extract(a.report,'$.engine')=?
        AND json_array_length(a.report,'$.matches')>=3 AND json_type(a.report,'$.strategy')='object' ELSE 0 END
  ) `
const pending=`SELECT e.* FROM events e JOIN receipt_outbox q USING(order_id,kind,resource)
   WHERE q.state='pending' AND q.due<=unixepoch()
   AND (e.kind='payment' OR NOT EXISTS (SELECT 1 FROM receipt_outbox p
     WHERE p.order_id=e.order_id AND p.kind='payment' AND p.resource=e.invoice AND p.state IN ('pending','sending')))`

// State is committed before the RPC. A crash or an ambiguous response cannot
// cause a second delivery. Only an explicit rate rejection permits a retry.
export async function flush(env:Env,book:Book,cleanup=false){
  if(!env.RECEIPTS)return
  const db=env.DB
  if(cleanup)await db.batch([
    db.prepare("UPDATE receipt_outbox SET state='uncertain' WHERE state='sending' AND updated<unixepoch()-600"),
    db.prepare(`DELETE FROM receipt_contacts WHERE order_id IN (SELECT id FROM billing_orders
      WHERE status IN ('canceled','failed','expired','review') OR
        (status<>'active' AND updated<unixepoch()-86400) OR paid_until<unixepoch()-86400)`),
    db.prepare("DELETE FROM receipt_outbox WHERE updated<unixepoch()-2592000")
  ])
  const mode=book.scope.endsWith('/live')?'live':'test'
  if(mode==='test'&&book.scope!=='acct_fixture/test')return
  const args=[book.scope,book.team,book.studio,model]
  await db.prepare(eligible+`INSERT OR IGNORE INTO receipt_outbox(order_id,kind,resource)
    SELECT order_id,kind,resource FROM events`).bind(...args).run()
  for(let i=0;i<6;i++){
    const row=await db.prepare(eligible+pending+" ORDER BY q.updated,e.kind LIMIT 1").bind(...args).first<Row>()
    if(!row)break
    const keys=[row.order_id,row.kind,row.resource]
    const lock=await db.prepare(eligible+`UPDATE receipt_outbox SET state='sending',updated=unixepoch(),attempts=attempts+1
      WHERE (order_id,kind,resource)=(?,?,?) AND state='pending' AND EXISTS(
      SELECT 1 FROM (`+pending+`) x WHERE x.order_id=? AND x.kind=? AND x.resource=? AND x.address=?)
      RETURNING attempts`).bind(...args,...keys,...keys,row.address).first<{attempts:number}>()
    if(!lock)continue
    let state:Result='uncertain'
    const to=recipient(row.address,mode)
    if(!to)state='suppressed'
    else try{
      state=await env.RECEIPTS.notify({kind:row.kind,plan:row.plan,locale:row.locale,to,mode})
    }catch{ /* No unverified retransmission or provider details in logs. */ }
    const retry=state==='limited'&&lock.attempts<3
    const final=retry?'pending':state==='limited'?'failed':state
    await db.prepare(`UPDATE receipt_outbox SET state=?,updated=unixepoch(),due=unixepoch()+?
      WHERE (order_id,kind,resource)=(?,?,?) AND state='sending'`)
      .bind(final,retry?300*lock.attempts+Math.floor(Math.random()*30):0,...keys).run()
    if(final!=='accepted')console.warn({event:'receipt_not_accepted',kind:row.kind})
  }
}
export async function notices(env:Env,book:Book|null,cleanup=false){
  if(!book||!env.RECEIPTS)return
  try{await flush(env,book,cleanup)}
  catch{console.warn({event:'receipts_deferred'})}
}
