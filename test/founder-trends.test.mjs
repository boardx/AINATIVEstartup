import assert from 'node:assert/strict'
import test from 'node:test'
import {sectors} from '../src/types.ts'
import {founderTrends} from '../src/founder-trends.ts'

// Reviewed against the primary pages listed in planning/staff/71-trends.md.
// A changed date, source or factual scope requires another source check.
const references={
  'agent-discovery':['Model Context Protocol','2025-09-08','https://blog.modelcontextprotocol.io/posts/2025-09-08-mcp-registry-preview/',
    /Registry 预览版.*MCP 服务器目录/,/首次任务成功率.*七天复用率.*安装/],
  'small-model-cost':['OpenAI','2026-03-17','https://openai.com/index/introducing-gpt-5-4-mini-and-nano/',
    /GPT-5\.4 nano.*发布时.*每百万输入 token 0\.20 美元.*每百万输出 token 1\.25 美元/,/重试.*人审.*通过验收/],
  'on-device':['Google','2026-04-02','https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/',
    /Gemma 4 E2B.*E4B.*图像.*音频.*离线/,/漏填.*耗电/],
  'voice-translation':['OpenAI','2026-05-07','https://openai.com/index/advancing-voice-intelligence-with-new-models-in-the-api/',
    /发布 GPT-Realtime-Translate 时.*70 多种输入语言.*13 种输出语言/,/错分率.*时间/],
  'work-trials':['METR','2026-02-24','https://metr.org/blog/2026-02-24-uplift-update/',
    /部分参与者.*禁用 AI.*未提交.*限制.*估计/,/纳入率.*总工时/],
  'tool-interop':['Model Context Protocol','2026-07-28','https://modelcontextprotocol.io/specification/2026-07-28/server/tools',
    /MCP.*列出和调用.*建议.*人工否决/,/拒绝后.*停止写入/],
  repeatability:['Anthropic','2026-01-09','https://www.anthropic.com/research/demystifying-evals-for-ai-agents',
    /至少一次成功.*每次都成功/,/至少一次通过.*三次全通过.*人工复核/]
}

test('Each signal has one reviewed primary publication, a dated claim and a matching countermeasure',()=>{
  assert.equal(founderTrends.length,7)
  assert.deepEqual(founderTrends.map(t=>t.id).sort(),Object.keys(references).sort())
  assert.equal(new Set(founderTrends.map(t=>t.url)).size,founderTrends.length)
  for(const t of founderTrends){
    const [publisher,date,url,claim,watch]=references[t.id]
    assert.match(t.id,/^[a-z]+(?:-[a-z]+)*$/)
    assert.deepEqual([t.publisher,t.date,t.url],[publisher,date,url])
    assert.match(t.observation,claim,t.id)
    assert.match(t.watch,watch,t.id)
  }
})

test('Only the scenario looks forward, and every trial has a reason to stop or narrow its scope',()=>{
  for(const t of founderTrends){
    for(const text of [t.title,t.observation,t.scenario,t.implication,t.watch]){
      assert.match(text,/\p{Script=Han}/u,t.id)
      assert.ok(text.length<=100,t.id)
      assert.doesNotMatch(text,/https?:|<|>|保证|必然|一定会|百分之百|[0-9]+%/u,t.id)
    }
    assert.doesNotMatch(t.observation,/未来|预计|若|如果|可能|创业者应/u,t.id)
    assert.match(t.scenario,/^未来 12–24 个月，若.+，.+/u,t.id)
    assert.match(t.implication,/测试|对比|比较|检查/u,t.id)
    assert.match(t.watch,/若.+，.+/u,t.id)
  }
})

test('All sectors including unknown tasks have at least two distinct source publishers',()=>{
  for(const {id,sectors:targets} of founderTrends){
    assert.ok(targets.length>0&&targets.every(v=>v==='all'||sectors.includes(v)),id)
    assert.equal(new Set(targets).size,targets.length,id)
    if(targets.includes('all'))assert.deepEqual(targets,['all'],id)
  }
  for(const sector of sectors){
    const relevant=founderTrends.filter(t=>t.sectors.includes(sector)||t.sectors.includes('all'))
    assert.ok(new Set(relevant.map(t=>t.publisher)).size>=2,sector)
    if(sector!=='other')assert.ok(relevant.some(t=>t.sectors.includes(sector)),sector)
  }
})
