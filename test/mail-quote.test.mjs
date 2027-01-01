import test from 'node:test'
import assert from 'node:assert/strict'
import {consult,dailyVolume,quoteFor} from '../mail/consultation.ts'
import {answer} from '../mail/answers.ts'

test('the only quote switch is a bounded explicit daily volume',()=>{
  assert.equal(quoteFor('每天 24 次分析','contracts').plan,'team')
  assert.equal(quoteFor('每天预计25次调研','contracts').plan,'studio')
  assert.match(quoteFor('240 AI requests per day','coding').link,/#coding\/v240$/)
  assert.match(quoteFor('每天 241 次分析','refunds').text,/不要付款/)
  for (const text of ['30 people, 240 dollars', '每天10到30次分析', '每天30位员工', '每天 0 次分析','每天1次调研，每天40次分析'])
    assert.equal(dailyVolume(text),null)
})

test('handoff URLs contain neither free text nor buyer identifiers. Consent and save precede Stripe',()=>{
  const offer=quoteFor('每天 5 次深度分析，PRIVATE_NAME，buyer@test.example','refunds')
  assert.equal(offer.link,'https://global-startup.org/#briefs/refunds/v5')
  assert.match(offer.text,/Team.*199.*24/)
  assert.match(offer.text,/确认保存需求.*Stripe.*查收/)
  assert.doesNotMatch(offer.text,/PRIVATE_NAME|buyer@|buy\.stripe\.com/)
  assert.equal(quoteFor('Compare tools','other?foo=unsafe').link,'https://global-startup.org/venturescope/buyer')
})

test('a partial, signed, grouped or ambiguous quantity never recommends a subscription or sets the volume',()=>{
  for(const n of ['1.25','1,025','1,125','1 125','1\u202f125','1/25','.25','+25','-25','−25','＋２５','+ 25','- 25',
    '0','025','24-25','24 or 25','25 to 30','5 and 25','1e25','1.2e+25','15; 25','1\u200b25']){
    const text=n+' analyses per day'
    assert.equal(dailyVolume(text),null,text)
    const quote=quoteFor(text,'coding')
    assert.equal(quote.plan,null,text)
    assert.equal(quote.link,'https://global-startup.org/venturescope/buyer#coding')
  }
  for(const text of ['每天 1.25 次分析','每天 1,025 次分析','每天－２５次分析','每天 5 次分析，每日 24 次分析',
    '每天 25 次分析，或者 30 次','24 requests per day or 5 requests daily']){
    assert.equal(dailyVolume(text),null,text)
    assert.doesNotMatch(quoteFor(text,'contracts').link,/\/v\d/)
  }
})

test('the current message determines the quota and language, ignoring signatures and forwarded requests',async()=>{
  const ticket='GS-FIXTURE000'
  const env={CATALOG:{fetch:async()=>Response.json({companies:[]})},AI:{}}
  for(const marker of ['-----Original Message-----','  ----- Forwarded message ---------', '发件人：','On Monday, Buyer wrote:',
    '  >','--','From:','在周一写道：','-----原始邮件-----','Begin forwarded message:']){
    const old=marker+'\r\nCompare code review tools. 每天 25 次分析。PRIVATE_DEMO'
    assert.equal(dailyVolume(old),null,marker)
    assert.equal(dailyVolume('24 analyses a day\n'+old),24,marker)
    const quotedOnly=await consult(env,'Pricing',old,answer('Pricing',old,ticket),ticket)
    assert.equal(quotedOnly.plan,null,marker)
    assert.doesNotMatch(quotedOnly.text,/\/v\d|buyer#coding|PRIVATE_DEMO/)
    const body='24 analyses per day\r\n'+old
    const fresh=await consult(env,'Pricing',body,answer('Pricing',body,ticket),ticket)
    assert.equal(fresh.plan,'team',marker)
    assert.match(fresh.text,/buyer#research\/v24/)
    assert.doesNotMatch(fresh.text,/buyer#coding|PRIVATE_DEMO/)
  }
})

test('explicit limits keep their original links, retry terms and UTC reset in each language',()=>{
  const team=quoteFor('Pricing [GS-AB12CD3456]\n24 analyses per day','coding')
  assert.equal(team.plan,'team')
  assert.equal(team.link,'https://global-startup.org/venturescope/buyer#coding/v24')
  assert.match(team.text,/Team.*US\$199\/month.*24 attempts.*including retries.*00:00 UTC.*one account.*renew monthly.*canceled/)
  const studio=quoteFor('每日２５次深度分析','contracts')
  assert.equal(studio.plan,'studio')
  assert.equal(studio.link,'https://global-startup.org/#briefs/contracts/v25')
  assert.match(studio.text,/Studio.*US\$1,490.*240.*按尝试次数计.*重试.*UTC 00:00.*一个账户.*按月自动续费.*可取消/)
  assert.equal(quoteFor('24 analyses per day from buyer24@test.example https://example.org/25','coding').plan,'team')
  assert.equal(quoteFor('B2B team comparing a16z tools, 24 analyses per day','coding').link,team.link)
  assert.equal(quoteFor('https://example.org/25 analyses per day','coding').plan,null)
  assert.doesNotMatch(quoteFor('241 requests daily','coding').text,/https:/)
})
