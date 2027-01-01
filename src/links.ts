import type Stripe from 'stripe'
import type { Config } from './billing.ts'
import {remember} from './receipts.ts'

type Plan='team'|'studio'
type Link={id:string,url:string}
export type Links={team:Link,studio:Link,portal:string}
const amount={team:19900,studio:149000}
const ref=(x:string|{id:string}|null|undefined)=>typeof x==='string'?x:x?.id
const keyFor=(c:Config,id:string)=>id===c.team?'team':id===c.studio?'studio':null
// Payment Link metadata is not necessarily copied to its subscription. Only
// accept untagged snapshots of our dedicated prices. A conflicting tag never
// qualifies. The signed Checkout/order and customer joins are still required.
const relevant=(m:Stripe.Metadata|null|undefined,plan:Plan|null)=>
  m?.app===undefined?plan!==null:m.app==='global-startup.org'
function ensure(condition:unknown):asserts condition{if(!condition)throw Error('Invalid Stripe configuration')}
export function checkLinks(links:Links) {
  for(const l of [links.team,links.studio]) {
    ensure(/^plink_[a-zA-Z0-9]+$/.test(l.id) && /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+$/.test(l.url))
  }
  ensure(links.team.id!==links.studio.id && links.team.url!==links.studio.url &&
    /^https:\/\/billing\.stripe\.com\/p\/login\/[a-zA-Z0-9_-]+$/.test(links.portal))
}

export async function startLink(db:D1Database,c:Config,user:string,plan:Plan,origin:string) {
  ensure(c.links)
  const link=c.links[plan]
  // Only one unresolved or active purchase per account. Changing plans invalidates
  // the previous reference. A paid or processing order cannot be replaced.
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO billing_customers(scope,account_id) VALUES (?,?)').bind(c.scope,user),
    db.prepare(`UPDATE billing_orders SET status='expired',updated=unixepoch() WHERE scope=? AND account_id=?
      AND status='pending' AND (plan<>? OR price<>? OR tag<>?)
      AND NOT EXISTS (SELECT 1 FROM link_sessions WHERE order_id=billing_orders.id)`)
      .bind(c.scope,user,plan,c[plan],link.id),
    db.prepare(`INSERT OR IGNORE INTO billing_orders(id,scope,account_id,plan,price,origin,tag)
      VALUES(?,?,?,?,?,?,?)`).bind(crypto.randomUUID(),c.scope,user,plan,c[plan],origin,link.id)
  ])
  const o=await db.prepare(`SELECT id FROM billing_orders WHERE scope=? AND account_id=? AND plan=?
    AND tag=? AND status='pending' AND NOT EXISTS(SELECT 1 FROM link_sessions WHERE order_id=billing_orders.id)`)
    .bind(c.scope,user,plan,link.id).first<{id:string}>()
  return o?link.url+'?client_reference_id='+o.id:null
}

// Risk events have no product metadata. Join them via non-reversible payment
// identifiers. Never store an unrelated payer's email, invoice or card data.
async function digest(value:string) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}
async function exception(db:D1Database,c:Config,event:Stripe.Event,reason:string) {
  await db.prepare('INSERT OR IGNORE INTO link_exceptions(scope,event,reason) VALUES (?,?,?)')
    .bind(c.scope,event.id,reason).run()
  console.warn({event:'billing_review',reason})
}
async function attach(db:D1Database,c:Config,event:Stripe.Event,s:Stripe.Checkout.Session) {
  const link=ref(s.payment_link)
  const plan=link===c.links!.team.id?'team':link===c.links!.studio.id?'studio':null
  if(!plan || s.status==='expired')return
  const owner=s.client_reference_id, sub=ref(s.subscription),customer=ref(s.customer)
  if(!owner || !sub || !customer || s.mode!=='subscription' || s.status!=='complete' ||
    s.amount_total!==amount[plan] || s.amount_subtotal!==amount[plan] || s.currency!=='usd')
    return exception(db,c,event,'checkout_fields')
  const paid=Number(s.payment_status==='paid')
  const failed=Number(event.type==='checkout.session.async_payment_failed')
  const inserted=await db.prepare(`INSERT INTO link_sessions(scope,order_id,session,customer,sub,paid,failed)
    SELECT scope,id,?,?,?,?,? FROM billing_orders WHERE scope=? AND id=? AND tag=? AND price=? AND plan=?
      AND (status='pending' OR session=?)
    ON CONFLICT(scope,order_id) DO UPDATE SET paid=max(paid,excluded.paid),failed=max(failed,excluded.failed)
      WHERE session=excluded.session AND sub=excluded.sub AND customer=excluded.customer RETURNING order_id`)
    .bind(s.id,customer,sub,paid,failed,c.scope,owner,link,c[plan],plan,s.id).first()
  if(!inserted)return exception(db,c,event,'duplicate_or_unmatched')
  return sub
}

async function subscription(db:D1Database,c:Config,event:Stripe.Event,sub:Stripe.Subscription) {
  const item=sub.items?.data?.[0], price=item?.price, plan=keyFor(c,price?.id)
  if(!relevant(sub.metadata,plan))return
  const valid=plan && !sub.items.has_more && sub.items.data.length===1 && item.quantity===1 &&
    price.currency==='usd' && price.unit_amount===amount[plan] && price.recurring?.interval==='month' &&
    price.recurring.interval_count===1
  const status=event.type==='customer.subscription.deleted'||sub.status==='incomplete_expired'?'canceled':
    !valid?'review':sub.pause_collection?'paused':sub.status
  const ending=Number(!!(sub.cancel_at_period_end||sub.cancel_at))
  // Creation and the paid update often share a second. Prefer an update
  // over creation, and a cancellation or risk state over a tie.
  const priority=event.type==='customer.subscription.created'?0:status==='active'?1+ending:3
  await db.prepare(`INSERT INTO link_subscriptions(scope,sub,customer,price,status,invoice,until_ts,ending,stamp,priority)
    VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(scope,sub) DO UPDATE SET
    price=excluded.price,status=excluded.status,invoice=excluded.invoice,until_ts=excluded.until_ts,
    ending=excluded.ending,stamp=excluded.stamp,priority=excluded.priority
    WHERE customer=excluded.customer AND status<>'canceled' AND (excluded.status='canceled' OR
      (excluded.stamp,excluded.priority)>(stamp,priority))`)
    .bind(c.scope,sub.id,ref(sub.customer)??'',price?.id??'',status,ref(sub.latest_invoice)??'',
      Math.min(item?.current_period_end??0,sub.cancel_at??Infinity),ending,event.created,priority).run()
  return sub.id
}

async function invoice(db:D1Database,c:Config,event:Stripe.Event,i:Stripe.Invoice) {
  const details=i.parent?.subscription_details,sub=ref(details?.subscription)
  const line=i.lines?.data?.[0], price=ref(line?.pricing?.price_details?.price)??''
  const plan=keyFor(c,price)
  if(!sub||!relevant(details?.metadata,plan))return
  const paid=plan && event.type==='invoice.paid' && i.status==='paid' && i.currency==='usd' &&
    !i.lines.has_more && i.lines.data.length===1 && line.quantity===1 && line.amount===amount[plan] &&
    i.subtotal===amount[plan] && i.amount_paid===amount[plan]
  const status=paid?'paid':i.status==='paid'?'review':'unpaid'
  // The signed invoice can contain payment IDs before invoice_payment.paid
  // arrives. Use both sources so a dispute can block the first grant.
  const statements=[db.prepare(`INSERT INTO link_invoices(scope,invoice,customer,sub,price,status,until_ts,stamp)
    VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(scope,invoice) DO UPDATE SET status=excluded.status,
    until_ts=excluded.until_ts,stamp=excluded.stamp WHERE customer=excluded.customer AND sub=excluded.sub
    AND (excluded.stamp>stamp OR (excluded.stamp=stamp AND excluded.status='paid'))`)
    .bind(c.scope,i.id,ref(i.customer)??'',sub,price,status,line?.period.end??0,event.created)]
  for(const p of i.payments?.data??[]) {
    const intent=ref(p.payment.payment_intent)
    if(intent && p.status==='paid')statements.push(await paymentStatement(db,c,i.id,intent))
  }
  await db.batch(statements)
  return sub
}

async function paymentStatement(db:D1Database,c:Config,invoice:string,intent:string) {
  return db.prepare('INSERT OR IGNORE INTO link_payments(scope,invoice,intent) VALUES(?,?,?)')
    .bind(c.scope,await digest(invoice),await digest(intent))
}

// The last arriving notification recomputes from all three signed snapshots.
// No ordering assumption between Checkout, subscriptions and invoices.
async function apply(db:D1Database,c:Config,sub:string,event:Stripe.Event) {
  const row=await db.prepare('SELECT order_id FROM link_sessions WHERE scope=? AND sub=?').bind(c.scope,sub).first<{order_id:string}>()
  if(!row)return
  const id=row.order_id
  await db.batch([
    db.prepare(`UPDATE billing_orders AS o SET session=s.session,subscription=s.sub,cancel_at_end=coalesce(b.ending,0),
      status=CASE WHEN o.status='canceled' OR b.status='canceled' THEN 'canceled'
        WHEN o.status='review' OR b.status='review' OR i.status='review' THEN 'review'
        WHEN s.failed AND NOT s.paid THEN 'unpaid'
        WHEN b.status IN ('unpaid','past_due','paused','incomplete') THEN b.status
        WHEN i.status='unpaid' THEN 'unpaid'
        WHEN s.paid=1 AND b.status='active' AND i.status='paid' AND b.price=o.price AND i.price=o.price
          AND min(b.until_ts,i.until_ts)>unixepoch() THEN 'active' ELSE 'processing' END,
      paid_until=min(b.until_ts,i.until_ts),updated=unixepoch(),revision=revision+1,last_event=?
      FROM link_sessions s LEFT JOIN link_subscriptions b ON b.scope=s.scope AND b.sub=s.sub AND b.customer=s.customer
      LEFT JOIN link_invoices i ON i.scope=s.scope AND i.sub=s.sub AND i.invoice=b.invoice AND i.customer=s.customer
      WHERE o.id=s.order_id AND o.id=? AND o.scope=?
      AND NOT EXISTS(SELECT 1 FROM billing_events WHERE scope=? AND event=?)`)
      .bind(event.id,id,c.scope,c.scope,event.id),
    db.prepare(`INSERT OR IGNORE INTO billing_events(scope,event,kind,order_id) VALUES(?,?,?,?)`)
      .bind(c.scope,event.id,event.type,id),
    // A previously recorded hold must never expose an active grant between commits.
    suspendStatement(db,c,sub)
  ])
}

function suspendStatement(db:D1Database,c:Config,sub?:string) {
  return db.prepare(`UPDATE billing_orders SET status='review',revision=revision+1,updated=unixepoch()
    WHERE scope=? AND status NOT IN ('canceled','review','failed','expired')
    AND subscription IN (
      SELECT r.sub FROM link_refs r JOIN link_holds h ON h.reference=r.digest AND h.scope=r.scope
       WHERE r.scope=? AND (? IS NULL OR r.sub=?)
      UNION
      SELECT r.sub FROM link_holds h JOIN link_payments p ON p.scope=h.scope AND p.intent=h.reference
       JOIN link_refs r ON r.scope=p.scope AND r.digest=p.invoice WHERE r.scope=? AND (? IS NULL OR r.sub=?)
    )`).bind(c.scope,c.scope,sub??null,sub??null,c.scope,sub??null,sub??null)
}

export async function linkEvent(db:D1Database,c:Config,e:Stripe.Event,receipts=false) {
  const obj=e.data.object
  let sub
  if(obj.object==='checkout.session')sub=await attach(db,c,e,obj)
  else if(obj.object==='subscription')sub=await subscription(db,c,e,obj)
  else if(obj.object==='invoice')sub=await invoice(db,c,e,obj)
  else if(obj.object==='invoice_payment') {
    const intent=ref(obj.payment.payment_intent),inv=ref(obj.invoice)
    if(!intent||!inv)return
    await db.batch([await paymentStatement(db,c,inv,intent),suspendStatement(db,c)])
    return
  } else if(obj.object==='charge'||obj.object==='dispute'||obj.object==='radar.early_fraud_warning') {
    const customer=obj.object==='charge'?ref(obj.customer):undefined
    const intent=ref(obj.payment_intent)
    const holds=[]
    for(const value of [customer,intent])if(value)
      holds.push(db.prepare('INSERT OR IGNORE INTO link_holds(scope,reference) VALUES(?,?)').bind(c.scope,await digest(value)))
    if(holds.length)await db.batch([...holds,suspendStatement(db,c)])
    return
  }
  if(!sub)return
  const reference=obj.object==='invoice'?obj.id:obj.object==='checkout.session'?ref(obj.customer):null
  if(reference)await db.prepare('INSERT OR IGNORE INTO link_refs(scope,digest,sub) VALUES(?,?,?)')
    .bind(c.scope,await digest(reference),sub).run()
  await apply(db,c,sub,e)
  if(receipts&&obj.object==='checkout.session'&&obj.client_reference_id&&
    (e.type==='checkout.session.completed'||e.type==='checkout.session.async_payment_succeeded')){
    await remember(db,obj.client_reference_id,c.scope,obj.id,obj.customer_details?.email)
  }
}
