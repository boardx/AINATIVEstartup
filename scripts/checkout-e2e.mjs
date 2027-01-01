import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import Stripe from 'stripe'

// Disposable localhost Worker only. No live credentials, external checkout navigation or Stripe HTTP calls.
const port=process.env.M3_TEST_DB?Number(process.env.M3_PORT):8797
assert(Number.isInteger(port)&&port>1023&&port<65536)
const origin='http://localhost:'+port
assert([undefined,origin,origin+'/'].includes(process.argv[2]),'Only the local fixture is supported')
const api=origin+'/venturescope/api/'
const suffix=crypto.randomUUID().replaceAll('-','')
const username='checkout-'+suffix.slice(0,12)
const timestamp=()=>Math.floor(Date.now()/1000)
async function deliver(type,object,id=crypto.randomUUID()){
  const payload=JSON.stringify({id:'evt_'+id,type,object:'event',livemode:false,
    created:timestamp(),account:'acct_fixture',data:{object}})
  const signature=await Stripe.webhooks.generateTestHeaderStringAsync({
    payload,secret:['whsec','localonlyofflinefixture'].join('_')
  })
  const res=await fetch(api+'billing/webhook',{method:'POST',redirect:'error',body:payload,
    headers:{'Content-Type':'application/json','Stripe-Signature':signature}})
  assert.equal(res.status,200,'Local webhook failed for '+type)
  assert.equal((await res.json()).received,true)
}

const en=process.env.M3_TEST_DB&&process.env.M3_EN==='yes'
const selection=process.env.M3_SELECTION==='yes'
if(selection)assert(process.env.M3_TEST_DB&&process.env.M3_MODE==='offline','M3_SELECTION requires the disposable offline Worker')
if(process.env.M3_FOUNDER==='yes')assert(process.env.M3_TEST_DB&&process.env.M3_MODE==='offline'&&!selection&&!en,
  'M3_FOUNDER requires the disposable Chinese offline Worker')
const founder=process.env.M3_FOUNDER==='yes'?await import('./m3-founder.mjs'):null
const m3=process.env.M3_TEST_DB&&!founder?await import(en&&!selection?'./m3-en.mjs':'./m3-briefs.mjs'):null
let browser,page,session,authenticatorId
let checkoutPosts=0,checkoutVisits=0
const errors=[]
async function start(credential){
  browser=await chromium.launch({channel:'chrome',headless:true})
  page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block'})
  page.setDefaultTimeout(15000)
  page.on('pageerror',err=>errors.push(err.message))
  await page.context().route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
  // Installed before the first page load. No Stripe request is ever continued,
  // including subresources, unexpected destinations and new browser contexts.
  page.on('request',req=>{
    if(req.url()===api+'billing/checkout'&&req.method()==='POST')checkoutPosts++
  })
  await page.route(url=>url.hostname==='stripe.com'||url.hostname.endsWith('.stripe.com'),route=>{
    const req=route.request(),url=new URL(req.url())
    if(!req.isNavigationRequest()||req.method()!=='GET'||req.frame()!==page.mainFrame()||
      url.origin+url.pathname!=='https://buy.stripe.com/team'||checkoutPosts!==1||checkoutVisits!==0){
      errors.push('Unexpected Stripe request blocked')
      return route.abort()
    }
    checkoutVisits++
    return route.fulfill({contentType:'text/html',headers:{
      'Content-Security-Policy':"default-src 'none'; base-uri 'none'; form-action 'none'",
      'Referrer-Policy':'no-referrer','Cache-Control':'no-store'
    },body:`<!doctype html><title>Offline checkout fixture</title>
      <a id="m3-return" href="${origin}/#plans/success">Return without payment</a>`})
  })
  session=await page.context().newCDPSession(page)
  await session.send('WebAuthn.enable')
  const created=await session.send('WebAuthn.addVirtualAuthenticator',{options:{
    protocol:'ctap2',ctap2Version:'ctap2_1',transport:'internal',hasResidentKey:true,
    hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true
  }})
  authenticatorId=created.authenticatorId
  if(credential)await session.send('WebAuthn.addCredential',{authenticatorId,credential})
}
try {
  await start()
  async function account(){
    const r=await page.request.get(api+'account',{maxRedirects:0})
    assert.equal(r.status(),200)
    assert.match(r.headers()['cache-control']||'',/no-store/)
    const data=await r.json()
    assert.equal(data.billing,'test','Requires a local Worker configured for disposable test links')
    return data
  }
  async function post(path,data,status=200){
    const r=await page.request.post(api+path,{data,maxRedirects:0,headers:{origin}})
    assert.equal(r.status(),status,'Unexpected status for '+path)
    return r.json()
  }
  async function auth(selector,path,next,attribute='data-member'){
    const [r]=await Promise.all([
      page.waitForResponse(r=>r.url()===api+'auth/'+path && r.request().method()==='POST'),
      page.click(selector)
    ])
    assert.equal(r.status(),200,'Unexpected status for '+path)
    if(process.env.M3_RECEIPTS&&path==='login/verify')await page.waitForURL(origin+'/#briefs')
    else await page.waitForSelector('['+attribute+'="'+next+'"]')
  }
  assert.equal((await account()).user,null)
  // Prove this Worker uses the expected offline fixture before creating a local account.
  await deliver('fixture.ignored',{object:'fixture'})
  if(founder)await founder.preview(page,origin,api)
  else if(m3)await m3.preview(page,origin,api)
  else await page.goto(origin+'/#plans')
  await page.fill('#register input[name="username"]',username)
  if(m3){
    await page.click('#register button')
    await m3.save(page,api)
  }else await auth('#register button[type="submit"]','register/verify','logout')
  const initial=await account()
  assert.equal(initial.user.username,username)
  assert.equal(initial.active,false)
  if(founder)await founder.draft(page,origin+'/#plans/founder')
  await post('analyze',{query:'test local AI',localOnly:false},402)
  const consent=page.locator('#checkout input[type=checkbox]')
  await consent.waitFor()
  assert.equal(await consent.isChecked(),false)
  assert(await consent.evaluate(input=>input.required&&!input.validity.valid))
  const terms=await page.innerText('#checkout label:has(input[type=checkbox])')
  assert.match(terms,/Team/)
  assert.match(terms,/\$199/)
  assert.match(terms,en?/renew/i:/自动续费/)
  if(en)assert.equal(await page.getAttribute('#checkout','data-plan'),'team')
  else assert(await page.isChecked('#checkout input[name=plan][value=team]'))
  await consent.check()
  assert.equal(checkoutPosts,0,'Consent alone must not start checkout')
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.url()===api+'billing/checkout'&&r.request().method()==='POST'),
    page.waitForSelector('#m3-return'),page.click('#checkout button')
  ])
  assert.equal(response.status(),200)
  assert.deepEqual(response.request().postDataJSON(),{plan:'team',consent:true})
  assert.equal(checkoutPosts,1)
  assert.equal(checkoutVisits,1)
  const url=new URL(page.url())
  assert.equal(url.origin+url.pathname,'https://buy.stripe.com/team')
  assert.deepEqual([...url.searchParams.keys()],['client_reference_id'])
  const reference=url.searchParams.get('client_reference_id')
  assert(reference && reference!==initial.user.id)
  // A browser return by itself is never proof of payment.
  const success=origin+'/#plans/success'
  const landing=en?origin+'/venturescope/buyer#return':success
  await Promise.all([
    page.waitForURL(success,{waitUntil:'commit'}),page.waitForURL(landing),page.click('#m3-return')
  ])
  await page.waitForSelector(en?'[data-act=logout]':'[data-member=logout]')
  assert.equal(page.url(),landing)
  const returned=await account()
  assert.deepEqual(returned.user,initial.user)
  assert.equal(returned.active,false)
  assert.equal(returned.status,'pending')
  assert.equal(returned.quota,0)
  assert.equal(returned.until,null)
  assert.equal(returned.portal,false)
  if(founder)await founder.draft(page,success)
  assert.equal(await page.locator('[data-member=agent],[data-download],[data-trial],[data-brief-download],[data-brief-trial]').count(),0)
  assert.equal(await page.locator('#checkout:visible').count(),0,'Do not prompt a second payment on return')
  assert.match(await page.innerText(en?'#list':'.mb-billing'),en?/waiting|pending|confirm/i:/核对|等待|确认/)
  assert.equal(checkoutPosts,1)
  m3?.returned({consentClick:true,checkoutPosts,interceptedNavigations:checkoutVisits,
    returnPath:landing.slice(origin.length),beforeWebhook:{active:returned.active,status:returned.status,quota:returned.quota}})
  console.log('Passed consented checkout click, intercepted Team navigation and unpaid return',landing.slice(origin.length))
  const created=timestamp(), end=created+86400
  const metadata={app:'global-startup.org'}
  const base={metadata,created,livemode:false,customer:'cus_'+suffix,currency:'usd'}
  const subId='sub_'+suffix, invoiceId='in_'+suffix
  const checkoutSession={...base,id:'cs_'+suffix,object:'checkout.session',mode:'subscription',
    ...(process.env.M3_RECEIPTS?{customer_details:{email:'mailcheck@global-startup.org'}}:{}),
    client_reference_id:reference,payment_link:'plink_team',subscription:subId,invoice:invoiceId,
    payment_status:'paid',status:'complete',amount_total:19900,amount_subtotal:19900}
  const item={quantity:1,current_period_start:created,current_period_end:end,
    price:{id:'price_team',currency:'usd',unit_amount:19900,recurring:{interval:'month',interval_count:1}}}
  const subscription={...base,id:subId,object:'subscription',status:'active',latest_invoice:invoiceId,
    cancel_at_period_end:false,cancel_at:null,items:{has_more:false,data:[item]}}
  const invoice={...base,id:invoiceId,object:'invoice',status:'paid',subtotal:19900,amount_paid:19900,
    parent:{type:'subscription_details',subscription_details:{metadata,subscription:subId}},
    lines:{has_more:false,data:[{quantity:1,amount:19900,period:{start:created,end},
      pricing:{type:'price_details',price_details:{price:'price_team'}}}]}}
  await deliver('checkout.session.completed',checkoutSession)
  await deliver('customer.subscription.created',subscription)
  assert.equal((await account()).active,false)
  let credential
  if(m3){
    if(en)await auth('[data-act="logout"]','logout','login','data-act')
    else await auth('[data-member="logout"]','logout','login')
    assert.equal((await account()).user,null)
    const stored=await session.send('WebAuthn.getCredentials',{authenticatorId})
    assert.equal(stored.credentials.length,1)
    credential=stored.credentials[0]
    await browser.close()
    m3.signedOut()
  }
  await deliver('invoice.paid',invoice,invoiceId)
  if(m3){
    await deliver('invoice.paid',invoice,invoiceId)
    await m3.background(origin)
    await start(credential)
    if(process.env.M3_RECEIPTS){
      const {noticeContent}=await import('../mail/receipts.ts')
      const {text}=noticeContent({kind:'report',plan:'team',mode:'test',to:'mailcheck@global-startup.org',locale:'zh'})
      const url=new URL(text.match(/https:\/\/global-startup\.org\/[^\s]+/)[0])
      assert.equal(url.hash,'#plans/briefs')
      await page.goto(origin+url.pathname+url.hash)
      await page.waitForSelector('[data-member=login]')
      assert.equal((await page.request.get(api+'briefs')).status(),401)
    }else await page.goto(origin+'/#plans')
  }else{
    await page.waitForSelector('[data-member="agent"]')
    if(founder)await founder.deep(page,origin,api,account)
    await auth('[data-member="logout"]','logout','login')
  }
  const anonymous=await account()
  assert.equal(anonymous.user,null)
  assert.equal(anonymous.active,false)
  await post('analyze',{query:'test local AI',localOnly:false},401)
  await auth('[data-member="login"]','login/verify','logout')
  const active=await account()
  assert.equal(active.active,true)
  assert.equal(active.plan,'team')
  assert.equal(active.quota,24)
  assert.equal(active.until,end)
  assert.deepEqual(active.user,initial.user)
  if(founder)await founder.plans(page,origin,active)
  if(m3){
    await m3.retrieve(page,origin,api)
    const later=end+30*86400
    const renewed={...invoice,id:'in_renew_'+suffix,lines:{has_more:false,data:[{
      ...invoice.lines.data[0],period:{start:end,end:later}}]}}
    subscription.latest_invoice=renewed.id
    subscription.items.data=[{...item,current_period_start:end,current_period_end:later}]
    await deliver('customer.subscription.updated',subscription)
    await deliver('invoice.paid',renewed)
    assert.equal((await account()).until,later,'Subscription did not renew')
  }
  assert.equal((await post('billing/portal',{})).url,'https://billing.stripe.com/p/login/test')
  await page.click('[data-member="agent"]')
  await page.waitForSelector('#idea')
  assert.equal(await page.inputValue('#mode'),'deep')
  await deliver('customer.subscription.deleted',{...subscription,status:'canceled'})
  await deliver('invoice.paid',invoice)
  const canceled=await account()
  assert.equal(canceled.status,'canceled')
  assert.equal(canceled.active,false)
  await post('analyze',{query:'test local AI',localOnly:false},402)
  await page.reload()
  await page.waitForSelector('#idea')
  assert.equal(await page.inputValue('#mode'),'basic')
  if(founder)await founder.canceled(page,canceled)
  assert.deepEqual(errors,[])
  m3?.finish()
  if(founder)founder.finish(checkoutPosts,checkoutVisits)
  console.log('Passed local Worker passkey signup, Team link, signed webhook activation, logout, login, Agent mode, portal and cancellation. No Stripe network or payment.')
} finally {
  await browser?.close()
}
