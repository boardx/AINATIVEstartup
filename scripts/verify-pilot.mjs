// Public pilot page only. Use --offline for local static files and zero HTTP.
// The other modes allow a fixed list of verification-tagged asset GETs only.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {trialCSV} from '../public/trial.js'

const local='http://127.0.0.1:8794',prod='https://global-startup.org'
const mode=process.argv[2]??local
assert(process.argv.length<=3&&[local,prod,'--offline'].includes(mode),'Use --offline, '+local+' or '+prod)
const offline=mode==='--offline',base=offline?local:mode
const root=base+'/venturescope/',dir='.local/iterations/'+(offline?'offline':base===prod?'prod':'local')
const cssPolicy=readFileSync('public/_headers','utf8').match(/Content-Security-Policy: (.+)/)[1]
const files=['pilot.js','pilot-score.js','trial.js','trial-import.js','pilot.css','logo.svg','outcome-form.js']
const widths=[320,375,390,760,820,1024,1280]
const report={checked:new Date().toISOString(),base:offline?'static files':base,qaOnly:true,widths,results:[]}
const names=['Fixture A, "North"','Fixture B','Fixture C']
const sampleStates=['advance','retest','stop'],noData=['insufficient','insufficient','insufficient']
const fields=['total','passed','critical','minutes']
// Two control / three-vendor sets, in exported order. B narrowly misses the
// second time target even though rounding the displayed percentage hides it.
const observations=[
  [[40,36,0,200],[40,38,0,160],[40,38,0,155],[40,39,0,120]],
  [[50,45,0,250],[50,48,0,200],[50,48,0,200.01],[50,47,1,160]]
]
function worksheet(en,vendors=names){
  const matches=vendors.map((name,i)=>({name,source:'https://fixture.example/'+i,summary:'Private worksheet marker',checked:'2026-12-25'}))
  const strategy={position:'Private note',workflow:'Local review only',experiment:'Use common cases',pivot:'Pause on errors'}
  const blank=trialCSV({status:'delivered',report:{matches,strategy,time:'2026-12-26T00:00:00Z'}},en)
  let n=0
  const filled=blank.split('\r\n').map(line=>{
    if(!/^"(?:Week [12]|第 [12] 周)",/.test(line))return line
    const w=Math.floor(n/6),metric=n++%6
    return metric>=4?line:line.replace(/,"","","",""$/,observations[w].map(row=>','+row[metric]).join(''))
  }).join('\r\n')
  assert.equal(n,12)
  return {blank,filled}
}

mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  for(const en of [false,true]){
    const lang=en?'en':'zh',target=root+'pilot?lang='+lang
    const ctx=await browser.newContext({serviceWorkers:'block',locale:en?'zh-CN':'en-US',
      extraHTTPHeaders:{'X-GS-Verification':'public-check'},viewport:{width:1280,height:920}})
    const allowed=new Map([[target,'pilot.html'],...files.map(name=>[root+name,name])])
    const requests=[],errors=[]
    let measuring=false
    await ctx.routeWebSocket('**/*',socket=>{errors.push('Unexpected WebSocket');return socket.close()})
    await ctx.route('**/*',async route=>{
      const req=route.request(),file=allowed.get(req.url())
      if(measuring||!file||req.method()!=='GET'||req.postData()!==null||req.headers()['x-gs-verification']!=='public-check'){
        errors.push('Blocked unexpected '+req.method()+' request')
        return route.abort()
      }
      requests.push(file)
      if(offline)return route.fulfill({path:'public/'+file,headers:{'Content-Security-Policy':cssPolicy}})
      // Do not automatically follow redirects, even to a second path on this host.
      const response=await route.fetch({maxRedirects:0})
      if(response.status()!==200){
        errors.push(file+' HTTP '+response.status())
        return route.abort()
      }
      return route.fulfill({response})
    })
    const page=await ctx.newPage()
    page.setDefaultTimeout(offline?6500:25000)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('dialog',async dialog=>{errors.push('Unexpected dialog');await dialog.dismiss()})
    const result=page.locator('[data-pilot-results]'),cards=result.locator('[data-pilot-state]')
    const note=page.locator('[data-note]'),form=page.locator('[data-pilot-form]')
    const field=name=>form.locator('input[name="'+name+'"]')
    const comparable=field('comparable')
    const states=async expected=>{
      await result.waitFor({state:'visible'})
      assert(await result.evaluate(el=>el===document.activeElement),'Results need keyboard focus')
      assert.deepEqual(await cards.evaluateAll(rows=>rows.map(el=>el.dataset.pilotState)),expected)
    }
    const submit=async expected=>{
      await form.locator('[type=submit]').press('Enter')
      await states(expected)
    }
    const discarded=async()=>{
      assert(await result.isHidden())
      assert.equal(await result.innerHTML(),'','Previous observations remain in the hidden result panel')
    }
    const clear=async()=>{
      await form.locator('[data-clear]').press('Space')
      await discarded()
      assert(!(await comparable.isChecked()))
      assert.equal(await note.textContent(),'')
      assert(await form.locator('input').evaluateAll(list=>list.every(el=>el.type==='checkbox'||!el.value)))
      assert.equal(await form.locator('[aria-invalid=true]').count(),0)
      assert.doesNotMatch(await form.textContent(),/Fixture|onerror|private-test-only/)
    }
    const fit=async width=>{
      await page.setViewportSize({width,height:width<800?844:920})
      const over=await page.evaluate(()=>{
        const visible=[...document.querySelectorAll('button,input,fieldset,table,article,h1,a')].filter(el=>el.offsetWidth)
        return [document.documentElement.scrollWidth>innerWidth,
          ...visible.filter(el=>{
            const rect=el.getBoundingClientRect()
            return rect.left< -1||rect.right>innerWidth+1
          }).map(el=>el.tagName)]
      })
      assert.deepEqual(over,[false],lang+' overflow at '+width)
    }
    const upload=async (csv,message,invalid=false)=>{
      const [chooser]=await Promise.all([page.waitForEvent('filechooser'),form.locator('[data-import]').press('Enter')])
      await chooser.setFiles({name:'private-test-only.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
      await page.waitForFunction(part=>document.querySelector('[data-note]').textContent.includes(part),message)
      assert.equal(await note.getAttribute('role'),invalid?'alert':'status')
      assert.equal(await form.locator('[type=file]').inputValue(),'')
    }
    const checkValues=async()=>{
      const values=await form.locator('[data-weeks] input').evaluateAll(list=>Object.fromEntries(list.map(el=>[el.name,el.value])))
      assert.equal(Object.keys(values).length,32)
      for(const [w,week] of observations.entries())for(const [v,row] of week.entries()){
        fields.forEach((key,i)=>assert.equal(values['w'+w+'v'+v+key],String(row[i])))
      }
    }
    const goals=async()=>{
      for(const [key,value] of Object.entries({minCases:40,passRate:95,saving:20}))await field(key).fill(String(value))
    }
    const response=await page.goto(target)
    assert.equal(response.status(),200)
    await form.waitFor()
    assert.equal(await page.getAttribute('html','lang'),en?'en':'zh-CN')
    assert.match(await page.innerText('h1'),en?/longer trial/:/继续试用/)
    assert.equal(await page.getAttribute('#pilot-lang','href'),en?'/venturescope/pilot':'/venturescope/pilot?lang=en')
    assert.equal(await page.locator('.pt-cta a').getAttribute('href'),en?'/venturescope/buyer#support-tickets':'/#briefs/support-tickets')
    assert.equal(await form.locator('fieldset').count(),2)
    assert.equal(await form.locator('[data-weeks] input[aria-label]').count(),32)
    assert(await result.isHidden())
    await page.waitForLoadState('networkidle')
    assert.deepEqual(errors,[])
    const before=requests.length
    measuring=true
    const headerShot=dir+'/pilot-'+lang+'-entry.png'
    await fit(1280)
    await page.screenshot({path:headerShot})
    await field('minCases').focus()
    await page.keyboard.press('Tab')
    assert(await field('passRate').evaluate(el=>el===document.activeElement))
    await page.keyboard.press('Tab')
    assert(await field('saving').evaluate(el=>el===document.activeElement))
    await submit(noData)

    const example=page.locator('[data-example]')
    await example.press('Enter')
    await states(sampleStates)
    assert(await comparable.isChecked())
    assert.match(await note.innerText(),en?/Illustrative sample/:/虚构示例/)
    assert.match(await result.locator('h3').innerText(),en?/Sample data/:/虚构示例/)
    assert.deepEqual(await cards.first().locator('tbody td').allTextContents(),['95%','90%','30%','100%','90%','25%'])
    assert.match(await cards.nth(1).innerText(),en?/Week 2 .*Time savings/:/第 2 周 .*复核耗时/)
    assert.match(await cards.last().innerText(),en?/Week 2 .*critical errors/:/第 2 周 .*严重错误/)
    for(const width of widths){
      await fit(width)
      if([320,375,1280].includes(width))await result.screenshot({path:dir+'/pilot-'+lang+'-'+width+'.png'})
    }
    await fit(375)
    await comparable.press('Space')
    await discarded()
    await submit(['insufficient','insufficient','stop'])
    assert.match(await cards.first().innerText(),en?/Confirm comparable/:/请确认两周/)
    await comparable.press('Space')
    await field('w1v1minutes').fill('')
    await discarded()
    await submit(['insufficient','retest','stop'])
    await field('w1v1minutes').fill('1e2')
    await form.locator('[type=submit]').press('Enter')
    await discarded()
    assert.equal(await field('w1v1minutes').getAttribute('aria-invalid'),'true')
    assert(await field('w1v1minutes').evaluate(el=>el===document.activeElement))
    await clear()

    const {blank,filled}=worksheet(en)
    const read=en?'Read locally':'已在本机读取'
    await upload(blank,read)
    await goals()
    await comparable.check()
    await submit(noData)
    await example.press('Enter')
    await states(sampleStates)
    await upload(filled,read)
    await discarded()
    assert(!(await comparable.isChecked()))
    assert.equal(await field('minCases').inputValue(),'','Example thresholds must not silently apply to imported data')
    await checkValues()
    await goals()
    await submit(['insufficient','insufficient','stop'])
    await comparable.check()
    await submit(sampleStates)
    assert.deepEqual(await cards.locator('h4').allTextContents(),names)
    assert.doesNotMatch(await result.locator('h3').textContent(),/虚构|Sample data/)
    assert.match(await cards.nth(1).innerText(),en?/Week 2 .*Time savings/:/第 2 周 .*复核耗时/)
    assert.equal(await cards.nth(1).locator('tbody td').last().textContent(),'20%')
    await fit(320)

    // There is no preselected customer list on the public page. Reject duplicate
    // or control-like identities and spreadsheet formulas without replacing data.
    const badNames=worksheet(en,['Alpha','ＡＬＰＨＡ','Gamma']).filled
    await upload(badNames,en?'Check company names':'核对三家公司',true)
    await checkValues()
    await upload(filled.replace('Private note','＝SUM(1,2)'),en?'Remove formulas':'移除公式',true)
    await checkValues()
    await upload(filled.replace('Fixture B',en?'Control':'对照组'),en?'Check company names':'核对三家公司',true)
    await checkValues()
    const literal='<img src=x onerror="alert(1)">'
    await upload(worksheet(en,[literal,'Fixture B','Fixture C']).filled,read)
    await comparable.check()
    await submit(sampleStates)
    assert.equal(await cards.first().locator('h4').textContent(),literal)
    assert.equal(await page.locator('#pilot-workspace img,#pilot-workspace script').count(),0)
    await fit(320)
    await clear()
    assert.equal(page.url(),target)
    assert.equal(requests.length,before)
    assert.deepEqual(await page.evaluate(()=>[...Object.keys(sessionStorage),...Object.keys(localStorage)]),[])
    assert.deepEqual(errors,[])
    report.results.push({language:lang,assets:requests,states:sampleStates,measurements:32,postEntryRequests:0,
      unchecked:'blocked',blank:'insufficient',invalidFiles:'unchanged',markup:'inert',keyboard:true})
    await ctx.close()
  }
  writeFileSync(dir+'/pilot.json',JSON.stringify(report,null,2)+'\n')
  console.log('Passed public pilot review',report.base,report.results.map(item=>item.language),widths)
}finally{await browser.close()}
