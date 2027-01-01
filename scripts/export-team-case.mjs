// Standalone bilingual sample from the same public example as the calculator.
// No subscription flow, account data, scripts, analytics or remote assets.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const action=process.argv.length===3&&process.argv[2]==='--action'
const enriched=action||process.argv.length===3&&process.argv[2]==='--evidence'
assert(enriched||process.argv.length===2)
const target=action?'planning/reach/action/':'planning/reach/'
const appendix=enriched?await (await import('./team-case-evidence.mjs')).sample(action):null
const source=readFileSync('public/trial-check.html','utf8')
const study=source.match(/<details id="team-case"[\s\S]+?<\/details>/)?.[0]
const body=study?.match(/<article>([\s\S]+?)<a class="case-next"/)?.[1]
assert(body&&!/<(?:script|img|form|iframe|style)|\son\w+=/i.test(body))
const localize=(s,zh)=>s.replace(/<([a-z0-9]+)([^>]*?) data-zh="([^"]+)">([^<]*)<\/\1>/g,
  (_,tag,attr,cn,en)=>'<'+tag+attr+'>'+(zh?cn:en)+'</'+tag+'>')
const html=(zh)=>{
 const t=(cn,en)=>zh?cn:en
 const title=t('25 家试用，只有 1 家接入同事。先改哪一步？','25 teams started a trial. One connected a coworker. What should change first?')
 const base=localize(body,zh)
 const content=action?base.slice(0,base.lastIndexOf('<h2'))+appendix[t('zh','en')].plan:base
 assert(!content.includes('data-zh='))
 return `<section class="case" lang="${t('zh-CN','en')}" id="${t('zh','en')}">
 <div class="mast"><strong>Global Startup</strong><a href="#${t('en','zh')}">${t('English','中文')}</a></div>
 <div class="kicker">${t('创业决策简报 · 协作软件','Decision brief · Collaborative software')} &nbsp; / &nbsp; ${appendix?appendix.zh.facts.generated+' UTC':'2026.12.28'}</div>
 <h1>${title}</h1>
 ${content}
 ${appendix?appendix[t('zh','en')].html:''}
 <aside><h2>${t('下一次访谈，先问这一句','Open the next interview with one question')}</h2>
 <p>${t('“上次你想用它完成什么？能演示一下你停在哪一步吗？”记下当时谁能批准、后来换了什么办法，以及同一任务是否再次出现。','“Could you show me the last task you tried and where you stopped?” Record who could authorize it, what happened instead and whether the same need came up again.')}</p></aside>
 ${action?`<div class="tools"><h2>${t('把样例换成你的实验','Run your own test')}</h2>
 <p>${t('先下载空白表，在本地比较两组团队。需要选择研究工具时，再打开三家公司复核表。','Use the blank worksheet to compare two groups locally. Open the separate company review when choosing research tools.')}</p>
 <a download href="cohort-${t('zh','en')}.csv">${t('两组对照表 ↓','Two-group worksheet ↓')}</a>
 <a download href="team-trial-${t('zh','en')}.csv">${t('三家公司复核表 ↓','Company review ↓')}</a>
 <p>${t('免费样例展示方法。订阅后，AI 会围绕你保存的问题生成策略、工作流程、对照实验和调整条件。访谈和实测由你执行。','The free example shows the method. A subscriber brief applies AI to your saved question to propose a strategy, workflow, controlled test and stop criteria. You conduct the interviews and measure results.')}</p></div>`:''}
 <a class="case-next" rel="noopener noreferrer" href="https://global-startup.org/venturescope/research/trial-to-paid/${t('#zh','')}">${t('免费诊断自己的试用流程 →','Check your trial funnel for free →')}</a>
 <small>${t('示例不涉及真实订单。仅当用户在结账页确认订阅后才扣款。Team 每月 199 美元，单账户，每个 UTC 日最多 24 次深度分析尝试，含重试。按月自动续费，可取消。','Sample only. Subscribing requires a separate checkout. Team is US$199 per month for one account and up to 24 deep analysis attempts per UTC day, including retries. Renews monthly until cancelled.')}</small>
 </section>`
}
const style=readFileSync('public/trial-check.css','utf8')
const doc=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><title>Global Startup · 协作软件的试用转化 | Team trials</title>
<style>${style}
body{background:white}main{width:min(820px,90%);padding:30px 0 56px}
#en{display:none}#en:target{display:block}#en:target+#zh{display:none}
.mast{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:17px}
.mast strong{font-size:24px;letter-spacing:-.7px;color:#201d34}.kicker{margin:28px 0 10px;color:var(--ink);font-size:14px;font-weight:650}
h1{margin-bottom:20px;font-size:clamp(27px,4vw,41px);letter-spacing:-.7px}
aside{background:#f7f7fb;border-left:3px solid #6544db;padding:18px 20px;margin-top:24px}
aside h2{margin-top:0!important;font-size:17px}.case li b{font-size:16px}
.sources{border-top:1px solid var(--line);margin-top:24px}
.methods{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:19px 0}
.method{border:1px solid var(--line);padding:16px;border-radius:14px;background:#faf9ff;font-size:14px}
.method h3{margin:0 0 7px;font-size:17px;color:var(--ink)}.method p{margin:8px 0}
.tools a{display:inline-block;padding:9px 12px;background:#f3f1ff;border-radius:8px;margin:12px 6px 12px 0;font-size:15px}
@media print{.tools a,.case-next{display:none}.tools,aside{break-inside:avoid}}
[data-brief-proof]{background:#f3f1ff;padding:14px 18px;border-radius:10px;font-size:14px;margin-top:18px;line-height:1.7}
@media(max-width:720px){.methods{grid-template-columns:1fr}}
@media print{.method,[data-brief-proof]{break-inside:avoid}.sources{break-before:page}}
@media print{@page{margin:12mm;size:A4}main{padding:0;width:100%}body,.case li p,.case small{font-size:10pt}h1{font-size:22pt}h2{font-size:14pt}.case ol{gap:12px}.mast a{display:none}aside,.case li{break-inside:avoid}}
</style><main>${html(false)}${html(true)}</main></html>`
assert.equal((doc.match(/<section /g)||[]).length,2)
assert.equal((doc.match(/<dd>25<\/dd>/g)||[]).length,2)
assert(!/(?:#briefs|#trial\/|<script|@import|url\()/i.test(doc))
mkdirSync('planning/reach',{recursive:true})
writeFileSync(target+(enriched?'verified-sample.html':'team-trial-report.html'),doc)
console.log('Wrote bilingual static sample with a public source and no embedded client data.')
