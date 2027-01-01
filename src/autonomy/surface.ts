import {offer} from './offer.ts'
import type {Prior} from './strategy.ts'
type Active=Pick<Prior,'variant'|'segment'>
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;')
const directory='/venturescope/research/'

// Only the original, approved directory may show the experiment. Never render
// model or database prose, URLs or campaign ids. A stop takes precedence over
// an older show. The original page is always available.
export async function activeCase(db:D1Database){
  return db.prepare(`SELECT c.segment,c.variant FROM gs_policy p
    JOIN gs_choices c ON c.tick=(SELECT max(tick) FROM gs_choices WHERE revision=p.revision)
    JOIN gs_stages s ON s.tick=(SELECT max(tick) FROM gs_stages)
    WHERE p.singleton=1 AND p.spend_cents=0 AND p.mode='site' AND typeof(p.expires)='integer' AND p.expires BETWEEN unixepoch()+1 AND 253402300799
      AND c.revision=p.revision AND c.tick<=unixepoch() AND typeof(c.review_at)='integer' AND c.review_at>unixepoch() AND c.review_at<=c.tick+691200
      AND c.action IN ('show','hold') AND s.revision=p.revision AND s.core='ok'
      AND s.tick BETWEEN unixepoch()-900 AND unixepoch() AND s.tick>=c.tick
      AND s.staff!='failed' AND s.demand IN ('ok','idle') AND s.strategy IN ('idle','applied')`)
    .first<Active>()
}
export function card(pick:Active,lang:'zh'|'en'){
  const a=offer(pick.segment,pick.variant,lang)
  const l=(zh:string,en:string)=>lang==='zh'?zh:en
  const list=(rows:string[])=>'<ol>'+rows.map(s=>'<li>'+escape(s)+'</li>').join('')+'</ol>'
  const sources=a.sources.map(x=>{
    if(new URL(x.href).protocol!=='https:')throw Error('Unapproved example')
    return `<li><a href="${escape(x.href)}" rel="noopener noreferrer">${escape(x.name)} ↗</a><p>${escape(x.detail)}</p></li>`
  }).join('')
  return `<section class="gs-example" lang="${lang}" id="example" aria-labelledby="case-heading">
   <div class="gs-copy">
     <div class="eyebrow">${l('本期决策案例','Featured decision')} <a href="${directory}?lang=${l('en','zh')}#example" hreflang="${l('en','zh')}">${l('English','中文')}</a></div>
     <h1 id="case-heading">${escape(a.title)}</h1><p>${escape(a.lead)}</p>
     <a class="cta" href="${escape(a.href)}">${escape(a.cta)} →</a>
     <p class="gs-hint">${escape(a.free)} ${l('编辑后在表单下方选择免费预览。','After editing, select Free preview below the form.')}
     ${pick.segment==='investor'?l('请按实际身份选择角色。','Check your role before submitting.'):''}</p>
   </div>
   <aside><b>${l('如何判断','What to check')}</b><p>${escape(a.sample)}</p>
    <p><strong>${escape(a.decision)}</strong></p>
    <p class="gs-hint">${escape(a.counterexample)}</p></aside>
   <div class="gs-explore">
    <details><summary>${l('三条路径和两周验证计划','Three paths and a two-week test')}</summary>
     ${list(a.paths)}<b>${l('第 1 周与第 2 周','Weeks 1 and 2')}</b>${list(a.weeks)}</details>
    <details><summary>${l('查看三家公司的来源和局限','Sources and limitations for three companies')}</summary>
      <ul>${sources}</ul><p>${escape(a.limitation)}</p></details>
    <details><summary>${l('订阅能获得什么','What a subscription includes')} · Team US$199${l(' / 月',' / month')}</summary>
     <p>${escape(a.paid)}</p><p>${escape(a.terms)}</p></details>
   </div></section>`
}

export const styles=`
.gs-example{display:grid;grid-template-columns:1.35fr 1fr;gap:26px 48px;margin:48px 0 38px;align-items:center;overflow-wrap:anywhere}
.gs-example .eyebrow a{margin-left:16px;text-decoration:underline;text-underline-offset:3px;font-size:14px}
.gs-example .cta{margin:20px 0 10px;max-width:100%;white-space:normal}
.gs-example aside{background:var(--lav,#f4f2ff);border-left:4px solid var(--purple,#6140da);border-radius:0 14px 14px 0;padding:24px}
.gs-example aside b{color:var(--purple,#6140da)}
.gs-example p+p,.gs-example aside p,.gs-example details p{margin-top:10px}
.gs-example .gs-hint{font-size:14px;color:#56566c}
.gs-explore{grid-column:1/-1;border-bottom:1px solid var(--line,#ddd)}
.gs-explore details{border-top:1px solid var(--line,#ddd)}
.gs-explore summary{cursor:pointer;font-weight:600;padding:14px 0}
.gs-explore summary:focus-visible{outline:3px solid #775cd2;outline-offset:3px}
.gs-explore li{margin:8px 0}
.gs-explore details[open]{padding-bottom:22px}
.gs-explore ol,.gs-explore ul{padding-left:22px;margin:6px 0 16px}
@media(max-width:760px){.gs-example{grid-template-columns:1fr;gap:20px;margin:26px 0}.gs-example aside{padding:16px}}
`
export async function present(original:Response,url:URL,db:D1Database){
  if(original.status!==200||!original.body)return original
  const css=url.pathname===directory+'theme.css'&&url.search==='?case=v1'
  if(!css&&url.pathname!==directory)return original
  try{
    if(!css&&!original.headers.get('content-type')?.startsWith('text/html'))return original
    const active=css?null:await activeCase(db)
    if(!active&&!css)return original
    // The only two responses handled here are bounded in-process templates.
    const text=await original.clone().text()
    let body=text+styles
    if(active){
      const match=/<main class="wrap">\s*<section class="hero">[\s\S]*?<\/section>/.exec(text)
      if(!match||!text.includes(directory+'theme.css"'))return original
      body=text.replace(match[0],()=>'<main class="wrap">'+card(active,url.searchParams.get('lang')==='en'?'en':'zh'))
        .replace(directory+'theme.css"',directory+'theme.css?case=v1"')
    }
    const headers=new Headers(original.headers)
    headers.delete('Content-Length')
    headers.delete('ETag')
    headers.set('Cache-Control',css?'public, max-age=600, no-transform':'private, no-store')
    return new Response(body,{headers})
  }catch{return original}
}
