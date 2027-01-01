import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as save} from 'node:fs'
import {companies} from '../test/gtm/market-fixture.mjs'
// Only the standalone demo receives these invented companies. Switching to
// a real project disables the demo feed; no fixture appears in the Worker.
const simulation=()=>{
 const checked=Math.floor(Date.now()/1000),previousChecked=checked-86400,feed='sample'
 const rows=[
   ['演练甲 · 调研助手','业务','产品方向','竞品信息检索','按采购标准对比供应商'],
   ['演练乙 · 销售工作台','客户','目标用户','销售运营团队','产品增长团队'],
   ['演练丙 · 研究云','团队','目录团队规模','8 人','12 人']
 ]
 return {demo:true,status:'ready',sources:[{feed,status:'current',checked,previousChecked,total:3,shown:3,compared:3}],
  changes:rows.map(([name,category,field,before,after],i)=>({id:'demo-'+i,feed,checked,previousChecked,name,category,field,before,after,provenance:'虚构演练'}))}
}
const entry="import {mount} from './public/gtm/desk.js'; mount(document.querySelector('main'),{key:'gs-offline-market-v2',localDigest:("+simulation.toString()+")(),companies:"+JSON.stringify(companies)+",css:"+JSON.stringify(read('public/gtm/desk.css','utf8'))+"})"
const res=await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',target:'es2022',minify:true,charset:'utf8'})
const out=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>市场增长工作台 · Global Startup</title><style>*{box-sizing:border-box}body{margin:0;font-family:Inter,-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;color:#1d1a2a}header{border-bottom:1px solid #e9e9f1}header div{margin:auto;max-width:1176px;padding:17px 28px;display:flex;align-items:center;gap:8px}strong{letter-spacing:-.8px;font-size:21px}header svg{width:34px}header span{margin-left:auto;color:#625e75;font-size:13px}@media(max-width:550px){header div{padding:12px 4%}header span{font-size:11px}strong{font-size:17px}}</style></head><body>
<header><div>${read('public/logo.svg','utf8')}<strong>Global Startup</strong><span>本机体验版 · 不联网</span></div></header>
<main></main><noscript>请在启用 JavaScript 的浏览器打开。</noscript><script>${res.outputFiles[0].text.replaceAll('</script','<\\/script')}</script></body></html>`
save('output/Global-Startup-Growth-Workspace.html',out)
console.log('HTML',Buffer.byteLength(out),'public records',companies.length)
