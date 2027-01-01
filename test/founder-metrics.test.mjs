import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import worker from '../src/index.ts'
import {advise} from '../src/advisor.ts'
import {founderResearch} from '../src/founder.ts'
import {interviewGuide} from '../public/decision-interview.js'
import {suggestPlan} from '../public/decision-engine.js'
const query='我们在做开源 AI 智能体框架，有人下载，但还没有付费客户。如何判断目标受众，先做付费部署服务、通过工具目录分发，还是推出团队托管版？'
test('Open source distribution concerns use activation, repeat use and a paying buyer, not install count',async()=>{
  const cases=[query,'Ask HN: How can I distribute my OSS AI agent? Did I target the wrong audience?']
  for(const q of cases){
    const f=await founderResearch({},q,advise(q,[]),[],'')
    assert.match(f.context.task,/开源智能体/)
    assert.equal(f.choices[0].order[0],'service')
    assert.equal(f.paths.find(p=>p.id==='partner').trendId,'agent-discovery')
    assert(f.trends.find(t=>t.id==='agent-discovery').url.includes('mcp-registry-preview'))
    assert.match(f.paths[0].milestones[1].gate,/真实付款.*复用/)
    for(const path of f.paths)assert.deepEqual(path.milestones.map(m=>m.period),['第 1–14 天','第 15–45 天','第 46–90 天'])
    assert.match(f.paths[2].offer,/托管/)
    assert.match(interviewGuide({founder:f},'service').questions.join(''),/再次|求助|独立完成/)
    assert.match(suggestPlan({founder:f},'service').metric,/七天.*复用率/)
  }
  for(const q of ['如何分发退款工单？','我想给开源项目写文档，怎样获客？','开源 AI 智能体框架如何做模型评测？']){
    const f=await founderResearch({},q,advise(q,[]),[],'')
    assert.doesNotMatch(f.context.task,/开源智能体的首个付费场景/)
    assert(!f.trends.some(t=>t.id==='agent-discovery'))
  }
})
test('Anonymous routing counters come from completed requests only. No paid/QA inflation, free text or self-asserted identity.',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const m of readdirSync('migrations').filter(m=>m.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+m,'utf8'))
  const DB={prepare(sql,...args){
    const s=db.prepare(sql)
    return {bind:(...v)=>DB.prepare(sql,...v),first:async()=>s.get(...args),
      all:async()=>({results:s.all(...args)}),run:async()=>({meta:s.run(...args)})}
  }}
  const env={DB,WRITE_LIMIT:{limit:async()=>({success:true})},AI:{run:async()=>({response:{
    priority:[],position:'先为客户提供可复核的结果。',workflow:'让人工审核并跟进错误案例。',experiment:'请在 10 个场景对比记录。',pivot:'根据首次采用情况重新考虑服务。',service:'如果用户不会在第二周继续使用，就先观察重复任务是否存在。'
  }})}}
  const execute=async(label,question,qa=false,localOnly=true)=>{
    const waits=[]
    const page=question==null
    const req=new Request('https://example.org/venturescope/'+(page?'research/'+label+'/':'api/analyze'),{
      method:page?'GET':'POST',headers:{'Content-Type':'application/json','X-GS-Entry':label,...(qa?{'X-GS-Verification':'public-check'}:{})},
      body:page?undefined:JSON.stringify({query:question,localOnly})})
    const res=await worker.fetch(req,env,{waitUntil:p=>waits.push(p)})
    await Promise.all(waits)
    assert.equal(res.status,200)
    return page?res.text():res.json()
  }
  for(const key of ['founder-refunds','founder-code-review']){
    assert.match(await execute(key,null,true),/canonical/)
    await execute(key,query,true)
  }
  assert.equal(db.prepare('SELECT count(*) n FROM acquisition_daily').get().n,0)
  await execute('founder-code-review',null)
  await execute('founder-code-review',query)
  await execute('founder-refunds','AI')
  await execute('founder-recheck',query)
  await execute('founder-deep',query)
  await execute('leak-secret-alice',query)
  const result=await execute('founder-refunds',query,false,false)
  assert(result.founder.aiUsed)
  const rows=db.prepare('SELECT source,visits,previews,insufficient,intent FROM acquisition_daily ORDER BY source').all()
  assert.deepEqual(rows.map(r=>Object.values(r)),[
    ['founder-code-review',1,1,0,0],['founder-deep',0,1,0,0],['founder-direct',0,2,0,0],['founder-recheck',0,1,0,0],['founder-refunds',0,0,1,0]
  ])
})
