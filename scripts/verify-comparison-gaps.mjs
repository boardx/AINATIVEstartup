// Offline browser checks. Fictional records isolate field-level evidence boundaries.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright'

const dir='.local/comparison-gaps',base='http://127.0.0.1/venturescope/'
mkdirSync(dir,{recursive:true})
const headers={'Content-Security-Policy':readFileSync('public/_headers','utf8').match(/Content-Security-Policy: (.+)/)[1]}
const ref=(kind,provider)=>({kind,provider,source:'https://sources.example/'+(provider||kind)})
const complete=id=>({id,name:id,website:'https://'+id+'.example/',summary:'Public product description',status:'Active',
  checked:'2026-09-15',ai:true,teamSize:12,links:[{...ref('yc'),batch:'F25'}]})
const fixtures=[
  {...complete('Alpha'),teamSize:0},
  {...complete('Birch'),links:[...complete('Birch').links,ref('portfolio')]},
  {...complete('Coral'),ai:false,website:null,status:null,summary:'Registration details',teamSize:null,checked:'2026-06-11',
    links:[{...ref('sec'),date:'2026-01-04',amount:98654321}]},
  {...complete('Dusk'),checked:null,summary:' ',links:[{source:'javascript:alert(1)',kind:'sec',batch:'fake'}]},
  {...complete('Elm'),status:'Acquired',links:[ref('other','hackernoon'),ref('other','presspool')]},
  {...complete('Fern'),links:[ref('other','aimarketwatch'),ref('other','韩国中小风险企业部')]},
  {...complete('Grove'),name:'North'},
  {...complete('Haze'),name:'North'}
]
const widths=[320,375,1280]
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block'})
  const unexpected=[]
  let submits=0
  page.on('pageerror',err=>unexpected.push(err.message))
  page.setDefaultTimeout(8000)
  await page.route('**/*',async route=>{
    const req=route.request(),url=req.url()
    if(url===base+'match')return route.fulfill({path:'public/match.html',headers})
    for(const asset of ['match.css','match.js','logo.svg']){
      if(url===base+asset)return route.fulfill({path:'public/'+asset,headers})
    }
    if(url===base+'api/match'&&req.method()==='POST'){
      submits++
      assert.deepEqual(req.postDataJSON(),{items:fixtures.map(c=>c.id)})
      const rows=fixtures.map(c=>({status:'matched',candidates:[c]}))
      return route.fulfill({json:{revision:'local-only',checked:'2026-12-25',rows}})
    }
    unexpected.push(url)
    return route.abort()
  })
  const toggle=async id=>{
    const details=page.locator('details').filter({has:page.locator('[data-pick="'+id+'"]')})
    if(!(await details.evaluate(el=>el.open)))await details.locator('summary').click()
    await details.locator('[data-pick]').click()
  }
  const row=key=>page.locator('[data-field="'+key+'"]')
  const tally=key=>row(key).locator('.coverage').textContent()
  const text=id=>page.textContent('#'+id)
  const visible=()=>page.locator('#shortlist-table tbody tr:visible').evaluateAll(rows=>rows.map(r=>r.dataset.field))
  const fit=async width=>{
    await page.setViewportSize({width,height:width<600?844:980})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert(await page.locator('#shortlist-scroll').evaluate(el=>
      el.querySelector('tr').cells[2].getBoundingClientRect().right<=el.getBoundingClientRect().right+1))
  }
  const shot=async name=>{
    await page.locator('#shortlist').evaluate(el=>el.scrollIntoView({block:'start'}))
    await page.screenshot({path:dir+'/'+name+'.png'})
  }
  const locate=async (field,index)=>{
    await page.click('#review-locate')
    const cell=row(field).locator('td').nth(index)
    assert(await cell.evaluate(el=>el===document.activeElement))
    assert(await cell.evaluate(el=>{
      const box=el.getBoundingClientRect()
      const scroller=el.closest('#shortlist-scroll').getBoundingClientRect()
      const field=el.parentElement.cells[0].getBoundingClientRect()
      const heading=el.closest('table').tHead.getBoundingClientRect()
      return box.left>=field.right-1&&box.right<=scroller.right+1&&box.top>=heading.bottom-1&&
        box.top>=0&&box.top<innerHeight&&box.top<scroller.bottom
    }),'Visible focused cell '+field+' #'+index)
  }
  await page.goto(base+'match')
  await page.fill('#items',fixtures.map(c=>c.id).join('\n'))
  await page.click('#run')
  await page.waitForSelector('#rows details')
  await toggle('Alpha')
  assert(await page.isHidden('#comparison-review'))
  await toggle('Birch')
  assert(await page.isDisabled('#review-gaps'))
  assert.equal(await tally('team'),'2 / 2')
  assert.match(await text('review-count'),/仍需查证/)
  assert.match(await text('shortlist-tip'),/融资到账、AI 原生、当前在售或产品可替代/)
  assert.match(await row('refs').textContent(),/投资披露不能证明批次或金额/)
  await toggle('Coral')
  assert.equal(await row('team').locator('td').first().textContent(),'0')
  assert.equal(await tally('team'),'2 / 3')
  assert.equal(await tally('aiField'),'2 / 3')
  assert.match(await text('review-task'),/Coral.*HTTPS/)
  assert.match(await row('business').textContent(),/仅有申报资料/)
  assert.match(await row('refs').textContent(),/2026-01-04.*单轮融资/)
  assert.doesNotMatch(await text('shortlist-table'),/98654321/)
  await page.check('#shortlist-consent')
  await page.click('#review-gaps')
  assert.deepEqual(await visible(),['site','batch','status','team','business','aiField','refs'])
  assert.match(await text('review-count'),/6 个字段.*核对日不同/)
  assert.equal(await tally('business'),'2 / 3')
  await page.click('#language')
  assert.equal(await page.getAttribute('#review-gaps','aria-pressed'),'true')
  assert(await page.isChecked('#shortlist-consent'))
  assert.match(await row('aiField').textContent(),/AI use is still possible/)
  assert.match(await row('refs').textContent(),/proceeds received/)
  assert.match(await text('review-task'),/Coral.*HTTPS/)
  await fit(1280)
  await shot('three-en')
  await toggle('Dusk')
  assert(await page.isHidden('#shortlist-preview'))
  assert.equal((await visible()).length,10)
  assert.equal(await tally('business'),'2 / 4')
  assert.equal(await tally('checked'),'3 / 4')
  assert.equal(await tally('refs'),'3 / 4')
  assert.equal(await page.locator('#shortlist a[href^=javascript]').count(),0)
  assert.doesNotMatch(await text('shortlist-table'),/fake/)
  assert.match(await text('review-task'),/Dusk.*No usable source link/)
  for(const width of widths){
    await fit(width)
    await locate('refs',3)
    await page.click('#language')
    await fit(width)
    await page.click('#review-gaps')
    await locate('refs',3)
    if(width===320)await page.screenshot({path:dir+'/focus-320.png'})
    await page.click('#review-all')
    await page.click('#language')
  }
  await page.click('#shortlist-clear')
  await toggle('Elm')
  await toggle('Fern')
  assert.match(await text('review-task'),/Elm.*Acquired/)
  assert.match(await row('refs').textContent(),/historical listing.*combine rounds.*Directory ranges.*certification date/)
  await page.click('#review-gaps')
  assert.deepEqual(await visible(),['batch','refs'])
  await locate('status',0)
  assert.equal((await visible()).length,10)
  await page.click('#language')
  await page.click('#review-gaps')
  await fit(375)
  await shot('sources-375')
  await toggle('Grove')
  await toggle('Haze')
  assert.match(await text('review-task'),/North.*Grove.*同名/)
  await locate('site',2)
  await page.click('#reset')
  assert(await page.isHidden('#comparison-review'))
  assert.equal(await text('review-task'),'')
  assert.equal(submits,1)
  assert.deepEqual(await page.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)]),[])
  assert.deepEqual(unexpected,[])
  console.log('Gap coverage, evidence types, first review, consent and focus passed in both languages',widths)
}finally{await browser.close()}
