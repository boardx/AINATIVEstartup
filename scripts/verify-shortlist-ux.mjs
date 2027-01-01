// Offline only. Use the production matcher and a read-only local snapshot.
// node --experimental-strip-types scripts/verify-shortlist-ux.mjs
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {chromium} from 'playwright'
import {matchList} from '../src/match.ts'

const db=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
function prepare(sql,...args){
  const statement=db.prepare(sql)
  return {
    bind:(...values)=>prepare(sql,...values),
    first:async()=>statement.get(...args)??null,
    all:async()=>({results:statement.all(...args)})
  }
}
const dir='.local/shortlist-ux',base='http://127.0.0.1',url=base+'/venturescope/match'
mkdirSync(dir,{recursive:true})
const csp=readFileSync('public/_headers','utf8').match(/Content-Security-Policy: (.+)/)[1]
const headers={'Content-Security-Policy':csp}
const browser=await chromium.launch({channel:'chrome',headless:true})
const widths=[320,375,390,600,801,980,1280,1440]
const code=['codeant-ai','coderabbit','greptile']
try{
  const page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block'})
  const requests=[],errors=[],modules=[]
  let fixture=false,revision
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin===base){
      if(u.pathname==='/venturescope/match')return route.fulfill({path:'public/match.html',headers})
      const asset=u.pathname.match(/^\/venturescope\/(match\.css|match\.js|logo\.svg|shortlist\.js|handoff\.js)$/)
      if(asset){
        if(['shortlist.js','handoff.js'].includes(asset[1]))modules.push(asset[1])
        return route.fulfill({path:'public/'+asset[1],headers})
      }
      if(u.pathname==='/venturescope/api/match'&&req.method()==='POST'){
        assert.equal(u.search,'')
        const body=req.postDataJSON()
        requests.push(body.items)
        const response=await matchList({prepare},body)
        const json=await response.json()
        revision=json.revision
        // Only this isolated case injects malformed display values.
        if(fixture)Object.assign(json.rows[0].candidates[0],{
          name:'=1+1',summary:'<b>literal</b>',teamSize:0,status:null,website:'javascript:alert(1)',
          links:[{source:'javascript:alert(1)',batch:'fabricated'}]
        })
        return route.fulfill({json,status:response.status})
      }
      if(req.isNavigationRequest()&&['/','/venturescope/buyer'].includes(u.pathname)){
        assert.equal(u.search,'')
        return route.fulfill({headers,contentType:'text/html',body:'<!doctype html><title>Offline destination</title>'})
      }
    }
    errors.push(req.url())
    return route.abort()
  })
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const size=width=>page.setViewportSize({width,height:width<790?844:940})
  const shot=async name=>{
    await page.locator('#shortlist').evaluate(el=>el.scrollIntoView({block:'start'}))
    await page.screenshot({path:dir+'/'+name+'.png'})
  }
  const submit=async()=>{
    await page.click('#run')
    await page.waitForSelector('#run:enabled')
    await page.waitForSelector('#rows details')
  }
  const expand=async line=>page.click('[data-line="'+line+'"]:not([open]) summary')
  const pick=async id=>page.locator('[data-pick="'+id+'"]').first().click()
  const ids=()=>page.locator('[data-field="id"] td').allTextContents()
  const csv=async selector=>{
    const file=page.waitForEvent('download')
    await page.click(selector)
    return readFileSync(await (await file).path(),'utf8').split('\r\n')
  }
  const storage=()=>page.evaluate(()=>[...Object.entries(sessionStorage),...Object.entries(localStorage)])

  await size(1280)
  await page.goto(url)
  await page.fill('#items','Private test row')
  await page.click('#code-example')
  await page.click('#example')
  assert.equal(await page.inputValue('#items'),'Private test row')
  await page.click('#example')
  assert.equal(requests.length,0)
  await submit()
  assert(await page.isHidden('#shortlist'))
  assert.equal(await page.locator('[data-pick][aria-pressed=true]').count(),0)
  for(const line of [1,2,3])await expand(line)
  const same=page.locator('[data-status=ambiguous] article')
  assert(await same.count()>=2)
  assert.match(await same.nth(0).textContent(),/Variant/)
  assert.match(await same.nth(1).textContent(),/Variant/)
  const a='org-variantnow-com',b='speedrun-sr:SR005:variant'
  await pick(b)
  assert(await page.isHidden('#shortlist-table'))
  assert(await page.isHidden('#shortlist-download'))
  assert.match(await page.textContent('#shortlist-single'),/tryvariant.ai/)
  await pick(a)
  await page.click('#shortlist-view')
  assert.equal(await page.evaluate(()=>document.activeElement.id),'shortlist-title')
  assert.deepEqual(await ids(),[b,a])
  assert.deepEqual(await page.locator('[data-field=site] a').allTextContents(),['tryvariant.ai ↗','variantnow.com ↗'])
  assert.deepEqual(await page.locator('[data-field=batch] td').allTextContents(),['Speedrun · SR005','Speedrun · SR006'])
  assert(await page.isHidden('#shortlist-brief'))
  await page.click('#language')
  assert.deepEqual(await ids(),[b,a])
  assert.equal(await page.getAttribute('#brief','href'),'/venturescope/buyer#research')
  await page.getByRole('button',{name:/One match/}).click()
  assert.deepEqual(await ids(),[b,a])
  await pick('yc-240')
  assert(await page.isDisabled('#shortlist-brief'))
  await page.check('#shortlist-consent')
  assert(await page.isEnabled('#shortlist-brief'))
  await pick('org-furtherai-com')
  assert(await page.isHidden('#shortlist-preview'))
  assert(!(await page.isChecked('#shortlist-consent')))
  assert.deepEqual(await ids(),[b,a,'yc-240','org-furtherai-com'])
  await page.getByRole('button',{name:/^All /}).click()
  assert(await page.isDisabled('[data-pick=yc-29577]'))
  assert.equal(await page.locator('#shortlist-table tbody tr').count(),10)
  assert.equal(await page.locator('[data-field=status] .unavailable').count(),2)
  assert.match(await page.textContent('[data-field=gaps] td'),/Status/)
  assert.match(await page.textContent('[data-field=aiField]'),/AI unmarked/)
  for(const width of widths){
    await size(width)
    await fit()
    const twoColumns=()=>page.locator('#shortlist-scroll').evaluate(el=>{
      const thirdCell=el.querySelector('tr').cells[2]
      return thirdCell.getBoundingClientRect().right<=el.getBoundingClientRect().right+1
    })
    if(width<=390)assert(await twoColumns(),'Two visible companies at '+width+' (English)')
    if(width===1280)await shot('comparison')
    await page.click('#language')
    await fit()
    if(width<=390)assert(await twoColumns(),'Two visible companies at '+width+' (Chinese)')
    assert.deepEqual(await ids(),[b,a,'yc-240','org-furtherai-com'])
    if(width===390){
      await shot('mobile')
      const scroll=page.locator('#shortlist-scroll')
      const first=page.locator('#shortlist-table tr').first().locator('th').first()
      const left=(await first.boundingBox()).x
      await scroll.evaluate(el=>el.scrollLeft=el.scrollWidth)
      assert.equal((await first.boundingBox()).x,left)
      assert(await scroll.evaluate(el=>el.scrollLeft>0))
    }
    await page.click('#language')
  }
  await page.click('[data-remove="'+a+'"]')
  assert.deepEqual(await ids(),[b,'yc-240','org-furtherai-com'])
  const selected=await csv('#shortlist-download')
  assert.equal(selected.length,4)
  assert(selected[1].includes(b)&&selected[1].includes('SR005')&&selected[1].includes(revision))
  assert.doesNotMatch(selected.join('\n'),/variantnow|missing\.invalid|yc-29577/)
  const all=await csv('#download')
  assert.equal(all.length,5)
  assert.match(all[2],/Multiple matches.*variantnow.*tryvariant/)
  assert.equal(requests.length,1)
  assert.deepEqual(modules,[])
  assert.deepEqual(await storage(),[])
  await page.click('#shortlist-clear')
  assert(await page.isHidden('#shortlist'))
  assert.equal(await page.locator('[data-pick][aria-pressed=true]').count(),0)

  // The same public ID may occur in both ambiguous and exact-domain rows.
  await page.fill('#items','Variant\nhttps://tryvariant.ai/\nStripe')
  await submit()
  for(const line of [1,2,3])await expand(line)
  await pick(b)
  assert.equal(await page.locator('[data-pick="'+b+'"][aria-pressed=true]').count(),2)
  await pick('yc-240')
  assert.deepEqual(await ids(),[b,'yc-240'])
  await submit()
  assert(await page.isHidden('#shortlist'))
  fixture=true
  await page.fill('#items','Stripe\nFurtherAI')
  await submit()
  await expand(1)
  await expand(2)
  await pick('yc-240')
  await pick('org-furtherai-com')
  assert.equal(await page.locator('#shortlist-table b,#shortlist-table a[href^=javascript]').count(),0)
  const safe=await csv('#shortlist-download')
  assert.match(safe[1],/"'=1\+1".*"0".*<b>literal<\/b>/)
  assert.doesNotMatch(safe[1],/javascript:|fabricated/)
  fixture=false
  await page.click('#reset')
  assert(await page.isHidden('#shortlist'))
  assert.deepEqual(await ids(),[])

  await page.click('#code-example')
  await submit()
  assert.equal(await page.locator('[data-status=matched]').count(),3)
  assert(await page.isHidden('#shortlist'))
  for(const [i,id] of code.entries()){await expand(i+1);await pick(id)}
  assert.deepEqual(await ids(),code)
  await page.check('#shortlist-consent')
  await page.fill('#items','secret-for-test.invalid')
  assert(await page.isHidden('#shortlist'))
  assert(!(await page.isChecked('#shortlist-consent')))
  await page.click('#code-example')
  await submit()
  for(const [i,id] of code.entries()){await expand(i+1);await pick(id)}
  await page.click('#language')
  assert.equal(await page.getAttribute('#brief','href'),'/#briefs')
  assert(await page.isDisabled('#shortlist-brief'))
  await page.check('#shortlist-consent')
  await shot('consent')
  assert.deepEqual(await storage(),[])
  assert.deepEqual(modules,[])
  // Use the real transfer module with blocked session storage, then retry.
  await page.evaluate(()=>Object.defineProperty(Storage.prototype,'setItem',{
    configurable:true,value(){throw Error('Storage disabled')}
  }))
  await page.click('#shortlist-brief')
  await page.waitForSelector('#shortlist-error:visible')
  assert.equal(page.url(),url)
  assert.deepEqual(await storage(),[])
  assert.deepEqual(await ids(),code)
  assert(!(await page.isChecked('#shortlist-consent')))
  assert.deepEqual(modules,['shortlist.js','handoff.js'])

  for(const english of [false,true]){
    await page.goto(url+'?lang='+(english?'en':'zh'))
    await page.click('#code-example')
    const sample=await page.inputValue('#items')
    await page.fill('#items',sample+'\nsecret-for-test.invalid')
    await submit()
    for(const [i,id] of code.entries()){await expand(i+1);await pick(id)}
    await page.check('#shortlist-consent')
    assert.deepEqual(await storage(),[])
    const destination=base+(english?'/venturescope/buyer#selected':'/#briefs/selected')
    await Promise.all([page.waitForURL(destination),page.click('#shortlist-brief')])
    const saved=await storage()
    assert.equal(saved.length,1)
    assert.doesNotMatch(JSON.stringify(saved),/secret-for-test|https:|summary/)
    const data=JSON.parse(saved[0][1])
    assert.deepEqual(data.ids,code)
    assert.deepEqual(data.names,['CodeAnt AI','CodeRabbit','Greptile'])
    assert.equal(data.revision,revision)
    assert.equal(data.english,english)
    // The destination itself is a local shell, exercising only the actual receiver.
    const received=await page.evaluate(async en=>{
      const {takeSelection}=await import('/venturescope/handoff.js')
      return [takeSelection(en),takeSelection(en)]
    },english)
    assert.deepEqual(received[0].selection,{ids:code,revision})
    assert.equal(received[1],null)
    assert.deepEqual(await storage(),[])
    const expired=await page.evaluate(async ({key,data})=>{
      const {takeSelection}=await import('/venturescope/handoff.js')
      sessionStorage.setItem(key,JSON.stringify({...data,at:Date.now()-300001}))
      return takeSelection(data.english)
    },{key:saved[0][0],data})
    assert.equal(expired,null)
    assert.deepEqual(await storage(),[])
  }
  assert.deepEqual(errors,[])
  console.log('Selection, source identity, consent, bilingual transfer, selected/all CSV and responsive comparison passed',revision,widths)
}finally{db.close();await browser.close()}
