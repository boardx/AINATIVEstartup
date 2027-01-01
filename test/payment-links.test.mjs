import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import Stripe from 'stripe'
import * as billing from '../src/billing.ts'
import {flush} from '../src/receipts.ts'
import {model} from '../src/model.ts'

const host='https://global-startup.org'
const api=host+'/venturescope/api/'
const now=()=>Math.floor(Date.now()/1000)
const hash=value=>createHash('sha256').update(value).digest('base64url')

function database(t) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const name of ['0005_accounts','0006_subscriptions','0007_links','0008_risk_index']) {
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

// This flow has a webhook secret and signed fixtures, but no Stripe API key.
async function fixture(t,plan='team'){
  const {db,DB}=database(t)
  const calls=t.mock.method(globalThis,'fetch',async()=>{throw Error('Network disabled in Payment Link tests')})
  t.after(()=>assert.equal(calls.mock.callCount(),0))
  const links={team:{id:'plink_team',url:'https://buy.stripe.com/team'},
    studio:{id:'plink_studio',url:'https://buy.stripe.com/studio'},portal:'https://billing.stripe.com/p/login/test'}
  const config={mode:'live',account:'acct_fixture',team:'price_team',studio:'price_studio',
    webhook:['whsec',randomUUID()].join('_'),portal:'bpc_fixture',links}
  const env={DB,AI:{},STRIPE_WEBHOOK_CONFIG:JSON.stringify(config)}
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

  const order=await checkout({plan})
  assert.equal(order.status,200)
  const url=new URL(order.data.url)
  assert.equal(url.origin+url.pathname,links[plan].url)
  const reference=url.searchParams.get('client_reference_id')
  assert(reference && reference!==(await state()).user.id)
  const created=now(), end=created+86400, amount=plan==='team'?19900:149000
  const metadata={app:'global-startup.org'}
  const base={metadata,created,livemode:true,customer:'cus_1',currency:'usd'}
  const session={...base,id:'cs_1',object:'checkout.session',payment_link:links[plan].id,
    mode:'subscription',subscription:'sub_1',invoice:'in_1',client_reference_id:reference,
    status:'complete',payment_status:'paid',amount_subtotal:amount,amount_total:amount}
  const item={quantity:1,current_period_end:end,current_period_start:created,
    price:{id:config[plan],currency:'usd',unit_amount:amount,recurring:{interval:'month',interval_count:1}}}
  const subscription={...base,id:'sub_1',object:'subscription',status:'active',latest_invoice:'in_1',
    cancel_at_period_end:false,cancel_at:null,items:{data:[item],has_more:false}}
  const invoice={...base,id:'in_1',object:'invoice',status:'paid',subtotal:amount,amount_paid:amount,
    parent:{type:'subscription_details',subscription_details:{metadata,subscription:'sub_1'}},
    payments:{has_more:false,data:[{payment:{type:'payment_intent',payment_intent:'pi_1'},status:'paid',amount_paid:amount}]},
    lines:{has_more:false,data:[{period:{start:created,end},pricing:{type:'price_details',
      price_details:{price:config[plan]}},amount,quantity:1}]}}
  const charge={...base,object:'charge',id:'ch_1',payment_intent:'pi_1',refunded:true,amount,amount_refunded:amount}
  const events={
    session:['checkout.session.completed',session],
    settled:['checkout.session.async_payment_succeeded',session],
    declined:['checkout.session.async_payment_failed',{...session,payment_status:'unpaid'}],
    dispute:['charge.dispute.created',{object:'dispute',id:'dp_1',payment_intent:'pi_1'}],
    fraud:['radar.early_fraud_warning.created',{object:'radar.early_fraud_warning',id:'issfr_1',payment_intent:'pi_1'}],
    payment:['invoice_payment.paid',{object:'invoice_payment',id:'inpay_1',invoice:'in_1',...invoice.payments.data[0]}],
    subscription:['customer.subscription.created',subscription],
    invoice:['invoice.paid',invoice],
    canceled:['customer.subscription.deleted',{...subscription,status:'canceled'}],
    past_due:['customer.subscription.updated',{...subscription,status:'past_due'}],
    refund:['charge.refunded',charge]
  }
  async function emit(name,options={}){
    const [type,object]=events[name]
    const payload=JSON.stringify({id:'evt_'+(options.id??name),object:'event',type,livemode:true,
      created:created+(options.delay??0),data:{object:{...object,...options.patch}}})
    const signature=await Stripe.webhooks.generateTestHeaderStringAsync({payload,secret:options.secret??config.webhook})
    return billing.webhook(new Request(api+'billing/webhook',{method:'POST',body:payload,
      headers:{'Stripe-Signature':signature,'Content-Type':'application/json'}}),env)
  }
  async function activate(order=['session','subscription','invoice']){
    for(const [index,name] of order.entries()){
      const result=await emit(name)
      assert(result.ok,name+' returned '+result.status)
      assert.equal((await state()).active,index===2,'after '+order.slice(0,index+1).join(', '))
    }
  }
  return {db,env,reference,state,analyze,send,emit,activate,checkout,end,links,invoice,item}
}

for(const sequence of [
  ['session','subscription','invoice'],['session','invoice','subscription'],
  ['invoice','subscription','session'],['invoice','session','subscription'],
  ['subscription','invoice','session'],['subscription','session','invoice']
]){
  test('Payment Links require all three signed events, delivered as '+sequence.join(' / '),async t=>{
    const {activate,emit,state,end}=await fixture(t)
    await activate(sequence)
    for(const name of sequence)assert((await emit(name)).ok)
    const user=await state()
    assert.equal(user.until,end)
    assert.equal(user.active,true)
    assert.equal(user.quota,24)
    assert.equal(user.plan,'team')
    assert.equal((await state('another')).active,false)
  })
}

test('Payment Links enforce login, consent, user isolation, portal and quota without a runtime key',async t=>{
  const {activate,state,analyze,send,checkout,links}=await fixture(t)
  assert.equal((await checkout({},'guest')).status,401)
  assert.equal((await checkout({consent:false})).status,400)
  assert.equal((await analyze('guest')).status,401)
  assert.equal((await analyze()).status,402)
  assert.equal(await analyze('guest',false),null)
  await activate()
  assert.equal((await checkout()).status,409)
  assert.equal((await state()).portal,true)
  assert.equal((await send('billing/portal')).data.url,links.portal)
  assert.equal((await analyze('another')).status,402)
  for(let i=0;i<24;i++)assert.equal(await analyze(),null)
  assert.equal((await analyze()).status,429)
  assert.equal((await state()).used,24)
})

test('Studio Payment Links receive their own quota and price',async t=>{
  const {activate,state}=await fixture(t,'studio')
  await activate()
  assert.equal((await state()).quota,240)
  assert.equal((await state()).plan,'studio')
})

for(const plan of ['team','studio']){
  test('a link with no subscription metadata still reconciles its own '+plan+' price',async t=>{
    const {emit,state,analyze}=await fixture(t,plan)
    const parent={type:'subscription_details',subscription_details:{subscription:'sub_1',metadata:null}}
    await emit('invoice',{patch:{parent}})
    await emit('past_due',{id:'activated',patch:{metadata:{},status:'active'}})
    await emit('subscription',{patch:{metadata:{},status:'incomplete'}})
    assert.equal((await analyze()).status,402)
    await emit('session')
    assert.equal((await state()).active,true)
    assert.equal((await state()).plan,plan)
    await emit('canceled',{patch:{metadata:{}}})
    await emit('past_due',{id:'late',patch:{metadata:{},status:'active'},delay:10})
    assert.equal((await analyze()).status,402)
  })
}

for(const snapshot of ['invoice','subscription']){
  for(const conflict of ['price','app']){
    test('metadata fallback rejects conflicting '+conflict+' on '+snapshot,async t=>{
      const {emit,db,analyze,invoice,item}=await fixture(t)
      const metadata=conflict==='app'?{app:'another-app'}:{}
      const price=conflict==='price'?'price_other':'price_team'
      const line={...invoice.lines.data[0],pricing:{type:'price_details',price_details:{price}}}
      const patch=snapshot==='invoice'?{
        parent:{type:'subscription_details',subscription_details:{subscription:'sub_1',metadata}},
        lines:{has_more:false,data:[line]}
      }:{metadata,items:{has_more:false,data:[{...item,price:{...item.price,id:price}}]}}
      for(const name of ['subscription','invoice','session'])await emit(name,name===snapshot?{patch}:{})
      assert.equal(db.prepare('SELECT count(*) n FROM link_'+snapshot+'s').get().n,0)
      assert.equal((await analyze()).status,402)
    })
  }
}

test('a renewal extends access only after the next invoice and subscription agree',async t=>{
  const {activate,emit,end,state,invoice,item}=await fixture(t)
  await activate()
  const until=end+86400
  const nextLine={...invoice.lines.data[0],period:{start:end,end:until}}
  await emit('invoice',{id:'next',delay:5,patch:{id:'in_2',lines:{has_more:false,data:[nextLine]},
    payments:{has_more:false,data:[{payment:{type:'payment_intent',payment_intent:'pi_2'},status:'paid',amount_paid:19900}]}}})
  assert.equal((await state()).until,end)
  await emit('past_due',{id:'renewed',delay:6,patch:{status:'active',latest_invoice:'in_2',
    items:{has_more:false,data:[{...item,current_period_start:end,current_period_end:until}]}}})
  const current=await state()
  assert.equal(current.active,true)
  assert.equal(current.until,until)
})

test('invalid signatures and unknown references cannot attach payments to a pending order',async t=>{
  const {emit,state,analyze}=await fixture(t)
  assert.equal((await emit('session',{secret:'incorrect'})).status,400)
  await emit('session',{id:'unrelated',patch:{client_reference_id:randomUUID()}})
  await emit('subscription')
  await emit('invoice')
  assert.equal((await state()).active,false)
  assert.equal((await analyze()).status,402)
})

test('a signed but underpaid invoice cannot authorize deep analysis',async t=>{
  const {emit,state,analyze}=await fixture(t)
  await emit('session')
  await emit('subscription')
  await emit('invoice',{patch:{amount_paid:1}})
  assert.equal((await state()).active,false)
  assert.equal((await analyze()).status,402)
})

for(const [event,patch] of [['session',{payment_link:'plink_studio'}],['invoice',{customer:'cus_other'}]]){
  test('Payment Links reject a mismatched '+event+' despite a valid signature',async t=>{
    const {state,emit,analyze}=await fixture(t)
    for(const name of ['subscription','invoice','session'])await emit(name,event===name?{patch}:{})
    assert.equal((await state()).active,false)
    assert.equal((await analyze()).status,402)
  })
}

for(const kind of ['canceled','past_due','refund']){
  test('Payment Links suspend access after '+kind+' despite a late paid invoice',async t=>{
    const {emit,state,analyze,activate}=await fixture(t)
    await activate()
    assert((await emit(kind,{delay:10})).ok)
    assert.equal((await state()).active,false)
    assert((await emit('invoice',{id:'late',delay:1})).ok)
    assert.equal((await state()).active,false)
    assert.equal((await analyze()).status,402)
  })
}

for(const kind of ['refund','dispute','fraud']){
  test('an early '+kind+' blocks access even before the separate payment event arrives',async t=>{
    const {emit,state,analyze}=await fixture(t)
    for(const event of [kind,'invoice','subscription','session','session','payment','invoice']) {
      assert((await emit(event)).ok)
      assert.equal((await state()).active,false,event)
    }
    assert.equal((await analyze()).status,402)
  })
}

test('a failed hold update rolls back the grant and allows redelivery',async t=>{
  const {db,emit,state}=await fixture(t)
  for(const name of ['dispute','subscription','invoice'])assert((await emit(name)).ok)
  db.exec(`CREATE TRIGGER fail_hold BEFORE UPDATE OF status ON billing_orders
    WHEN NEW.status='review' BEGIN SELECT RAISE(ABORT,'simulated storage failure'); END`)
  await assert.rejects(emit('session'),/simulated storage failure/)
  assert.equal((await state()).active,false)
  assert.equal(db.prepare('SELECT count(*) n FROM billing_events').get().n,0)
  db.exec('DROP TRIGGER fail_hold')
  assert((await emit('session')).ok)
  assert.equal(db.prepare('SELECT status FROM billing_orders').get().status,'review')
})

test('a late invoice payment resolves the dispute when invoice.paid omits payments',async t=>{
  const {emit,state,analyze}=await fixture(t)
  await emit('session')
  await emit('subscription')
  await emit('invoice',{patch:{payments:undefined}})
  assert.equal((await state()).active,true)
  await emit('dispute')
  await emit('payment')
  assert.equal((await state()).active,false)
  assert.equal((await analyze()).status,402)
})

test('delayed checkout waits for settlement, and replay cannot reset usage',async t=>{
  const {emit,state,analyze}=await fixture(t)
  await emit('session',{patch:{payment_status:'unpaid'}})
  await emit('subscription')
  await emit('invoice')
  assert.equal((await analyze()).status,402)
  await emit('settled')
  assert.equal(await analyze(),null)
  await emit('session',{patch:{payment_status:'unpaid'}})
  await emit('settled')
  assert.equal((await state()).used,1)
})

test('async payment failure remains blocked when an earlier completion is replayed',async t=>{
  const {emit,state,analyze}=await fixture(t)
  await emit('declined',{delay:10})
  await emit('session',{patch:{payment_status:'unpaid'}})
  await emit('subscription')
  await emit('invoice')
  assert.equal((await state()).active,false)
  assert.equal((await analyze()).status,402)
})

async function noticesFixture(t){
  const f=await fixture(t)
  const {db,env,reference}=f
  db.exec(readFileSync(new URL('../migrations/0009_operations.sql',import.meta.url),'utf8'))
  db.exec("ALTER TABLE agent_briefs ADD COLUMN locale TEXT NOT NULL DEFAULT 'zh'")
  db.exec(readFileSync(new URL('../migrations/0020_receipts.sql',import.meta.url),'utf8'))
  const sent=[]
  env.RECEIPTS={notify:async r=>{sent.push(r);return 'accepted'}}
  const deliver=()=>flush(env,billing.priceBook(env))
  const active=()=>db.exec('UPDATE receipt_controls SET enabled=1')
  const complete=(email='customer@company.example',patch={})=>f.emit('session',{patch:{customer_details:{email},...patch}})
  const add=(same=true)=>db.prepare(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,
      source,qualified,plan,usd,status,delivered,report)
    SELECT ?,scope,(SELECT id FROM accounts WHERE username=?),id,'Secret Research','lead','buyer',30,5,'test',1,'team',199,
    'delivered',unixepoch(),? FROM billing_orders WHERE id=?`).run(randomUUID(),same?'owner':'another',
      JSON.stringify({engine:model,strategy:{},matches:[1,2,3]}),reference)
  return {...f,active,complete,deliver,sent,add}
}

test('notices require signed paid grant, a matching deliverable, and a separate enabled switch',async t=>{
  const f=await noticesFixture(t)
  await f.complete()
  await f.emit('subscription')
  await f.deliver()
  await f.emit('invoice')
  await f.deliver()
  assert.equal(f.sent.length,0)
  f.active()
  await Promise.all([f.deliver(),f.deliver()])
  assert.deepEqual(f.sent,[{kind:'payment',locale:'zh',plan:'team',to:'customer@company.example',mode:'live'}])
  await f.emit('invoice')
  await f.emit('settled',{patch:{customer_details:{email:'attacker@example.org'}}})
  f.add(false)
  await f.deliver()
  assert.equal(f.sent.length,1)
  f.add()
  await Promise.all([f.deliver(),f.deliver()])
  assert.deepEqual(f.sent[1],{...f.sent[0],kind:'report'})
  assert.equal(f.sent.length,2)
  await f.emit('refund')
  f.add()
  await f.deliver()
  assert.equal(f.sent.length,2)
})
test('signed invoice before checkout is safe, renewal sends once and never repeats an old report',async t=>{
  const f=await noticesFixture(t)
  f.active()
  await f.emit('invoice')
  await f.emit('subscription')
  await f.deliver()
  assert.equal(f.sent.length,0)
  await f.complete()
  f.add()
  await f.deliver()
  await f.emit('subscription',{id:'newsub',delay:4,patch:{latest_invoice:'in_renew'}})
  await f.emit('invoice',{id:'renew',delay:5,patch:{id:'in_renew'}})
  await f.deliver()
  await f.deliver()
  assert.deepEqual(f.sent.map(x=>x.kind),['payment','report','payment'])
})
test('unrelated, unsigned, and missing destinations do not persist or route notifications',async t=>{
  const f=await noticesFixture(t)
  f.active()
  await f.complete('test@example.com',{payment_link:'plink_no'})
  await f.emit('session',{secret:'bad',patch:{customer_details:{email:'other@example.com'}}})
  await f.complete('one@site.com,other@site.com')
  await f.activate()
  await f.deliver()
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM receipt_contacts').get().n,0)
  assert.equal(f.sent.length,0)
})
test('explicit rate limits retry, deleted reports cannot send, ambiguous sends never repeat',async t=>{
  const f=await noticesFixture(t)
  f.active()
  await f.complete()
  await f.emit('subscription')
  await f.emit('invoice')
  let n=0
  f.env.RECEIPTS.notify=async()=>++n===1?'limited':'uncertain'
  await f.deliver()
  await f.deliver()
  assert.equal(n,1)
  f.db.exec('UPDATE receipt_outbox SET due=0')
  await f.deliver()
  await f.deliver()
  assert.equal(n,2)
  f.add()
  f.env.RECEIPTS.notify=async()=>{n++;return 'limited'}
  await f.deliver()
  f.db.exec('DELETE FROM agent_briefs; UPDATE receipt_outbox SET due=0')
  await f.deliver()
  assert.equal(n,3)
})
