import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import Stripe from 'stripe'
import * as billing from '../src/billing.ts'

const host='https://global-startup.org'
const api=host+'/venturescope/api/'
const now=()=>Math.floor(Date.now()/1000)
const hash=value=>createHash('sha256').update(value).digest('base64url')

function database(t) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const name of ['0005_accounts','0006_subscriptions']) {
    db.exec(readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8'))
  }
  const DB={
    prepare(sql,...args){
      const s=db.prepare(sql)
      return {
        bind:(...values)=>DB.prepare(sql,...values),
        first:()=>s.get(...args)??null,
        run:()=>({meta:s.run(...args),success:true}),
        all:()=>({results:s.all(...args),success:true})
      }
    },
    batch(statements){
      db.exec('BEGIN')
      try{
        const results=statements.map(s=>s.run())
        db.exec('COMMIT')
        return results
      }catch(e){
        db.exec('ROLLBACK')
        throw e
      }
    }
  }
  return {db,DB}
}

// The real Stripe SDK builds every request and verifies each webhook. Never call the network.
function fixture(t) {
  const {db,DB}=database(t)
  const config={mode:'live',account:'acct_fixture',team:'price_team',studio:'price_studio',
    key:['rk','live',randomUUID()].join('_'),webhook:['whsec',randomUUID()].join('_'),portal:'bpc_fixture'}
  const env={DB,AI:{},STRIPE_CONFIG:JSON.stringify(config)}
  const calls=[]
  const customer={id:'cus_test',object:'customer',livemode:true}
  const session={id:'cs_test',object:'checkout.session',mode:'subscription',customer:customer.id,livemode:true,
    amount_subtotal:19900,amount_total:19900,currency:'usd',status:'open',payment_status:'unpaid',
    subscription:null,url:'https://checkout.stripe.com/fixture'}
  const item={quantity:1,current_period_end:now()+86400,price:{id:config.team,currency:'usd',
    unit_amount:19900,recurring:{interval:'month',interval_count:1}}}
  const invoice={id:'in_test',object:'invoice',customer:customer.id,livemode:true,status:'paid',
    parent:{type:'subscription_details',subscription_details:{subscription:'sub_test'}},
    subtotal:19900,amount_paid:19900,currency:'usd'}
  const subscription={id:'sub_test',object:'subscription',livemode:true,customer:customer.id,status:'active',
    items:{data:[item],has_more:false},latest_invoice:invoice,cancel_at_period_end:false,cancel_at:null}
  const charge={object:'charge',id:'ch_test',customer:customer.id,payment_intent:'pi_test',refunded:true}
  const portal={id:'bps_test',url:'https://billing.stripe.com/fixture'}
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const endpoint=new URL(url)
    assert.equal(endpoint.origin,'https://api.stripe.com')
    const route=options.method+' '+endpoint.pathname
    const body=Object.fromEntries(new URLSearchParams(options.body))
    const idempotencyKey=new Headers(options.headers).get('idempotency-key')
    calls.push({route,body,idempotencyKey})
    switch(route){
      case 'POST /v1/customers':return Response.json(customer)
      case 'POST /v1/checkout/sessions':
        session.client_reference_id=body.client_reference_id
        return Response.json(session)
      case 'GET /v1/checkout/sessions/cs_test':return Response.json(session)
      case 'GET /v1/subscriptions/sub_test':return Response.json(subscription)
      case 'GET /v1/invoices/in_test':return Response.json(invoice)
      case 'GET /v1/charges/ch_test':return Response.json(charge)
      case 'GET /v1/invoice_payments':
        assert.equal(endpoint.searchParams.get('payment[payment_intent]'),charge.payment_intent)
        return Response.json({object:'list',has_more:false,data:[{invoice}]})
      case 'POST /v1/billing_portal/sessions':return Response.json(portal)
      default:throw Error('Unexpected Stripe fixture request '+route)
    }
  })
  const stripe=new Stripe(config.key,{httpClient:Stripe.createFetchHttpClient()})
  const clients={}
  for(const username of ['owner','another']){
    const browser=randomBytes(32).toString('base64url'),token=randomBytes(32).toString('base64url')
    const account=randomUUID()
    db.prepare('INSERT INTO accounts (id,username) VALUES (?,?)').run(account,username)
    db.prepare('INSERT INTO account_sessions (browser_hash,token_hash,account_id,expires) VALUES (?,?,?,?)')
      .run(hash(browser),hash(token),account,now()+3600)
    clients[username]='__Host-gs-browser='+browser+'; __Secure-gs-session='+token
  }
  function request(path,user='owner',origin=host){
    return new Request(api+path,{method:path==='account'?'GET':'POST',headers:{origin,cookie:clients[user]||''}})
  }
  async function send(path,body={},user,origin){
    const r=await billing.billingRoute(request(path,user,origin),env,'/api/'+path,body)
    assert.equal(r.headers.get('Cache-Control'),'no-store')
    return {status:r.status,data:await r.json()}
  }
  const state=async user=>(await send('account',{},user)).data
  const analyze=(user,deep=true)=>billing.authorizeAnalysis(request('analyze',user),env,deep)
  const checkout=(params={},user,origin)=>send('billing/checkout',{plan:'team',consent:true,...params},user,origin)
  async function emit(id,type,object,secret=config.webhook){
    const payload=JSON.stringify({id,type,object:'event',created:now(),livemode:true,data:{object}})
    const signature=await stripe.webhooks.generateTestHeaderStringAsync({payload,secret})
    return billing.webhook(new Request(api+'billing/webhook',{method:'POST',body:payload,
      headers:{'Stripe-Signature':signature,'Content-Type':'application/json'}}),env)
  }
  function complete(){
    Object.assign(session,{subscription:subscription.id,payment_status:'paid',status:'complete'})
  }
  return {db,config,calls,item,session,invoice,subscription,portal,charge,send,state,analyze,checkout,emit,complete}
}

test('authentication and explicit consent precede checkout, free analysis stays available',async t=>{
  const {calls,analyze,checkout,send,state}=fixture(t)
  assert.equal(await analyze('guest',false),null)
  assert.equal((await analyze('guest')).status,401)
  assert.equal((await analyze()).status,402)
  assert.equal((await state()).active,false)
  assert.equal((await checkout({},'guest')).status,401)
  assert.equal((await checkout({},'owner','https://other.example')).status,403)
  assert.equal((await checkout({consent:false})).status,400)
  assert.equal((await checkout({plan:'free'})).status,400)
  assert.equal((await send('billing/portal',{customer:'cus_test'})).status,404)
  assert.deepEqual(calls,[])
})

test('checkout fixes the customer and price server-side and resumes the original session on retry',async t=>{
  const {calls,checkout,session,state,analyze,db}=fixture(t)
  const first=await checkout({price:'price_fake',amount:1,customer:'cus_another',quantity:5})
  assert.deepEqual(first,{status:200,data:{url:session.url}})
  const order=db.prepare('SELECT * FROM billing_orders').get()
  assert.equal(order.session,session.id)
  assert.equal(order.status,'pending')
  assert.equal(calls[0].idempotencyKey,'gs-customer-'+order.account_id)
  assert.equal(calls[1].idempotencyKey,'gs-checkout-'+order.id)
  const body=calls[1].body
  assert.equal(body.customer,'cus_test')
  assert.equal(body['line_items[0][price]'],'price_team')
  assert.equal(body['line_items[0][quantity]'],'1')
  assert.equal(body.mode,'subscription')
  assert.equal(body.client_reference_id,order.id)
  assert.equal(body.success_url,host+'/#plans/success')
  assert.equal(body.cancel_url,host+'/#plans/cancel')
  assert.deepEqual(await checkout(),first)
  assert.deepEqual(calls.map(c=>c.route),['POST /v1/customers','POST /v1/checkout/sessions','GET /v1/checkout/sessions/cs_test'])
  assert.equal((await state()).active,false)
  assert.equal((await analyze()).status,402)
})

test('a signed paid checkout grants one account access, with idempotence, portal isolation and daily quota',async t=>{
  const {calls,checkout,complete,config,db,emit,session,item,state,analyze,send,portal}=fixture(t)
  await checkout()
  complete()
  const paid=['evt_paid','checkout.session.completed',session]
  const count=calls.length
  assert.equal((await emit(...paid,'wrong-secret')).status,400)
  assert.equal(calls.length,count)
  assert.equal((await state()).active,false)
  assert((await emit(...paid)).ok)
  assert((await emit(...paid)).ok)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM billing_events').get().n,1)
  const user=await state()
  assert.equal(user.active,true)
  assert.equal(user.plan,'team')
  assert.equal(user.until,item.current_period_end)
  assert.equal(user.quota,24)
  assert.equal(user.used,0)
  assert.equal(user.portal,true)
  assert.equal((await checkout()).status,409)
  assert.equal((await state('another')).active,false)
  assert.equal((await analyze('another')).status,402)
  assert.equal((await send('billing/portal',{customer:'cus_test'},'another')).status,404)
  assert.deepEqual(await send('billing/portal',{customer:'cus_another'}),{status:200,data:{url:portal.url}})
  assert.deepEqual(calls.at(-1).body,{customer:'cus_test',configuration:config.portal,return_url:host+'/#plans/return'})
  for(let i=0;i<24;i++)assert.equal(await analyze(),null)
  assert.equal((await analyze()).status,429)
  assert.equal((await state()).used,24)
  assert.equal(await analyze('owner',false),null)
})

test('late paid invoice events cannot revive a subscription canceled at Stripe',async t=>{
  const {checkout,complete,emit,session,subscription,invoice,state,analyze}=fixture(t)
  await checkout()
  complete()
  assert((await emit('evt_paid','checkout.session.completed',session)).ok)
  assert.equal((await state()).active,true)
  subscription.status='canceled'
  assert((await emit('evt_stale','invoice.paid',invoice)).ok)
  const current=await state()
  assert.equal(current.active,false)
  assert.equal(current.status,'canceled')
  assert.equal((await analyze()).status,402)
})

test('early checkout delivery attaches a missing session, waiting for asynchronous payment before activation',async t=>{
  const {db,checkout,complete,emit,session,state,analyze}=fixture(t)
  await checkout()
  // Simulate a timeout after Stripe accepted the request but before the Worker persisted the session ID.
  db.exec('UPDATE billing_orders SET session=NULL')
  complete()
  session.payment_status='unpaid'
  assert((await emit('evt_pending','checkout.session.completed',session)).ok)
  assert.equal(db.prepare('SELECT session FROM billing_orders').get().session,session.id)
  assert.equal((await state()).active,false)
  assert.equal((await analyze()).status,402)
  session.payment_status='paid'
  assert((await emit('evt_delayed','checkout.session.async_payment_succeeded',session)).ok)
  assert.equal((await state()).active,true)
})

test('a paid event cannot activate a mismatched subscription price or another customer',async t=>{
  const {checkout,complete,emit,session,item,state}=fixture(t)
  await checkout()
  complete()
  assert((await emit('evt_other','checkout.session.completed',{...session,customer:'cus_unrelated'})).ok)
  assert.equal((await state()).active,false)
  item.price.id='price_wrong'
  assert((await emit('evt_wrong','checkout.session.completed',session)).ok)
  const current=await state()
  assert.equal(current.active,false)
  assert.equal(current.status,'review')
})

test('a refunded charge suspends access through its invoice and stale payment events cannot undo review',async t=>{
  const {checkout,complete,emit,session,charge,invoice,state,analyze}=fixture(t)
  await checkout()
  complete()
  assert((await emit('evt_paid','checkout.session.completed',session)).ok)
  assert.equal((await state()).active,true)
  assert((await emit('evt_refund','charge.refunded',charge)).ok)
  assert((await emit('evt_old','invoice.paid',invoice)).ok)
  assert.equal((await state()).status,'review')
  assert.equal((await analyze()).status,402)
})
