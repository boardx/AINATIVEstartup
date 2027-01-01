import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {matchList} from '../src/match.ts'
import {ycMore} from '../src/yc-more.ts'

const support=ycMore.find(g=>g.key==='support-tickets')
const reviewed=[
  ['open','29360','Open','open.cx','W24','https://docs.open.cx/core-concepts'],
  ['org-duckie-ai','29238','Duckie','duckie.ai','W24','https://docs.duckie.ai/how-duckie-works'],
  ['org-parahelp-com','29684','Parahelp','parahelp.com','S24','https://parahelp.com/docs/faq/connect-zendesk']
]

test('the Zendesk candidates trace to distinct AI companies from YC 2024 and their own documentation',()=>{
  const rows=readFileSync(new URL('../data/scale/yc.ndjson',import.meta.url),'utf8')
    .trim().split('\n').map(line=>JSON.parse(line))
  assert.deepEqual([support.task,support.englishTask,support.sector],['客服工单处理','customer support tickets','support'])
  assert.equal(support.companies.length,3)
  for(const [i,c] of support.companies.entries()){
    const [id,externalId,name,domain,batch,source]=reviewed[i]
    const records=rows.filter(row=>row.id===externalId)
    assert.equal(records.length,1)
    const [row]=records
    assert.deepEqual([row.name,row.domain,row.batch,row.year,row.ai,row.status],[name,domain,batch,2024,true,'Active'])
    assert.ok(row.tags.includes('Customer Support'))
    assert.deepEqual([c.id,c.name,c.host,c.cohort,c.year,c.profile,c.source,c.checked],
      [id,name,domain,batch,2024,row.source,source,'2026-12-26'])
    assert.equal(c.profile,'https://www.ycombinator.com/companies/'+name.toLowerCase())
    const publisher=new URL(c.source)
    assert.equal(publisher.protocol,'https:')
    assert.ok(publisher.hostname===domain||publisher.hostname.endsWith('.'+domain))
  }
})

test('bilingual support evidence separates human handoff, tool restrictions and Zendesk assignment',()=>{
  const [open,duckie,parahelp]=support.companies
  for(const c of support.companies){
    for(const text of [c.summary,c.englishSummary,c.check,c.englishCheck]){
      assert.ok(text.length>20&&text.length<=160,c.name)
      assert.doesNotMatch(text,/[<>\x00-\x1f]|https?:|guaranteed|tested successfully|实测通过|保证/i)
    }
    assert.match(c.summary,/Zendesk/)
    assert.match(c.englishSummary,/Zendesk/)
    assert.doesNotMatch(c.englishSummary+c.englishCheck,/\p{Script=Han}/u)
    assert.match(c.check,/？$/)
    assert.match(c.englishCheck,/\?$/)
  }
  assert.match(open.summary,/转人工.*停止回复.*工单号/)
  assert.match(open.englishSummary,/stops replying.*requests a human.*Handoffs.*history.*ticket number/)
  assert.match(open.check,/原工单号.*两条消息/)
  assert.match(open.englishCheck,/both messages.*same ticket number/)
  assert.match(duckie.summary,/操作限制.*转人工规则.*工具调用/)
  assert.match(duckie.englishSummary,/restrictions.*escalation rules.*tool calls/)
  assert.match(duckie.check,/没有调用变更工具/)
  assert.match(duckie.englishCheck,/no call to the plan change tool/)
  assert.match(parahelp.summary,/只分到小组.*清空经办人/)
  assert.match(parahelp.englishSummary,/group alone.*clearing the assignee/)
  assert.match(parahelp.check,/只处理第二张.*改派给人工/)
  assert.match(parahelp.englishCheck,/only the second.*human takes over/)
})

const snapshot=new URL('../exports/directory.sqlite',import.meta.url)
test('the exact matcher recovers all three public IDs and enrollments by both name and domain',{
  skip:!existsSync(snapshot)&&process.env.GS_MATCH_SNAPSHOT!=='1'?'Run npm run snapshot for the public directory check':false
},async t=>{
  const db=new DatabaseSync(snapshot,{readOnly:true})
  t.after(()=>db.close())
  const prepare=(sql,...args)=>({
    bind:(...values)=>prepare(sql,...values),
    first:async()=>db.prepare(sql).get(...args),
    all:async()=>({results:db.prepare(sql).all(...args)})
  })
  const {version}=db.prepare('SELECT version FROM directory_meta WHERE id=1').get()
  for(const key of ['name','host']){
    const response=await matchList({prepare},{items:support.companies.map(c=>c[key])})
    assert.equal(response.status,200)
    const {revision,rows}=await response.json()
    assert.equal(revision,version)
    assert.deepEqual(rows.map(r=>r.status),['matched','matched','matched'])
    for(const [i,c] of support.companies.entries()){
      const [row]=rows[i].candidates
      assert.deepEqual([row.id,row.name,row.status,row.ai],[c.id,c.name,'Active',true])
      assert.equal(new URL(row.website).hostname.replace(/^www\./,''),c.host)
      const links=row.links.filter(l=>l.kind==='yc')
      assert.deepEqual(links.map(l=>[l.externalId,l.source,l.year,l.batch]),[[reviewed[i][1],c.profile,c.year,c.cohort]])
    }
  }
})
