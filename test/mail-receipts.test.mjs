import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {sink,recipient} from '../src/receipt-contract.ts'
import {noticeContent,sendReceipt,acceptTest,testDigest} from '../mail/receipts.ts'
const sample={kind:'report',locale:'zh',plan:'team',mode:'live',to:'buyer@customer.example'}
const addr='support@global-startup.org'
function fixture(t){
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../mail/schema.sql',import.meta.url),'utf8'))
  t.after(()=>db.close())
  const MAIL={prepare(sql){return {bind(...a){return {first:()=>db.prepare(sql).get(...a),run:()=>db.prepare(sql).run(...a)}}}}}
  const sent=[],tests=[]
  const env={MAIL,TRANSACTIONAL:{send(m){sent.push(m);return {messageId:'simulated'}}},
    PROBE_REPLY:{send(m){tests.push(m);return {messageId:'simulated'}}}}
  return {env,sent,tests,db}
}
test('a fixed single-recipient report link never carries the buyer question or an access token',async t=>{
  const {env,sent,tests}=fixture(t)
  for(const locale of ['zh','en'])for(const kind of ['payment','report'])for(const plan of ['studio','team']){
    const result=await sendReceipt(env,{...sample,locale,kind,plan,question:'PRIVATE',url:'https://other.example',cc:'other@elsewhere.example'})
    const m=sent.at(-1)
    assert.equal(result,'accepted')
    assert.equal(m.from.email,addr)
    assert.equal(m.to,sample.to)
    assert.equal(m.headers['Auto-Submitted'],'auto-generated')
    assert.doesNotMatch(JSON.stringify(m),/PRIVATE|other\.example|elsewhere|token=|"cc"|"bcc"/)
    const href='https://global-startup.org/'+(locale==='en'?'venturescope/buyer#account':kind==='payment'?'#plans':'#plans/briefs')
    assert(m.text.includes(href)&&m.html.includes(href))
    if(kind==='payment')assert(m.text.includes(plan==='team'?'US$199':'US$1,490'))
  }
  assert.equal(sent.length,8)
  assert.equal(tests.length,0)
})
test('recipient syntax and environment boundaries are enforced at both ends',async t=>{
  const {env,sent,tests}=fixture(t)
  for(const to of [sink,addr,'sales@abc.global-startup.org','\na@b.com','ok@example.com\r\nCc: b@c.com',
    '<a@b.com>','x@company.example,y@test.example','no-reply@example.com',undefined]){
    assert.equal(recipient(to,'live'),null)
    await assert.rejects(sendReceipt(env,{...sample,to}))
  }
  await assert.rejects(sendReceipt(env,{...sample,mode:'test'}))
  assert.throws(()=>noticeContent({...sample,plan:'random'}))
  assert.throws(()=>noticeContent({...sample,kind:'marketing'}))
  assert.equal(sent.length+tests.length,0)
})
test('customer suppression and unknown outcomes fail closed',async t=>{
  const {env,db,sent}=fixture(t)
  const key=createHash('sha256').update('stop\n'+sample.to).digest('hex')
  db.prepare('INSERT INTO suppressions(sender_key) VALUES(?)').run(key)
  assert.equal(await sendReceipt(env,sample),'suppressed')
  assert.equal(sent.length,0)
  for(const [message,result] of [['429','limited'],['timeout','uncertain']]){
    env.TRANSACTIONAL.send=()=>{throw Error(message)}
    assert.equal(await sendReceipt(env,{...sample,to:'ok@company.example'}),result)
  }
})
test('internal receipt probes require a pre-authorized content digest, are single-use and record matching returns only',async t=>{
  const {env,db,sent,tests}=fixture(t)
  const request={...sample,mode:'test',to:sink}
  const {subject,text}=noticeContent(request)
  const nonce=await testDigest(subject,text)
  assert.equal(await sendReceipt(env,request),'suppressed')
  db.prepare('INSERT INTO probes(nonce) VALUES(?)').run(nonce)
  assert.equal(await sendReceipt(env,request),'accepted')
  assert.equal(await sendReceipt(env,request),'suppressed')
  assert.equal(tests.length,1)
  assert.equal(sent.length,0)
  await acceptTest(env.MAIL,subject,'wrong body')
  assert.equal(db.prepare('SELECT returned FROM probes').get().returned,null)
  await acceptTest(env.MAIL,subject,text)
  assert(db.prepare('SELECT returned FROM probes').get().returned)
})
