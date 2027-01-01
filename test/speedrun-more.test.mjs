import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {speedrunGroups} from '../src/speedrun-evidence.ts'
import {speedrunMore} from '../src/speedrun-more.ts'

const companies=speedrunMore.flatMap(g=>g.companies)
const evidence={
  'Rehearsals':['https://www.runrehearsals.com/product',/设计稿或截图/,/screenshots/,/真人访谈/,/user interviews/],
  'Primitive Labs':['https://primitivelabs.ai/instinct',/回放/,/replay/,/退出位置/,/exit points/],
  'Tenera':['https://trytenera.ai/',/未参与训练/,/held-out/,/误差/,/error/],
  'Sentra':['https://www.sentra.app/',/访问权限/,/access on each query/,/撤回/,/revoked/],
  'Verra':['https://verra.com/blog-every-document.html',/未能读取/,/unreadable/,/去重计数/,/count the proposal once/],
  'Kanu AI':['https://www.getkanu.com/workflows/rfp-responder',/RFP Responder/,/past proposals/,/人工补充/,/flag that gap/]
}

test('The two purchasing tasks each cover three vendors distinct from industrial quoting',()=>{
  assert.deepEqual(speedrunMore.map(g=>[g.key,g.sector,g.companies.map(c=>c.name)]),[
    ['user-simulation','research',['Rehearsals','Primitive Labs','Tenera']],
    ['knowledge-retrieval','operations',['Sentra','Verra','Kanu AI']]
  ])
  const all=[...companies,...speedrunGroups.flatMap(g=>g.companies)]
  for(const key of ['id','name','host','profile','source','check','englishCheck']){
    assert.equal(new Set(all.map(c=>c[key])).size,all.length,key)
  }
  for(const g of speedrunMore){
    assert.match(g.task,/\p{Script=Han}/u)
    assert.match(g.englishTask,/^[a-z -]+$/)
  }
})

test('Each vendor has a bounded, bilingual product claim and an unanswered test specific to its workflow',()=>{
  for(const c of companies){
    const [url,zh,en,zhRisk,enRisk]=evidence[c.name]
    assert.equal(c.source,url)
    assert.equal(new URL(url).hostname.replace(/^www\./,''),c.host)
    assert.match(c.profile,/^https:\/\/speedrun\.a16z\.com\/companies\/[a-z0-9-]+$/)
    assert.equal(c.checked,'2026-12-26')
    assert.match(c.summary,zh)
    assert.match(c.englishSummary,en)
    assert.match(c.check,zhRisk)
    assert.match(c.englishCheck,enRisk)
    assert.match(c.check,/？$/)
    assert.match(c.englishCheck,/\?$/)
    assert.doesNotMatch(c.englishSummary+c.englishCheck,/\p{Script=Han}/u)
    assert.doesNotMatch(c.summary+c.englishSummary,/[$%\d]|融资|估值|revenue|funding|guarantee/i)
    assert.ok(c.summary.length<=160&&c.englishSummary.length<=160,c.name)
  }
})

test('Current snapshot matches each public identity and the year, cohort and profile on one Speedrun record',
  {skip:!existsSync('exports/directory.sqlite')},t=>{
    const db=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
    t.after(()=>db.close())
    const select=db.prepare(`SELECT p.id,p.name,p.website,p.website_host,p.ai,p.status,p.links
      FROM directory_profiles p JOIN directory_meta m ON p.version=m.version
      WHERE m.id=1 AND m.version=json_extract(m.stats,'$.revision') AND p.id=?`)
    for(const c of companies){
      const row=select.get(c.id)
      assert.ok(row,c.id)
      assert.deepEqual([row.id,row.name,row.website_host,row.ai],[c.id,c.name,c.host,1])
      assert.equal(new URL(row.website).origin,'https://'+c.host)
      assert.ok([null,'Unknown','Active'].includes(row.status))
      const links=JSON.parse(row.links).filter(l=>l.kind==='speedrun')
      assert.equal(links.length,1,c.name)
      const [link]=links
      assert.equal(c.year,{SR004:2025,SR005:2025,SR006:2026,SR007:2026}[c.cohort])
      assert.deepEqual([link.year,link.batch,link.source],[c.year,c.cohort,c.profile])
      assert.equal(link.externalId,'sr:'+c.cohort+':'+c.profile.split('/').at(-1))
    }
  })
