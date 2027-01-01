import assert from 'node:assert/strict'
import {test} from 'node:test'
import {answer} from '../mail/answers.ts'

const ticket = 'GS-7FHJ3L68PS'
const service = (s,b='') => answer(s,b,ticket)
const examples = [
  ['pricing','报价及额度','How much does Team cost?'],
  ['account','我没法用通行密钥登录','Can I log in with my billing email?'],
  ['reports','在哪里查收简报？','Where do I download my report?'],
  ['research','想做一份竞品研究','How do I research my competitors?'],
  ['billing','如何取消付费订阅？','Can I cancel my paid plan?'],
  ['support','您好，有人在吗？','Hi, can you help?']
]

test('bilingual templates only use site URLs, a safe ticket and fixed subjects',()=>{
  for (const [topic,zh,en] of examples) {
    for (const input of [zh,en]) {
      const result=service(input,'secret-token example@invalid.test https://unsafe.invalid')
      assert.equal(result.topic,topic,input)
      assert.equal(result.stop,false)
      assert.match(result.subject,/^[ -~]+$/)
      assert.ok(result.subject.includes(ticket))
      assert.doesNotMatch(result.subject+result.text,/unsafe|invalid|secret-token/)
      assert.match(result.text,input===zh?/自动助手/:/automated assistant/)
      const urls=result.text.match(/https?:\/\/\S+/g)
      assert.ok(urls?.length)
      for (const url of urls) assert.equal(new URL(url).origin,'https://global-startup.org')
      if(input===en) assert.match(result.text,/\/venturescope\/buyer/)
    }
  }
})

test('monthly prices and UTC attempt quotas match both subscription panels',()=>{
  const en=service('Pricing').text,zh=service('','月费多少？').text
  for(const output of [en,zh]) {
    for(const part of ['199','1,490','24','240','UTC','00:00']) assert.ok(output.includes(part))
  }
  assert.match(en,/renew/)
  assert.match(zh,/自动续费/)
})

test('explicit refusals take precedence over every request',()=>{
  for (const text of ['不要再给我发邮件了','请勿联系我','退订','退订邮件','取消订阅邮件','取消邮件订阅','拒绝','没兴趣','回复：拒绝','I decline.',
      'No thanks','Re: STOP','Please unsubscribe me','not interested in pricing','Do not contact us.',
      'Don’t reply', 'unSubscribe', 'Remove me from your contact list','Leave me alone']) {
    const result=service('Pricing',text)
    assert.deepEqual(result,{topic:'stop',stop:true,subject:'',text:''},text)
  }
})

test('paid cancellation and refund inquiries never claim a financial action',()=>{
  for (const input of ['退订付费服务','如何停止续费？','请取消我的订阅','我要退款','退款申请','I need a refund.',
    'Cancel my subscription','Unsubscribe from my paid plan','Stop my subscription']) {
    const result=service(input)
    assert.equal(result.topic,'billing',input)
    assert.equal(result.stop,false)
    assert.match(result.text,/不会取消订阅或办理退款|does not cancel a subscription or issue a refund/)
    assert.match(result.text,/Stripe/)
  }
})

test('subject and ticket cannot inject reply headers or change recipient',()=>{
  const result=answer('Support\r\nBcc: test@example.test','hello','GS-AAAAAAAAAA\r\nX-Header: test')
  assert.match(result.subject,/^[ -~]+$/)
  assert.doesNotMatch(result.text+result.subject,/Bcc|X-Header|test@example|GS-AAAA/)
})

test('account and report access instructions align with saved brief and local history routes',()=>{
  assert.match(service('查收报告').text,/#plans\/briefs/)
  assert.match(service('查收报告').text,/#history/)
  assert.match(service('查收报告').text,/30 天/)
  assert.match(service('How do I sign in?').text,/passkey/)
  assert.match(service('研究竞品').text,/#briefs/)
  assert.match(service('账号').text,/#plans/)
})
