// Private owner HTML only. No actions, new endpoints, browser calls or central metrics.
import {project} from './v2-adapter.mjs'

const fields={
 mode:['Mode|运行模式',{site:'On site|站内',observe:'Observe only|仅观察'}],
 action:['Decision|策略决定',{show:'Selected for display|计划展示',stage:'Prepare only|仅准备',protect:'Protect delivery|优先保障交付',hold:'Keep current|保持当前方案',stop:'Stop|暂停展示'}],
 segment:['Audience|目标人群',{founder:'Founders|创业者',operator:'Operators|运营负责人',investor:'Investors|投资人'}],
 variant:['Focus|内容重点',{problem:'Problem|问题',proof:'Evidence|证据',value:'Value|价值'}],
 outcome:['Review signal|复核信号',{first:'First run|首次运行',insufficient:'Insufficient data|证据不足',directional:'Early signal|初步信号',negative:'Negative|负向信号',incident:'Incident|出现异常',changed:'Changed|已调整',resumed:'Resumed|已恢复'}],
 core:['Core tasks|核心任务',{ok:'OK|正常',failed:'Failed|失败',risk:'At risk|有风险'}],
 staff:['Team review|团队复核',{ok:'OK|正常',idle:'Idle|空闲',failed:'Failed|失败'}],
 demand:['Demand research|需求调研',{ok:'OK|正常',idle:'Idle|空闲',partial:'Partial|部分完成',failed:'Failed|失败'}],
 strategy:['Strategy task|策略任务',{idle:'Idle|空闲',applied:'Applied|已执行',blocked:'Blocked|受阻',failed:'Failed|失败',due:'Due|待处理'}]
}
const times={observed:'Observation|观测时间',decisionAt:'Decision time|决策时间',reviewAt:'Review due|下次复核'}
const keys=['v','project_id',...Object.keys(times),...Object.keys(fields)]

// Project only exact scalar values. Extra data, accessors and untrusted labels never reach HTML.
export function autonomySnapshot(raw,now=Date.now()){
 try{
  if(!Number.isSafeInteger(now)||!raw||Object.getPrototypeOf(raw)!==Object.prototype||Reflect.ownKeys(raw).length!==keys.length)return null
  const row={}
  for(const key of keys){
   const d=Object.getOwnPropertyDescriptor(raw,key)
   if(!d?.enumerable||!Object.hasOwn(d,'value'))return null
   row[key]=d.value
  }
  if(row.v!==1||row.project_id!==project)return null
  for(const [name,[,labels]] of Object.entries(fields))
   if(typeof row[name]!=='string'||!Object.hasOwn(labels,row[name]))return null
  for(const key of Object.keys(times))if(!Number.isSafeInteger(row[key])||row[key]<=0)return null
  // Observations follow the existing five-minute window. Decisions may span a full seven-day trial
  // after the partial first UTC day. A recent observation cannot renew an expired decision.
  const {observed,decisionAt,reviewAt}=row
  if(observed*1000>now||now-observed*1000>300000||decisionAt>observed||
     reviewAt*1000<=now||reviewAt-decisionAt>8*86400)return null
  if(row.mode==='observe'&&(row.action==='show'||row.action==='hold'))return null
  return row
 }catch{return null}
}

export async function readAutonomy(env){
 let timer
 try{
  const call=env?.OPERATIONS?.autonomy?.()
  if(call==null)return null
  const raw=await Promise.race([call,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1200)})])
  // Workerd decorates RPC objects with a non-enumerable disposal hook.
  // Strip only its exact transport descriptor before strict field validation.
  if(raw&&Object.getPrototypeOf(raw)===Object.prototype&&typeof Symbol.dispose==='symbol'){
   const hook=Object.getOwnPropertyDescriptor(raw,Symbol.dispose)
   if(hook&&!hook.enumerable&&hook.configurable&&hook.writable&&typeof hook.value==='function'){
    const descriptors=Object.getOwnPropertyDescriptors(raw)
    delete descriptors[Symbol.dispose]
    return autonomySnapshot(Object.create(Object.prototype,descriptors))
   }
  }
  return autonomySnapshot(raw)
 }catch{return null}finally{clearTimeout(timer)}
}

export function autonomyPanel(raw,bilingual){
 const row=autonomySnapshot(raw)
 const title=bilingual('Site strategy · Read only|站内策略 · 只读')
 if(!row)return `<p class="note" data-autonomy="unknown">${title} · ${bilingual('No recent verified record|暂无近期可核记录')}</p>`
 const line=(label,v)=>`<div class="row"><span>${bilingual(label)}</span><b>${v}</b></div>`
 const status=Object.entries(fields).map(([name,[label,map]])=>line(label,bilingual(map[row[name]]))).join('')
 const stamps=Object.entries(times).map(([name,label])=>line(label,new Date(row[name]*1000).toISOString().slice(0,19).replace('T',' ')+' UTC')).join('')
 return `<details data-autonomy="verified"><summary>${title} · ${bilingual(fields.action[1][row.action])}</summary>
 ${status}${stamps}<p class="note">${bilingual('A decision record alone cannot establish exposure, purchases or attribution.|仅凭决策记录无法确认实际曝光、成交或渠道归因。')}</p></details>`
}
