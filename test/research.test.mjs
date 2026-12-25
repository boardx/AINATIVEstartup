import {test} from 'node:test'
import assert from 'node:assert/strict'
import {merge,load} from '../scripts/merge.mjs'
import {research} from '../scripts/research.mjs'
import {peerIndex} from '../scripts/peers.mjs'
import {domain} from '../src/store.ts'
import {advise} from '../src/advisor.ts'

const {records,memberships}=merge()
const {facts,events,reviews}=research(records,memberships)
const links=peerIndex(records,memberships,events)
const peers=new Map(links.map(p=>[p.domain,JSON.parse(p.matches)]))
const byHost=new Map(records.map(c=>[domain(c.website),c]))
const bySlug=new Map(records.map(c=>[c.slug,c]))
test('all 164 original institutions reviewed individually and each found program is linked',()=>{
  assert(reviews.length>=164)
  assert.deepEqual(new Set(reviews.map(r=>r.id)),new Set(load('incubators').map(r=>r.id)))
  for(const r of reviews){
    assert.equal(r.result==='found',JSON.parse(r.programs).length>0,r.id)
    assert(r.source||r.result==='unresolved',r.id)
    assert(r.note.trim().length>=12)
  }
})
test('financial amounts use single dated observations and match the most recent stored round',()=>{
  const seen=new Set()
  for(const f of facts.filter(f=>f.kind!=='team')){
    assert(Number.isSafeInteger(f.value)&&f.value>0&&f.as_of<=f.checked)
    const key=[f.domain,f.kind,f.as_of,f.value].join('|')
    assert(!seen.has(key),'Duplicated financial claim '+key)
    seen.add(key)
    if(f.kind==='funding'){
      const c=byHost.get(f.domain)
      assert(c.announced>=f.as_of,c.name)
      if(c.announced===f.as_of)assert.equal(c.funding,f.value,c.name)
    }
  }
  assert(facts.filter(f=>f.kind==='valuation').length>=25)
  assert(facts.filter(f=>f.domain==='corgi.insure'&&f.kind==='funding').length>=2)
})
test('cohorts prioritize verified year over press roundup date and retain founder evidence',()=>{
  const teams=new Set(facts.filter(f=>f.kind==='team').map(f=>f.domain))
  assert.deepEqual(memberships.filter(m=>m.domain==='abundant.ai'&&m.program.includes('(YC)')).map(m=>m.batch),['F24'])
  const priority=memberships.filter(m=>m.program.startsWith('a16z ')||m.program.endsWith('(YC)'))
  assert(priority.length>=450)
  assert(priority.filter(m=>teams.has(m.domain)).length>=priority.length*.9)
  for(const row of priority)assert(byHost.get(row.domain).summary.trim().length>5)
})
test('peer suggestions exclude self, closed services, open-data and unverified AI-only profiles',()=>{
  const groups=Object.groupBy(memberships,m=>m.domain)
  const valid=host=>byHost.get(host).origin==='curated'&&(!groups[host]||groups[host].some(m=>m.aiBasis==='product'))
  for(const [host,items] of peers){
    assert(items.length<=3)
    if(items.length)assert(valid(host))
    assert.equal(items.length,new Set(items.map(p=>p.slug)).size)
    for(const {slug,topic} of items){
      assert(topic.trim())
      const other=domain(bySlug.get(slug).website)
      assert.notEqual(other,host)
      assert(valid(other))
      assert(!['usetusk.ai','humanlayer.dev'].includes(other))
    }
  }
})
test('company analysis can reuse task evidence only inside its supplied scope',()=>{
  const c=byHost.get('reducto.ai')
  const target={...c,peers:peers.get('reducto.ai')}
  assert(target.peers.some(p=>p.topic.includes('文档')))
  const candidate=bySlug.get(target.peers[0].slug)
  assert.equal(advise('竞品',[target],c.slug).matches.length,0)
  assert.equal(advise('竞品',[target,candidate],c.slug).matches[0].company.slug,candidate.slug)
})
