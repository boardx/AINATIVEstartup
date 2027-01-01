import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {test} from 'node:test'
import {coverageGuide} from '../src/coverage-guide.ts'
import {matchList} from '../src/match.ts'

const canonical='https://global-startup.org/venturescope/research/startup-data-evaluation/'
const notice='https://www.sell2wales.gov.wales/search/show/search_view.aspx?ID=DEC689976&catID='
const example=['Stripe','Variant','FurtherAI','missing.invalid']
const rubric=[
  ['Coverage, accuracy and completeness',20],
  ['Search, bulk matching and export',15],
  ['Licensing and flexibility',15],
  ['Onboarding, training and support',10],
  ['Resilience and business continuity',10],
  ['Price',30]
]

test('the English worksheet has one style hash and no script or submission channel',async()=>{
  const response=coverageGuide()
  assert.equal(response.status,200)
  const headers=response.headers,html=await response.text()
  assert.equal(headers.get('content-type'),'text/html; charset=utf-8')
  assert.match(headers.get('cache-control'),/no-transform/)
  assert.equal(headers.get('referrer-policy'),'no-referrer')
  assert.equal(headers.get('x-content-type-options'),'nosniff')
  assert.equal(headers.get('x-frame-options'),'DENY')
  assert.ok(html.includes('rel="canonical" href="'+canonical+'"'))
  assert.ok(html.includes('<html lang="en">'))
  assert.doesNotMatch(html,/<script|<iframe|<form|\son\w+=|(?:src|stylesheet" href)="https?:|unsafe-inline|javascript:/i)
  const [style]=html.matchAll(/<style>([\s\S]+?)<\/style>/g)
  assert.ok(style[1].includes('@media print'))
  const hash=createHash('sha256').update(style[1]).digest('base64')
  assert.deepEqual(headers.get('content-security-policy').split('; '),[
    "default-src 'none'","img-src 'self'","style-src 'sha256-"+hash+"'","script-src 'none'",
    "frame-ancestors 'none'","base-uri 'none'","form-action 'none'"
  ])
})

test('the blank CSV and worksheet share all six UK notice weights, without a vendor score',async()=>{
  const html=await coverageGuide().text()
  assert.ok(html.includes('href="'+notice+'"'))
  assert.match(html,/datetime="2026-12-18"/)
  assert.match(html,/datetime="2026-12-26"/)
  assert.match(html,/independently[\s\S]*no bid, customer relationship or endorsement/)
  const encoded=html.match(/download="startup-database-scorecard.csv" href="data:text\/csv;charset=utf-8,([^"]+)"/)[1]
  const rows=decodeURIComponent(encoded).trimEnd().split('\r\n').map(line=>{
    assert.match(line,/^(?:"(?:[^"]|"")*",)*"(?:[^"]|"")*"$/)
    return line.slice(1,-1).split('","').map(item=>item.replaceAll('""','"'))
  })
  assert.equal(rows.length,7)
  assert.equal(rows[0].length,9)
  assert.equal(rows.slice(1).reduce((sum,r)=>sum+Number(r[3]),0),100)
  assert.equal(html.match(/<select /g).length,6)
  assert.doesNotMatch(html,/\sselected\b/)
  for(const [i,[label,weight]] of rubric.entries()){
    const row=rows[i+1]
    assert.deepEqual(row,['','',label,String(weight),row[4],'Untested','','',notice])
    assert.ok(row[4].length>45)
    assert.ok(html.includes(`<b>${label}</b><p>${row[4]}</p>`))
    assert.ok(html.includes(`aria-label="${label}"><option value="open">Untested</option><option value="pass">Pass · ${weight}</option><option value="fail">Fail · 0</option>`))
    assert.ok(html.includes(`.w${weight}:has(option[value=pass]:checked){counter-increment:points ${weight}}`))
  }
})

test('the English handoff carries a source only and matches the built-in exercise',async()=>{
  const html=await coverageGuide().text()
  const links=Array.from(html.matchAll(/href="(\/venturescope\/match[^"]+)"/g),m=>m[1].replaceAll('&amp;','&'))
  assert.deepEqual(links,Array(2).fill('/venturescope/match?lang=en&from=coverage'))
  const script=readFileSync(new URL('../public/match.js',import.meta.url),'utf8')
  assert.ok(script.includes(example.join('\\n')))
  const rows=html.match(/<ol class="example">([\s\S]+?)<\/ol>/)[1]
  assert.deepEqual(Array.from(rows.matchAll(/<h3>([^<]+)<\/h3>/g),m=>m[1]),example)
  assert.match(rows,/synthetic control/)
  assert.match(html,/up to five candidates/)
  assert.match(html,/up to 50 rows/)
})

// A fresh checkout can run the presentation tests before generating the offline snapshot.
// Set GS_MATCH_SNAPSHOT=1 to require the real database, just like npm run verify:match.
const snapshot=new URL('../exports/directory.sqlite',import.meta.url)
function openDirectory(t){
  const db=new DatabaseSync(snapshot,{readOnly:true})
  t.after(()=>db.close())
  const prepare=(sql,...values)=>({
    bind:(...params)=>prepare(sql,...params),
    first:async()=>db.prepare(sql).get(...values),
    all:async()=>({results:db.prepare(sql).all(...values)})
  })
  return {db,run:async items=>(await matchList({prepare},{items})).json()}
}
test('the dated counts and worked example reproduce against the public SQLite release',{
  skip:!existsSync(snapshot)&&process.env.GS_MATCH_SNAPSHOT!=='1'?'Run npm run snapshot to include the directory check':false
},async t=>{
  const {db,run}=openDirectory(t)
  const html=await coverageGuide().text()
  const {version}=db.prepare('SELECT version FROM directory_meta WHERE id=1').get()
  assert.ok(html.includes('<code>'+version+'</code>'))
  const counts=db.prepare(`SELECT COUNT(*) AS n, COUNT(website) AS sites, COUNT(status) AS statuses,
    COUNT(teamSize) AS teams, SUM(website IS NOT NULL AND status IS NOT NULL AND teamSize IS NOT NULL) AS complete
    FROM directory_profiles WHERE version=?`).get(version)
  assert.ok(html.includes(counts.n.toLocaleString('en-US')+' profiles'))
  const meters=Array.from(html.matchAll(/<meter aria-label="([^"]+)" min="0" max="(\d+)" value="(\d+)">([\d.]+)%<\/meter>/g),
    m=>[m[1],Number(m[2]),Number(m[3]),m[4]])
  assert.deepEqual(meters,[['HTTPS website',counts.sites],['Operating status',counts.statuses],['Team size',counts.teams],['All three fields',counts.complete]]
    .map(([label,count])=>[label,counts.n,count,(100*count/counts.n).toFixed(1)]))

  const {checked,revision,rows}=await run(example)
  assert.ok(html.includes('datetime="'+checked+'"'))
  assert.equal(revision,version)
  assert.deepEqual(rows.map(r=>r.status),['matched','ambiguous','matched','missing'])
  const host=c=>new URL(c.website).hostname.replace(/^www\./,'')
  assert.deepEqual(rows.map(r=>r.candidates.map(host).sort()),[
    ['stripe.com'],['tryvariant.ai','variant.com','variantnow.com'],['furtherai.com'],[]
  ])
  for(const candidate of rows.flatMap(r=>r.candidates)){
    const link=candidate.links.find(l=>['yc','speedrun'].includes(l.kind))
    assert.ok(html.includes('href="'+link.source+'"'),candidate.id)
    assert.ok(html.includes(host(candidate)))
  }
  const retry=await run(['Stripe','https://variant.com','FurtherAI','missing.invalid','https://stripe.com'])
  assert.deepEqual(retry.rows.map(r=>r.status),['matched','matched','matched','missing','duplicate'])
  assert.equal(retry.rows[1].candidates[0].links.find(l=>l.kind==='yc').batch,'F24')
  assert.equal(retry.rows.at(-1).duplicateOf,1)
})

// Opt in to local Chrome. Every request is intercepted before navigation, including the matcher.
if(process.env.GS_COVERAGE_BROWSER==='1')test('offline layout, scoring, CSV, print and English list check',async t=>{
  const {run}=openDirectory(t)
  const {chromium}=await import('playwright')
  const browser=await chromium.launch({channel:'chrome',headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block'})
  const origin='https://global-startup.test'
  const path=new URL(canonical).pathname
  const errors=[],submissions=[]
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url())
    if(url.origin===origin){
      if(url.pathname===path){
        const guide=coverageGuide()
        return route.fulfill({headers:Object.fromEntries(guide.headers),body:await guide.text()})
      }
      if(url.pathname==='/venturescope/match')return route.fulfill({path:'public/match.html'})
      const file=url.pathname.match(/^\/venturescope\/(logo\.svg|match\.js|match\.css)$/)
      if(file)return route.fulfill({path:'public/'+file[1]})
      if(url.pathname==='/venturescope/api/match'&&request.method()==='POST'){
        const {items}=request.postDataJSON()
        submissions.push(items)
        return route.fulfill({json:await run(items)})
      }
    }
    errors.push(request.url())
    return route.abort()
  })
  await page.goto(origin+path)
  for(const width of [320,375,390,520,690,768,891,941,1280,1440]){
    await page.setViewportSize({width,height:880})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Overflow '+width)
  }
  const selects=await page.locator('select').all()
  assert.equal(await page.locator('.pending').isVisible(),true)
  for(const select of selects)await select.selectOption('pass')
  const score=page.locator('.complete')
  assert.equal(await score.isVisible(),true)
  const full=await score.screenshot()
  await selects[1].selectOption('fail')
  assert.notDeepEqual(await score.screenshot(),full)
  for(const format of ['A4','Letter']){
    const pdf=await page.pdf({format})
    assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,2,format)
  }
  const pending=page.waitForEvent('download')
  await page.locator('[download]').click()
  const file=await pending
  assert.equal(file.suggestedFilename(),'startup-database-scorecard.csv')
  assert.ok(readFileSync(await file.path(),'utf8').includes('DEC689976'))
  await page.locator('.hero .cta').click()
  await page.waitForURL(origin+'/venturescope/match?lang=en&from=coverage')
  assert.equal(await page.locator('html').getAttribute('lang'),'en')
  await page.locator('#example').click()
  assert.deepEqual(submissions,[])
  const check=async()=>{
    await page.locator('#run').click()
    await page.waitForSelector('#results:visible')
    return page.locator('#rows details').evaluateAll(rows=>rows.map(r=>r.dataset.status))
  }
  assert.deepEqual(await check(),['matched','ambiguous','matched','missing'])
  assert.deepEqual(submissions,[example])
  await page.locator('#items').fill(example.join('\n').replace('Variant','https://variant.com')+'\nhttps://stripe.com')
  assert.deepEqual(await check(),['matched','matched','matched','missing','duplicate'])
  const exportReady=page.waitForEvent('download')
  await page.locator('#download').click()
  const exported=readFileSync(await (await exportReady).path(),'utf8').split('\r\n')
  assert.equal(exported.length,6)
  assert.match(exported[4],/missing\.invalid.*No match/)
  assert.match(exported[5],/Duplicate.*Same as row 1/)
  assert.deepEqual(errors,[])
})
