import {test} from 'node:test'
import assert from 'node:assert/strict'
import {renderLifecycle} from '../mail/lifecycle-templates.ts'

const kinds=['welcome','membership','report','support','complaint']
for(const locale of ['zh','en']){
  test('five transactional templates use fixed, equivalent plain and HTML content in '+locale,()=>{
    const subjects=new Set()
    for(const kind of kinds){
      const message=renderLifecycle(kind,locale)
      const {subject,text,html,version}=message
      subjects.add(subject)
      assert.deepEqual(Object.keys(message).sort(),['html','subject','text','version'])
      assert.equal(version,'v1')
      assert.match(subject,/^Global Startup \| [^\r\n]+$/)
      assert.match(text,locale==='zh'?/自动助手/:/automated assistant/)
      const href=locale==='en'?'https://global-startup.org/venturescope/buyer#account':
        kind==='report'?'https://global-startup.org/#plans/briefs':'https://global-startup.org/#plans'
      assert.deepEqual(text.match(/https?:\/\/\S+/g),[href])
      assert.deepEqual(html.match(/href="[^"]+"/g),['href="'+href+'"'])
      assert.equal(html.replace(/<[^>]*>/g,''),text.replace(href,'').replaceAll('\n',''))
      assert.doesNotMatch(subject+text+html,/@|<img|<script|tracking|discount|upgrade|退款|refund|优惠|升级|\$|stripe/i)
      if(kind==='welcome')assert.match(text,/通行密钥|passkey/)
      if(kind==='membership')assert.match(text,/订阅已生效|subscription is active/)
      if(kind==='report')assert.match(text,/同一账户.*我的简报.*下载|same account.*Your briefs.*download/)
      if(kind==='support')assert.match(text,/收到您的支持请求|received your support request/)
      if(kind==='complaint')assert.match(text,/投诉已登记，等待审核|recorded your complaint for review/)
    }
    assert.equal(subjects.size,5)
  })
}

test('untrusted keys, template types and language overrides fail closed',()=>{
  for(const bad of [null,undefined,'__proto__','toString','constructor','marketing',
    'report\r\nBcc: bad@example.invalid','zh"><img src=x>',['report'],{toString:()=> 'support'}]){
    assert.throws(()=>renderLifecycle(bad,'zh'),TypeError)
    assert.throws(()=>renderLifecycle('support',bad),TypeError)
  }
})
