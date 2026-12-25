import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Keep these disposable passkeys, accounts and synthetic billing requests on a local Worker.
const url=new URL(process.argv[2]||'http://localhost:8794')
assert(url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname),'Run against the local Worker only')
url.hostname='localhost'
const base=url.origin, api=base+'/venturescope/api/'
const username='smoke-'+crypto.randomUUID().slice(0,12)
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  const page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block'})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort())
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const device=()=>cdp.send('WebAuthn.addVirtualAuthenticator',{options:{
    protocol:'ctap2',ctap2Version:'ctap2_1',transport:'internal',hasResidentKey:true,
    hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true
  }})
  const first=await device()
  const account=async()=>{
    const res=await page.request.get(api+'account',{maxRedirects:0})
    assert.equal(res.status(),200)
    assert.match(res.headers()['cache-control']||'',/no-store/)
    const data=await res.json()
    assert.equal(data.billing,'off','Run in local mode with billing disabled')
    assert.equal(data.active,false)
    assert.equal(data.plan,null)
    return data.user
  }
  const clickAuth=async(selector,endpoint)=>{
    const [res]=await Promise.all([
      page.waitForResponse(r=>r.url()===api+'auth/'+endpoint && r.request().method()==='POST'),
      page.click(selector)
    ])
    assert.equal(res.status(),200,'Unexpected status from '+endpoint)
  }
  const login=async()=>{
    await clickAuth('[data-member="login"]','login/verify')
    await page.waitForSelector('[data-member="logout"]')
  }
  const logout=async()=>{
    await clickAuth('[data-member="logout"]','logout')
    await page.waitForSelector('[data-member="login"]')
    assert.equal(await account(),null)
  }
  const blockedCheckout=async status=>{
    const res=await page.request.post(api+'billing/checkout',{
      headers:{origin:base},data:{plan:'team',consent:false},maxRedirects:0
    })
    assert.equal(res.status(),status)
    assert.equal((await res.json()).url,undefined)
  }
  assert.equal(await account(),null)
  await blockedCheckout(401)
  await page.goto(base+'/#plans')
  await page.fill('#register input[name="username"]',username)
  await clickAuth('#register button[type="submit"]','register/verify')
  await page.waitForSelector('[data-member="logout"]')
  const user=await account()
  assert(user.id && user.username===username)
  await page.reload()
  await page.waitForSelector('[data-member="logout"]')
  assert.deepEqual(await account(),user)
  await blockedCheckout(503)
  await logout()
  await login()
  assert.deepEqual(await account(),user)

  // A second registration must take place on a device without the excluded first credential.
  await cdp.send('WebAuthn.removeVirtualAuthenticator',first)
  await device()
  await clickAuth('[data-member="backup"]','register/verify')
  await logout()
  await login()
  assert.deepEqual(await account(),user)
  await page.click('[data-member="agent"]')
  await page.waitForSelector('#idea')
  console.log('Passed local passkey registration, reload, logout, sign-in, backup sign-in, Agent entry and disabled billing checks')

  // Only exercise browser behavior below. Both Stripe destinations are intercepted,
  // and the local Worker never sees a request to start a subscription.
  const subscription={user,billing:'test',plan:null,active:false,status:'none',until:null,
    cancelAtEnd:false,portal:false,quota:0,used:0}
  const checkout='https://checkout.stripe.com/local-fixture'
  const portal='https://billing.stripe.com/local-fixture'
  const requests=[]
  await page.route(api+'account',route=>route.fulfill({json:subscription}))
  await page.route(api+'billing/**',route=>{
    const req=route.request()
    requests.push([req.method(),req.url(),req.postDataJSON()])
    return route.fulfill({json:{url:req.url()===api+'billing/checkout'?checkout:portal}})
  })
  for(const dest of [checkout,portal])await page.route(dest,route=>route.fulfill({
    contentType:'text/html',body:'Offline browser fixture'
  }))
  await page.goto(base+'/#plans')
  await page.waitForSelector('#checkout input[name="consent"]')
  const consent=page.locator('#checkout input[name="consent"]')
  await consent.check()
  await page.check('#checkout input[value="studio"]')
  assert.equal(await consent.isChecked(),false)
  await consent.check()
  await page.click('#checkout button[type="submit"]')
  await page.waitForURL(checkout)
  assert.deepEqual(requests,[['POST',api+'billing/checkout',{plan:'studio',consent:true}]])
  Object.assign(subscription,{status:'processing',plan:'studio'})
  await page.goto(base+'/#plans/success')
  await page.waitForSelector('[data-member="refresh"]')
  assert.equal(await page.locator('[data-member="agent"]').count(),0)
  assert.equal(await page.locator('#checkout button[type="submit"]').count(),0)
  Object.assign(subscription,{status:'active',active:true,portal:true,quota:240,until:Math.floor(Date.now()/1000)+86400})
  await page.waitForSelector('[data-member="agent"]')
  await page.click('[data-member="agent"]')
  await page.waitForSelector('#idea')
  assert.equal(await page.inputValue('#mode'),'deep')
  await page.click('aside [href="#plans"]')
  await page.click('[data-member="portal"]')
  await page.waitForURL(portal)
  assert.deepEqual(requests[1],['POST',api+'billing/portal',{}])
  Object.assign(subscription,{status:'past_due',active:false})
  await page.goto(base+'/#plans/return')
  await page.waitForSelector('[data-member="portal"]')
  assert.equal(await page.locator('[data-member="agent"]').count(),0)
  assert.equal(requests.length,2)
  assert.deepEqual(errors,[])
  console.log('Passed offline browser fixtures for consent, checkout, pending confirmation, activation, portal and past due. No Stripe contact.')
} finally {
  await browser.close()
}
