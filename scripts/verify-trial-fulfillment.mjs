// node --experimental-strip-types scripts/verify-trial-fulfillment.mjs
// All state lives in memory. No live config, API keys, browser or external requests.
import assert from 'node:assert/strict'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import Stripe from 'stripe'
import {diagnose} from '../public/trial-check.js'
import {trialPrompt,trialDraft,firstUsersExample} from '../public/trial-prompts.js'
import {confirmedSave} from '../public/handoff.js'
import {quoteFor} from '../mail/consultation.ts'
import {trialCSV,cohortCSV} from '../public/trial.js'
import {acquisition} from '../src/acquisition.ts'
import {prices,allowances} from '../src/plans.ts'
import {audienceExample} from './m3-input.mjs'
import {pump} from '../src/briefs.ts'
import {authorizeAnalysis} from '../src/billing.ts'
import {sink} from '../src/receipt-contract.ts'
import {noticeContent,sendReceipt,testDigest} from '../mail/receipts.ts'

const teamwork=process.argv.length===3&&process.argv[2]==='--teamwork'
const card=process.argv.length===3&&process.argv[2]==='--card'
const founderEntry=process.argv.length===3&&process.argv[2]==='--founder-entry'
assert(process.argv.length===2||teamwork||card||founderEntry,'Offline fixture only')
let network=0
globalThis.fetch=async()=>{network++;throw Error('External requests disabled')}
const {default:worker}=await import('../src/index.ts')
const root=new URL('../',import.meta.url)
const file=path=>new URL(path,root)
const read=path=>readFileSync(file(path),'utf8')
const db=new DatabaseSync(':memory:'),mail=new DatabaseSync(':memory:')
function binding(connection){
  return {
    prepare(sql,...args){
      const s=connection.prepare(sql)
      return {bind:(...values)=>this.prepare(sql,...values),
        first:()=>s.get(...args)??null,all:()=>({results:s.all(...args)}),
        run:()=>({meta:s.run(...args),success:true})}
    },
    batch(statements){
      connection.exec('BEGIN')
      try{
        const results=statements.map(s=>s.run())
        connection.exec('COMMIT')
        return results
      }catch(error){connection.exec('ROLLBACK');throw error}
    }
  }
}
const proof={synthetic:true,passed:false,livePayment:false,externalDelivery:false,
  simulated:['session','Stripe sandbox payloads','inference','email provider','retry clock'],
  checks:[]}
async function verify(){
  for(const name of readdirSync(file('migrations/')).filter(n=>n.endsWith('.sql')).sort())
    db.exec(read('migrations/'+name))
  db.exec('UPDATE receipt_controls SET enabled=1')
  mail.exec(read('mail/schema.sql'))
  // Load only public editorial examples, never a customer database.
  const insert=db.prepare(`INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
    VALUES(?,?,?,?,?,?,?,'curated',?)`)
  for(const [path,name,slug] of [['cohorts/asia','Decisions Lab','org-decisionslab-io'],
    ['portfolio','Conveo','conveo'],['cohorts/review-a','Feedback Intelligence','org-feedbackintelligence-ai']]){
    const row=JSON.parse(read('data/'+path+'.json')).find(c=>c.name===name)
    insert.run(slug,name,row.website,new URL(row.website).hostname,row.summary,row.sector,row.source,row.checked??'2026-12-24')
  }
  const hash=x=>createHash('sha256').update(x).digest('base64url')
  const cookies={guest:''}
  for(const actor of ['owner','other']){
    const id=randomUUID(),b=randomBytes(32).toString('base64url'),s=randomBytes(32).toString('base64url')
    db.prepare('INSERT INTO accounts(id,username) VALUES (?,?)').run(id,actor)
    db.prepare('INSERT INTO account_sessions(browser_hash,token_hash,account_id,expires) VALUES (?,?,?,unixepoch()+3600)').run(hash(b),hash(s),id)
    cookies[actor]='gs-browser='+b+'; gs-session='+s
  }
  const config={mode:'test',account:'acct_fixture',team:'price_team',studio:'price_studio',
    webhook:['whsec',randomUUID()].join('_'),portal:'bpc_fixture',
    links:{team:{id:'plink_team',url:'https://buy.stripe.com/test_team'},
      studio:{id:'plink_studio',url:'https://buy.stripe.com/test_studio'},portal:'https://billing.stripe.com/p/login/test'}}
  const stage=card?'card':teamwork?'teamwork':diagnose(['100','70','7']).stage
  assert.equal(stage,card?'card':teamwork?'teamwork':'value')
  const marker='PRIVATE_'+randomUUID()
  const quote=quoteFor('试用转化咨询，同事接入，每天 24 次分析。PRIVATE_NAME buyer@fixture.test',null)
  let preset=teamwork?trialDraft(new URL(quote.link).hash,true):{question:trialPrompt(stage,true),volume:1}
  if(founderEntry){
    const example=firstUsersExample
    assert.match(example,/售后主管/)
    preset={question:example+'请核对访谈前的证据。',volume:1}
    proof.checks.push('editable_public_case')
  }
  if(card){
    const page=await acquisition('/research/no-card-trial/zh/').text()
    const link=page.match(/data-trial-start href="([^"]+)"/)[1]
    assert.equal(link,'/#briefs/trial/card')
    assert(page.includes('Team 每月 '+prices.team/100+' 美元，限一个账户，每天最多 '+allowances.team+' 次'))
    preset=trialDraft(link.slice(1),true)
    assert.equal(preset.volume,1)
    assert.equal(preset.question,trialPrompt('card',true))
    proof.checks.push('guide_plan_matches_config','guide_to_editable_request')
  }
  if(teamwork){
    assert.equal(quote.link,'https://global-startup.org/#briefs/trial/teamwork/v24')
    assert.equal(quote.plan,'team')
    assert.equal(preset.volume,24)
    assert(!/PRIVATE_NAME|buyer@fixture/.test(quote.text+preset.question))
    proof.checks.push('public_preset_only','daily_hint_retained')
  }
  const question=preset.question+' 项目代号 '+marker
  const draft={question,source:'direct',locale:'zh',role:'founder',buyer:'exploring',days:90,volume:preset.volume}
  const notices=[],messages=[],inferences=[]
  const transport={MAIL:binding(mail),PROBE_REPLY:{send:m=>{messages.push(m);return {messageId:'offline'}}}}
  for(const kind of ['payment','report']){
    const {subject,text}=noticeContent({kind,plan:'team',locale:'zh',mode:'test',to:sink})
    mail.prepare('INSERT INTO probes(nonce) VALUES (?)').run(await testDigest(subject,text))
  }
  const limit={limit:()=>({success:true})}
  const env={DB:binding(db),READ_LIMIT:limit,WRITE_LIMIT:limit,STRIPE_WEBHOOK_CONFIG:JSON.stringify(config),
    AI:{run:async(_,input)=>{
      inferences.push(JSON.parse(input.messages.find(m=>m.role==='user').content))
      if(inferences.length===1)throw Error('Fixture transient inference failure')
      return {response:audienceExample.response}
    }},
    RECEIPTS:{notify:async input=>{
      notices.push(input)
      if(input.mode!=='test'||input.to!==sink)throw Error('Fixture boundary')
      return sendReceipt(transport,input)
    }}}
  const origin='http://localhost',api=origin+'/venturescope/api/'
  async function call(path,actor='owner',body,expected=200,signature){
    const pending=[]
    const headers={origin,cookie:cookies[actor],'Content-Type':'application/json','X-GS-Verification':'public-check'}
    if(signature)headers['Stripe-Signature']=signature
    const request=new Request(api+path,{method:body?'POST':'GET',headers,body:signature?body:JSON.stringify(body)})
    const response=await worker.fetch(request,env,{waitUntil:job=>pending.push(job)})
    await Promise.all(pending)
    assert.equal(response.status,expected,path)
    assert.equal(response.headers.get('cache-control'),'no-store')
    return response.json()
  }
  const preview=await call('briefs/preview','guest',draft)
  assert.deepEqual([preview.plan,preview.usd,preview.quota,preview.qualified,preview.examples.length],['team',199,24,false,3])
  assert(!JSON.stringify(preview).includes(marker))
  await call('briefs','guest',{...draft,consent:true},401)
  await call('briefs','owner',draft,400)
  assert.equal(db.prepare('SELECT count(*) n FROM agent_briefs').get().n,0)
  const saved=await call('briefs','owner',{...draft,consent:true},201)
  const initial=(await call('briefs')).items[0]
  assert(confirmedSave([initial],saved.id,draft,preview))
  assert.deepEqual([initial.id,initial.question,initial.status,initial.receipt.usd,initial.receipt.quota,initial.report],
    [saved.id,question,'waiting',199,24,null])
  await call('billing/checkout','owner',{plan:'team',consent:false},400)
  assert.equal(db.prepare('SELECT count(*) n FROM billing_orders').get().n,0)
  const checkout=new URL((await call('billing/checkout','owner',{plan:'team',consent:true})).url)
  assert.equal(checkout.origin+checkout.pathname,config.links.team.url)
  assert.deepEqual([...checkout.searchParams.keys()],['client_reference_id'])
  assert(!decodeURIComponent(checkout.href).includes(marker))
  const ref=checkout.searchParams.get('client_reference_id')
  assert.match(ref,/^[0-9a-f-]{36}$/)
  assert.notEqual(ref,saved.id)
  proof.checks.push('preview_without_save','separate_save_and_checkout_consent','waiting_readback','opaque_checkout_reference')
  const created=Math.floor(Date.now()/1000),end=created+30*86400
  const metadata={app:'global-startup.org'}
  const base={metadata,created,livemode:false,customer:'cus_fixture',currency:'usd'}
  const session={...base,id:'cs_fixture',object:'checkout.session',payment_link:config.links.team.id,mode:'subscription',
    subscription:'sub_fixture',invoice:'in_fixture',client_reference_id:ref,customer_details:{email:sink},
    status:'complete',payment_status:'paid',amount_subtotal:19900,amount_total:19900}
  const item={quantity:1,current_period_start:created,current_period_end:end,price:{id:config.team,currency:'usd',
    unit_amount:19900,recurring:{interval:'month',interval_count:1}}}
  const subscription={...base,id:'sub_fixture',object:'subscription',status:'active',latest_invoice:'in_fixture',
    cancel_at_period_end:false,cancel_at:null,items:{has_more:false,data:[item]}}
  const invoice={...base,id:'in_fixture',object:'invoice',status:'paid',subtotal:19900,amount_paid:19900,
    parent:{type:'subscription_details',subscription_details:{metadata,subscription:'sub_fixture'}},
    lines:{has_more:false,data:[{quantity:1,amount:19900,period:{start:created,end},
      pricing:{type:'price_details',price_details:{price:config.team}}}]}}
  async function emit(type,object,valid=true){
    const payload=JSON.stringify({id:'evt_'+object.id,type,object:'event',account:config.account,livemode:false,created,data:{object}})
    const signature=await Stripe.webhooks.generateTestHeaderStringAsync({payload,secret:valid?config.webhook:randomUUID()})
    await call('billing/webhook','guest',payload,valid?200:400,signature)
  }
  await emit('checkout.session.completed',session)
  await emit('customer.subscription.created',subscription)
  await emit('invoice.paid',invoice,false)
  assert.equal((await call('account')).active,false)
  assert.equal((await pump(env)).delivered,0)
  assert.deepEqual([inferences.length,notices.length,messages.length],[0,0,0])
  await emit('invoice.paid',invoice)
  await emit('invoice.paid',invoice)
  assert.deepEqual(notices.map(n=>n.kind),['payment'])
  const job=()=>db.prepare('SELECT id,order_id,status,attempts,opened FROM agent_briefs').get()
  assert.deepEqual([job().status,job().attempts,job().order_id],['queued',1,ref])
  assert.equal((await call('briefs')).items[0].report,null)
  proof.checks.push('incomplete_payment_blocked','invalid_signature_blocked','signed_test_invoice','payment_before_report','retry_wait')
  // Advance only the pending job in memory. Race two queue pumps, then replay the event again.
  db.prepare('UPDATE agent_briefs SET next_attempt=unixepoch() WHERE id=?').run(saved.id)
  const pumps=await Promise.all([pump(env),pump(env)])
  assert.equal(pumps.reduce((sum,r)=>sum+r.delivered,0),1)
  await emit('invoice.paid',invoice)
  assert.equal((await pump(env)).delivered,0)
  assert.deepEqual([job().id,job().order_id,job().status,job().attempts],[saved.id,ref,'delivered',2])
  assert.equal(inferences.length,2)
  assert(inferences.every(input=>input.question===question&&input.candidates.length===3))
  const account=await call('account')
  assert.deepEqual([account.billing,account.active,account.plan,account.quota,account.used],['test',true,'team',24,2])
  assert.equal((await call('account','other')).active,false)
  const reserve=actor=>authorizeAnalysis(new Request(api+'analyze',{headers:{cookie:cookies[actor]}}),env,true)
  assert.equal((await reserve('other')).status,402)
  for(let i=account.used;i<24;i++)assert.equal(await reserve('owner'),null)
  assert.equal((await reserve('owner')).status,429)
  proof.checks.push('concurrent_queue_once','duplicate_events_ignored','single_account','daily_attempt_limit')
  assert.deepEqual(notices.map(n=>n.kind),['payment','report'])
  assert.equal(messages.length,2)
  for(const [index,kind] of ['payment','report'].entries()){
    assert.deepEqual(notices[index],{kind,plan:'team',locale:'zh',to:sink,mode:'test'})
    const m=messages[index]
    assert.equal(m.to,sink)
    assert.match(m.subject,/^\[TEST\]/)
    const link='https://global-startup.org/'+(index?'#plans/briefs':'#plans')
    assert.deepEqual(m.text.match(/https?:\/\/\S+/g),[link])
    assert.deepEqual([...m.html.matchAll(/href="([^"]+)"/g)].map(x=>x[1]),[link])
    assert(![marker,question,ref,saved.id,account.user.id,session.id,invoice.id].some(s=>JSON.stringify(m).includes(s)))
  }
  assert.match(messages[0].text,/US\$199/)
  const outbox=db.prepare('SELECT kind,state,attempts FROM receipt_outbox WHERE order_id=? ORDER BY kind').all(ref)
  assert.deepEqual(outbox.map(({kind,state,attempts})=>[kind,state,attempts]),[['payment','accepted',1],['report','accepted',1]])
  await call('briefs','guest',undefined,401)
  assert.deepEqual((await call('briefs','other')).items,[])
  assert.equal(job().opened,null)
  const [report]= (await call('briefs')).items
  assert.deepEqual([report.id,report.question,report.status],[saved.id,question,'delivered'])
  if(founderEntry){
    assert.equal(preview.discovery,true)
    assert.equal(report.report.guide.key,'support-interviews')
    assert.equal(preview.guideKey,report.report.guide.key)
    assert.equal(report.report.guide.decision,preview.focus)
    assert.match(preview.focus,/先访谈售后主管/)
    assert.match(report.report.guide.steps[0],/5 位售后主管.*5 位店主/)
    assert.equal(report.report.guide.steps.length,3)
    assert.match(report.report.guide.pass,/真实付费试点/)
    assert.equal(report.report.guide.ask.length,3)
    assert(report.report.guide.ask.every(item=>item.includes('？')))
    assert.match(report.report.guide.ask[2],/预算/)
    assert.deepEqual(report.report.matches.map(m=>m.name),preview.examples.map(m=>m.name))
    const sheet=cohortCSV(report)
    assert.match(sheet,/售后主管组.*店主组.*受邀商户数.*已访谈商户数.*待审批商户数.*已实付商户数.*已退款商户数/s)
    assert(sheet.trim().split('\r\n').slice(1).every(row=>row.endsWith(',"",""')))
    for(const csv of [sheet,trialCSV(report)])assert(csv&&!csv.includes(question)&&!csv.includes(marker))
    proof.checks.push('audience_interview_guide','matches_preview_methods_in_order','two_blank_merchant_groups','both_sheets_no_prompt')
  }else{
    assert.equal(report.report.trial.stage,stage)
    assert.equal(report.report.trial.decision,preview.focus)
    const csv=trialCSV(report)
    assert(csv.includes(report.report.trial.metric)&&!csv.includes(marker))
    proof.checks.push('worksheet_no_prompt')
  }
  assert.deepEqual(report.report.matches.map(m=>m.source).sort(),preview.examples.map(m=>m.source).sort())
  if(card){
    const sheet=cohortCSV(report)
    assert.match(sheet,/合格访客.*未注册.*访客实付率.*退款人数/s)
    assert(!sheet.includes(marker)&&!sheet.includes(question))
    assert(sheet.trim().split('\r\n').slice(1).every(row=>row.endsWith(',"",""')))
    assert.match(report.report.trial.metric,/全部分组访客/)
    proof.checks.push('cohort_denominator_and_blank_results','matches_preview_and_public_terms')
  }
  const firstRead=job().opened
  assert(firstRead)
  assert.deepEqual((await call('briefs')).items,[report])
  assert.equal(job().opened,firstRead)
  assert.equal(network,0)
  proof.checks.push('test_only_notification_pair','private_claim_url','owner_only_readback','stage_and_sources_retained')
  Object.assign(proof,{passed:true,plan:'team',monthlyUsd:199,dailyAttemptsUTC:24,fixtureOrders:1,fixtureModelAttempts:2,
    fixtureReports:1,fixturePaymentNotices:1,fixtureReadyNotices:1,externalFetches:network})
}
try{await verify()}finally{
  db.close()
  mail.close()
  proof.checkedAt=new Date().toISOString()
  mkdirSync(file(founderEntry?'.local/first-users/':'planning/reach/'),{recursive:true})
  writeFileSync(file(founderEntry?'.local/first-users/fixture.json':card?'planning/reach/fixture-card.json':teamwork?'planning/reach/fixture-teamwork.json':'planning/reach/fixture-fulfillment.json'),JSON.stringify(proof,null,2)+'\n')
  console.log(proof.passed?'PASS':'FAIL',proof.checks.length,'checks (offline fixture, no real checkout, inference or email)')
}
