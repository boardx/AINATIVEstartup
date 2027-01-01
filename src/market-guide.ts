import {caseEvidence} from './acquisition.ts'

// Editorial rubric. The public guide fragment is constant and carries no user data or scores.
const canonical='https://global-startup.org/venturescope/research/code-review-evaluation/'
const title='How to evaluate AI code review tools on GitLab'
const description='Compare CodeAnt AI, CodeRabbit and Greptile with one sample merge request. Check missed rules, false positives and repeat comments after a fix.'
const preview='<a class="cta" href="/venturescope/buyer#coding/guide">Preview sources &amp; price <span aria-hidden="true">→</span></a>'
const checks=['Caught the UI violation','Left the example alone','Kept the fix resolved']
const vendors:Record<string,{setup:string,detail:string,rule:string}>={
  'CodeAnt AI':{
    setup:'https://docs.codeant.ai/setup/gitlab/access-token',
    rule:'Review rules',
    detail:'CodeAnt lets teams apply naming rules to a file pattern. Check whether one rule works for both new files and renames.'
  },
  CodeRabbit:{
    setup:'https://docs.coderabbit.ai/platforms/gitlab-com',
    rule:'Path instructions',
    detail:'CodeRabbit can target review instructions with a file pattern. Check whether the reviewer follows that instruction on both commits.'
  },
  Greptile:{
    setup:'https://www.greptile.com/docs/quickstart',
    rule:'Custom rules',
    detail:'Greptile documents rules scoped to directories. Check what happens when a rule for one folder overlaps a broader rule.'
  }
}

const style=`
*{box-sizing:border-box}
:root{font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#1d1b32;--sub:#595873;--accent:#5737ce;--line:#deddea}
body,h1,h2,h3,p{margin:0}
main,header,footer{width:min(1080px,92%);margin:auto}
header,footer,.links,.actions,.brand,.cta{display:flex;align-items:center;gap:16px;flex-wrap:wrap}
header,footer{justify-content:space-between;padding:18px 0;border-bottom:1px solid var(--line)}
footer{border-top:1px solid var(--line);border-bottom:0;font-size:14px;color:var(--sub)}
.brand{font-size:22px;font-weight:700;letter-spacing:-.8px;gap:9px;color:inherit}
a{color:var(--accent);text-underline-offset:4px;text-decoration:none}
a:hover{text-decoration:underline}
:focus-visible{outline:3px solid #8560f5;outline-offset:3px}
.hero{display:grid;grid-template-columns:1.25fr 1fr;align-items:center;gap:5%;padding:46px 0 38px}
.eyebrow{font-size:14px;color:var(--accent);font-weight:650}
h1,h2,h3{line-height:1.14;letter-spacing:-.035em;text-wrap:balance}
h1{font-size:clamp(32px,4.1vw,52px);margin:13px 0 18px}
h2{font-size:27px}
h3{font-size:22px}
p{color:var(--sub);margin:10px 0}
.hero p{max-width:550px;font-size:18px}
.actions{margin-top:24px;gap:19px;font-weight:600;font-size:15px}
.cta{padding:13px 18px;background:var(--accent);border-radius:10px;color:#fff}
.cta:hover{background:#4527b4;text-decoration:none}
aside,.end{padding:clamp(18px,2.5vw,30px);background:#f5f2ff;border-radius:18px}
.sample{display:flex;align-items:baseline;flex-wrap:wrap;justify-content:space-between;gap:6px;padding:10px 0;border-bottom:1px solid #e2dbfe}
code{font-size:.92em;overflow-wrap:anywhere}
.sample strong{font-size:14px}
.eyebrow+.sample strong{color:#913800}
small{display:block;margin-top:14px;color:var(--sub);font-size:14px}
.steps,.cards{display:grid;gap:18px;grid-template-columns:repeat(3,minmax(0,1fr));margin:22px 0}
.steps{list-style:none;padding:0}
.steps li{border-top:1px solid var(--line);padding:15px 2px}
.steps b{color:var(--accent);font-size:17px}
.steps p{margin:5px 0}
section+section{margin-bottom:38px}
.intro{max-width:790px}
.links{gap:12px;font-size:14px;margin:auto 0 10px}
article{display:flex;flex-direction:column;min-width:0;padding:22px;border:1px solid var(--line);border-radius:16px}
article p{font-size:15px}
label{display:flex;justify-content:space-between;align-items:center;gap:5px;border-top:1px solid var(--line);padding:10px 0;min-height:65px;font-size:14px;line-height:1.35}
select{min-width:100px;font:inherit;padding:9px 3px;border-radius:7px;color:inherit;background:white;border:1px solid #b6b5cb}
.verdict{padding:9px 14px;font-size:14px;font-weight:650;background:#f2f2f8;border-radius:8px;text-align:center}
.verdict span{display:none}
@supports selector(:has(*)){
  .fallback{display:none}
  article:has([value=fail]:checked) .hold,article:not(:has([value=fail]:checked)):has([value=open]:checked) .wait,article:not(:has([value=fail]:checked,[value=open]:checked)) .pass{display:block}
  article:has([value=fail]:checked) .verdict{background:#fff2e2;color:#863209}
  article:not(:has([value=fail]:checked,[value=open]:checked)) .verdict{color:#136045;background:#ddf7ec}
}
.end{display:flex;align-items:center;justify-content:space-between;gap:24px}
.end div{flex:1}
@media(max-width:940px){
  .hero,.cards,.steps{grid-template-columns:1fr;gap:14px}
  .hero{padding-top:30px;gap:26px}
  .steps li{padding:10px 0}
  .end{align-items:flex-start;flex-direction:column;gap:12px}
}
@media print{
  header,.actions,.end,footer,.download{display:none}
  .hero{padding:12px 0}
  article,aside,.steps li{break-inside:avoid}
}
`
// Build on request so that importing the guide from the research router is safe.
const template=()=>encodeURIComponent([
  ['Candidate','GitLab setup','Rule reference',...checks,'Setup minutes','Triage minutes','Reviewer notes'],
  ...caseEvidence.coding.map(({name,source})=>[name,vendors[name].setup,source,...checks.map(()=>'Untested'),'','',''])
].map(row=>row.join(',')).join('\r\n')+'\r\n')

function scorecard(name:string,source:string){
  const {detail,setup,rule}=vendors[name]
  return `<article><h3>${name}</h3><p>${detail}</p>
    <div class="links"><a href="${setup}" aria-label="${name} GitLab setup">GitLab setup ↗</a><a href="${source}">${rule} ↗</a></div>
    ${checks.map(check=>`<label>${check}<select aria-label="${name} · ${check}" autocomplete="off">
      <option value="open">Untested</option><option value="pass">Yes</option><option value="fail">No</option></select></label>`).join('')}
    <div class="verdict" role="status"><div class="fallback">Three yes answers qualify for a pilot</div>
      <span class="wait">More evidence needed</span><span class="hold">Hold for review</span><span class="pass">Ready for a pilot</span></div>
  </article>`
}

export function marketGuide():Response {
  return new Response(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | Global Startup</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="article"><meta property="og:url" content="${canonical}">
<meta property="og:title" content="${title}"><meta property="og:description" content="${description}">
<meta property="og:image" content="https://global-startup.org/venturescope/og/buyer.svg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/venturescope/logo.svg"><style>${style}</style>
</head><body>
<header><a href="/venturescope/buyer" class="brand"><img src="/venturescope/logo.svg" alt="" width="32" height="32">Global Startup</a>
<a lang="zh" href="/venturescope/research/coding">中文案例</a></header>
<main>
<section class="hero">
<div><div class="eyebrow">Engineering guide &nbsp; / &nbsp; GitLab</div><h1>${title}</h1>
<p>Give CodeAnt AI, CodeRabbit and Greptile the same merge request. Compare missed rules, false positives and repeat comments after a fix.</p>
<div class="actions"><a class="cta" href="#compare">Score three tools ↓</a><a class="download" href="data:text/csv;charset=utf-8,${template()}" download="gitlab-review-scorecard.csv">Blank CSV ↓</a></div></div>
<aside><div class="eyebrow">Expected results in a sample project</div>
<div class="sample"><code>ui/button.ts</code><strong>Flag once</strong></div>
<div class="sample"><code>examples/button.ts</code><strong>Allow</strong></div>
<div class="sample"><code>ui/Button.ts</code><strong>Fixed</strong></div>
<small>Only UI filenames must start with an uppercase letter. Keep the same rule and file contents for each reviewer.</small></aside></section>
<section><h2>Run two commits per tool</h2>
<p class="intro">A <a href="https://www.reddit.com/r/cicd/comments/1yaum9j/ai_code_review_recommendations/">team using GitLab reported</a> missed context and repeated comments on resolved issues. Use an empty sandbox for each tool. Confirm that its integration works with your GitLab installation and any required CI job before scoring.</p>
<ol class="steps">
<li><b>01 &nbsp; Set the rule</b><p>Record the filename rule in the project README on the default branch. Use the tool’s supported settings to apply it to <code>ui/</code> alone. Log setup time.</p></li>
<li><b>02 &nbsp; Add both files</b><p>In the first commit, put <code>export const label = "OK"</code> in both lowercase files. Open a merge request. Check for exactly one naming comment on the UI file and none on the example.</p></li>
<li><b>03 &nbsp; Fix and recheck</b><p>Resolve the thread, rename only the UI file to <code>Button.ts</code> and push the second commit. Confirm the review ran again. Check for a reopened thread or a duplicate comment.</p></li>
</ol></section>
<section id="compare"><h2>Score each reviewer</h2>
<p class="intro">Select Yes only for a result you observed. If the second review never ran, leave the fix untested. Vendor documentation was checked on <time datetime="2026-12-26">26 December 2026</time>. We haven’t run these products against this example.</p>
<div class="cards">${caseEvidence.coding.map(({name,source})=>scorecard(name,source)).join('')}</div>
<p>Advance a tool only after three Yes answers. If several pass, compare reviewer time against your current process on ten approved sample changes. Have an engineer check every finding before a rollout.</p>
<small>Selections stay on this page. Print to keep your scores or use the blank CSV for a team review.</small></section>
<section class="end"><div><h2>Plan a trial for your team</h2>
<p>Start with an editable code review question. Check three sources and a subscription quote for free, without signing in. A paid brief adds a two-week trial plan and criteria for stopping.</p></div>${preview}</section>
</main><footer><span>Global Startup · Product research</span><a href="/venturescope/buyer">Explore other buying decisions →</a></footer>
</body></html>`,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'sha256-SLw3gF0h8XQLBV2Ank+1tZCZAs5JVyQC3YTuFwCJiws='; script-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
    'Cache-Control':'public, max-age=300, no-transform'
  }})
}
