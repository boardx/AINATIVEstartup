// Candidate only. The existing owner-only Access entry protects HTML and all nine APIs.
import v1 from './worker.mjs'
import {dashboard} from '../.local/gs-admin-v2/dashboard.mjs'
import {modules} from '../.local/gs-admin-v2/views.mjs'
import {notes,project,projection,root} from './v2-adapter.mjs'
import {readLive} from './live.mjs'
import {autonomyPanel,readAutonomy} from './autonomy.mjs'
const extras={
 1:[['Today · UTC, partial day|今日请求 · UTC 当日未结束','today']],
 2:[['Previews · 30 days|30 天成功预览','previews'],['Accounts with saved briefs|保存研究需求的账户','saved'],['Self-reported intent|自报采购意向','intents']],
 3:[['Orders created|已创建订单','orders'],['Paid invoice notices|已付发票通知','invoices']],
 4:[['Directory profiles|公司档案','profiles']],
 14:[['Successful cycles today · UTC|今日成功调度 · UTC','ticks'],['Failed cycles today · UTC|今日失败调度 · UTC','failedTicks'],['Failed reports|生成失败的报告','failed'],['Stalled reports|停滞的报告','stalled'],['Reports retried|曾重试的报告','retried']]
}

function bilingual(text){
 const [en,zh]=text.split('|')
 if(!en||!zh||/[<>]/.test(text))throw Error('Invalid project copy')
 return `<span lang="en">${en}</span><span lang="zh">${zh}</span>`
}
function routes(plans,target){
 const [team,studio]=plans.map(p=>p.cents*12)
 const mix=Math.floor(target/2/team)
 return [[Math.ceil(target/team),0],[mix,Math.ceil((target-mix*team)/studio)],[0,Math.ceil(target/studio)]]
 .map(([a,b])=>`<div class="row"><span>Team × ${a} · Studio × ${b}</span><b>USD ${((a*team+b*studio)/100).toLocaleString('en-US')}</b></div>`).join('')
}
export function page(nonce,snapshot=null,live=null,autonomy=null){
 const data=live?.data??projection(snapshot)
 let count=0
 // Keep the shared package intact. Add only fixed business definitions and internal API links.
 const body=dashboard(data,project,nonce).replace(/<section data-round="(\d+)"[^>]*>[\s\S]*?<\/section>/g,(section,n)=>{
   const id=Number(n)
   if(++count!==id)throw Error('Unexpected view order')
   const detail=id===12?`<details><summary>${bilingual('Three ways to reach the 2027 target|达到 2027 年目标的三种模拟组合')}</summary>${routes(data.plans,data.targetCents)}</details>`:''
   const supplemental=live?(extras[id]||[]).map(([label,k])=>{
    const n=k==='today'?live.data.metrics.dailyRequests:live.extra[k]
    return `<div class="row"><span>${bilingual(label)}</span><b>${Number.isSafeInteger(n)?n.toLocaleString('en-US'):'—'}</b></div>`
   }).join(''):''
   const tip=live&&id===1?'Tracked page requests per UTC day. The chart excludes today and missing days. Repeat visits count.|按 UTC 日统计已记录的页面访问。趋势图不含今天及缺记录日期，重复请求分别计入。':notes[id-1]
   const strategy=id===14?autonomyPanel(autonomy,bilingual):''
   return section.slice(0,-10)+supplemental+`<p class="note">${bilingual(tip)}</p>${detail}${strategy}</section>`
 }).replace(/<article id="([a-z]+)"[^>]*>[\s\S]*?<\/article>/g,(article,k)=>{
   if(!modules.includes(k))throw Error('Unknown module')
   return article.replace('</h1>',`</h1><a class="api" href="${root}/api/${k}">${bilingual('API|数据')} ↗</a>`)
 })
 if(count!==20||(body.match(/class="api"/g)||[]).length!==9)throw Error('Check foundation revision')
 return body
}
export default {async fetch(request,env){
 const authorized=await v1.fetch(request,env)
 if(authorized.status!==200)return authorized
 const path=new URL(request.url).pathname
 const home=path===root||path===root+'/'
 const [live,autonomy]=await Promise.all([readLive(env),home?readAutonomy(env):null])
 const headers=new Headers(authorized.headers)
 headers.delete('Content-Length')
 if(live)headers.set('X-Data-As-Of',live.data.observed)
 if(!home){
  const area=path.slice((root+'/api/').length)
  const count=live?.areas[area]
  if(!modules.includes(area)||!Number.isSafeInteger(count))return authorized
  return Response.json({v:1,project_id:project,area,state:'verified',count},{headers})
 }
 const nonce=crypto.randomUUID().replaceAll('-','')
 headers.set('Content-Security-Policy',`default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'none'`)
 try{return new Response(page(nonce,null,live,autonomy),{headers})}
 catch{return new Response('Dashboard unavailable',{headers,status:503})}
}}

