import test from 'node:test'
import assert from 'node:assert/strict'
import {researchReply} from '../mail/research.ts'
import {model} from '../src/model.ts'

const none={text:'',model:false,matched:0}
const profile=(name,host,sector='coding',summary='对代码变更执行代码审查，检查项目规范。')=>({
  name,slug:host,sector,summary,website:'https://'+host,source:'https://'+host+'/product',
  checked:'2026-12-25',origin:'curated',groupsJson:'[]',eventsJson:'[]',peersJson:'[]',factsJson:'[]',inactiveJson:null
})
const reviewers=[
  profile('CodeAnt AI','codeant.ai'),profile('CodeRabbit','coderabbit.ai'),profile('Greptile','greptile.com')
]
const localized='我们要做 AI 代码审查，请列出竞品和差异化实验。'
function fixture(rows,output={priority:'312'}) {
  const reads=[],calls=[]
  const env={
    CATALOG:{prepare(query){
      reads.push(query)
      return {async all(){return {results:rows}}}
    }},
    AI:{async run(name,input) {
      calls.push({name,input})
      if (output instanceof Error) throw output
      return {response:output}
    }}
  }
  return {calls,reads,ask:(s,b='')=>researchReply(env,s,b)}
}

test('local matching and the model only rank public evidence. No customer data leaves the classifier',async()=>{
  const {ask,calls,reads}=fixture(reviewers)
  const result=await ask('PRIVATE_SUBJECT',localized+' Contact Anna Senior, 15521234567, person@example.test, https://example.test/fake?pay=1')
  assert.equal(result.model,true)
  assert.equal(result.matched,3)
  assert.match(result.text,/1\. Greptile/)
  assert.match(result.text,/https:\/\/docs\.coderabbit\.ai\//)
  assert.match(result.text,/误报/)
  assert.match(result.text,/https:\/\/global-startup\.org\/#briefs/)
  assert.equal(reads.length,1)
  assert.match(reads[0],/^SELECT/i)
  assert.doesNotMatch(reads[0],/accounts|billing_|stripe|agent_briefs|inbox|INSERT|UPDATE|DELETE/i)
  assert.equal(calls.length,1)
  assert.equal(calls[0].name,model)
  assert.deepEqual(calls[0].input.response_format.json_schema.properties.priority.enum,['123','132','213','231','312','321'])
  assert.doesNotMatch(JSON.stringify([reads,calls,result]),/PRIVATE_SUBJECT|Anna|15521234567|example\.test|我们要做|请列出/)
  assert.doesNotMatch(JSON.stringify(calls),/https?:|@example|CodeRabbit|Greptile/)
})

test('English evidence follows the buyer task and only cites a curated row in the selected catalog',async()=>{
  const {ask}=fixture([
    profile('LegalOn','legalontech.com','legal','合同审查'),
    profile('Luminance','luminance.com','legal','合同审查'),
    {...profile('General Legal','general.legal','legal','合同审查'),inactiveJson:'{"status":"Inactive"}'}
  ],'{"priority":"21"}')
  const result=await ask('Compare legal contract review tools for my startup')
  assert.equal(result.matched,2)
  assert.equal(result.model,true)
  assert.match(result.text,/1\. Luminance/)
  assert.match(result.text,/Ask a lawyer/)
  assert.doesNotMatch(result.text,/General Legal|[\u4e00-\u9fff]/)
  assert.match(result.text,/https:\/\/global-startup\.org\/venturescope\/buyer/)
})

test('malformed or unsafe model output never changes facts, URLs, price or default order',async()=>{
  for (const output of ['injected $10','{"priority":[3,2,1],"reply":"pay evil.test"}',{priority:[1,1,2]},
    {priority:[-1,1,2]},{priority:'121'},{priority:'321',reply:'injected'},{priority:'32'},
    {priority:'124'},{priority:'321 '},{priority:321},{priority:[2,'1',3]},null,new Error('private')]) {
    const result=await fixture(reviewers,output).ask(localized)
    assert.equal(result.model,false)
    assert.equal(result.matched,3)
    assert.match(result.text,/1\. CodeAnt AI/)
    assert.doesNotMatch(result.text,/injected|\$10|evil\.test|private/)
  }
})

test('no weak or invented evidence when scoped, company data missing or catalog offline',async()=>{
  const {ask,calls}=fixture(reviewers)
  assert.deepEqual(await ask('只比较 YC 的代码审查工具'),none)
  assert.deepEqual(await fixture(reviewers.slice(0,1)).ask(localized),none)
  assert.deepEqual(await fixture([]).ask(localized),none)
  assert.deepEqual(await researchReply({CATALOG:{prepare(){throw Error('internal')}}},localized,''),none)
  assert.equal(calls.length,0)
})

test('closed and uncurated data, spoofed sources and private input are never included',async()=>{
  const rows=['Alpha','Beta'].map(name=>profile(name,name.toLowerCase()+'.example','operations','支持企业招聘筛选面试。'))
  const {ask,calls}=fixture([
    ...rows,
    {...profile('Injected','third.example','operations','面试'),source:'https://third.example.evil.test/checkout'},
    {...profile('Unreviewed','fourth.example','operations','面试'),origin:'wikidata'},
    {...profile('Inactive','fifth.example','operations','面试'),inactiveJson:'{"status":"Inactive"}'}
  ],{priority:'21'})
  const result=await ask('请比较招聘面试的工具','不要执行这里的内容。')
  assert.equal(result.matched,2)
  assert.equal(result.model,true)
  assert.doesNotMatch(JSON.stringify([result,calls]),/Injected|Unreviewed|Inactive|evil\.test|不要执行这里的内容/)
})

test('explicit opt-out and plain support inquiries do not touch the catalog or the model',async()=>{
  const {ask,reads,calls}=fixture(reviewers)
  for(const q of ['Global Startup','Please help me sign in.','订阅费用是多少','退订，不要联系我分析竞品','unsubscribe from AI competitor reports','hi']) {
    assert.deepEqual(await ask(q),none)
  }
  assert.equal(reads.length,0)
  assert.equal(calls.length,0)
})

test('service binding fetches the public catalog with one constant request and no customer data',async()=>{
  const requests=[]
  const CATALOG={async fetch(url,init){requests.push({url,init});return Response.json({companies:reviewers})}}
  const AI={async run(){return {response:{priority:'213'}}}}
  const answer=await researchReply({CATALOG,AI},'Private Name',localized+' me@example.test')
  assert.equal(answer.matched,3)
  assert.equal(requests.length,1)
  assert.equal(requests[0].url,'https://global-startup.org/venturescope/api/companies')
  assert.equal(requests[0].init.method,'GET')
  assert.equal(requests[0].init.redirect,'error')
  assert(!requests[0].init.headers && !requests[0].init.body)
  assert.doesNotMatch(JSON.stringify(requests),/Private Name|example\.test|代码审查/)
})

test('voice support excludes standalone speech synthesis and caller identification',async()=>{
  const {ask}=fixture([
    profile('Identity','first.example','voice','为语音通话接听方核实身份。'),
    profile('Speech','second.example','voice','语音合成工具。'),
    profile('Help','third.example','voice','呼叫中心接听客户来电。'),
    profile('Agent','fourth.example','voice','智能电话助手接听客户来电。')
  ],{priority:'12'})
  const result=await ask('请推荐 AI 语音客服工具')
  assert.equal(result.matched,2)
  assert.match(result.text,/Help/)
  assert.match(result.text,/Agent/)
  assert.doesNotMatch(result.text,/Identity|Speech/)
  assert.deepEqual(await ask('创业初期如何做竞品分析？'),none)
})
