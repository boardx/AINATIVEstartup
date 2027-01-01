// Fixed editorial snapshot. No list, provider name or score is part of the response.
const canonical='https://global-startup.org/venturescope/research/startup-data-evaluation/'
const title='How to evaluate a startup database'
const description='Test how a startup database handles same-name companies and missing fields. Compare evidence, licence terms, support and costs with a printable 100-point scorecard.'
const notice='https://www.sell2wales.gov.wales/search/show/search_view.aspx?ID=DEC689976&catID='
const match='<a class="cta" href="/venturescope/match?lang=en&amp;from=coverage">Check a company list <span aria-hidden="true">→</span></a>'
const revision='gs-b227c8e8f4872f'
const total=23313
const fields=[
  {label:'HTTPS website',count:9607},
  {label:'Operating status',count:6559},
  {label:'Team size',count:6440},
  {label:'All three fields',count:4660}
]

// CPI supplied the category weights. These tests and the binary scoring rule are ours.
const checks=[
  {label:'Coverage, accuracy and completeness',weight:20,
    test:'Check names and domains against independent sources. Count wrong matches and blank required fields. Do all rates meet your targets?'},
  {label:'Search, bulk matching and export',weight:15,
    test:'Search by name and domain. Run the whole list. Does the CSV preserve source links, row order, duplicates, uncertain matches and misses?'},
  {label:'Licensing and flexibility',weight:15,
    test:'Read the proposed licence. Does it explicitly allow the seats, API access, retention and sharing your team needs?'},
  {label:'Onboarding, training and support',weight:10,
    test:'Ask a new analyst to reproduce the export using the training materials. Can they finish and get a support reply within your time limits?'},
  {label:'Resilience and business continuity',weight:10,
    test:'Request a dated recovery test and an outage plan. Do the recovery time and potential data loss meet your limits?'},
  {label:'Price',weight:30,
    test:'Compare written quotes for the same year, seats and usage. Do setup, subscription, support, exports, API fees and overages fit your budget?'}
]
const csvCell=(text:string|number)=>'"'+String(text).replaceAll('"','""')+'"'
const csv=encodeURIComponent([
  ['Provider','Review date','Criterion','Maximum points','Test','Result','Points earned','Evidence or notes','Weight source'],
  ...checks.map(c=>['','',c.label,c.weight,c.test,'Untested','','',notice])
].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n')

const style=`
*{box-sizing:border-box}
:root{font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#1d1b32;--muted:#555470;--purple:#5333c7;--line:#dfdeeb;--pale:#f5f3ff}
body,p,h1,h2,h3,ol{margin:0}
header,main,footer{width:min(1060px,91%);margin:auto}
header,footer,.brand,.actions,.cta,.datum,.heading,.score,.review{display:flex;align-items:center;flex-wrap:wrap;gap:14px;justify-content:space-between}
header,footer{padding:18px 0;font-size:14px}
header{border-bottom:1px solid var(--line)}
footer{border-top:1px solid var(--line);color:var(--muted)}
a{color:var(--purple);text-underline-offset:3px}
a:hover{text-decoration-thickness:2px}
.brand,.cta{text-decoration:none;font-weight:700;gap:9px}
.brand{font-size:21px;letter-spacing:-.04em;color:inherit}
.cta{padding:13px 19px;border-radius:10px;background:var(--purple);color:#fff}
.cta:hover{background:#4224b3}
:focus-visible{outline:3px solid #896dff;outline-offset:4px}
h1,h2,h3{line-height:1.15;letter-spacing:-.035em;text-wrap:balance}
h1{font-size:clamp(34px,4.3vw,54px);margin:12px 0 18px}
h2{font-size:clamp(24px,3vw,30px)}
h3{font-size:20px}
p,small{color:var(--muted)}
p{margin-top:9px;max-width:83ch}
small,.label,.source{font-size:14px}
small{display:block;margin-top:12px}
.label{font-weight:650;color:var(--purple)}
section{margin:0 0 42px;scroll-margin-top:16px}
.hero{display:grid;grid-template-columns:1.15fr 1fr;gap:5%;align-items:center;margin-top:40px}
.hero p{font-size:18px}
.actions{justify-content:flex-start;margin-top:23px;font-size:15px;font-weight:600;gap:21px}
aside,.next{background:var(--pale);border-radius:18px;padding:clamp(20px,2.5vw,30px)}
.datum{font-size:14px;line-height:1.35;margin:14px 0 5px;gap:4px 14px;font-variant-numeric:tabular-nums}
.datum b{font-weight:550}
.datum:last-of-type{color:var(--purple);font-weight:700}
meter{display:block;width:100%;height:8px;appearance:none;border:0;border-radius:6px;background:#e2ddf7}
meter::-webkit-meter-bar{background:#e2ddf7;border:0}
meter::-webkit-meter-optimum-value{background:var(--purple);border-radius:6px}
meter::-moz-meter-bar{background:var(--purple);border-radius:6px}
ol{list-style:none;padding:0}
.example{display:grid;grid-template-columns:1fr 1.6fr 1fr 1fr;gap:19px;margin:20px 0 12px}
.example li,.criteria li{border-top:1px solid var(--line);padding:16px 0}
.example p,.criteria p{font-size:15px;margin-top:5px}
.example strong{font-size:14px;color:#126246}
.example li:nth-child(2) strong{color:#844509}
.example li:last-child strong{color:var(--muted)}
code{font-size:.92em;overflow-wrap:anywhere}
.heading>a{font-weight:650}
.review{gap:24px;justify-content:flex-start;margin:20px 0}
.review label{font-weight:600;display:flex;align-items:center;gap:10px}
input,select{background:#fff;color:inherit;border:1px solid #aaa8c3;padding:10px;border-radius:8px;font:inherit;font-weight:400;font-size:16px;line-height:1.3}
input{min-width:0;width:12em;max-width:100%}
.worksheet{counter-reset:points}
.criteria li{display:grid;grid-template-columns:60px 1fr 138px;gap:24px;align-items:center}
.weight{font-size:23px;font-weight:700;color:var(--purple);font-variant-numeric:tabular-nums}
.criteria b{font-size:17px}
.score{font-size:16px;margin-bottom:12px;border-block:1px solid var(--line);padding:16px 0}
.score strong{color:var(--purple)}
.pending,.complete{display:none}
@supports selector(:has(*)){
  .manual{display:none}
  .worksheet:has(option[value=open]:checked) .pending,.worksheet:not(:has(option[value=open]:checked)) .complete{display:inline}
  .w20:has(option[value=pass]:checked){counter-increment:points 20}
  .w15:has(option[value=pass]:checked){counter-increment:points 15}
  .w10:has(option[value=pass]:checked){counter-increment:points 10}
  .w30:has(option[value=pass]:checked){counter-increment:points 30}
  .complete::before{content:counter(points) ' / 100'}
}
.next{display:grid;grid-template-columns:1fr auto;align-items:center;gap:22px}
@media(max-width:890px){
  .hero,.next{grid-template-columns:1fr;gap:24px;justify-items:start}
  .hero{margin-top:28px}
  aside{width:100%}
  .example{grid-template-columns:1fr 1fr;gap:8px 20px}
}
@media(max-width:620px){
  .criteria li{grid-template-columns:1fr auto;gap:8px 16px}
  .criteria li div{grid-column:1/-1;grid-row:2}
  .weight{font-size:21px}
  .review{gap:10px}
  .review label{width:100%;justify-content:space-between}
  .example{grid-template-columns:1fr;gap:0}
  .example h3{display:inline;margin-right:10px}
  section{margin-bottom:30px}
}
@media print{
  @page{margin:14mm}
  header,footer,.actions,.heading>a,.next,.screen{display:none}
  main{width:100%}
  body,p,.hero p,.example p,.criteria p,small,.source,.review label,.criteria b,.score,input,select{font-size:10pt;line-height:1.35;color:#111}
  h1{font-size:22pt;margin:4pt 0 7pt}
  h2{font-size:16pt}
  h3,.weight{font-size:12pt}
  section{margin-bottom:14pt}
  p,small{max-width:none;margin-top:5pt}
  .hero{display:block;margin:0 0 14pt}
  aside{margin-top:9pt;padding:9pt;border:1px solid var(--line)}
  .datum{margin:4pt 0 0;font-size:10pt}
  meter{display:none}
  .example{display:block;margin:8pt 0}
  .example li,.criteria li{padding:6pt 0;break-inside:avoid}
  .example h3{display:inline;margin-right:10pt}
  .worksheet{break-before:page;margin:0}
  .review{flex-wrap:nowrap;margin:9pt 0}
  .review label{width:auto}
  .criteria li{grid-template-columns:36pt 1fr 78pt;gap:10pt}
  .criteria li div{grid-area:auto}
  input,select{padding:6pt;appearance:none}
  .score{padding:8pt 0}
}
`

export function coverageGuide():Response {
  return new Response(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | Global Startup</title><meta name="description" content="${description}">
<link rel="canonical" href="${canonical}"><link rel="icon" href="/venturescope/logo.svg">
<meta property="og:type" content="article"><meta property="og:url" content="${canonical}">
<meta property="og:title" content="${title}"><meta property="og:description" content="${description}">
<meta property="og:image" content="https://global-startup.org/venturescope/og/benchmarks.svg">
<meta name="twitter:card" content="summary_large_image">
<style>${style}</style></head><body>
<header><a href="/" class="brand"><img src="/venturescope/logo.svg" alt="" width="32" height="32">Global Startup</a>
<a href="#scorecard">Scorecard ↓</a></header>
<main>
<section class="hero"><div>
<div class="label">Buyer’s guide &nbsp; / &nbsp; Market intelligence</div>
<h1>${title}</h1>
<p>Only 1 in 5 profiles in our directory lists a website, operating status and team size together. Before you subscribe to any provider, test which fields you can use on your own list.</p>
<div class="actions">${match}<a href="#example">See a sample run ↓</a></div>
</div>
<aside><h3>What’s in ${total.toLocaleString('en-US')} profiles?</h3>
${fields.map(({label,count})=>{
  const percent=(count/total*100).toFixed(1)
  return `<div class="datum"><span>${label}</span><b>${count.toLocaleString('en-US')} · ${percent}%</b></div>
<meter aria-label="${label}" min="0" max="${total}" value="${count}">${percent}%</meter>`
}).join('')}
<small>Global Startup · <time datetime="2026-12-28">28 December 2026</time><br>These counts show field availability. Each value still needs a source and a date.</small></aside>
</section>
<section id="example"><h2>Run the same four checks</h2>
<p>In the list checker, choose <b>Try an example</b>, then <b>Check list</b>. Compare the results with these records. For Variant, look for the company in Y Combinator’s Fall 2024 batch.</p>
<ol class="example">
<li><h3>Stripe</h3><strong>One match</strong><p>Verify stripe.com in <a href="https://www.ycombinator.com/companies/stripe">YC Summer 2009</a>.</p></li>
<li><h3>Variant</h3><strong>Three candidates</strong><p><a href="https://www.ycombinator.com/companies/variant">variant.com</a> fits. Speedrun lists <a href="https://speedrun.a16z.com/companies/variant">tryvariant.ai</a> and <a href="https://speedrun.a16z.com/companies/variant-now">variantnow.com</a> separately.</p></li>
<li><h3>FurtherAI</h3><strong>One match</strong><p>Check furtherai.com against <a href="https://www.ycombinator.com/companies/furtherai">YC Winter 2024</a>.</p></li>
<li><h3>missing.invalid</h3><strong>No match</strong><p>This synthetic control should stay in the export. Exclude it from company counts.</p></li>
</ol>
<p>Two of three real names returned a single profile. Replace Variant with <code>https://variant.com</code> and run again. All three should now resolve. Add <code>https://stripe.com</code> as row five to check that the export flags a duplicate of row one.</p>
<small>We chose these rows to exercise the matcher. To estimate coverage, start with a separate list of companies you know. Divide verified correct matches by all distinct target companies, including misses.</small>
</section>
<section><h2>Check what the directory leaves out</h2>
<p>Global Startup matches exact names and domains, shows up to five candidates and accepts up to 50 rows per run. Renames can be missed. A single match still needs verification. The snapshot cannot establish live investment activity or complete private funding histories.</p>
<p class="source">To reproduce the counts, check <a href="/venturescope/api/health">directory statistics</a> for revision <code>${revision}</code>. Across the <a href="/venturescope/api/directory?limit=100&amp;page=1">directory pages</a>, count each ID once and check for non-null <code>website</code>, <code>status</code> and <code>teamSize</code>, individually and together. A newer revision may give different results.</p></section>
<section class="worksheet" id="scorecard">
<div class="heading"><h2>Score one provider at a time</h2>
<a download="startup-database-scorecard.csv" href="data:text/csv;charset=utf-8,${csv}">Download blank CSV ↓</a></div>
<p>Set minimum rates, a budget and mandatory conditions before the trial. Give full points for a documented pass and zero for a failure. Leave unknowns untested. A failed mandatory condition rules a provider out regardless of the total.</p>
<div class="review"><label>Provider <input type="text" autocomplete="off" maxlength="24"></label><label>Test date <input type="text" autocomplete="off" maxlength="12" placeholder="YYYY-MM-DD"></label></div>
<ol class="criteria">${checks.map(({label,weight,test})=>`<li class="w${weight}"><span class="weight">${weight}%</span>
<div><b>${label}</b><p>${test}</p></div>
<select autocomplete="off" aria-label="${label}"><option value="open">Untested</option><option value="pass">Pass · ${weight}</option><option value="fail">Fail · 0</option></select></li>`).join('')}</ol>
<div class="score" role="status"><b>Weighted score</b><strong class="manual">Add the points for each pass</strong><strong class="pending">Finish all six checks</strong><strong class="complete"></strong></div>
<p class="screen">Your entries stay on this page. Print or save a PDF to keep them. Use the blank CSV to record evidence for each provider.</p>
<p class="source">Weights adapted from the Centre for Process Innovation’s <a href="${notice}">public UK database and API notice, DEC689976</a>, published <time datetime="2026-12-18">18 December 2026</time>. Global Startup designed these tests and the scoring method independently. We claim no bid, customer relationship or endorsement by CPI.</p>
<small>Sources checked <time datetime="2026-12-26">26 December 2026</time> · Global Startup</small>
</section>
<section class="next"><div><h2>Test a list you already know</h2>
<p>Use public names or domains only. Submitting the list sends it to Global Startup for matching. Keep personal and confidential information out.</p></div>${match}</section>
</main>
<footer><span>Global Startup · Product research</span><a href="/venturescope/catalog-notice.txt">Data sources and licences</a></footer>
</body></html>`,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'sha256-88OZAbyrlHy1CFTGx7ue+HunbSMnvZbK2+z5fOfk58E='; script-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
    'Cache-Control':'public, max-age=300, no-transform'
  }})
}
