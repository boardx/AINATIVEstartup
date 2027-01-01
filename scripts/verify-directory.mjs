import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
const base=process.argv[2]||'https://global-startup.org'
const stats=JSON.parse(readFileSync('exports/directory-stats.json'))
const local=['localhost','127.0.0.1'].includes(new URL(base).hostname)
assert.ok(local||base==='https://global-startup.org')
const get=async(path,status=200)=>{
  const response=await fetch(base+'/venturescope/api/'+path,{signal:AbortSignal.timeout(20000)})
  assert.equal(response.status,status,path)
  return response.json()
}
const expected=(await get('health')).directory
assert.equal(expected.revision,stats.revision)
const sample=async(params,key)=>{
  const data=await get('directory?'+params)
  assert.equal(data.revision,stats.revision)
  if(key)assert.equal(data.total,stats[key],params)
  return data.items
}
const first=await sample('limit=25','total')
const second=await sample('limit=25&page=2','total')
assert.equal(new Set([...first,...second].map(x=>x.id)).size,50)
for(const [query,key] of [['group=yc','yc'],['group=yc&year=recent','ycRecent'],['group=yc&year=recent&ai=1','ycAI'],['group=a16z','a16z'],['group=portfolio','portfolio'],['group=speedrun&year=recent','speedrunRecent'],['group=speedrun&ai=1&year=recent','speedrunAI'],['ai=1','ai']]){
  await sample(query+'&limit=1',key)
}
for(const [q,batch] of [['FurtherAI','W24'],['Deeptrace','F25'],['The Context Company','F25']]){
  const rows=await sample('group=yc&q='+encodeURIComponent(q))
  assert(rows.some(x=>x.name.toLowerCase()===q.toLowerCase()&&x.links.some(l=>l.kind==='yc'&&l.batch===batch)),q)
}
const stripe=(await sample('group=yc&q=Stripe')).filter(x=>x.name==='Stripe')
assert.equal((await sample('group=a16z&batch=Spring%202024')).length,1)
assert.equal(stripe.length,1)
assert(stripe[0].links.some(l=>l.kind==='portfolio'))
assert((await sample('group=a16z&q=Variant')).filter(x=>x.name.toLowerCase()==='variant').length>=2)
await get('directory?limit=1000',400)
console.log('Verified',base,stats.revision,stats.total,'profiles, cohorts, identities and pagination')
if(local){
  const r=await fetch(base+'/venturescope/api/analyze',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({query:'YC 2025年发票处理',localOnly:true})})
  const data=await r.json()
  assert.equal(r.status,200,JSON.stringify(data).slice(0,130))
  assert.match(JSON.stringify(data.matches),/IronLedger|Cifrato/i)
  console.log('Agent verified on test D1')
}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const errors=[]
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:1390,height:940},extraHTTPHeaders:{'X-GS-Verification':'public-check'}})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(20000)
  const count=async n=>page.waitForFunction(val=>document.querySelector('#directory .tally strong')?.textContent===val,n.toLocaleString('en-US'))
  await page.goto(base+'/#companies')
  await count(stats.total)
  assert.equal(await page.locator('#directory #rows .dir-result').count(),25)
  await page.locator('#directory .dir-tabs a[href="#cohorts/YC"]').click()
  await count(stats.yc)
  await page.selectOption('#year','recent')
  await count(stats.ycRecent)
  await page.check('#dir-ai')
  await count(stats.ycAI)
  mkdirSync('.local/scale',{recursive:true})
  await page.screenshot({path:'.local/scale/desktop.png'})
  await page.fill('#search','FurtherAI')
  const result=page.locator('.dir-result').filter({has:page.getByText('FurtherAI',{exact:true})}).first()
  await result.locator('summary').click()
  assert.match(await result.innerText(),/W24/)
  assert.ok(await result.locator('a[href="https://www.ycombinator.com/companies/furtherai"]').count())
  await page.setViewportSize({width:390,height:844})
  await page.locator('#directory .dir-tabs a[href="#cohorts/a16z"]').click()
  await count(stats.a16z)
  await page.selectOption('#program','speedrun')
  await count(stats.speedrun)
  await page.selectOption('#batch','SR007')
  await count(stats.batches.find(x=>x.batch==='SR007').n)
  await page.screenshot({path:'.local/scale/mobile.png'})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  const download=page.waitForEvent('download')
  await page.locator('[data-dir-export]').click()
  assert.match((await download).suggestedFilename(),/speedrun-page-1\.csv$/)
  for(const [name,task,width] of [['Emanate','industrial-quotes',375],['Cifrato','invoice',1280]]){
    await page.setViewportSize({width,height:870})
    await page.goto(base+'/#companies')
    await page.fill('#search',name)
    const card=page.locator('.dir-result').filter({has:page.locator('.dir-product[aria-label^="'+name+' "]')}).first()
    await card.locator('summary').click()
    const panel=card.locator('.dir-product')
    assert.equal(await panel.locator('a[href^="https://"]').count(),2)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    await panel.screenshot({path:'.local/scale/'+name+'.png'})
    await panel.locator('[data-dir-brief]').click()
    await page.waitForURL(base+'/#briefs/'+task)
    assert.match(await page.inputValue('#brief-question'),task==='invoice'?/发票处理/:/工业品销售/)
  }
  assert.deepEqual(errors,[])
  console.log('Verified desktop, mobile, filters, sources and CSV download')
} finally { await browser.close() }
