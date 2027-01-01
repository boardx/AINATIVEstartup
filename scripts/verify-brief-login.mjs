// Local assets only. The browser sees in-memory fixtures instead of real
// passkeys, accounts, user data, API calls or payment endpoints.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'

assert.equal(process.argv.length,2)
const dir='planning/reach/close-1228'
mkdirSync(dir,{recursive:true})
const origin='http://127.0.0.1:8866'
const marker='FICTIONAL_DRAFT_123'
const question='我们的售后部门如何核对跨平台重复退款请求？'+marker
const sources=['甲','乙','丙'].map((name,i)=>({name,summary:'示例工单分类工具',source:'https://sample'+i+'.example/'}))
const links={header:'#bar aside a.ink',footer:'.bf-links a:has-text("账户与订阅")',cta:'#brief-quote a.primary'}
const evidence={localOnly:true,simulated:['passkey','account','inbox','preview'],writes:0,external:0,errors:0,passed:false,runs:[]}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']})
async function check(width,entry){
  const run={width,entry,passed:false,previews:0}
  evidence.runs.push(run)
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height:width===375?844:980},locale:'zh-CN'})
  const page=await ctx.newPage()
  const errors=[]
  page.setDefaultTimeout(6000)
  let owner=null
  await ctx.addInitScript(()=>{
    // Stub browser credential methods, never touch the actual authenticator.
    const fake=async()=>{if(window.cancelTest)throw new DOMException('Cancelled','NotAllowedError');return {toJSON:()=>({fake:true})}}
    Object.defineProperty(navigator,'credentials',{value:{get:fake,create:fake}})
    Object.defineProperty(window,'PublicKeyCredential',{value:class {
      static parseRequestOptionsFromJSON(){return {}}
      static parseCreationOptionsFromJSON(){return {}}
      toJSON(){return {}}
    }})
  })
  await ctx.routeWebSocket('**/*',s=>{evidence.external++;s.close()})
  page.on('pageerror',e=>errors.push(e.name))
  page.on('framenavigated',f=>{if(f.url().includes(marker))errors.push('draft in URL')})
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),path=u.pathname
    const json=body=>route.fulfill({json:body})
    try{
      if(u.origin!==origin)evidence.external++
      assert.equal(u.origin,origin)
      assert(!JSON.stringify([req.url(),req.headers()]).includes(marker))
      if(req.method()==='GET'){
        if(path==='/')return route.fulfill({path:'public/index.html'})
        const asset=path.match(/^\/venturescope\/([\w-]+\.(?:js|css|svg))$/)
        if(asset)return route.fulfill({path:'public/'+asset[1]})
        if(path==='/venturescope/api/health')return json({ok:true,companies:0})
        if(path==='/venturescope/api/companies')return json({companies:[]})
        if(path==='/venturescope/api/account')return json({user:owner?{id:owner,username:owner}:null,billing:'test',active:false,status:'none'})
        if(path==='/venturescope/api/briefs'&&owner)return json({items:[]})
      }else if(req.method()==='POST'){
        if(path==='/venturescope/api/briefs/preview'){
          assert.equal(req.postDataJSON().question,question)
          assert.equal(++run.previews,1)
          return json({plan:'team',usd:199,quota:24,reason:'测试报价',qualified:false,examples:sources})
        }
        assert(!req.postData()?.includes(marker))
        if(/^\/venturescope\/api\/auth\/(login|register)\/options$/.test(path))return json({})
        if(/^\/venturescope\/api\/auth\/(login|register)\/verify$/.test(path)){
          assert.deepEqual(req.postDataJSON(),{credential:{fake:true}})
          owner='fixture-one'
          return json({ok:true})
        }
      }
      evidence.writes++
      throw Error('Unexpected route')
    }catch(e){errors.push(e.name);return route.abort()}
  })
  const edit='#brief-question',accept='#brief-order input[name=consent]'
  const switchTab=async()=>{
    owner='fixture-two'
    await page.evaluate(()=>{const c=new BroadcastChannel('gs-account');c.postMessage('refresh');c.close()})
    await page.locator('.bf-inbox').filter({hasText:'fixture-two'}).waitFor()
    assert.equal(await page.inputValue(edit),'')
    assert.equal(await page.locator('.bf-price,#brief-order').count(),0)
    assert(!(await page.innerText('body')).includes(marker))
  }
  try{
    const pickup=entry==='pickup',edited=entry==='edited'
    await page.goto(origin+(pickup?'/#plans/briefs':'/#briefs'))
    if(pickup){
      assert.equal(await page.innerText('h1'),'登录查看我的简报')
    }else{
      await page.fill(edit,question)
      await page.click('#brief-form button[type=submit]')
      await page.waitForSelector('.bf-price')
      if(edited)await page.fill(edit,question+'已修改')
      const trigger=links[entry]||links.header
      assert.equal(await page.getAttribute(trigger,'href'),'#plans/briefs')
      await page.click(trigger)
      await page.waitForSelector('[data-member=login]')
      assert.equal(await page.innerText('h1'),edited?'登录后继续编辑问题':'登录后确认保存需求')
      assert(!(await page.innerText('body')).includes(marker))
      if(entry==='cta'){
        await page.evaluate(()=>{window.cancelTest=true})
        await page.click('[data-member=login]')
        await page.waitForSelector('#mb-auth-error:not(:empty)')
        await page.click('.mb-brief a')
        await page.waitForSelector('.bf-price')
        assert.equal(await page.inputValue(edit),question)
        await page.evaluate(()=>{window.cancelTest=false})
        await page.click(trigger)
        run.cancelPreserved=true
      }
    }
    if(entry==='remote')await switchTab()
    else{
      if(entry==='footer'){
        await page.fill('#username','fixture')
        await page.click('#register button')
      }else await page.click('[data-member=login]')
      await page.waitForSelector('.bf-inbox')
      assert.equal(page.url(),origin+'/#briefs')
      assert.equal(await page.inputValue(edit),pickup?'':question+(edited?'已修改':''))
      if(edited||pickup){
        assert.equal(await page.locator('.bf-price,#brief-order').count(),0)
        if(edited)await page.waitForSelector(edit+':focus')
      }else{
        await page.waitForSelector(accept+':focus')
        assert(!await page.isChecked(accept))
        assert(await page.locator(accept).evaluate(el=>el.required&&el.getBoundingClientRect().top>=0&&el.getBoundingClientRect().bottom<=innerHeight))
        assert.match(await page.innerText('.bf-price'),/Team[\s\S]*199/)
      }
      await switchTab()
    }
    assert.equal(run.previews,pickup?0:1)
    assert(await page.evaluate(m=>!JSON.stringify([localStorage,sessionStorage,history.state,document.cookie]).includes(m),marker))
    assert.deepEqual(errors,[])
    run.passed=true
  }finally{
    evidence.errors+=errors.length
    await ctx.close()
  }
}
try{
  for(const width of [375,1440])for(const entry of ['cta','header','footer','edited','pickup','remote'])await check(width,entry)
  assert.equal(evidence.external+evidence.writes+evidence.errors,0)
  evidence.passed=true
}finally{
  await browser.close()
  writeFileSync(dir+'/login-browser.json',JSON.stringify(evidence,null,2)+'\n')
  console.log(evidence.runs.filter(r=>r.passed).length+'/12 passed')
}
