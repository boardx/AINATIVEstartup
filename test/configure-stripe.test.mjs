import test from 'node:test'
import assert from 'node:assert/strict'
import {provision} from '../scripts/configure-stripe.mjs'
import {events} from '../src/billing-contract.mjs'

// Strictly in-memory. No SDK calls, network, secret stores or setup files.
function fixture(mode='live') {
  const live=mode==='live'
  const account='acct_merchant'
  const args=live?[mode,account,'--enable-live']:[mode,account]
  const key=char=>['rk',mode,char.repeat(20)].join('_')
  const secret=['whsec','a'.repeat(20)].join('_')
  const env={STRIPE_SETUP_KEY:key('a'),STRIPE_RUNTIME_KEY:key('b')}
  if(!live) env.STRIPE_WEBHOOK_SECRET=secret
  const merchant={id:account,charges_enabled:true,payouts_enabled:true}
  const products=[],prices=[],portals=[],hooks=[],saved=[],requests=[]
  const create=(rows,extra)=>(value,options)=>{
    assert(options.idempotencyKey)
    requests.push(options.idempotencyKey)
    const result={...value,active:true,livemode:live,...extra}
    rows.push(result)
    return result
  }
  const setup={
    accounts:{retrieveCurrent:()=>merchant},
    products:{
      retrieve:id=>{
        const found=products.find(p=>p.id===id)
        if(!found) throw Object.assign(new Error(),{statusCode:404,code:'resource_missing'})
        return found
      },
      create:create(products)
    },
    prices:{
      list:({lookup_keys})=>({data:prices.filter(p=>lookup_keys.includes(p.lookup_key))}),
      create:(p,o)=>create(prices,{id:'price_'+prices.length})(p,o)
    },
    billingPortal:{configurations:{list:()=>portals,create:create(portals,{id:'bpc_global'})}},
    webhookEndpoints:{list:()=>hooks,create:create(hooks,{status:'enabled',secret})}
  }
  const runtime={accounts:{retrieveCurrent:()=>merchant}}
  const deps={
    connect:k=>k===env.STRIPE_SETUP_KEY?setup:runtime,
    check:checked=>assert.equal(checked,live),
    save:c=>saved.push(c)
  }
  const run=()=>provision(args,env,deps)
  return {run,args,env,secret,merchant,products,prices,portals,hooks,saved,requests,runtime,deps}
}

test('provisioning pins merchant, production consent, mode and payout readiness before writing',async()=>{
  const f=fixture()
  f.args.pop()
  await assert.rejects(f.run,/--enable-live/)
  f.args.push('--enable-live')
  f.merchant.payouts_enabled=false
  await assert.rejects(f.run,/结算/)
  f.merchant.payouts_enabled=true
  f.merchant.charges_enabled=false
  await assert.rejects(f.run,/收款/)
  f.merchant.charges_enabled=true
  f.runtime.accounts.retrieveCurrent=()=>({id:'acct_another'})
  await assert.rejects(f.run,/账户不匹配/)
  f.env.STRIPE_RUNTIME_KEY=fixture('test').env.STRIPE_RUNTIME_KEY
  await assert.rejects(f.run,/受限密钥/)
  assert.deepEqual(f.requests,[])
  assert.deepEqual(f.saved,[])
})

test('provisioning stores a single runtime binding and creates isolated monthly catalog, portal and exact webhook',async()=>{
  const f=fixture()
  const result=await f.run()
  assert.equal(f.products.length,2)
  assert.deepEqual(f.prices.map(p=>[p.unit_amount,p.currency,p.recurring.interval]),[[19900,'usd','month'],[149000,'usd','month']])
  assert.equal(f.portals[0].features.subscription_cancel.mode,'at_period_end')
  assert.equal(f.hooks[0].url,'https://global-startup.org/venturescope/api/billing/webhook')
  assert.deepEqual(f.hooks[0].enabled_events,events)
  assert.equal(new Set(f.requests).size,6)
  assert.deepEqual(result,{account:'acct_merchant',mode:'live',team:'price_0',studio:'price_1',portal:'bpc_global'})
  assert.deepEqual(f.saved,[{...result,key:f.env.STRIPE_RUNTIME_KEY,webhook:f.secret}])
})

test('a lost write does not duplicate a webhook or reuse the provisioning key',async()=>{
  const f=fixture()
  const save=f.deps.save
  f.deps.save=()=>{throw Error('simulated outage')}
  await assert.rejects(f.run,/simulated outage/)
  f.deps.save=save
  await assert.rejects(f.run,/STRIPE_WEBHOOK_SECRET/)
  f.env.STRIPE_WEBHOOK_SECRET=f.secret
  await f.run()
  assert.equal(f.saved.length,1)
  assert.equal(f.hooks.length,1)
  assert.equal(f.requests.length,6)
  f.prices[0].unit_amount=1
  await assert.rejects(f.run,/套餐条件/)
  assert.equal(f.saved.length,1)
})

test('test mode requires its own forwarding secret, does not create live hooks and rejects live flags',async()=>{
  const f=fixture('test')
  f.args.push('--enable-live')
  await assert.rejects(f.run,/--enable-live/)
  f.args.pop()
  delete f.env.STRIPE_WEBHOOK_SECRET
  await assert.rejects(f.run,/签名密钥/)
  f.env.STRIPE_WEBHOOK_SECRET=f.secret
  await f.run()
  assert.equal(f.saved[0].mode,'test')
  assert.deepEqual(f.hooks,[])
})
