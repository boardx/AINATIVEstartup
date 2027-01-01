// Isolated from the website, mail, customer sessions and the central collector.
import {signedPanel} from '../.local/gs-admin-v1/access-jwt/adapter.mjs'
import {modules, ensure} from '../.local/gs-admin-v1/sdk.mjs'
import {projectSnapshot} from '../scripts/admin-reader.mjs'
const project='global-startup', host='global-startup.org', root='/venturescope/admin'
const schema=projectSnapshot(null,null)
const labels=[
 ['经营总览','有效期内已交付的报告','生成记录无法证明客户已阅读。'],
 ['客户与会员','有效订阅','同一客户可能持有多个订阅。'],
 ['获客','保存的采购意向','需另行核实需求和客户身份。'],
 ['交易与财务','经签名核验的已付发票','首单还需核实独立买家和自动交付。'],
 ['Agent 运营','更新失败的数据源','按来源计数。'],
 ['客服与投诉','待核查的服务请求','仅统计近 30 天的客户来信。'],
 ['系统与资源','可用额度','共享额度尚未分配到本项目。'],
 ['人类决策','待审事项','审批和执行功能已关闭。'],
 ['设置与审计','后台审计事件','当前仅开放只读查询。']
]
const deny=()=>new Response('Forbidden',{status:403,headers:{'Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"}})
function rowFor(rows,area){
 const {metric}=schema.find(s=>s.area===area)
 const found=rows.filter(s=>s.area===area)
 ensure(found.length<=1)
 const s=found[0]
 if(s)ensure(s.project_id===project&&s.metric===metric)
 const ts=Date.parse(s?.observed_at),age=Date.now()-ts
 const ok=s?.state==='verified'&&Number.isSafeInteger(s.count)&&s.count>=0&&
   typeof s.observed_at==='string'&&Number.isFinite(ts)&&new Date(ts).toISOString()===s.observed_at&&age>=0&&age<=300000
 return {project_id:project,area,count:ok?s.count:null,state:ok?'verified':'unknown',time:ok?new Date(ts).toISOString().slice(11,19):null}
}
function view(rows,headers,synthetic){
 const nonce=crypto.randomUUID().replaceAll('-','')
 const h=new Headers(headers)
 h.set('Content-Security-Policy',h.get('Content-Security-Policy')+"; style-src 'nonce-"+nonce+"'")
 h.set('X-Robots-Tag','noindex, nofollow')
 const cards=modules.map((area,i)=>{
   const r=rows.get(area),[title,metric,explain]=labels[i]
   return `<section><h2><span>0${i+1}</span>${title}</h2><p>${metric}</p>
   <strong class="${r.time?'fresh':''}">${r.count??'待核实'}</strong>
   <small>${r.time?'截至 '+r.time+' UTC':'缺少近期数据'}</small><footer>${explain}</footer></section>`
 }).join('')
 return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1"><title>运营概览 · Global Startup</title>
 <style nonce="${nonce}">
 *{box-sizing:border-box}body{margin:0;background:#f7f7fb;color:#202039;font:15px/1.55 system-ui,sans-serif}
 main,header{width:min(1120px,92%);margin:auto}header{display:flex;justify-content:space-between;align-items:center;padding:24px 0;border-bottom:1px solid #dcddeb}
 b{font-size:19px;letter-spacing:-.5px}b:before{content:'◉';color:#6740e7;margin-right:8px}
 em,span{color:#6240cb;font:600 13px system-ui}em{padding:5px 10px;border-radius:8px;background:#efeafd}
 h1{margin:28px 0 4px;font-size:28px}p{color:#55566e;margin:0}
 article{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));margin:22px 0 44px}
 section{background:white;padding:20px 22px;border:1px solid #e1e1ef;border-radius:14px}
 h2{font-size:17px;margin:0 0 16px}span{margin-right:10px}strong{display:inline-block;margin:4px 10px 10px 0;font-size:23px;color:#65677f}
 .fresh{color:#21164b}small,footer{color:#64647e;font-size:13px}footer{padding-top:10px;border-top:1px solid #eff0f6}
 </style><header><b>Global Startup</b><em>${synthetic?'模拟数据 · ':''}只读</em></header>
 <main><h1>运营概览</h1><p>仅显示最近五分钟内核实的数字。缺失或过期的记录显示为待核实。</p>
 <article>${cards}</article></main></html>`,{headers:h})
}
export function createPanel(config,rows=[],fixtureKey){
 const synthetic=fixtureKey!==undefined
 return {async fetch(request){
  try{
   const u=new URL(request.url)
   ensure(config.project===project&&config.role==='owner'&&config.host===host)
   ensure(!synthetic||config.owner.endsWith('@example.invalid'))
   ensure(u.origin==='https://'+host&&!u.search&&!u.hash&&request.method==='GET')
   const home=u.pathname===root||u.pathname===root+'/'
   ensure(home||modules.some(k=>u.pathname===root+'/api/'+k))
   const seen=new Map()
   const gate=signedPanel(config,async(p,area)=>{
    ensure(p===project)
    const row=rowFor(rows,area)
    seen.set(area,row)
    return row
   },fixtureKey)
   u.pathname=u.pathname.slice('/venturescope'.length)
   const token=request.headers.get('Cf-Access-Jwt-Assertion')
   ensure(token)
   const res=await gate.fetch(new Request(u,{headers:{'Cf-Access-Jwt-Assertion':token}}))
   if(!res.ok||!home)return res
   ensure(seen.size===9)
   return view(seen,res.headers,synthetic)
  }catch{return deny()}
 }}
}

