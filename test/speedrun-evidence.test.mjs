import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {speedrunGroups} from '../src/speedrun-evidence.ts'

const industrial=speedrunGroups.find(group=>group.key==='industrial-quotes')
const expected=[
  ['Forgepoint','SR005','https://forgepoint.ai/product',/成本模型.*人工批准/,/cost model.*human approval/,/图纸/,/drawing/],
  ['Emanate','SR006','https://emanate.ai/',/核对库存.*生成报价/,/checks stock.*quotes/,/库存/,/stock/],
  ['Modern Industrials','SR006','https://www.modernindustrials.com/blog/modern-industrials-raises-6m',
    /报价和订单录入/,/quoting and order entry/,/重复导入/,/duplicate orders/]
]

test('Industrial sales quoting has three distinct vendor sources and specific, untested acceptance questions',()=>{
  assert.equal(industrial.sector,'sales')
  assert.equal(industrial.task,'工业品销售报价')
  assert.equal(industrial.englishTask,'industrial sales quoting')
  assert.equal(industrial.companies.length,3)
  for(const key of ['id','name','host','profile','source','check','englishCheck']){
    assert.equal(new Set(industrial.companies.map(c=>c[key])).size,3)
  }
  for(const [i,c] of industrial.companies.entries()){
    const [name,cohort,source,zh,en,zhRisk,enRisk]=expected[i]
    assert.deepEqual([c.name,c.cohort,c.source,c.checked],[name,cohort,source,'2026-12-26'])
    assert.match(c.profile,/^https:\/\/speedrun\.a16z\.com\/companies\/[a-z0-9-]+$/)
    assert.equal(new URL(c.source).hostname.replace(/^www\./,''),c.host)
    assert.match(c.summary,zh)
    assert.match(c.englishSummary,en)
    assert.match(c.check,zhRisk)
    assert.match(c.englishCheck,enRisk)
    assert.match(c.check,/？$/)
    assert.match(c.englishCheck,/\?$/)
    assert.doesNotMatch(c.englishSummary+c.englishCheck,/\p{Script=Han}/u)
    // Delivery presents the first 160 characters to the model.
    assert.ok(c.summary.length<=160&&c.englishSummary.length<=160)
    assert.doesNotMatch(c.summary+c.englishSummary,/[$%\d]|融资|估值|revenue|funding|guarantee/i)
  }
})

test('Every reviewed vendor joins an exact public directory ID, website and matching Speedrun enrollment in 2024–2026',
  {skip:!existsSync('exports/directory.sqlite')},t=>{
    const db=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
    t.after(()=>db.close())
    const select=db.prepare(`SELECT p.id,p.name,p.website_host,p.ai,p.status,p.links
      FROM directory_profiles p JOIN directory_meta m ON p.version=m.version
      WHERE m.id=1 AND m.version=json_extract(m.stats,'$.revision') AND p.id=?`)
    for(const group of speedrunGroups)for(const c of group.companies){
      const row=select.get(c.id)
      assert.deepEqual([row.id,row.name,row.website_host,row.ai],[c.id,c.name,c.host,1])
      assert.ok([null,'Active'].includes(row.status))
      const enrollment=JSON.parse(row.links).filter(l=>l.kind==='speedrun'&&l.batch===c.cohort&&l.source===c.profile)
      assert.equal(enrollment.length,1,c.id)
      const [link]=enrollment
      assert.ok(link.year>=2024&&link.year<=2026)
      assert.equal(link.year,{SR005:2025,SR006:2026}[c.cohort])
      assert.equal(link.externalId,'sr:'+c.cohort+':'+c.profile.split('/').at(-1))
    }
  })
