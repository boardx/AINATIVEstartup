// Public, read-only example. Use the production research selector, the saved
// check dates and the same export/import functions as a delivered brief.
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {research} from '../src/briefs.ts'
import {trialDecision} from '../src/trial-decision.ts'
import {trialPrompt} from '../public/trial-prompts.js'
import {trialCSV,cohortCSV} from '../public/trial.js'
import {readTrial} from '../public/trial-import.js'
import {proofFacts,proofText} from '../public/brief-provenance.js'
const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const labels={
 'Decisions Lab':['先写出假设','Generate hypotheses','模拟买家','Simulated buyers','用模拟结果列出两种互相冲突的原因，再用真人复盘推翻其中一种。','Propose two competing explanations. Ask real participants what happened before accepting either one.'],
 'Conveo':['还原发生了什么','Reconstruct the attempt','真人视频访谈','Video interviews','分别询问发起人和受邀者。若双方记忆不一致，再核对操作时间。','Interview organizers and invitees separately. If accounts diverge, compare the actual sequence of events.'],
 'Feedback Intelligence':['核对使用行为','Check actual behavior','大模型产品使用分析','LLM product analytics','只在产品含对话流程且取得授权时核对记录。普通邀请流程先用已有操作记录。','Check authorized interactions if the product uses conversational AI. For a standard invitation flow, start with existing event records.']
}
export async function sample(action=false){
 const db=new DatabaseSync('exports/venturescope.sqlite',{readOnly:true})
 db.exec('PRAGMA query_only=ON')
 const DB={prepare(sql,...p){return {bind:(...a)=>DB.prepare(sql,...a),first:()=>db.prepare(sql).get(...p),all:()=>({results:db.prepare(sql).all(...p)})}}}
 const time=new Date().toISOString(),output={}
 const target=action?'planning/reach/action/':'planning/reach/'
 mkdirSync(target,{recursive:true})
 try{
  for(const lang of ['zh','en']){
   const english=lang==='en',t=(zh,en)=>english?en:zh
   const q=trialPrompt('teamwork',!english)
   const result=await research(DB,q,english)
   assert(result.discovery)
   const matches=result.matches.map(({company,reason})=>({name:company.name,summary:company.summary,source:company.source,checked:company.checked,reason}))
   assert.deepEqual(matches.map(m=>m.name).sort(),Object.keys(labels).sort())
   const trial=trialDecision(q,english)
   const strategy={position:trial.decision,workflow:t('分别确认邀请是否发出、谁有权授权、负责人有没有根据真实结果采取行动。','Check invitation, approval authority and action based on real data separately.'),
     experiment:trial.experiment,pivot:t('如果只有接入次数上升，先验证接入后的首次任务。','If only setup improves, revisit the first meaningful task.')}
   const report={matches,trial,strategy,time}
   const facts=proofFacts(report)
   assert.equal(facts.links,3)
   assert.equal(facts.invalidLinks+facts.unknownDates+facts.futureDates+facts.duplicates,0)
   const csv=trialCSV({status:'delivered',report},english)
   const roundtrip=readTrial(csv,matches.map(m=>m.name))
   assert.equal(roundtrip.english,english)
   assert(roundtrip.weeks.every(w=>[w.control,...w.vendors].every(r=>Object.values(r).every(v=>v===null))))
   writeFileSync(target+'team-trial-'+lang+'.csv',csv)
   if(action){
    const cohort=cohortCSV({status:'delivered',report},english)
    assert(cohort.length&&cohort.trim().split('\r\n').slice(1).every(s=>s.endsWith(',"",""')))
    writeFileSync(target+'cohort-'+lang+'.csv',cohort)
   }
   const cards=matches.map(({name,summary,checked,source})=>{
    const [cn,en,how,method,test,experiment]=labels[name]
    const url=new URL(source)
    assert.equal(url.search+url.hash,'')
    return `<div class="method"><h3>${escape(t(cn,en))}</h3><b>${escape(name)} · ${escape(t(how,method))}</b><p>${escape(summary)}</p><p>${escape(t(test,experiment))}</p><a href="${escape(source)}" rel="noopener noreferrer" target="_blank">${escape(url.hostname)} ↗</a><small>${t('库内核对日','Checked in catalog')} ${escape(checked)}</small></div>`
   })
   const plan=`<h2>${t('两周内，谁来验证哪一步？','Who tests what over two weeks?')}</h2><p>${escape(trial.experiment)}</p>
   <h2>${t('什么时候暂停推广？','When should you pause?')}</h2><p>${escape(trial.metric)}</p>`
   output[lang]={facts,plan,html:`<div class="sources"><h2>${t('三种研究方法，先从真人复盘开始','Three approaches. Start with real interviews.')}</h2>
   <p>${t('先分别问发起人和同事，因为两人的权限和目标可能不同。模拟适合准备问题。行为记录用于交叉核查。以下为相邻产品示例，其资料不能证明能提高转化率。','Start with organizers and coworkers separately because their goals and permissions can differ. Use simulations to prepare questions and activity records to cross-check answers. These examples do not establish a conversion lift.')}</p>
   <div class="methods">${cards.join('')}</div>
   ${action?'':`<h3>${t('如何衡量','What to measure')}</h3><p>${escape(trial.metric)}</p>`}
   <div data-brief-proof>${proofText(report,english).map(s=>'<p>'+escape(s)+'</p>').join('')}</div></div>`}
  }
 }finally{db.close()}
 assert.deepEqual(output.zh.facts,output.en.facts)
 writeFileSync(target+'verified-sample.json',JSON.stringify({type:'offline_public_example',generatedUTC:time,modelRun:false,realOrder:false,sourceSummary:output.zh.facts,csvReadback:['zh','en'],results:'unmeasured'},null,2))
 return output
}
