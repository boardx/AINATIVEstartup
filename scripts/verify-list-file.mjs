// node --experimental-strip-types scripts/verify-list-file.mjs
// Offline Chromium, read-only directory snapshot. No live URL or network fallback.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {chromium} from 'playwright'
import {matchList} from '../src/match.ts'
import {maxListBytes,writeList,readList,diffList} from '../public/list-file.js'

const db=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
function prepare(sql,...values){
  const statement=db.prepare(sql)
  return {
    bind:(...args)=>prepare(sql,...args),
    first:async()=>statement.get(...values)??null,
    all:async()=>({results:statement.all(...values)})
  }
}
async function lookup(items){
  const response=await matchList({prepare},{items})
  assert.equal(response.status,200)
  return {...await response.json(),items}
}
const items=['Stripe','Variant','FurtherAI','missing.invalid','https://codeant.ai/',
  'https://www.coderabbit.ai/','https://www.greptile.com/','still-missing.invalid','stripe.com']
const first=await lookup(items)
assert.deepEqual(first.rows.map(r=>r.status),['matched','ambiguous','matched','missing','matched','matched','matched','missing','duplicate'])
const raw=await writeList(first)
const list=await readList(raw)
assert.deepEqual(list.items,items)
assert.equal(list.rows[0].candidates[0].id,'yc-240')
assert(list.rows[0].candidates[0].links.some(l=>l.batch==='S09'&&l.source.startsWith('https://')))
assert.equal(await writeList({...first,question:'private',order:'private',account:'private'}),raw)
assert.equal((await readList(await writeList(await lookup(Array(50).fill('Stripe'))))).rows.length,50)
assert.throws(()=>diffList(list,{...first,items:items.toReversed()}))
await assert.rejects(writeList(await lookup(['bad@example.com'])))
await assert.rejects(writeList(await lookup(['Stripe','Co:Create'])),{line:2})
// Even a correctly recomputed checksum is not authentication.
function edit(change,baseline=list){
  const copy=structuredClone(baseline)
  change(copy)
  const checksum=createHash('sha256').update(JSON.stringify(copy)).digest('hex')
  return JSON.stringify({...copy,checksum})
}
const forged=edit(s=>s.rows[0].candidates[0].id='unverified-id')
const oldHosts=['HTTPS://WWW.TOMA.SO/','toma.com','realroots.com','https://www.therealroots.com/','toma.so']
const hostReport=await lookup(oldHosts)
const hostFile=await writeList(hostReport)
const savedHosts=await readList(hostFile)
assert.deepEqual(savedHosts.items,oldHosts)
assert.equal(savedHosts.rows[0].alias.website,'https://www.toma.com/')
assert.equal(savedHosts.rows[2].alias.website,'https://www.therealroots.com/')
assert.deepEqual(savedHosts.rows[0].alias,savedHosts.rows[4].alias)
assert(diffList(savedHosts,hostReport).every(d=>d.kind==='unchanged'))
await readList(await writeList(await lookup(['Toma','www.toma.so','RealRoots','realroots.com'])))
const bad=[
  raw.replace('Stripe','Bogus'),raw.replace('{"format":','{"format":"shadow","format":'),
  'x'.repeat(maxListBytes+1),raw.slice(0,-5),'<img src="https://forbidden.invalid/">',
  edit(s=>s.rows.reverse()),edit(s=>s.items.reverse()),
  edit(s=>s.rows[0].candidates=s.rows[2].candidates),
  edit(s=>s.rows[1].candidates.push(s.rows[1].candidates[0])),
  edit(s=>s.rows[0].candidates[0].links[0].source='javascript:alert(1)'),
  edit(s=>s.rows[0].candidates[0].website='https://user:secret@stripe.com/'),
  edit(s=>s.rows[0].candidates[0].links[0].label='<script>alert(1)</script>'),
  edit(s=>s.rows[3].input=s.items[3]='=1+1'),
  edit(s=>s.rows[3].input=s.items[3]='javascript:alert(1)'),
  edit(s=>s.rows[3].input=s.items[3]='other\ncompany'),
  edit(s=>s.rows[8].duplicateOf=2),edit(s=>s.customer='private'),
  edit(s=>s.rows[0].candidates[0].links[0].unexpected=true),
  edit(s=>delete s.rows[0].alias,savedHosts),
  edit(s=>s.rows[0].alias.id='spoofed',savedHosts),
  edit(s=>s.rows[0].alias.website=s.rows[0].candidates[0].website='https://wrong.invalid/',savedHosts),
  edit(s=>s.rows[2].alias.source=s.rows[0].alias.source,savedHosts),
  edit(s=>s.rows[2].candidates[0].links=[],savedHosts),
  edit(s=>s.rows[4].alias=s.rows[2].alias,savedHosts),
  edit(s=>s.rows[1].alias=s.rows[0].alias,savedHosts),
  edit(s=>s.rows[0].input=s.items[0]=s.rows[0].alias.host='invented.invalid',savedHosts)
]
for(const value of bad)await assert.rejects(readList(value))
assert.equal(diffList(await readList(forged),first),null)
// Simulate an adjacent revision locally. The real snapshot is never written.
function revised(report){
  const out=structuredClone(report)
  out.revision='offline-next'
  const r=out.rows
  r[0].candidates[0].teamSize++
  r[1]={status:'matched',candidates:[r[1].candidates[0]]}
  r[2].candidates[0].id='different-public-id'
  r[3]={status:'matched',candidates:[{...r[0].candidates[0],name:'Example',id:'offline-new',website:'https://missing.invalid/',links:[]}]}
  r[4]={status:'missing',candidates:[]}
  r[5].status='ambiguous'
  r[5].candidates.push({...r[5].candidates[0],id:'another-public-id'})
  return out
}
const kinds=['changed','resolved','idChange','newMatch','nowMissing','newAmbiguity','unchanged','stillMissing','unchanged']
assert.deepEqual(diffList(list,revised(first)).map(d=>d.kind),kinds)
const ambiguous=structuredClone(first)
ambiguous.revision='changed'
ambiguous.rows[1].candidates.reverse()
assert.equal(diffList(list,ambiguous)[1].kind,'stillAmbiguous')
ambiguous.rows[1].candidates[0].status='Changed'
assert.equal(diffList(list,ambiguous)[1].kind,'ambiguousChange')
ambiguous.rows[1].candidates[0].id='another-id'
assert.equal(diffList(list,ambiguous)[1].kind,'differentCandidates')
const base='http://127.0.0.1/venturescope/',dir='.local/list-file'
mkdirSync(dir,{recursive:true})
const headers={'Content-Security-Policy':readFileSync('public/_headers','utf8').match(/Content-Security-Policy: (.+)/)[1]}
const errors=[],posts=[]
let mode='original'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  async function open(locale,width){
    const page=await browser.newPage({locale,offline:true,serviceWorkers:'block',viewport:{width,height:880}})
    page.setDefaultTimeout(6000)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('dialog',async dialog=>{errors.push(dialog.message());await dialog.dismiss()})
    await page.route('**/*',async route=>{
      const req=route.request(),url=req.url()
      if(req.method()==='GET'){
        if(url===base+'match')return route.fulfill({headers,path:'public/match.html'})
        for(const file of ['match.js','match.css','list-file.js','logo.svg']){
          if(url===base+file)return route.fulfill({headers,path:'public/'+file})
        }
      }
      if(url===base+'api/match'&&req.method()==='POST'){
        const body=req.postDataJSON()
        posts.push(body)
        if(mode==='limit')return route.fulfill({status:429,json:{error:'offline limit'}})
        const data=await lookup(body.items)
        const {revision,checked,rows}=mode==='revision'?revised(data):data
        return route.fulfill({json:{revision,checked,rows}})
      }
      errors.push(url)
      return route.abort()
    })
    await page.goto(base+'match')
    return page
  }
  const run=async page=>{
    await page.click('#run')
    await page.waitForSelector('#run:enabled')
  }
  const fit=async page=>{
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.equal(page.url(),base+'match')
    assert.deepEqual(await page.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)]),[])
  }
  const file=buffer=>({name:'list.json',mimeType:'application/json',buffer:Buffer.from(buffer)})
  const desk=await open('zh-CN',1280)
  await desk.fill('#items',items.join('\n'))
  await run(desk)
  await desk.click('[data-line="1"] summary')
  await desk.click('[data-line="1"] [data-pick]')
  const download=desk.waitForEvent('download')
  await desk.click('#save-list')
  const saved=await download
  assert.match(saved.suggestedFilename(),/\.json$/)
  const data=readFileSync(await saved.path(),'utf8')
  assert.equal(data,raw)
  assert(await desk.isVisible('#shortlist'))
  await fit(desk)
  await desk.close()
  const page=await open('en-US',320)
  const load=async buffer=>{
    const chosen=page.waitForEvent('filechooser')
    await page.focus('#open-list')
    await page.keyboard.press('Enter')
    await (await chosen).setFiles(file(buffer))
    await page.waitForSelector('#open-list:enabled')
  }
  await page.fill('#items','keep my input')
  for(const broken of [bad[2],bad[5],bad[9],bad[12],Buffer.from([255,254])]){
    await load(broken)
    assert.match(await page.textContent('#message'),/Cannot open/)
    assert.equal(await page.inputValue('#items'),'keep my input')
  }
  await page.click('#reset')
  await load(data)
  assert.equal(await page.inputValue('#items'),items.join('\n'))
  assert.equal(await page.locator('#items').evaluate(el=>el.scrollTop),0)
  assert.match(await page.textContent('#list-note'),/Unverified/)
  assert(await page.isHidden('#results'))
  assert.equal(await page.locator('#rows a,#list-note a').count(),0)
  await fit(page)
  await page.screenshot({path:dir+'/preview-320.png'})
  await page.click('#language')
  assert.match(await page.textContent('#run'),/重新核对/)
  assert.deepEqual(posts,[{items}])
  mode='limit'
  await run(page)
  assert.match(await page.textContent('#message'),/频繁/)
  assert.match(await page.textContent('#list-note'),/未经验证/)
  mode='revision'
  await run(page)
  assert.deepEqual(posts,[{items},{items},{items}])
  assert.equal(await page.locator('#rows details').count(),items.length)
  assert.deepEqual(await page.locator('#rows details').evaluateAll(els=>els.map(el=>el.dataset.delta)),kinds)
  assert.match(await page.textContent('#file-comparison'),/6 \/ 9/)
  assert(await page.isHidden('#shortlist'))
  assert.equal(await page.locator('[data-pick][aria-pressed=true]').count(),0)
  await page.getByRole('button',{name:'只看差异 6'}).click()
  assert.equal(await page.locator('#rows details').count(),6)
  await page.getByRole('button',{name:'全部 9'}).click()
  await page.click('[data-line="1"] summary')
  assert.match(await page.textContent('[data-line="1"]'),/团队人数 \(7000\)/)
  await page.click('[data-line="3"] summary')
  assert.match(await page.textContent('[data-line="3"] .file-row'),/org-furtherai-com/)
  assert.equal(await page.locator('[data-line="3"] [data-pick]').getAttribute('data-pick'),'different-public-id')
  for(const width of [320,375,1280]){
    await page.setViewportSize({width,height:900})
    for(const lang of ['zh','en']){
      await fit(page)
      await page.locator('#results').evaluate(el=>el.scrollIntoView())
      await page.screenshot({path:dir+'/compare-'+width+'-'+lang+'.png'})
      assert.equal(await page.locator('.file-row a').count(),0)
      await page.click('#language')
    }
  }
  assert.equal(posts.length,3)
  await page.click('#reset')
  assert.equal(await page.textContent('#list-note'),'')
  assert.equal(await page.textContent('#file-comparison'),'')
  await load(forged)
  assert.equal(posts.length,3)
  mode='original'
  await run(page)
  assert.match(await page.textContent('#file-comparison'),/冲突/)
  assert.doesNotMatch(await page.textContent('body'),/unverified-id/)
  assert.equal(await page.locator('[data-delta]').count(),0)
  await page.click('#reset')
  await load(data)
  await run(page)
  assert.equal(await page.locator('[data-delta=stillAmbiguous]').count(),1)
  assert.equal(await page.locator('[data-delta=stillMissing]').count(),2)
  await page.fill('#items','name@example.com')
  assert.equal(await page.textContent('#list-note'),'')
  assert(await page.isHidden('#results'))
  await run(page)
  assert(await page.isDisabled('#save-list'))
  assert.deepEqual(posts,[...Array(5).fill({items}),{items:['name@example.com']}])
  await page.click('#reset')
  await load(hostFile)
  assert.equal(posts.length,6)
  assert.equal(await page.inputValue('#items'),oldHosts.join('\n'))
  await run(page)
  assert.match(await page.textContent('[data-line="1"] .alias-note'),/旧域别名 toma.so.*现官网 https:\/\/www.toma.com\//)
  await page.click('[data-line="1"] summary')
  assert.equal(await page.locator('[data-line="1"] article a').first().getAttribute('href'),'https://www.toma.com/')
  assert.equal(await page.locator('a[href*="toma.so"]').count(),0)
  await page.click('#language')
  assert.match(await page.textContent('[data-line="3"] .alias-note'),/Former domain alias realroots.com.*Current website https:\/\/www.therealroots.com\//)
  await page.setViewportSize({width:320,height:900})
  await fit(page)
  await page.locator('[data-line="1"]').evaluate(el=>el.scrollIntoView({block:'center'}))
  await page.screenshot({path:dir+'/old-domain-en.png'})
  const second=page.waitForEvent('download')
  await page.click('#save-list')
  assert.equal(readFileSync(await (await second).path(),'utf8'),hostFile)
  assert.deepEqual(posts.slice(6),[{items:oldHosts}])
  assert.deepEqual(errors,[])
  console.log('PASS offline list archive',list.revision,Buffer.byteLength(data),'bytes,',bad.length,'invalid cases,',kinds,'zh/en widths 320,375,1280')
}finally{await browser.close();db.close()}
