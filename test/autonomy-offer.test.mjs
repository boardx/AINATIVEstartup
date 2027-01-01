import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { offer } from '../src/autonomy/offer.ts'
import { decisionTask, conflictsWithSelection } from '../src/decision-task.ts'
import { trialDecision } from '../src/trial-decision.ts'
import { trialDraft } from '../public/trial-prompts.js'
import { consistentOffer, supported } from '../public/handoff.js'
import { allowances, prices } from '../src/plans.ts'
import { invoiceGroup } from '../src/invoice-evidence.ts'
import { speedrunMore } from '../src/speedrun-more.ts'

const presets={founder:'trial/value',operator:'invoice',investor:'user-simulation'}
const variants=['problem','proof','value']
const segments=Object.keys(presets)
const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const languages=['zh','en']
const nonempty=s=>typeof s==='string'&&s.trim().length>0

for(const lang of languages)for(const segment of segments){
  test(segment+' / '+lang+' · only the opening varies across product experiments',()=>{
    const cards=variants.map(v=>offer(segment,v,lang))
    assert.equal(new Set(cards.map(c=>c.title)).size,3)
    assert.equal(new Set(cards.map(c=>c.lead)).size,3)
    const [base,...others]=cards.map(({variant,title,lead,...content})=>content)
    for(const other of others)assert.deepEqual(other,base)
    for(const [i,c] of cards.entries()){
      assert.deepEqual([c.segment,c.variant,c.lang],[segment,variants[i],lang])
      assert.equal(c.paths.length,3)
      assert.equal(new Set(c.paths).size,3)
      assert.equal(c.weeks.length,2)
      assert.notEqual(c.weeks[0],c.weeks[1])
      assert.notEqual(c.decision,c.counterexample)
      assert.match(c.sample,lang==='zh'?/^假设案例/:/^Illustrative case/)
      for(const field of [c.title,c.lead,c.sample,c.decision,c.counterexample,...c.paths,...c.weeks,
        c.limitation,c.cta,c.free,c.paid,c.terms,...c.sources.map(s=>s.detail)]){
        assert(nonempty(field))
        assert.equal(/\p{Script=Han}/u.test(field),lang==='zh')
        assert.doesNotMatch(field,/[<>@]|https?:|\b(?:mailto|javascript|data):/i)
      }
    }
  })

  test(segment+' / '+lang+' · primary link leads to a supported editable question',()=>{
    const c=offer(segment,'proof',lang)
    const zh=lang==='zh'
    const preset=presets[segment]
    assert.equal(c.href,(zh?'/#briefs/':'/venturescope/buyer#')+preset)
    const u=new URL(c.href,'https://example.invalid')
    assert.equal(u.origin,'https://example.invalid')
    assert.equal(u.search,'')
    if(segment==='founder'){
      const draft=trialDraft(u.hash,zh)
      assert.equal(draft.volume,1)
      assert.equal(trialDecision(draft.question,!zh)?.stage,'value')
    }else{
      // Read only the fixed, published prompts. Never run a browser entry
      // module here or import its account, checkout or other side effects.
      const module=source(zh?'public/briefs.js':'public/buyer.js')
      const line=module.split('\n').find(s=>s.trim().startsWith((preset==='invoice'?preset:"'"+preset+"'")+':['))
      const question=line?.match(/:\['[^']+','([^']+)'\]/)?.[1]
      assert(nonempty(question))
      assert.equal(decisionTask(question),preset)
      assert.equal(conflictsWithSelection(question),false)
    }
    assert.match(c.cta,zh?/免费预览与报价/:/free preview and quote/)
    assert.doesNotMatch(c.href,/checkout|payment|login|register|api|account|invite/i)
  })
}

test('The three public sources match the reviewed company data in both languages',()=>{
  const trial=source('src/briefs.ts').split('const trialMethods=new Map([')[1].split('])')[0]
  for(const segment of segments){
    const cards=languages.map(lang=>offer(segment,'value',lang))
    const rows=cards[0].sources.map(({name,href})=>[name,href])
    assert.deepEqual(cards[1].sources.map(({name,href})=>[name,href]),rows)
    if(segment==='founder'){
      assert.deepEqual(rows,[...trial.matchAll(/name:'([^']+)',source:'([^']+)'/g)].map(([,name,href])=>[name,href]))
    }else{
      const group=segment==='operator'?invoiceGroup:speedrunMore.find(g=>g.key==='user-simulation')
      assert.deepEqual(rows,group.companies.map(r=>[r.name,r.source]))
      assert(group.companies.every(r=>r.profile.startsWith(segment==='operator'?
        'https://www.ycombinator.com/companies/':'https://speedrun.a16z.com/companies/')))
    }
    for(const c of cards){
      const evidence=c.sources.map(s=>({name:s.name,summary:s.detail,source:s.href}))
      assert.equal(supported(evidence),true)
      assert.equal(supported(evidence.slice(0,2)),false)
      assert.equal(supported([evidence[0],evidence[0],evidence[2]]),false)
      for(const s of c.sources){
        const url=new URL(s.href)
        assert.equal(url.protocol,'https:')
        assert.equal(url.username+url.password+url.hash+url.search,'')
      }
    }
  }
})

test('Free preview, subscription, first delivery and volume thresholds stay distinct',()=>{
  const team={plan:'team',usd:prices.team/100,quota:allowances.team}
  assert.deepEqual(team,{plan:'team',usd:199,quota:24})
  for(const volume of [1,5,24])assert(consistentOffer(team,volume))
  for(const volume of [0,25,240])assert(!consistentOffer(team,volume))
  for(const s of segments){
    const zh=offer(s,'problem','zh')
    const en=offer(s,'problem','en')
    assert.match(zh.free,/无需登录.*手动提交.*免费.*3 家.*来源.*证据充足.*日用量报价.*不保存.*不扣款/)
    assert.match(en.free,/No sign-in.*Submit.*3 candidates.*sources.*free.*evidence.*daily usage.*No question saved/)
    assert.match(zh.paid,/保存.*订阅.*AI.*两周实验.*调整条件.*下载.*同一账户/)
    assert.match(en.paid,/Save.*subscription.*AI brief.*two-week.*stop criteria.*downloadable.*same account/)
    assert.match(zh.terms,/Team 每月 US\$199.*单账户每天最多 24 次.*含重试.*UTC 00:00.*自动续费.*可取消.*另行确认/)
    assert.match(en.terms,/Team .*US\$199\/month.*one account.*24 .*including retries.*00:00 UTC.*monthly until cancelled.*separate confirmation/)
  }
})

test('A changed render cannot contaminate later cards or another language',()=>{
  const a=offer('operator','proof','en')
  const b=structuredClone(a)
  a.paths.splice(0)
  a.sources[0].href='https://example.invalid'
  a.weeks[0]='synthetic edit'
  assert.deepEqual(offer('operator','proof','en'),b)
  assert.equal(offer('operator','proof','zh').sources[0].href,b.sources[0].href)
})

test('Reject unknown routes and inputs rather than reflecting them in a branded case',()=>{
  for(const v of ['',null,42,'constructor','__proto__','founder?email=test@example.invalid',
    ['founder'],['proof'],['en'],{toString(){throw Error('no coercion')}}]){
    for(const i of [0,1,2]){
      const args=['founder','proof','en']
      args[i]=v
      assert.throws(()=>offer(...args),{name:'TypeError',message:'Invalid offer'})
    }
  }
})
