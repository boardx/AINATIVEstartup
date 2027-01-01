import test from 'node:test'
import assert from 'node:assert/strict'
import {quoteFor} from '../mail/consultation.ts'
import {trialDraft,trialPrompt} from '../public/trial-prompts.js'
import {confirmedSave,validTerms} from '../public/handoff.js'
import {prices,allowances} from '../src/plans.ts'
import {audienceQuoteAllowed} from '../src/briefs.ts'

for(const zh of [true,false])test((zh?'zh':'en')+' public examples keep usage, reject private data and require an exact receipt',()=>{
 for(const volume of [1,24,25,240])for(const group of ['review','teamwork']){
  const query=(zh?'试用转化报价，每天 '+volume+' 次分析':'Trial conversion pricing '+volume+' analyses per day')+
    (group==='teamwork'?(zh?' 邀请同事':' Invite a coworker'):'')+' PRIVATE_NAME buyer@fixture.test'
  const offer=quoteFor(query,null)
  const link=new URL(offer.link)
  assert.equal(link.origin,'https://global-startup.org')
  assert.equal(link.search,'')
  assert.equal(link.hash,(zh?'#briefs/trial/':'#trial/')+group+'/v'+volume)
  assert.doesNotMatch(offer.text,/PRIVATE_NAME|buyer@fixture/)
  const preset=trialDraft(link.hash,zh)
  assert.equal(preset.volume,volume)
  assert.equal(preset.question,trialPrompt(group,zh))
  assert(audienceQuoteAllowed(preset.question))
  const plan=volume<=24?'team':'studio'
  assert.equal(offer.plan,plan)
  const terms={plan,quota:allowances[plan],usd:prices[plan]/100}
  const request={...preset,locale:zh?'zh':'en'}
  const item={id:'saved',status:'waiting',...request,plan,receipt:{volume,usd:terms.usd,quota:terms.quota}}
  const check=(rows)=>confirmedSave(rows,'saved',request,terms)
  assert(check([item]))
  for(const mismatch of [{id:'other'},{locale:'xx'},{question:'different'},{plan:'other'},{receipt:null},{receipt:undefined},
    {receipt:{...item.receipt,usd:1}},{receipt:{...item.receipt,quota:42}},{receipt:{...item.receipt,volume:0}}]){
    assert(!check([{...item,...mismatch}]))
  }
  assert(!check([item,item]))
  assert(!check([]))
  assert(!validTerms({...item,receipt:undefined}))
  assert(!validTerms({...item,receipt:{...item.receipt,volume:volume>24?24:25}}))
  assert(check([{...item,status:'queued',receipt:undefined}]))
 }
})
test('no arbitrary route, raw question, invitation history or out-of-range hint is accepted',()=>{
 for(const fragment of ['#trial/constructor','#trial/setup/a','#trial/tie/v0','#trial/value/v241','#trial/full/v2/xx',
  '#trial/teamwork/v-1','#trial/review/PRIVATE','#trial/teamwork/v1?email=a','#trial/teamwork/v01','#trial/setup#more']){
  assert.equal(trialDraft(fragment,false),null)
  assert.equal(trialDraft('#briefs/'+fragment.slice(1),true),null)
 }
 assert(!quoteFor('Pricing\n-----Original Message-----\nTrial conversion with a coworker',null).link.includes('trial'))
 assert.equal(quoteFor('Compare Shopify refund tools for trial activation','refunds').link,'https://global-startup.org/venturescope/buyer#refunds')
})
