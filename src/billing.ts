import Stripe from 'stripe'
import { checkLinks, linkEvent, startLink, type Links } from './links.ts'
import { events } from './billing-contract.mjs'
import { currentUser } from './accounts.ts'
import { pickLocale, resolveLocale, type Locale } from './locale.ts'

declare global { interface Env { STRIPE_CONFIG?: string, STRIPE_WEBHOOK_CONFIG?:string, STRIPE_RUNTIME_KEY?:string } }
type Plan='team'|'studio'
export type Config={mode:'live'|'test',account:string,key:string,webhook:string,portal:string,team:string,studio:string,scope:string,links?:Links}
type Order={id:string,account_id:string,plan:Plan,price:string,customer:string,origin:string,tag:string,consent_at:number,
  session:string|null,subscription:string|null,status:string,paid_until:number|null,cancel_at_end:number,revision:number}
type Delivery={id:string,type:string}
import {prices,allowances} from './plans.ts'
export {prices,allowances}
const host='https://global-startup.org'
const now=()=>Math.floor(Date.now()/1000)
const response=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store',
  'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'}})
const fail=(error:string,status=400)=>response({error},status)
const failLocale=(locale:Locale,zh:string,en:string,status=400)=>fail(pickLocale(locale,zh,en),status)
const retry=(locale:Locale='zh')=>failLocale(locale,'订阅状态正在更新，请稍后在账户页刷新。','Subscription status is updating. Refresh your account shortly.',409)
const ref=(x:string|{id:string}|null|undefined)=>typeof x==='string'?x:x?.id
function check(valid:unknown):asserts valid { if(!valid)throw Error('Inconsistent Stripe state') }
export const billingEnabled=(env:Env)=>!!(env.STRIPE_CONFIG || (env.STRIPE_WEBHOOK_CONFIG && (env.STRIPE_RUNTIME_KEY||JSON.parse(env.STRIPE_WEBHOOK_CONFIG).links)))
function setup(env:Env,url:URL,receive=false):Config|null {
  if(!billingEnabled(env)&&!(receive&&env.STRIPE_WEBHOOK_CONFIG))return null
  const c=env.STRIPE_CONFIG?JSON.parse(env.STRIPE_CONFIG):
    {...JSON.parse(env.STRIPE_WEBHOOK_CONFIG!),key:env.STRIPE_RUNTIME_KEY}
  const local=['localhost','127.0.0.1'].includes(url.hostname)
  if(c.links)checkLinks(c.links)
  // Never use a live secret in local development, or a test entitlement on a public hostname.
  check(c.mode===(local?'test':'live') && /^acct_[A-Za-z0-9]+$/.test(c.account) &&
    [c.team,c.studio].every(p=>/^price_[A-Za-z0-9]+$/.test(p)) && c.team!==c.studio &&
    /^bpc_[A-Za-z0-9]+$/.test(c.portal) && /^whsec_\S+$/.test(c.webhook) &&
    (c.links || (!c.key && receive && !billingEnabled(env)) || (typeof c.key==='string' && c.key.startsWith('rk_'+c.mode+'_'))))
  return {...c,scope:c.account+'/'+c.mode}
}
function client(c:Config) {
  return new Stripe(c.key,{apiVersion:'2026-12-16.endive',httpClient:Stripe.createFetchHttpClient(),
    maxNetworkRetries:1,timeout:9000,telemetry:false})
}
// A scheduled job can inspect the merchant and price identifiers but never receives keys.
export function priceBook(env:Env) {
  if(!billingEnabled(env))return null
  const mode=JSON.parse((env.STRIPE_CONFIG||env.STRIPE_WEBHOOK_CONFIG)!).mode
  const c=setup(env,new URL(mode==='test'?'http://localhost':host))
  return c?{scope:c.scope,team:c.team,studio:c.studio}:null
}
export function requestScope(env:Env,url:URL) {
  return setup(env,url)?.scope
}
function eligible(o:Order|null,c:Config) {
  return !!o && o.status==='active' && !!o.subscription && o.price===c[o.plan] && (o.paid_until??0)>now()
}
const open="status NOT IN ('canceled','expired','failed')"
async function order(db:D1Database,c:Config,id:string) {
  return db.prepare(`SELECT o.*,b.customer FROM billing_orders o JOIN billing_customers b USING(scope,account_id)
    WHERE o.scope=? AND o.account_id=? ORDER BY (${open}) DESC, consent_at DESC, o.rowid DESC LIMIT 1`)
    .bind(c.scope,id).first<Order>()
}
async function state(env:Env,c:Config|null,user:Awaited<ReturnType<typeof currentUser>>) {
  const o=c && user?await order(env.DB,c,user.id):null
  const active=c && eligible(o,c)
  const usage=c && user && active?await env.DB.prepare('SELECT attempts FROM agent_usage WHERE scope=? AND account_id=? AND day=CURRENT_DATE')
    .bind(c.scope,user.id).first<{attempts:number}>():null
  return response({user,billing:c?.mode??'off',active:!!active,plan:o?.plan??null,
    status:o?.status==='active'&&!active?'processing':o?.status??'none',until:o?.paid_until??null,
    cancelAtEnd:!!o?.cancel_at_end,portal:!!o?.subscription,quota:o&&active?allowances[o.plan]:0,used:usage?.attempts??0})
}

// No client-provided subscription, price, or customer identifiers are trusted.
export async function authorizeAnalysis(req:Request,env:Env,deep:boolean,action:'attempt'|'clarify'='attempt') {
  if(!deep || !billingEnabled(env))return null
  const locale=resolveLocale(req,'zh')
  const c=setup(env,new URL(req.url))
  const user=await currentUser(req,env)
  if(!user || !c)return failLocale(locale,'请先登录，再使用 AI 深度分析。','Please sign in before running deep AI analysis.',401)
  const o=await order(env.DB,c,user.id)
  if(!o||!eligible(o,c))return failLocale(locale,'AI 深度分析需要有效订阅，可切换为免费的规则分析。','Deep AI analysis requires an active subscription. You can switch to free rule-based analysis.',402)
  // A clarification still requires the same account and valid subscription,
  // but needs neither an inference binding nor a daily usage reservation.
  if(action==='clarify')return null
  if(!env.AI)return failLocale(locale,'深度分析暂时不可用，请稍后重试或使用规则分析。','Deep analysis is temporarily unavailable. Retry later or use rule-based analysis.',503)
  // Check the entitlement and consume a daily slot in the same SQL statement.
  const slot=await env.DB.prepare(`INSERT INTO agent_usage(scope,account_id)
    SELECT scope,account_id FROM billing_orders WHERE id=? AND status='active' AND paid_until>unixepoch() AND revision=?
    ON CONFLICT(scope,account_id,day) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts`)
    .bind(o.id,o.revision,allowances[o.plan]).first()
  return slot?null:failLocale(locale,'当日深度分析额度已用完或订阅有变动，请刷新账户或使用规则分析。','Daily deep analysis allowance is exhausted or subscription changed. Refresh your account or use rule-based analysis.',429)
}

function hosted(url:string|null,domain:string) {
  check(url && new URL(url).origin==='https://'+domain)
  return response({url})
}
function label(){
  const letters=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>String.fromCharCode(97+n%26)).join('')
  return 'hosted_web_0003_'+letters
}
async function checkout(db:D1Database,c:Config,stripe:Stripe,id:string,plan:Plan,origin:string,locale:Locale='zh') {
  await db.prepare('INSERT OR IGNORE INTO billing_customers(scope,account_id) VALUES (?,?)').bind(c.scope,id).run()
  const owner=await db.prepare('SELECT customer FROM billing_customers WHERE scope=? AND account_id=?').bind(c.scope,id).first<{customer:string|null}>()
  check(owner)
  if(!owner.customer) {
    const customer=await stripe.customers.create({description:'Global Startup'}, {idempotencyKey:'gs-customer-'+id})
    check(customer.livemode===(c.mode==='live'))
    await db.prepare('UPDATE billing_customers SET customer=? WHERE scope=? AND account_id=? AND customer IS NULL')
      .bind(customer.id,c.scope,id).run()
  }
  for(let i=0;i<2;i++) {
    await db.prepare(`INSERT OR IGNORE INTO billing_orders(id,scope,account_id,plan,price,origin,tag)
      VALUES(?,?,?,?,?,?,?)`).bind(crypto.randomUUID(),c.scope,id,plan,c[plan],origin,label()).run()
    const o=await order(db,c,id)
    if(!o || o.status!=='pending' || o.origin!==origin)return retry(locale)
    // The durable order precedes the network call. Persist every parameter that can vary on a retry.
    if(!o.session && now()-o.consent_at>=86400)return failLocale(locale,'此前的付款请求需要核对，请联系支持。','A previous payment request needs verification. Please contact support.',409)
    let session=o.session?await stripe.checkout.sessions.retrieve(o.session):await stripe.checkout.sessions.create({
      mode:'subscription',customer:o.customer,client_reference_id:o.id,
      line_items:[{price:o.price,quantity:1}],integration_identifier:o.tag,
      subscription_data:{billing_mode:{type:'flexible'}},adaptive_pricing:{enabled:false},
      success_url:o.origin+'/#plans/success',cancel_url:o.origin+'/#plans/cancel'
    },{idempotencyKey:'gs-checkout-'+o.id})
    verifySession(c,o,session)
    if(!o.session) {
      const stored=await db.prepare(`UPDATE billing_orders SET session=? WHERE id=? AND (session IS NULL OR session=?)
        AND status='pending' RETURNING id`).bind(session.id,o.id,session.id).first()
      if(!stored)return retry(locale)
    }
    if(session.status==='open' && (o.plan!==plan || c[plan]!==o.price)) {
      session=await stripe.checkout.sessions.expire(session.id,{}, {idempotencyKey:'gs-expire-'+o.id})
    }
    if(session.status==='expired') {
      await db.prepare(`UPDATE billing_orders SET status='expired',revision=revision+1,updated=unixepoch()
        WHERE id=? AND status='pending' AND session=?`).bind(o.id,session.id).run()
      continue
    }
    if(session.status!=='open')return retry(locale)
    return hosted(session.url,'checkout.stripe.com')
  }
  return retry(locale)
}

function verifySession(c:Config,o:Order,s:Stripe.Checkout.Session) {
  check(s.livemode===(c.mode==='live') && s.client_reference_id===o.id && ref(s.customer)===o.customer &&
    s.mode==='subscription' && (!o.session||s.id===o.session) && s.currency==='usd' && s.amount_subtotal===prices[o.plan])
}
export async function billingRoute(req:Request,env:Env,path:string,body:Record<string,unknown>) {
  const url=new URL(req.url)
  const locale=resolveLocale(req,'zh',body.locale)
  const c=setup(env,url)
  const user=await currentUser(req,env)
  if(path==='/api/account' && req.method==='GET')return state(env,c,user)
  if(req.method!=='POST')return failLocale(locale,'不支持这种操作。','Method not allowed.',405)
  if(req.headers.get('Origin')!==url.origin)return failLocale(locale,'请在本站操作。','Please submit from this site.',403)
  if(!user)return failLocale(locale,'请先登录。','Please sign in first.',401)
  if(!c)return failLocale(locale,'暂未开放付款。','Billing is not currently enabled.',503)
  if(path==='/api/billing/checkout') {
    if(body.consent!==true || (body.plan!=='team' && body.plan!=='studio'))return failLocale(locale,'请选择套餐，并确认按月自动续订。','Select a plan and confirm monthly automatic renewal.')
    if(c.links) {
      const link=await startLink(env.DB,c,user.id,body.plan,url.origin)
      return link?hosted(link,'buy.stripe.com'):retry(locale)
    }
    const stripe=client(c)
    if(env.STRIPE_WEBHOOK_CONFIG && !env.STRIPE_CONFIG) {
      const merchant=await stripe.accounts.retrieveCurrent()
      check(merchant.id===c.account && merchant.charges_enabled && merchant.payouts_enabled)
    }
    return checkout(env.DB,c,stripe,user.id,body.plan,url.origin,locale)
  }
  if(path==='/api/billing/portal') {
    const o=await order(env.DB,c,user.id)
    if(c.links && o?.subscription)return hosted(c.links.portal,'billing.stripe.com')
    if(!o?.customer||!o.subscription)return failLocale(locale,'没有可管理的订阅。','No active subscription to manage.',404)
    const stripe=client(c)
    const portal=await stripe.billingPortal.sessions.create({customer:o.customer,configuration:c.portal,return_url:url.origin+'/#plans/return'})
    return hosted(portal.url,'billing.stripe.com')
  }
  return failLocale(locale,'找不到该接口。','Endpoint not found.',404)
}

type Update={status:string,subscription?:string,until?:number,end?:boolean}
// Fetch the current Stripe objects on every delivery. Neither a browser redirect nor
// an out-of-order "paid" event is sufficient evidence of a current entitlement.
async function reconcile(stripe:Stripe,c:Config,o:Order,s:Stripe.Checkout.Session,kind:string):Promise<Update> {
  verifySession(c,o,s)
  if(s.status==='expired')return {status:'expired'}
  if(s.status==='open')return {status:'pending'}
  const subscription=ref(s.subscription)
  if(!subscription) {
    check(!o.subscription && s.payment_status==='unpaid')
    return {status:kind==='checkout.session.async_payment_failed'?'failed':'processing'}
  }
  check(!o.subscription||subscription===o.subscription)
  const sub=await stripe.subscriptions.retrieve(subscription,{expand:['latest_invoice']})
  check(sub.id===subscription && ref(sub.customer)===o.customer && sub.livemode===(c.mode==='live'))
  if(sub.status==='canceled'||sub.status==='incomplete_expired')return {subscription,status:'canceled'}
  if(o.status==='review')return {subscription,status:'review'}
  if(sub.status!=='active'||sub.pause_collection)return {subscription,status:sub.pause_collection?'paused':sub.status}
  if(s.payment_status!=='paid')return {subscription,status:'processing'}
  const item=sub.items.data[0],invoice=sub.latest_invoice
  const amount=prices[o.plan]
  if(c[o.plan]!==o.price || sub.items.has_more || sub.items.data.length!==1 || item.quantity!==1 ||
    item.price.id!==o.price || item.price.currency!=='usd' || item.price.unit_amount!==amount ||
    item.price.recurring?.interval!=='month' || item.price.recurring.interval_count!==1 ||
    s.amount_total!==amount)return {subscription,status:'review'}
  if(!invoice || typeof invoice==='string' || invoice.status!=='paid')return {subscription,status:'processing'}
  if(ref(invoice.customer)!==o.customer || ref(invoice.parent?.subscription_details?.subscription)!==subscription ||
    invoice.currency!=='usd' || invoice.subtotal!==amount || invoice.amount_paid!==amount)return {subscription,status:'review'}
  const until=Math.min(item.current_period_end,sub.cancel_at??Infinity)
  return {subscription,status:until>now()?'active':'processing',until,end:!!(sub.cancel_at_period_end||sub.cancel_at)}
}

async function commit(db:D1Database,c:Config,o:Order,sid:string,event:Delivery,u:Update) {
  // The event receipt is inserted only if this revision was applied. Concurrent
  // deliveries that lose the race must retry against fresh provider state.
  const result=await db.batch([
    db.prepare(`UPDATE billing_orders SET status=?,session=?,subscription=?,paid_until=?,cancel_at_end=?,
       updated=unixepoch(),revision=revision+1,last_event=?
       WHERE id=? AND revision=? AND (session IS NULL OR session=?)
       AND NOT EXISTS(SELECT 1 FROM billing_events WHERE scope=? AND event=?)`)
      .bind(u.status,sid,u.subscription??o.subscription,u.until??null,Number(!!u.end),event.id,o.id,o.revision,sid,c.scope,event.id),
    db.prepare(`INSERT OR IGNORE INTO billing_events(scope,event,kind,order_id) SELECT ?,?,?,id
       FROM billing_orders WHERE id=? AND last_event=?`).bind(c.scope,event.id,event.type,o.id,event.id)
  ])
  if(!result[0].meta.changes)check(await seen(db,c,event))
}
async function seen(db:D1Database,c:Config,event:Delivery){
  return db.prepare('SELECT 1 FROM billing_events WHERE scope=? AND event=?').bind(c.scope,event.id).first()
}

async function risk(db:D1Database,c:Config,stripe:Stripe,event:Stripe.Event) {
  const data=event.data.object as Stripe.Charge|Stripe.Dispute|Stripe.Radar.EarlyFraudWarning
  const id=data.object==='charge'?data.id:ref(data.charge)
  check(id)
  const charge=await stripe.charges.retrieve(id)
  const intent=ref(charge.payment_intent),customer=ref(charge.customer)
  if(!intent||!customer)return
  const owner=await db.prepare('SELECT account_id FROM billing_customers WHERE scope=? AND customer=?')
    .bind(c.scope,customer).first<{account_id:string}>()
  if(!owner)return
  const o=await order(db,c,owner.account_id)
  if(!o||['expired','failed','canceled'].includes(o.status))return
  const payments=await stripe.invoicePayments.list({payment:{type:'payment_intent',payment_intent:intent},expand:['data.invoice'],limit:100})
  check(!payments.has_more)
  if(!o.session)throw Error('Order pending')
  const session=await stripe.checkout.sessions.retrieve(o.session)
  verifySession(c,o,session)
  const subscription=ref(session.subscription)
  check(subscription)
  if(payments.data.some(p=>typeof p.invoice==='object' && p.invoice && !p.invoice.deleted &&
      ref(p.invoice.parent?.subscription_details?.subscription)===subscription)){
    await commit(db,c,o,session.id,event,{subscription,status:'review'})
    console.warn({event:'billing_review',kind:event.type})
  } else check(payments.data.length>0)
}

async function deliver(db:D1Database,c:Config,stripe:Stripe,event:Stripe.Event) {
  if(!events.includes(event.type)||await seen(db,c,event))return
  if(event.type.startsWith('charge.')||event.type.startsWith('radar.'))return risk(db,c,stripe,event)
  const obj=event.data.object as Stripe.Subscription|Stripe.Invoice|Stripe.Checkout.Session
  const customer=ref(obj.customer)
  if(!customer)return
  const owner=await db.prepare('SELECT account_id FROM billing_customers WHERE scope=? AND customer=?')
    .bind(c.scope,customer).first<{account_id:string}>()
  if(!owner)return // Other products in the merchant account.
  const o=await order(db,c,owner.account_id)
  if(!o||['canceled','expired','failed'].includes(o.status))return
  if(obj.object==='checkout.session' && obj.client_reference_id!==o.id)return
  const sid=obj.object==='checkout.session'?obj.id:o.session
  if(!sid)throw Error('Awaiting Checkout')
  const session=await stripe.checkout.sessions.retrieve(sid)
  if(obj.object!=='checkout.session') {
    const related=obj.object==='subscription'?obj.id:ref(obj.parent?.subscription_details?.subscription)
    if(!related || related!==ref(session.subscription))return
  }
  const update=await reconcile(stripe,c,o,session,event.type)
  await commit(db,c,o,sid,event,update)
}

export async function webhook(req:Request,env:Env) {
  const url=new URL(req.url)
  if(req.method!=='POST'||(!['localhost','127.0.0.1'].includes(url.hostname) &&
    (url.origin!==host||url.pathname!=='/venturescope/api/billing/webhook')))return fail('无效请求。',400)
  const c=setup(env,url,true)
  if(!c)return fail('暂未配置收款。',503)
  const signature=req.headers.get('stripe-signature')
  if(!signature||!req.body)return fail('无法验证签名。')
  const reader=req.body.getReader(), decoder=new TextDecoder()
  let raw='',size=0
  while(true) {
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>1024*1024){await reader.cancel();return fail('请求过大。',413)}
    raw+=decoder.decode(value,{stream:true})
  }
  let event
  try {
    event=await Stripe.webhooks.constructEventAsync(raw+decoder.decode(),signature,c.webhook,300,Stripe.createSubtleCryptoProvider())
  } catch {return fail('无法验证签名。')}
  if(event.livemode!==(c.mode==='live') || (event.account && event.account!==c.account))return fail('收款环境不匹配。')
  if(c.links) {
    if(events.includes(event.type))await linkEvent(env.DB,c,event,!!env.RECEIPTS)
  } else if(!c.key) {
    // During initial provisioning there are no orders. Never acknowledge a
    // delivery for an existing integration while its runtime key is missing.
    if(await env.DB.prepare('SELECT 1 FROM billing_orders WHERE scope=? LIMIT 1').bind(c.scope).first())
      return fail('正在恢复收款配置。',503)
  } else await deliver(env.DB,c,client(c),event)
  return response({received:true})
}
