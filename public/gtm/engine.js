import {steps as discovery} from './discovery.js'
import {steps as strategy} from './strategy.js'
import {steps as partner} from './partner.js'
import {steps as adoption} from './adoption.js'
import {steps as governance} from './governance.js'
import {steps as pilot} from './pilot.js'
import {steps as funnel} from './funnel.js'
import {steps as copy} from './copy.js'
import {steps as evidence} from './evidence.js'
import {steps as buyer} from './buyer.js'

export const groups=['客户访谈','战略选择','孵化器合作','产品采用','发布审核','免费试点','增长实验','市场文案','竞品核查','采购评估']
export const steps=[...discovery,...strategy,...partner,...adoption,...governance,...pilot,...funnel,...copy,...evidence,...buyer]
export function evaluate(s, through=steps.length) {
  return steps.slice(0,through).map(({id,title,apply})=>({id,title,...apply(s)}))
}

export const counts={trials:'试用结束',activated:'完成首次任务',paid:'实际付款',delivered:'已交付',target:'下期实付目标',visits:'访问请求',qualified:'合格咨询',quotes:'有效报价',repeats:'重复使用',eligible:'到期可续',renewed:'实际续费'}
export const economics={price:'你的每单售价 · 美元',variableCost:'每单可变成本 · 美元',hourlyRate:'每小时价值 · 美元',hours:'每月净省整小时'}
export const capacity={capacity:'已核总额度',reserved:'预留付费额度',perReport:'每份最多用量',allocated:'已分配名额'}
export const example={pov:'sales',recordSource:'虚构周报',product:'知岸研究',audience:'处在试用期的 B2B 产品团队',pain:'团队完成竞品调研，却没法把购买理由交给预算人',buyer:'产品负责人',alternative:'每周手工更新竞品表格',proof:'对照完成同一份采购建议的总耗时与返工次数',goal:'sell',channel:'owned',permission:'unknown',windowDays:7,
  trials:100,activated:70,paid:7,delivered:7,qualified:24,quotes:12,target:10,repeats:5,eligible:4,renewed:2,
  previous:{trials:80,activated:48,paid:6,delivered:6},hours:2,hourlyRate:65,price:350,variableCost:80,partners:[],competitors:[]}
export const blank=()=>({product:'',audience:'',pain:'',goal:'sell',channel:'owned',permission:'unknown',windowDays:7,partners:[],competitors:[]})
export const isoDate=(d=new Date())=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
export const due=s=>new Date(Date.parse(s.today+'T00:00Z')+s.windowDays*86400000).toISOString().slice(0,10)
export const percent=(a,b)=>Number.isSafeInteger(a)&&b>0?(100*a/b).toFixed(1).replace(/\.0$/,'')+'%':'—'
export const num=v=>v==null?'—':v.toLocaleString('en-US')
export function invalid(s){
  for(const [k,label] of Object.entries({...counts,...economics,...capacity}))if(s[k]!=null&&(!Number.isSafeInteger(s[k])||s[k]<0||s[k]>10000000))return label+'须为 0 至 1000 万的整数。'
  for(const order of [['trials','activated','paid','delivered'],['eligible','renewed']]){
    const known=order.filter(k=>s[k]!=null)
    for(let i=1;i<known.length;i++)if(s[known[i]]>s[known[i-1]])return counts[known[i]]+'不能多于'+counts[known[i-1]]+'。请核对同一批机构。'
  }
  return ''
}
export function focus(s,results){
  const r=results[10], {trials:t,activated:a,paid:p}=s
  if(r.status==='risk')return {title:r.metric,ids:[40,58,56],proof:r.action}
  const stage=r.metric?.[0]
  if(stage==='甲')return {title:'先找一组有明确任务的客户',ids:[1,12,71],proof:'若连一项最近发生的任务也说不清，先换细分人群。'}
  if(stage==='乙')return {title:t>a&&a!=null?`先查清 ${t-a} 家为什么没完成首项任务`:'先让客户独立完成一次任务',ids:[33,34,13],proof:'若首次完成增加而实付没有跟上，下一期改查采购阻力。'}
  if(r.metric?.includes('再次'))return {title:'客户下周还会用这份成果吗？',ids:[9,39,19],proof:'若客户下一次仍回到旧工具，复用假设就需要重做。'}
  return {title:a>p&&p!=null?`先查清 ${a-p} 家为什么没买`:'先验证谁能做出购买决定',ids:[4,37,14],proof:'若未购买者连第一次任务都无法独立复做，优先改首次体验。'}
}
export function safeLink(value){
  if(typeof value!=='string'||!/^https:\/\/[^\s\\]+$/i.test(value))return ''
  try{const u=new URL(value);return u.hostname.includes('.')&&!u.username&&!u.password?u.href:''}catch{return ''}
}
const tokens=str=>Array.from(new Set(str.toLowerCase().match(/[a-z0-9]{2,}|[\u3400-\u9fff]{2,}/g)?.flatMap(w=>/^[a-z0-9]/.test(w)?[w]:[w,...Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2))])||[]))
export function search(list,query){
  const terms=tokens(query.replace(/团队|完成|购买|预算|理由|交给|产品|需要|用户的|客户的|没法|处在/g,' ')).filter(t=>!['一个','公司','产品','团队','客户','用户','需要','工具','完成','购买','交给','处在','首次','却没','无法','没法','预算','团队的','使用','服务','ai','b2b'].includes(t)).slice(0,40)
  if(terms.includes('竞品'))terms.push('竞争情报','市场研究','市场调研','用户研究','用户访谈')
  const unique=[...new Set(terms)]
  const results=[]
  for(const c of list){
    if(c.inactiveListing||!c.name||!c.summary)continue
    const source=safeLink(c.proof)||safeLink(c.source)
    if(!source)continue
    const name=c.name.toLowerCase(),txt=name+' '+c.summary.toLowerCase()
    const hits=unique.filter(t=>txt.includes(t))
    if(!hits.length)continue
    const weight=hits.reduce((v,t)=>v+t.length+(name.includes(t)?4:0),0)
    results.push({name:c.name,...(c.slug?{slug:c.slug}:{}),source,summary:c.summary,observed:c.checked||'',group:c.backer||c.groups?.[0]?.program||'',hits,weight})
  }
  return results.sort((a,b)=>b.weight-a.weight).slice(0,12)
}
export function timing(raw){
  const keys=['old1','new1','check1','old2','new2','check2','frequency']
  if(!keys.every(k=>Number.isSafeInteger(raw[k])&&raw[k]>=0&&raw[k]<=10000)||raw.frequency<1)return null
  const minutes=[1,2].map(i=>raw['old'+i]-raw['new'+i]-raw['check'+i])
  const net=Math.min(...minutes)*raw.frequency
  return {minutes,net,hours:Math.max(0,Math.floor(net/60))}
}


// Keep attribution, calendar windows and verification separate from financial results.
export function recordBasis(s){
  const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
  if(!valid(s.periodEnd)||!s.recordSource||![7,14,30].includes(s.windowDays)||s.periodEnd>s.today)return null
  const from=new Date(Date.parse(s.periodEnd)-(s.windowDays-1)*86400000).toISOString().slice(0,10)
  return from+' 至 '+s.periodEnd+' · '+s.recordSource
}
export function provenance(s){
  const sample=v=>[v.trials,v.activated,v.paid].map(num).join(' / ')
  const current=recordBasis(s)||'缺少结束日或来源，不能据此归因'
  const previous=s.previous
  const compare=previous&&recordBasis(previous)&&recordBasis(s)&&s.windowDays===previous.windowDays&&(Date.parse(s.periodEnd)-Date.parse(previous.periodEnd))===s.windowDays*86400000
  return [`机构口径　试用结束 / 完成首次任务 / 实付`,
    `本期　${sample(s)}　${current}`,
    previous?`上期　${sample(previous)}　${recordBasis(previous)||'来源待核'}`:'无上期记录',
    compare?'两期相邻，仍须确认定义与样本构成相同。':'周期或来源未齐，只按输入做算术演练。'].join('\n')
}
export function factReview(competitors){
  const checked=competitors.filter(c=>c.reviewed&&c.signal?.trim()&&safeLink(c.source))
  const confirmed=checked.filter(c=>c.reviewed==='supports')
  const contrary=checked.filter(c=>c.reviewed==='against')
  return `人工已核 ${checked.length} / ${competitors.length} 条，支持 ${confirmed.length} 条，反驳 ${contrary.length} 条。${competitors.length?'支持占已选来源 '+percent(confirmed.length,competitors.length)+'。':'尚无分母。'}用户自报，不能代替独立原文审核。`
}
export function testReadout(f){
  const keys=['control','controlPaid','changed','changedPaid']
  if(!keys.every(k=>Number.isInteger(f[k])&&f[k]>=0&&f[k]<=10000000)||f.control===0||f.changed===0||f.controlPaid>f.control||f.changedPaid>f.changed)return null
  const rate=(x,n)=>x/n
  // Newcombe's score interval for the difference of two independent proportions.
  function wilson(n,p){
    const z=1.95996398454, scale=1+z*z/n
    const c=(p+z*z/(2*n))/scale,w=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/scale
    return [c-w,c+w]
  }
  const a=rate(f.controlPaid,f.control), b=rate(f.changedPaid,f.changed), d=b-a
  const [al,au]=wilson(f.control,a),[bl,bu]=wilson(f.changed,b)
  const low=d-Math.hypot(b-bl,au-a), high=d+Math.hypot(bu-b,a-al)
  const delta=v=>(v*100).toFixed(2)
  const decision=f.issue?'交付或使用质量出现异常，先恢复原流程。':!f.random?'未确认独立随机分组，只作描述，不推断因果。':low>0?'结果支持继续小范围验证。扩大前核对每单成本和交付。':high<0?'结果倾向原流程。暂停变更，复核原因。':'区间含零，证据不足以选出更好版本。'
  return {low,high,decision,text:`原流程 ${f.controlPaid}/${f.control}（${percent(f.controlPaid,f.control)}），改动组 ${f.changedPaid}/${f.changed}（${percent(f.changedPaid,f.changed)}）。差 ${delta(d)} 个百分点。${f.random?'独立分组的近似 95% 区间为 '+delta(low)+' 至 '+delta(high)+' 个百分点。':''}${decision}`}
}
