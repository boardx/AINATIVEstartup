// Browser-only UI tests. Every request resolves to a memory fixture or local asset.
import {chromium} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir='.local/match-ux'
mkdirSync(dir,{recursive:true})
const base='http://127.0.0.1',url=base+'/venturescope/match'
const csp=readFileSync('public/_headers','utf8').match(/Content-Security-Policy: (.+)/)[1]
const headers={'Content-Security-Policy':csp}
const browser=await chromium.launch({channel:'chrome',headless:true})
const sample=['Stripe','Variant','FurtherAI','missing.invalid']
const company=(name,id)=>({id,name,website:'https://'+id+'.example/',teamSize:0,summary:'Public sources',ai:name!=='Stripe',
  status:'Active',checked:'2026-12-25',links:[{kind:'yc',source:'https://example.org/'+id,batch:'W24'}]})
const responses=[
  {status:'matched',candidates:[company(sample[0],'stripe')]},
  {status:'ambiguous',candidates:[company('Variant','first'),company('Variant','second')]},
  {status:'matched',candidates:[company(sample[2],'furtherai')]},
  {status:'missing',candidates:[]},
  {status:'duplicate',candidates:[],duplicateOf:1},
  {status:'invalid',candidates:[]},
  {status:'matched',candidates:[{...company('<b>plain text</b>','q'),website:'javascript:void(0)',links:[{source:'javascript:alert(1)'}],teamSize:null,summary:'=1+2'}]}
]
try{
  const page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block'})
  const requests=[],errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(5000)
  let mode='ok'
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin===base){
      if(u.pathname==='/venturescope/match')return route.fulfill({path:'public/match.html',headers})
      const match=u.pathname.match(/^\/venturescope\/(match\.css|match\.js|logo\.svg)$/)
      if(match)return route.fulfill({path:'public/'+match[1],headers})
      if(u.pathname==='/venturescope/api/match'&&req.method()==='POST'){
        assert.equal(u.search,'')
        const {items}=req.postDataJSON()
        requests.push(items)
        if(mode==='rate')return route.fulfill({status:429,json:{error:'limit'}})
        if(mode==='offline')return route.abort()
        const rows=mode==='short'?[]:items.map((_,i)=>responses[i%responses.length])
        return route.fulfill({json:{checked:'2026-12-25',revision:'demo-v1',rows}})
      }
    }
    errors.push(req.url())
    await route.abort()
  })
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const shot=name=>page.screenshot({path:dir+'/'+name+'.png'})
  const size=width=>page.setViewportSize({width,height:width<790?844:940})
  const run=async()=>{await page.click('#run');await page.waitForSelector('#run:enabled')}
  const edit=text=>page.fill('#items',text)
  await size(1280)
  await page.goto(url)
  await page.waitForSelector('#example')
  await shot('entry')
  await edit('my list')
  await page.click('#example')
  await page.click('#example')
  assert.equal(await page.inputValue('#items'),'my list')
  await page.click('#example')
  assert.equal(requests.length,0)
  await run()
  assert.deepEqual(requests,[sample])
  assert.equal(await page.locator('#rows details').count(),4)
  await page.click('[data-status=ambiguous] summary')
  assert.equal(await page.locator('[data-status=ambiguous] article').count(),2)
  await page.click('#language')
  assert.equal(await page.locator('html').getAttribute('lang'),'en')
  assert.equal(await page.locator('[data-status=ambiguous] article:visible').count(),2)
  assert.equal(requests.length,1)
  await shot('results')
  const widths=[320,375,390,600,801,980,1280,1440]
  for(const width of widths){
    await size(width)
    await fit()
    if(width===390){
      await page.locator('#results').evaluate(el=>el.scrollIntoView({block:'start'}))
      await shot('mobile')
    }
    await page.click('#language')
    await fit()
    await page.click('#language')
  }
  await edit([...sample,'Stripe','=1+1','company'].join('\n'))
  assert(!(await page.isVisible('#results')))
  await run()
  assert.equal(await page.locator('#rows details').count(),7)
  assert.equal(await page.locator('#rows b, #rows a[href^=javascript]').count(),0)
  assert.match(await page.locator('#rows details').last().textContent(),/Missing fields/)
  await page.getByRole('button',{name:/Multiple matches/}).click()
  assert.equal(await page.locator('#rows details').count(),1)
  const file=page.waitForEvent('download')
  await page.click('#download')
  const csv=readFileSync(await (await file).path(),'utf8').split('\r\n')
  assert.equal(csv.length,8)
  assert.match(csv[2],/first\.example.*second\.example/)
  assert.match(csv[5],/Same as row 1/)
  assert.match(csv[6],/"'=1\+1"/)
  assert.match(csv[7],/"'=1\+2"/)
  assert.doesNotMatch(csv.join('\n'),/javascript:/)
  await edit('a'.repeat(161))
  assert(await page.isDisabled('#run'))
  await edit('Stripe\n'.repeat(51))
  assert(await page.isDisabled('#run'))
  await edit('Stripe\n'.repeat(50))
  await run()
  assert.equal(await page.locator('#rows details').count(),50)
  for(mode of ['rate','short','offline']){
    await edit('Stripe')
    await run()
    assert.equal(await page.inputValue('#items'),'Stripe')
    assert(await page.isVisible('#message'))
    assert(!(await page.isVisible('#download')))
  }
  await page.click('#reset')
  assert.equal(await page.inputValue('#items'),'')
  assert.deepEqual(errors,[])
  console.log('Passed bilingual UI, no pre-submit uploads, 5 result states, CSV safety, 50-row boundary, error recovery and layout',widths)
}finally{await browser.close()}
