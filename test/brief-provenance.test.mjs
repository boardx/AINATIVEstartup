import assert from 'node:assert/strict'
import test from 'node:test'
import {proofFacts,proofText} from '../public/brief-provenance.js'
import {caseEvidence,caseEvidenceChecked} from '../src/acquisition.ts'

const time='2026-12-27T23:40:01.011Z'
const sample=(checked,source='https://company.example/announcement')=>({checked,source})

test('delivery summary uses the stored primary links and check dates in either order, with no network request',t=>{
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected network operation')})
  const matches=[sample('2026-12-23'),sample('2026-12-26','https://company.example/other'),
    sample('2024-02-29','https://cohort.example/listing')]
  const facts=proofFacts({time,matches})
  assert.deepEqual(facts,{generated:'2026-12-27',first:'2024-02-29',last:'2026-12-26',rows:3,
    links:3,duplicates:0,invalidLinks:0,unknownDates:0,futureDates:0})
  assert.deepEqual(proofFacts({time,matches:[...matches].reverse()}),facts)
  const zh=proofText({time,matches}),en=proofText({time,matches},true)
  assert.match(zh[1],/2024-02-29 至 2026-12-26/)
  assert.match(en[1],/2024-02-29 to 2026-12-26/)
  assert.match(zh.at(-1),/生成日前/)
  assert.match(en.at(-1),/predate/)
  assert.doesNotMatch(en.join(' '),/\p{Script=Han}/u)
  assert.equal(network.mock.callCount(),0)
})

test('the existing refunds example retains three cited pages and one check date without invented age limits',()=>{
  const matches=caseEvidence.refunds.map(({source})=>sample(caseEvidenceChecked,source))
  const report={matches,time:caseEvidenceChecked+'T00:00:00Z'}
  const facts=proofFacts(report)
  assert.equal(facts.links,3)
  assert.equal(facts.first,caseEvidenceChecked)
  assert.equal(facts.first,facts.last)
  assert.equal(proofText(report,true)[1].split(caseEvidenceChecked).length,2)
  assert.doesNotMatch(proofText(report).join(' '),/过期|仍有效|实时|[0-9]+ 天/)
})

test('malformed calendar values, ambiguous time zones, empty records and timestamps never turn into a new check',()=>{
  const invalid=[undefined,null,20261005,{},false,'','12/04/2026','2025-02-29','2026-04-31','2026-12-32',
    '2026-02-30T14:15:30Z','2026-12-27T24:00:00Z','2026-08-04T22:00:00','0000-02-01','2026-12-26 extra']
  for(const bad of invalid){
    const facts=proofFacts({time:bad,matches:[sample(bad)]})
    assert.equal(facts.generated,null)
    assert.equal(facts.first,null)
    assert.equal(facts.last,null)
    assert.equal(facts.unknownDates,1)
  }
  const report={time,matches:[null,{},sample('2026-12-28')]}
  assert.equal(proofFacts(report).futureDates,1)
  assert.equal(proofFacts(report).unknownDates,2)
  assert.match(proofText(report).join(' '),/无可确认.*缺失.*晚于.*已排除/)
  assert.doesNotMatch(proofText(report,true).join(' '),/2026-12-28|null|undefined|Invalid Date/)
})

test('timestamps are compared in UTC to the saved instant, including a later check on the same day',()=>{
  const report={time,matches:[sample('2026-12-27'),sample('2026-12-27T23:40:01.012Z'),
    sample('2026-12-28T01:40:01.011+02:00'),sample('2026-12-28'),sample('2026-12-26T23:45:00-01:00')]}
  assert.equal(proofFacts(report).futureDates,2)
  assert.equal(proofFacts(report).last,'2026-12-27')
  assert.equal(proofFacts(report).first,'2026-12-27')
  assert.match(proofText(report,true).join(' '),/after generation excluded \(2\)/)
  assert.equal(proofFacts({...report,time:'2026-12-27'}).futureDates,1)
})

test('duplicate URLs, unusable links, names, identifiers and credentials are never returned as public evidence text',()=>{
  const privateValue='PRIVATE_DEMO'
  const report={time,question:privateValue,revision:privateValue,engine:privateValue,
    matches:['https://company.example/page','https://COMPANY.EXAMPLE:443/page/?utm_source=PRIVATE_DEMO',
      'https://company.example/page#PRIVATE_DEMO','https://company.example/new',
      'javascript:PRIVATE_DEMO','http://company.example/page','https://PRIVATE_DEMO@host.example/',
      'https://company.example/?token=PRIVATE_DEMO','https://bad host.example/','<img src=x>','broken'].map(source=>({
        source,checked:'2026-12-27',summary:privateValue,name:privateValue,documentation:'https://docs.example/'+privateValue
      }))}
  const facts=proofFacts(report)
  assert.equal(facts.links,2)
  assert.equal(facts.duplicates,2)
  assert.equal(facts.invalidLinks,7)
  assert.equal(facts.links+facts.invalidLinks+facts.duplicates,facts.rows)
  assert.match(proofText(report).join(' '),/重复引用 2 次/)
  assert.match(proofText(report,true).join(' '),/Repeated citations/)
  assert.doesNotMatch(JSON.stringify([facts,proofText(report),proofText(report,true)]),/PRIVATE_DEMO|example|https?:|<|>/)
})

test('legacy and absent metadata preserve uncertainty even if the system clock changes',t=>{
  const legacy={created:'2027-06-01',matches:[sample('2026-12-01'),{source:null}]}
  const before=proofText(legacy)
  const clock=t.mock.method(Date,'now',()=>{throw Error('Device time must not enter an archived report')})
  assert.deepEqual(proofText(legacy),before)
  assert.equal(proofFacts(legacy).generated,null)
  assert.match(before.join(' '),/生成日未知.*2026-12-01.*无法确认/)
  assert.match(proofText(legacy,true).join(' '),/date unknown.*2026-12-01.*cannot be compared/)
  for(const missing of [undefined,null,{}, {matches:'[]'},{time,matches:[]}]){
    assert.equal(proofFacts(missing).rows,0)
    assert.match(proofText(missing).join(' '),/未保存来源/)
    assert.match(proofText(missing,true).join(' '),/No source records/)
  }
  assert.equal(clock.mock.callCount(),0)
})
