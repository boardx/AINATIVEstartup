// Offline browser acceptance. All requests are intercepted, including passkey state.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const dir='.local/iterations/inbox'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const root='http://127.0.0.1',en=root+'/venturescope/buyer'
const example=['Open','Duckie','Parahelp'].map((name,i)=>({name,source:'https://example.org/profile/'+i,summary:'Support routing.',checked:'2026-12-26',reason:'Test handoff.'}))
const quote={examples:example,usd:199,plan:'team',quota:24,reason:'Team fits your daily volume.'}
const waiting={id:'pending',question:'Check these helpdesk candidates.',plan:'team',status:'waiting',created:1780000000,expires:1800000000,
  receipt:{revision:'gs-test',names:example.map(c=>c.name),volume:5,usd:199,quota:24}}
const errors=[]
try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}})
  page.setDefaultTimeout(6500)
  page.on('pageerror',e=>errors.push(e.message))
  let user={id:'first',username:'reviewer'},status='none',items=[],attempts=0,mode='',reads=0
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin!==root){errors.push(u.origin);return route.abort()}
    const path=u.pathname
    if(path==='/')return route.fulfill({path:'public/index.html'})
    if(path==='/venturescope/buyer')return route.fulfill({path:'public/buyer.html'})
    const match=path.match(/^\/venturescope\/([a-z-]+\.(?:js|css|svg))$/)
    if(match)return route.fulfill({path:'public/'+match[1]})
    const api=path.split('/api/')[1]
    if(api==='health')return route.fulfill({json:{ok:true,companies:0}})
    if(api==='companies')return route.fulfill({json:{companies:[]}})
    if(api==='account'){
      reads++
      return route.fulfill({json:{user,active:status==='active',status,billing:'test',plan:'team',quota:status==='active'?24:0,used:0}})
    }
    if(api==='briefs/preview')return route.fulfill({json:quote})
    if(api==='briefs'&&req.method()==='GET'){
      if(mode==='switch')return route.abort()
      return route.fulfill({json:{items}})
    }
    if(api==='briefs'&&req.method()==='POST'){
      attempts++
      assert.equal(req.postDataJSON().consent,true)
      if(mode!=='unknown')items=[waiting]
      if(mode==='conflict')return route.fulfill({status:409,json:{error:'Conflict'}})
      return route.abort()
    }
    errors.push(req.method()+' '+path)
    return route.abort()
  })
  const visible=s=>page.locator(s).first().waitFor()
  const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  for(const failure of ['lost','conflict','unknown']){
    mode=failure;items=[];attempts=0
    await page.goto(en+'?case='+failure+'#support-tickets')
    await visible('[data-act=logout]')
    await page.click('#request [type=submit]')
    await page.check('#save input')
    await page.click('#save button')
    await visible('#status:text("Save could not be confirmed")')
    assert.equal(attempts,1)
    assert.equal(await page.locator('#save').count(),0)
    assert.equal(await page.locator('#checkout').count(),mode==='unknown'?0:1)
    if(items.length){
      const text=await page.innerText('[data-brief-receipt]')
      for(const check of ['Open · Duckie · Parahelp','gs-test','US$199','24 attempts'])assert(text.includes(check))
      assert.equal(await page.isChecked('#checkout input'),false)
    }
    await fits()
  }
  mode='';items=[waiting];status='pending'
  await page.goto(en+'#return')
  await visible('[data-checkout-return]')
  assert.equal(await page.locator('#checkout').count(),0)
  await page.screenshot({path:dir+'/en-pending.png'})
  const before=reads
  status='active'
  await visible('[data-checkout-return]:text("Subscription confirmed")')
  assert(reads>before)
  await fits()
  status='pending';mode='switch';user={id:'second',username:'another'}
  await page.click('[data-act=refresh]')
  await visible('#status:not(:empty)')
  assert.equal(await page.locator('[data-brief-receipt]').count(),0)
  assert(!await page.locator('body').innerText().then(s=>s.includes('gs-test')))
  mode='';items=[];user=null
  await page.goto(en+'?case=expired#return')
  await visible('[data-checkout-return]:text("passkey")')
  await visible('[data-act=login]')
  assert.equal(await page.locator('#checkout').count(),0)
  await page.evaluate(()=>sessionStorage.setItem('gs.return.en',String(Date.now()-7200001)))
  await page.goto(root+'/#plans/success')
  await visible('a[href="/venturescope/buyer#return"]')
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('gs.return.en')),null)
  await page.goto(en+'#research')
  await page.evaluate(()=>sessionStorage.setItem('gs.return.en',String(Date.now())))
  await page.goto(root+'/#plans/cancel').catch(e=>{if(!String(e).includes('ERR_ABORTED'))throw e})
  await page.waitForURL(en+'#cancel')
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('gs.return.en')),null)
  user={id:'first',username:'reviewer'};items=[waiting];status='none'
  await page.goto(root+'/#briefs')
  await visible('[data-brief-receipt]')
  const text=await page.innerText('[data-brief-receipt]')
  assert(text.includes('Open、Duckie、Parahelp')&&text.includes('gs-test')&&text.includes('US$199'))
  await page.locator('[data-brief-receipt]').scrollIntoViewIfNeeded()
  await page.screenshot({path:dir+'/zh-receipt.png'})
  await fits()
  items=[{...waiting,receipt:null}]
  await page.goto(en+'#research')
  await visible('#list:has-text("could not verify")')
  assert.equal(await page.locator('#checkout').count(),0)
  assert.deepEqual(errors,[])
  console.log('Offline mobile inbox passed. No double submission, lost/409/unknown response recovery, session change, receipts, signed-out return, expiry, cancel, automatic status refresh. No external traffic.')
}finally{await browser.close()}
