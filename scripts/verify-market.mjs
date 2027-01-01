// Local integration only. Every page request is intercepted. No checkout,
// email, paid model, remote database or external URL is used.
import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {randomBytes,createHash} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {fixture,day} from '../test/autonomy-fixture.mjs'
import {content,csp} from '../test/gtm/market-fixture.mjs'
import {blocks} from '../src/cloud-research.ts'
import {publishDigest} from '../src/market-digest.ts'
import {feeds} from '../src/cloud-research.ts'
import worker from '../src/index.ts'

test('Growth workspace • synthetic account, Worker, two observation dates and offline UI',async t=>{
 const browser=await chromium.launch({executablePath:process.env.GS_LOCAL_CHROMIUM||chromium.executablePath(),headless:true,
   args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']})
 t.after(()=>browser.close())
 const out='.local/market-loop/proof/'
 mkdirSync(out,{recursive:true})
 const {db,DB,now}=fixture(t)
 const limiter={limit:async()=>({success:true})}
 const env={DB,READ_LIMIT:limiter,WRITE_LIMIT:limiter}
 const actor='market-demo',base='https://global-startup.org/'
 const hash=s=>createHash('sha256').update(s).digest('base64url')
 db.prepare("INSERT INTO directory_meta(id,version,stats) VALUES(1,'test',?)").run(JSON.stringify({revision:'test'}))
 db.exec(`INSERT INTO directory_profiles(version,id,name,slug,ai,tags,links,checked,search,kinds,stamp,priority)
   VALUES('test','cartesia','Cartesia','cartesia',1,'[]','[{}]','2026-12-25','',1,1,1)`)
 db.prepare("INSERT INTO accounts(id,username) VALUES(?,?)").run(actor,'fixture')
 const id='demo-public-change'
 const publish=async(value,checked)=>{
   const row={id,key:id,name:'演练 · 测试研究',url:'https://www.ycombinator.com/companies/'+id,site:'',flags:1,ai:true,pending:false,peers:[],fields:[['业务','工作场景',value,'目录记录']]}
   const ref=crypto.randomUUID()
   const insert=db.prepare("INSERT INTO enrich_blocks(revision,feed,token,bucket,payload) VALUES('test','yc',?,?,?)")
   blocks([row]).forEach((item,i)=>insert.run(ref,i,item))
   db.prepare("INSERT INTO enrich_state(revision,feed,active,checked) VALUES('test','yc',?,?) ON CONFLICT(revision,feed) DO UPDATE SET previous=active,active=excluded.active,checked=excluded.checked").run(ref,checked)
   db.prepare("INSERT INTO enrich_history VALUES('test','yc',?,?,'{}')").run(new Date(checked*1000).toISOString().slice(0,10),checked)
   await publishDigest(DB,'test','yc',ref,checked,[row])
 }
 await publish('竞品检索',now-day)
 await publish('采购流程对比',now)
 const errors=[],rejected=[],writes=[],checks=[]
 const pass=m=>{checks.push(m);console.log('ok',m)}
 const file=pathToFileURL(resolve('output/Global-Startup-Growth-Workspace.html')).href
 const device=async()=>{
   const nonce=randomBytes(32).toString('base64url'),token=randomBytes(32).toString('base64url')
   db.prepare('INSERT INTO account_sessions(browser_hash,token_hash,account_id,expires) VALUES(?,?,?,?)').run(hash(nonce),hash(token),actor,now+7200)
   const page=await browser.newPage({viewport:{width:1320,height:990},serviceWorkers:'block'})
   page.setDefaultTimeout(3700)
   page.on('pageerror',e=>errors.push(e.message))
   page.on('dialog',d=>d.accept())
   await page.route('**/*',async route=>{
      const req=route.request(),url=req.url(),method=req.method()
      if(url===file&&method==='GET')return route.continue()
      if(!url.startsWith(base)){rejected.push(method);return route.abort()}
      const path=new URL(url).pathname
      if(/^\/venturescope\/api\/market-(profile|agent|digest)$/.test(path)){
        const headers={'Content-Type':'application/json',cookie:'__Host-gs-browser='+nonce+'; __Secure-gs-session='+token}
        const body=req.postData()||undefined
        if(method!=='GET'){
          headers.Origin=req.headers().origin
          if(path.endsWith('/market-profile')&&method==='POST'){
            const p=JSON.parse(body).profile
            assert(!Object.hasOwn(p,'trials')&&!Object.hasOwn(p,'watch')&&!Object.hasOwn(p,'experiment'))
          }
          writes.push(path.split('/').pop()+'/'+method)
        }
        const r=await worker.fetch(new Request(url,{method,headers,body}),env,{waitUntil(){throw Error('no tasks from user requests')}})
        return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()})
      }
      if(method!=='GET'){rejected.push(method);return route.abort()}
      let [status,mime,body]=content(url)
      if(path.endsWith('/api/account'))body=JSON.stringify({billing:'on',active:false,user:{id:actor,username:'fixture'}})
      return route.fulfill({status,contentType:mime,body,headers:{'Content-Security-Policy':csp}})
   })
   return page
 }
 let p=await device()
 const sel=s=>p.locator(s)
 const op=k=>sel('[data-do="'+k+'"]:visible').first()
 const tap=k=>op(k).click()
 const tab=n=>sel('nav[aria-label="市场开发"] [data-do=tab-'+n+']').press('Enter')
 const dialog=s=>sel('dialog[open] '+s)
 const fill=async obj=>{for(const [name,val] of Object.entries(obj))await dialog('[name="'+name+'"]').fill(String(val))}
 const send=async()=>{await dialog('.bottom button.primary').click();await sel('dialog[open]').waitFor({state:'hidden'})}
 const ack=async k=>{await tap(k);assert.equal(await dialog('input:checked').count(),0);await dialog('[name=approve]').check();await send()}
 const shot=async id=>{await p.waitForTimeout(120);await p.screenshot({path:out+id+'.png'})}
 const fit=async()=>{
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   assert(await sel('div.page').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 }
 try{
   await p.goto(file)
   await op('sample').waitFor()
   await shot('home')
   await tap('sample');await dialog('details.worksheet summary').press('Enter')
   assert.match(await dialog('table').innerText(),/实付率/)
   await dialog('[data-do=quote]').click()
   assert.match(await dialog('#terms').innerText(),/Team.*199/)
   await p.keyboard.press('Escape')
   pass('Offline file opens, sample worksheet and Team terms')
   await tab(4);assert.equal(await sel('article.shift').count(),3)
   await tap('radwatch-0');await tap('autofocus');await tab(0)
   assert.match(await sel('.hero h1').innerText(),/演练/)
   await tab(4);await tap('assess-0');await dialog('[name=result]').selectOption('accept')
   await fill({note:'仅在下一批试用中比较同价采购说明'});await send()
   await tab(0);assert(!/演练/.test(await sel('.hero h1').innerText()))
   pass('Opt-in watch reorders agenda and stops after a documented decision')
   await tab(5);await tap('lab-start')
   assert.match(await dialog('[name=change]').inputValue(),/仅在下一批/)
   assert.equal(await dialog('[name=confirmReview]').isChecked(),false)
   await dialog('[name=confirmReview]').check()
   await send()
   assert.match(await sel('.lab-current').innerText(),/复核来源/)
   pass('Accepted competitor review is carried to the next experiment with confirmation')
   await tap('lab-finish')
   await fill({control:100,changed:100,controlSuccess:10,changedSuccess:40,proof:'演练记录按同批机构汇总',next:'小范围采用并核对退费'})
   for(const k of ['random','closed'])await dialog('[name='+k+']').check()
   await dialog('[name=decision]').selectOption('adopt')
   await send()
   await tap('lab-time')
   await fill({old1:70,new1:30,check1:5,old2:55,new2:25,check2:5,proof:'虚构对照计时，两次均复核输出'})
   await dialog('[name=equivalent]').check();await send()
   assert.match(await sel('.lab-stats').innerText(),/60 分钟/)
   assert.match(await sel('.lab-stats').innerText(),/1 次/)
   assert.equal(await op('lab-value').count(),0)
   await shot('lab')
   await tap('lab-start')
   assert.equal(await dialog('[name=change]').inputValue(),'')
   assert.match(await sel('dialog[open]').innerText(),/新对照组/)
   await p.keyboard.press('Escape')
   pass('Adopted experiment becomes the next control and the old change is not reused')
   pass('Preregister, evaluate, record two task timings and exclude simulated revenue')
   await tap('save');await p.reload();await tab(5)
   assert.match(await sel('.lab-stats').innerText(),/60 分钟/)
   await tab(4);assert.match(await sel('.layout').innerText(),/仅在下一批/)
   await tab(6);await tap('next');await send();await tab(6)
   assert.match(await sel('.layout').innerText(),/小范围采用/)
   pass('Next period archives growth decision and supporting observation')
   await tap('save');await p.reload();await tab(5)
   assert.doesNotMatch(await sel('.lab-stats').innerText(),/60 分钟/)
   pass('Local opt-in survives refresh and deletion clears prior experiments')
   for(const width of [390,320]){
     await p.setViewportSize({width,height:844})
     for(const n of [0,1,2,3,4,5,6]){await tab(n);await fit()}
     await tab(4);if(width===390)await shot('mobile')
     pass('All seven views fit at '+width+'px')
   }
   await tap('edit');await fill({product:'另一项合成业务',audience:'另一类团队'});await send()
   await tab(0)
   assert.doesNotMatch(await sel('.chart').innerText(),/100/)
   await tap('edit')
   for(const k of ['trials','paid','activated','recordSource','price','hourlyRate','partners'])assert.equal(await dialog('[name='+k+']').inputValue(),'')
   await p.keyboard.press('Escape')
   pass('Changing product and audience clears old KPIs, evidence and partners')
   await p.setViewportSize({width:1320,height:990})
   await p.goto(base+'#gtm')
   await op('new').waitFor()
   assert.deepEqual(writes,[])
   await tap('new')
   await fill({product:'虚构调研工作台',audience:'试用期的产品负责人',pain:'做完研究后难以向预算人说明价值',trials:100,activated:70,paid:7,delivered:7})
   await dialog('summary').filter({hasText:'情报关键词'}).click()
   await fill({keywords:'采购、审批',sector:'企业软件',region:'全球',stage:'产品验证期'})
   await send()
   await tab(6);await ack('publish')
   assert.equal(await op('disable').count(),0)
   await shot('profile')
   pass('Authenticated synthetic first session saves public profile, no implied monitoring')
   await tab(1)
   await sel('.find input').fill('Cartesia');await sel('.find input').press('Enter')
   await op('candidate-0').press('Enter')
   assert.equal(await op('candidate-0').innerText(),'取消关注')
   assert.deepEqual(writes,['market-profile/POST'])
   await tab(4);await tap('radwatch-0');await ack('enable')
   assert.deepEqual(JSON.parse(db.prepare('SELECT watch FROM market_agents').get().watch),['cartesia',id])
   pass('Catalog watch works before a first change and stays local until separate consent')
   assert.equal(await op('disable').count(),1)
   await p.close()
   // Use the actual scheduled handler. Existing feeds and operation tasks are
   // marked as already handled in this isolated fixture; never start a scan.
   const at=Math.floor(now/3600)*3600+57*60
   db.function('unixepoch',()=>at)
   db.prepare('INSERT OR IGNORE INTO operating_runs(tick) VALUES(?)').run(Math.floor(at/300)*300)
   for(const f of Object.keys(feeds))
     db.prepare("INSERT INTO enrich_state(revision,feed,due) VALUES('test',?,?) ON CONFLICT(revision,feed) DO UPDATE SET due=excluded.due").run(f,at+day)
   for(let i=0;i<4;i++)
     db.prepare("INSERT INTO enrich_primary(revision,feed,id,external_id,url,priority,due) VALUES('test','announcements',?,'test','https://example.invalid/',0,?)").run('f'+i,at+day)
   const scheduled={scheduledTime:at*1000,cron:'2,7,12,17,22,27,32,37,42,47,52,57 * * * *'}
   await worker.scheduled(scheduled,env,{})
   await worker.scheduled(scheduled,env,{})
   assert.equal(JSON.parse(db.prepare('SELECT history FROM market_agents').get().history).length,1)
   pass('Worker produced a single private research card without an open browser')
   p=await device()
   await p.goto(base+'#gtm')
   await sel('.head p').filter({hasText:'虚构调研工作台'}).waitFor()
   assert(!(await sel('.chart').innerText()).includes('100'))
   await tab(4)
   assert.match(await sel('.layout').innerText(),/Cartesia/)
   assert.match(await sel('.layout aside[open],.layout aside details[open]').first().innerText(),/采购流程对比/)
   await shot('radar')
   pass('Clean second browser context restores profile and cloud card without local KPIs')
   await ack('disable')
   assert.equal(db.prepare('SELECT history FROM market_agents').get().history,'[]')
   await tab(6);await ack('erase')
   assert.equal(db.prepare('SELECT profile FROM market_profiles').get().profile,null)
   pass('Stopping deletes private history and profile deletion clears fields')
   await tap('edit');await fill({trials:100,activated:15,paid:7,delivered:7});await send()
   await tab(0);await tap('sample')
   await dialog('[data-do=quote]').click()
   const question=await dialog('textarea').inputValue()
   assert.match(question,/首次激活前/)
   await send()
   assert.equal(await sel('#brief-question').inputValue(),question)
   assert.equal(p.url(),base+'#briefs')
   assert.equal(await sel('#brief-order').count(),0)
   pass('Personalized diagnosis enters existing free preview without submitting it')
   assert.deepEqual(writes,['market-profile/POST','market-agent/POST','market-agent/DELETE','market-profile/DELETE'])
   assert.deepEqual(rejected,[])
   assert.deepEqual(errors,[])
   writeFileSync(out+'browser.json',JSON.stringify({synthetic:true,checks,writes,externalRequests:0,actualPayment:null,errors},null,2))
 }catch(e){
   if(!p.isClosed()){await shot('failure');console.log('ui',await dialog('[role=alert]').allTextContents(),errors)}
   throw e
 }
})
