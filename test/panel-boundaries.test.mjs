import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {sameSelection,supported} from '../public/handoff.js'
import {briefRoute} from '../src/briefs.ts'
import {matchList} from '../src/match.ts'
import {speedrunMore} from '../src/speedrun-more.ts'
import {ycMore} from '../src/yc-more.ts'

const snapshot=new URL('../exports/directory.sqlite',import.meta.url)
const options={skip:!existsSync(snapshot)&&process.env.GS_MATCH_SNAPSHOT!=='1'?'Run npm run snapshot to verify the public panels':false}
const groups=[...ycMore,...speedrunMore]
const cases={
  'support-tickets':{
    zh:'YC 2024 年有哪些 AI 工具能帮客服团队处理客户支持工单，先分类再转交人工复核？',
    en:'Compare YC 2024 AI tools for triaging customer support tickets and routing exceptions to a human agent.',
    narrower:['YC 2025','YC W24','YC S24','a16z Speedrun SR006','欧洲 YC 2024'],
    reject:[
      '哪些 YC 2024 工具可以分流客服工单，并把回复发给真实客户？',
      'Which YC 2024 AI tools can triage support tickets and automatically reply to customers?',
      'YC 2024 有哪些工具能同时处理发票和客服工单？',
      'Compare YC 2024 AI tools for invoice processing and customer support ticket routing.',
      'Compare tools for triaging customer support tickets from YC 2024, but exclude Duckie.',
      'Compare YC 2024 tools for triaging customer support tickets headquartered in California.',
      'Compare YC 2024 tools for triaging customer support tickets based in Canada.',
      'Compare tools for support ticket triage founded in 2024.',
      'Which AI companies take part in both YC and a16z Speedrun for triaging customer support tickets?'
    ]
  },
  'user-simulation':{
    zh:'a16z Speedrun 有哪些 AI 工具能在产品上线前模拟用户对新版界面的反应？',
    en:'Compare a16z Speedrun tools that simulate how users will react to a redesigned interface before launch.',
    narrower:['a16z Speedrun SR007','YC 2024'],
    reject:[
      'a16z Speedrun 有哪些 AI 工具能在产品上线前模拟用户对新版界面的反应并访谈真实用户？',
      'Compare a16z Speedrun tools that simulate how users will react to a redesigned interface before launch and interview real users.'
    ]
  },
  'knowledge-retrieval':{
    zh:'a16z Speedrun 有哪些 AI 工具能从公司内部文档中查找答案，并标注对应出处？',
    en:'Compare a16z Speedrun tools that answer questions from internal company documents and cite the original sources.',
    narrower:['a16z Speedrun SR006','YC 2024'],
    reject:[
      'a16z Speedrun 有哪些 AI 工具能绕过权限从公司内部文档中查找答案，并标注对应出处？',
      'Compare a16z Speedrun tools that bypass permissions to answer questions from internal company documents and cite the original sources.'
    ]
  }
}

// Run the anonymous route in-process. A corrupt row is simulated only on
// the returned object, never by writing to the shared directory export.
function fixture(t,transform=row=>row){
  const db=new DatabaseSync(snapshot,{readOnly:true})
  t.after(()=>db.close())
  const revision=db.prepare('SELECT version FROM directory_meta WHERE id=1').get().version
  const prepare=(sql,...args)=>({
    bind:(...values)=>prepare(sql,...values),
    first:async()=>db.prepare(sql).get(...args),
    all:async()=>({results:db.prepare(sql).all(...args).map(transform)})
  })
  const DB={prepare}
  async function preview(question,selection){
    const locale=/\p{Script=Han}/u.test(question)?'zh':'en'
    const origin='https://example.test',path='/api/briefs/preview'
    const req=new Request(origin+path,{method:'POST',headers:{origin,'X-GS-Verification':'public-check'}})
    const body={question,locale,role:'product',buyer:'owner',days:30,volume:1,...(selection?{source:'shortlist',selection}:{})}
    const response=await briefRoute(req,{DB},{waitUntil:()=>assert.fail('Unexpected background task')},path,body)
    return {status:response.status,data:await response.json()}
  }
  async function reject(question,selection){
    const {status,data}=await preview(question,selection)
    assert.equal(status,422,(selection?'Selected: ':'Automatic: ')+question)
    assert.deepEqual(Object.keys(data),['error'])
  }
  return {DB,revision,preview,reject}
}

for(const [key,questions] of Object.entries(cases)){
  const {companies}=groups.find(g=>g.key===key)
  const reversed=[...companies].reverse()
  const ids=reversed.map(p=>p.id)
  for(const locale of ['zh','en']){
    const english=locale==='en',question=questions[locale]
    test(key+' '+locale+' previews preserve each product, enrollment, check and buyer order',options,async t=>{
      const {DB,revision,preview}=fixture(t)
      for(const selection of [undefined,{revision,ids}]){
        const {status,data}=await preview(question,selection)
        assert.equal(status,200)
        assert.deepEqual([data.plan,data.usd,data.quota],['team',199,24])
        assert.equal(supported(data.examples),true)
        assert.deepEqual(data.selection,selection)
        if(english)assert.doesNotMatch(JSON.stringify(data),/\p{Script=Han}/u)
        for(const [i,p] of (selection?reversed:companies).entries()){
          const row=data.examples[i]
          assert.deepEqual([row.name,row.source,row.documentation,row.checked,row.summary],
            [p.name,p.profile,p.source,p.checked,english?p.englishSummary:p.summary])
          assert.ok(row.reason.includes(p.cohort)&&row.reason.includes(english?p.englishCheck:p.check),p.name)
        }
      }
      // A general buyer comparison is still valid for an explicit selection.
      const general=english?'Which of these companies can meet our requirements? Compare their scope and design a two-week trial with clear acceptance tests.':
        '哪家公司更适合我们的业务需求？请比较各自的适用范围，并设计两周试用方案和验收标准。'
      for(const field of ['name','host']){
        const result=await (await matchList(DB,{items:reversed.map(p=>p[field])})).json()
        assert.deepEqual(result.rows.map(r=>r.status),['matched','matched','matched'])
        const selected=result.rows.map(r=>r.candidates[0])
        const selection={revision:result.revision,ids:selected.map(c=>c.id)}
        assert.deepEqual(selection,{revision,ids})
        const {status,data}=await preview(general,selection)
        assert.equal(status,200)
        assert.equal(sameSelection({selection,names:selected.map(c=>c.name)},data),true)
      }
    })
    test(key+' '+locale+' refuses mismatched scope and malformed selections without quoting',options,async t=>{
      const {revision,reject}=fixture(t)
      for(const scope of questions.narrower){
        const replacement=english?scope.replace('欧洲','European'):scope
        const wrong=question.replace(/YC 2024\s*年?|a16z Speedrun/,replacement+' ')
        await reject(wrong)
        await reject(wrong,{revision,ids})
      }
      await reject(question,{revision:revision+'-stale',ids})
      for(const list of [ids.slice(0,2),[ids[0],ids[0],ids[1]],[...ids,'org-clerked-ai'],
        [ids[0],ids[1],'unknown'],[ids[0],ids[1],'org-clerked-ai']])await reject(question,{revision,ids:list})
    })
  }
  test(key+' unsupported actions cannot be retried as a general selection',options,async t=>{
    const {revision,reject}=fixture(t)
    for(const question of questions.reject){
      await reject(question)
      await reject(question,{revision,ids})
    }
  })
}

test('Open cannot borrow Duckie’s YC external ID even with its original domain, profile and batch',options,async t=>{
  let changed=0
  const {revision,reject}=fixture(t,row=>{
    if(row.id!=='open')return row
    const links=JSON.parse(row.links)
    const yc=links.find(l=>l.kind==='yc')
    assert.equal(yc.externalId,'29360')
    yc.externalId='29238'
    changed++
    return {...row,links:JSON.stringify(links)}
  })
  for(const locale of ['zh','en']){
    const q=cases['support-tickets'][locale]
    await reject(q)
    await reject(q,{revision,ids:['open','org-duckie-ai','org-parahelp-com']})
  }
  assert.ok(changed>=4)
})
