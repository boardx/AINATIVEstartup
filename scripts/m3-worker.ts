// Only referenced by verify-m3.mjs in a disposable wrangler dev config.
import worker from '../src/index.ts'
import { model } from '../src/model.ts'
import { question,enQuestion,selectedExample,founderExample,audienceExample } from './m3-input.mjs'

function instrument(env) {
  const real=env.M3_MODE==='real-ai'
  const audience=env.M3_AUDIENCE==='yes'
  if(audience&&(real||env.M3_RECEIPTS!=='mock'))throw Error('Offline only')
  const selected=env.M3_SELECTION==='yes'?selectedExample[env.M3_EN==='yes'?'en':'zh']:null
  const founder=env.M3_FOUNDER==='yes'
  if(founder&&(real||selected||env.M3_EN==='yes'))throw Error('Offline founder fixture only')
  if(selected&&real)throw Error('Offline selection fixture only')
  const cfg=JSON.parse(env.STRIPE_WEBHOOK_CONFIG)
  if(cfg.mode!=='test'||cfg.account!=='acct_fixture'||(!real&&env.M3_MODE!=='offline')) throw Error('Invalid fixture')
  const transport=env.RECEIPTS
  const RECEIPTS=env.M3_RECEIPTS?{async notify(r){
    if(r.to!=='mailcheck@global-startup.org'||r.mode!=='test'||r.plan!=='team'||r.locale!=='zh')
      throw Error('Not an owned test')
    return env.M3_RECEIPTS==='owned'?transport.notify(r):'accepted'
  }}:undefined
  return {...env,RECEIPTS,AI:{run:async (name,input)=>{
    const expected=audience?audienceExample.question:founder?founderExample.question:selected?.question??(env.M3_EN==='yes'?enQuestion:question)
    const prompt=JSON.parse(input.messages[1].content)
    if(name!==model||prompt.question!==expected)throw Error('Unexpected M3 request')
    if(founder&&(prompt.research?.choices?.length!==3||!['service','partner','product'].every(id=>
      prompt.research.choices.some(p=>p.id===id)&&input.response_format.json_schema.required.includes(id))))throw Error('Missing founder research')
    const call=await env.DB.prepare(`INSERT INTO m3_calls(mode,model)
      SELECT ?,? WHERE (SELECT count(*) FROM m3_calls)<3 RETURNING id`).bind(env.M3_MODE,model).first()
    if(!call)throw Error('M3 call limit')
    if(!real&&!founder&&call.id===1)throw Error('Synthetic transient failure')
    const output=real?await env.AI.run(name,input):audience?{response:audienceExample.response}:founder?{response:founderExample.response}:selected?{response:selected.response}:env.M3_EN==='yes'?{response:{
      position:'Compare discovery products by how many companies meet a narrowly defined investment screening workflow.',
      workflow:'Have a human analyst validate the source and the timing of each candidate event.',
      experiment:'Try a set of 20 previously reviewed companies over two weeks and measure time per verified result.',
      pivot:'If fewer than 15 profiles match the reference evidence, narrow the scope to one sector.',priority:[2,1,3]
    }}:{response:{
      position:'先为售后团队核实订单退款资格并输出待确认的处理清单。',
      workflow:'依照订单和退款政策生成建议，由人工确认并记录纠正的原因。',
      experiment:'抽取三十笔历史订单分成两组，比较辅助处理与人工处理是否节省20%的时间。',
      pivot:'若复核时间未缩短，则聚焦重复退货识别。',priority:[1,2,3]
    }}
    await env.DB.prepare('UPDATE m3_calls SET result=?, finished=unixepoch() WHERE id=?')
      .bind(JSON.stringify(output.response)??null,call.id).run()
    return output
  }}}
}
export default {
  fetch(req,env,ctx) {
    if(!['http://localhost:'+env.M3_PORT,'http://127.0.0.1:'+env.M3_PORT].includes(new URL(req.url).origin))return new Response(null,{status:403})
    return worker.fetch(req,instrument(env),ctx)
  },
  scheduled(event,env,ctx) {
    if(event.cron!=='m3-offline')throw Error('Unexpected trigger')
    return worker.scheduled(event,instrument(env),ctx)
  }
}
