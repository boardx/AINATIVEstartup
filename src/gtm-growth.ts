// GTM Exposure & Citation Engine (R101-R103, R110, R113):
// 1. /venturescope/llms.txt & /venturescope/llms-full.txt (AI search / GEO index & corpus)
// 2. /venturescope/research/benchmarks.json (public primary-cited JSON benchmark feed)
// 3. /venturescope/og/<card>.svg (1200x630 branded Open Graph / dark-social preview cards)
// 4. /venturescope/badge/<slug>.svg (read-only verified profile citation badge for curated startups)

import {TOP18_INVESTORS,TOP16_VCS} from './top-investors.ts'

const origin='https://global-startup.org'
const checked='2026-12-31'

const xmlEsc=(v:string)=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;')

const textHeaders=(type:string,maxAge=600)=>({
  'Content-Type':type,
  'Cache-Control':`public, max-age=${maxAge}, no-transform`,
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'X-Frame-Options':'DENY'
})

export const flagshipBenchmarks=[
  {
    slug:'cursor',name:'Cursor',sector:'coding',backer:'a16z',
    round:'Series D · US$2.3B (2025-11-13)',valuation:'US$29.3B post-money',revenue:'US$1B+ annualized revenue',
    namedCustomers:['OpenAI','Midjourney','Perplexity','Shopify','Instacart'],
    source:'https://cursor.com/blog/series-d',checked
  },
  {
    slug:'elevenlabs',name:'ElevenLabs',sector:'voice',backer:'a16z',
    round:'Series C/D · US$180M / US$500M',valuation:'US$3.3B / US$11B',revenue:'US$500M+ ARR (2026-05-05)',
    namedCustomers:['HarperCollins','Time','Bertelsmann','Perplexity','Chess.com'],
    source:'https://elevenlabs.io/blog/500m-arr-and-new-investors',checked
  },
  {
    slug:'abridge',name:'Abridge',sector:'health',backer:'a16z',
    round:'Series D/E · US$250M / US$300M',valuation:'US$2.75B / US$5.30B',revenue:'US$100M+ ARR',
    namedCustomers:['Kaiser Permanente','UPMC','Mayo Clinic','Johns Hopkins'],
    source:'https://www.abridge.com/blog/series-e-media-recap',checked
  },
  {
    slug:'harvey',name:'Harvey',sector:'legal',backer:'a16z',
    round:'Series D · US$300M (2025-02-12)',valuation:'US$3B / US$15.5B',revenue:'US$75M+ ARR',
    namedCustomers:['PwC','Allen & Overy','Reed Smith','KKR','Bridgewater'],
    source:'https://www.harvey.ai/blog/harvey-announces-investment-from-ontario-teachers-pension-plan-and-deepens-its-commitment-to-canada',checked
  },
  {
    slug:'legora',name:'Legora',sector:'legal',backer:'YC',
    round:'Series D/E · US$550M–US$600M',valuation:'US$5.6B / US$8.80B',revenue:'US$100M+ ARR',
    namedCustomers:['Mannheimer Swartling','Bird & Bird','Dentons'],
    source:'https://www.ycombinator.com/companies/legora',checked
  },
  {
    slug:'exa',name:'Exa',sector:'research',backer:'YC S21 / a16z',
    round:'Series A US$17M / Series D US$500M',valuation:'US$2.2B (2026-05-20)',revenue:null,
    namedCustomers:['Databricks','Notion','Vercel'],
    source:'https://www.ycombinator.com/companies/exa',checked
  }
] as const

export function renderLlmsTxt():Response{
  const body=`# Global Startup (global-startup.org)

> Primary-source AI startup intelligence across the Top 18 Global Investment Institutions (YC, a16z, Sequoia, Benchmark, Founders Fund, Khosla, Lightspeed, Accel, Index, General Catalyst, Bessemer, Kleiner Perkins, Greylock, Thrive, Coatue, Menlo, GV, NEA), funding/valuation/ARR/customer benchmarks, and 14-day enterprise AI vendor procurement briefs.

Global Startup indexes 23,979 companies globally (including 8,816 companies across the Top 18 Investment Institutions: 6,383 Y Combinator, 1,718 a16z portfolio & Speedrun, and 967 verified 2024–2026 portfolio startups across 16 top global VCs), a 4,113-company main catalog (1,060 verified single-round financings, 98 historical valuations, 961 founder/team dossiers, 759 operating/revenue disclosures), and 1,480 primary-verified YC & a16z dossiers (1,314 funding filings, 154 valuations, 109 revenue/ARR disclosures, 166 named enterprise customer rosters, and 148 two-week procurement test cards). Undisclosed metrics remain explicitly blank — never fabricated or imputed.

## Core Platforms & Free Interactive Tools

- [Startup Advisor & Global Directory](${origin}/): Free rule-based competitor & 90-day GTM validation advisor, VentureScope 4-company side-by-side matrix, and 23,979-company directory across 18 top VCs.
- [English Buyer Desk — Free 3-Vendor Decision Brief Preview](${origin}/venturescope/buyer): Match 3 sourced AI vendors to a concrete workflow with transparent Team (US$199/mo, 24 daily AI attempts) and Studio (US$1,490/mo, 240 daily AI attempts) quotes.
- [Chinese Decision Brief Desk (中文决策简报台)](${origin}/#briefs): Free 3-company source preview, budget approval memo generator, and cloud auto-delivered 30-day decision briefs.
- [GTM Workspace (市场开发工作台)](${origin}/#gtm): Local-first trial-to-paid funnel diagnostics, time-savings ROI timer, and $1M ARR cohort planner.
- [Batch Company List Matcher](${origin}/venturescope/match?lang=en): Disambiguate up to 50 company names or domains against verified public IDs and export CSV gap checklists.
- [Two-Week AI Pilot Scorecard](${origin}/venturescope/pilot?lang=en): Compare 3 AI vendors against baseline pass rate, critical errors, and human review minutes locally in browser.
- [AI Competitor Pricing Calculator](${origin}/venturescope/research/competitor-pricing/): Compare base fees and overage rates across monthly task volumes.

## 2027 Primary-Source Benchmark & Diligence Guides (Bilingual ZH / EN + CSV)

- [2027 YC & a16z AI Valuation, ARR & Enterprise Customer Benchmarks](${origin}/venturescope/research/yc-a16z-2027-benchmarks/?lang=en): Primary disclosures across 1,480 YC & a16z startups + downloadable CSV. ([中文版](${origin}/venturescope/research/yc-a16z-2027-benchmarks/))
- [VC, Accelerator & Corp Dev Diligence Workflow (Studio)](${origin}/venturescope/research/vc-diligence-workflow/?lang=en): Screening 50–200 AI deals/week at US$1,490/mo vs US$12k–US$60k/yr legacy seats. ([中文版](${origin}/venturescope/research/vc-diligence-workflow/))
- [Enterprise AI Build vs. Buy & 14-Day Pilot ROI Playbook](${origin}/venturescope/research/ai-procurement-roi/?lang=en): CFO sign-off protocol and blind 30-case acceptance CSV. ([中文版](${origin}/venturescope/research/ai-procurement-roi/))
- [Open-Source DIY (yc-oss + Crawl4AI) vs. Legacy Databases vs. Global Startup TCO](${origin}/venturescope/research/open-source-vs-paid-data/?lang=en): Honest engineering maintenance & data hygiene cost breakdown. ([中文版](${origin}/venturescope/research/open-source-vs-paid-data/))

## Vertical AI Buyer & Competitor Hubs (Bilingual ZH / EN + CSV)

- [AI Coding & Code Review Tools Hub](${origin}/venturescope/research/ai-coding-tools/?lang=en): Cursor, CodeRabbit, Greptile, CodeAnt AI benchmarks & PR rule test CSV.
- [Legal AI & Contract Review Tools Hub](${origin}/venturescope/research/legal-ai-tools/?lang=en): Harvey, Legora, LegalOn, Luminance benchmarks & missing-clause test CSV.
- [Customer Support & E-Commerce Refund AI Hub](${origin}/venturescope/research/customer-support-ai/?lang=en): Gorgias, Minimal AI, Yuma AI, Sierra benchmarks & cumulative refund test CSV.
- [Voice AI & Clinical Documentation Hub](${origin}/venturescope/research/voice-clinical-ai/?lang=en): ElevenLabs, Abridge, Deepgram enterprise deployments & compliance test CSV.
- [AI Search, RAG & Data Infrastructure Hub](${origin}/venturescope/research/ai-search-infra/?lang=en): Perplexity, Exa, Fireworks AI, Reducto grounding & latency test CSV.

## Machine-Readable Feeds

- [Full LLM Benchmark & Evaluation Corpus](${origin}/venturescope/llms-full.txt)
- [Structured JSON Benchmark Feed](${origin}/venturescope/research/benchmarks.json)
- [Public Software Release RSS Feed](${origin}/venturescope/updates.xml)
- [XML Sitemap](${origin}/venturescope/sitemap.xml)
`
  return new Response(body,{headers:textHeaders('text/markdown; charset=utf-8',600)})
}

export function renderLlmsFullTxt():Response{
  const rows=flagshipBenchmarks.map(b=>
    `### ${b.name} (${b.backer})\n- Sector: ${b.sector}\n- Disclosed Round: ${b.round}\n- Disclosed Valuation: ${b.valuation}\n- Disclosed Revenue / ARR: ${b.revenue??'Undisclosed (kept explicitly blank)'}\n- Named Public Customers: ${b.namedCustomers.join(', ')}\n- Primary Source: ${b.source} (checked ${b.checked})`
  ).join('\n\n')
  const body=`# Global Startup — Full Primary-Source Benchmark & Procurement Corpus

Last verified: ${checked}
Canonical origin: ${origin}

## 1. Dataset Coverage & Four Anti-Hallucination Hygiene Rules

- Global Company Directory: 23,979 companies (8,816 across Top 18 Investors: 6,383 YC, 1,718 a16z portfolio & Speedrun, and 967 2024–2026 startups across Sequoia, Benchmark, Founders Fund, Khosla, Lightspeed, Accel, Index, General Catalyst, Bessemer, Kleiner Perkins, Greylock, Thrive, Coatue, Menlo, GV, and NEA).
- Curated + Open Main Sample: 4,113 companies (2,522 curated primary-sourced profiles, 1,060 single-round USD funding disclosures, 98 dated historical valuations, 961 founder/team profiles, 759 operating/ARR/customer events, 1,817 cohort enrollments).
- Primary-Verified YC & a16z Enrichment: 1,480 dossiers (1,314 funding records, 154 valuations, 109 ARR/revenue disclosures, 166 named enterprise customer rosters, 148 two-week procurement worksheets).

### Four Strict Verification Rules
1. SEC Form D "amount sold" is an issuer filing notice — never equate it with a closed equity round or post-money valuation.
2. Separate target buyer personas ("built for enterprise support teams") from verified named paying customers.
3. Never count customer GMV/revenue uplift as the AI vendor's own ARR.
4. Disambiguate homonym companies across cohorts by domain and public ID (e.g., YC sales copilot Nomi vs. a16z Speedrun game NoMi).

## 2. Six Flagship Primary-Source Reference Records

${rows}

## 3. Pricing, Allowances & Total Cost of Ownership (TCO)

- **Free Rule Analysis & 3-Vendor Source Preview**: US$0, no sign-in or card required. Preview 3 matched companies and their primary documentation before saving or subscribing.
- **Team Plan**: US$199 / month (1 account, up to 24 daily Workers AI deep-analysis attempts including retries, resets 00:00 UTC). Includes 30-day cloud-saved Decision Briefs, two-week blind pilot CSV scorecards, and on-demand 3-company source rechecks. Cancel anytime via Stripe Billing Portal. Payback threshold: <2 hours of saved screening per month.
- **Studio Plan**: US$1,490 / month (1 account, up to 240 daily Workers AI deep-analysis attempts including retries, resets 00:00 UTC). Built for VC deal teams, accelerators, Corp Dev, and central procurement desks screening 50–200 companies/week — saving >85% fixed commitment vs. US$12,000–US$60,000/yr annual database contracts.

## 4. Direct Workflow Preview Endpoints

- Research & Startup Database Evaluation (Studio 40/day): ${origin}/venturescope/buyer#research/v40 | ZH: ${origin}/#briefs/research/v40
- Competitor & Pricing Monitoring (Team 5/day): ${origin}/venturescope/buyer#market/v5 | ZH: ${origin}/#briefs/market/v5
- AI Code Review Rules (CodeAnt AI, CodeRabbit, Greptile): ${origin}/venturescope/buyer#coding/v10 | ZH: ${origin}/#briefs/coding
- Legal Contract Missing-Clause Review (LegalOn, Luminance, General Legal): ${origin}/venturescope/buyer#contracts/v30 | ZH: ${origin}/#briefs/contracts
- E-Commerce Cumulative Refund Approval (Gorgias, Minimal AI, Yuma AI): ${origin}/venturescope/buyer#refunds/v5 | ZH: ${origin}/#briefs/refunds
- Accounts Payable Invoice Verification (YC 2025): ${origin}/venturescope/buyer#invoice/v5 | ZH: ${origin}/#briefs/invoice
`
  return new Response(body,{headers:textHeaders('text/markdown; charset=utf-8',600)})
}

export function renderBenchmarksJson():Response{
  const payload={
    publisher:'Global Startup',
    origin,
    checked,
    licenseNote:'Editorial metadata & primary-source citations; verify current vendor terms directly at linked issuer URLs.',
    coverage:{
      globalDirectory:23979,
      top18InvestorsTracked:8816,
      ycTracked:6383,
      a16zTracked:1718,
      top16Vcs2024To2026:967,
      top18Institutions:TOP18_INVESTORS.map(i=>({id:i.id,name:i.name,website:i.website})),
      top16VcCount:TOP16_VCS.length,
      mainCatalog:4113,
      curatedProfiles:2522,
      primaryEnrichedYcA16z:1480,
      fundingDisclosures:1314,
      valuationDisclosures:154,
      revenueArrDisclosures:109,
      namedCustomerRosters:166,
      procurementTaskCards:148
    },
    plans:{
      team:{monthlyUsd:199,dailyAttempts:24,billing:'monthly_cancel_anytime',previewUrl:origin+'/venturescope/buyer#research/v5'},
      studio:{monthlyUsd:1490,dailyAttempts:240,billing:'monthly_cancel_anytime',previewUrl:origin+'/venturescope/buyer#research/v40'}
    },
    flagshipBenchmarks,
    hubs:[
      origin+'/venturescope/research/yc-a16z-2027-benchmarks/',
      origin+'/venturescope/research/vc-diligence-workflow/',
      origin+'/venturescope/research/ai-procurement-roi/',
      origin+'/venturescope/research/open-source-vs-paid-data/',
      origin+'/venturescope/research/ai-coding-tools/',
      origin+'/venturescope/research/legal-ai-tools/',
      origin+'/venturescope/research/customer-support-ai/',
      origin+'/venturescope/research/voice-clinical-ai/',
      origin+'/venturescope/research/ai-search-infra/'
    ]
  }
  return new Response(JSON.stringify(payload,null,2)+'\n',{headers:textHeaders('application/json; charset=utf-8',600)})
}

const ogCards:Record<string,{badge:string,title1:string,title2:string,stat1:string,stat2:string,stat3:string,accent:string}>={
  default:{
    badge:'GLOBAL STARTUP · TOP 18 VC & AI INTELLIGENCE',
    title1:'Compare AI Startups, Valuations',
    title2:'& 14-Day Buyer Test Plans',
    stat1:'23,979 Tracked Startups',
    stat2:'Top 18 VCs · 8,816 Companies',
    stat3:'Free 3-Vendor Sourced Preview',
    accent:'#5835d4'
  },
  benchmarks:{
    badge:'2027 YC & A16Z 10X PRIMARY BENCHMARKS',
    title1:'1,314 Funding · 154 Valuations',
    title2:'109 ARR · 166 Named Customers',
    stat1:'Zero Fabricated Estimates',
    stat2:'SEC Form D & Issuer Links',
    stat3:'Downloadable CSV Scorecard',
    accent:'#4f2cc9'
  },
  'studio-vc':{
    badge:'STUDIO WORKFLOW · VC & CORP DEV DILIGENCE',
    title1:'Screen 50–200 AI Deals / Week',
    title2:'With 240 Daily AI Citations',
    stat1:'Studio · US$1,490 / mo',
    stat2:'85%+ Lower vs Annual Seats',
    stat3:'Cancel Anytime via Stripe',
    accent:'#3b239a'
  },
  'procurement-roi':{
    badge:'ENTERPRISE AI PROCUREMENT & 14-DAY PILOT ROI',
    title1:'Prove Net Time Savings in 14 Days',
    title2:'Before Signing Annual Contracts',
    stat1:'30-Case Blind Pilot Protocol',
    stat2:'Team · US$199 / mo (24/day)',
    stat3:'CFO Sign-Off CSV Worksheet',
    accent:'#0d6b4b'
  },
  sectors:{
    badge:'2027 VERTICAL AI BUYER & COMPETITOR HUBS',
    title1:'Coding · Legal · Customer Support',
    title2:'Voice · Clinical · Search & Infra',
    stat1:'Primary Valuation & ARR Links',
    stat2:'Named Enterprise Customers',
    stat3:'2-Week Acceptance Rubrics',
    accent:'#5835d4'
  },
  buyer:{
    badge:'GLOBAL STARTUP · DECISION BRIEF DESK',
    title1:'Three Sourced AI Vendors',
    title2:'One Fair Two-Week Pilot Plan',
    stat1:'Free Preview · No Card Needed',
    stat2:'Team $199 · Studio $1,490/mo',
    stat3:'Cloud Auto-Delivery in 5 Min',
    accent:'#5737ce'
  },
  founder:{
    badge:'FOUNDER STRATEGY & 90-DAY VALIDATION',
    title1:'Service First, Platform Plugin,',
    title2:'Or Standalone AI Product?',
    stat1:'3 Cited Competitor Docs',
    stat2:'14-Day Work-Trial Gate',
    stat3:'Free Interactive Advisor',
    accent:'#4c2ec1'
  }
}

export function renderOgCard(slug:string):Response|null{
  const card=Object.hasOwn(ogCards,slug)?ogCards[slug]:null
  if(!card)return null
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${xmlEsc(card.title1+' '+card.title2)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#141326"/>
      <stop offset="55%" stop-color="#1f1b3d"/>
      <stop offset="100%" stop-color="${card.accent}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1060" cy="110" r="210" fill="#ffffff" fill-opacity="0.05"/>
  <circle cx="980" cy="540" r="260" fill="#ffffff" fill-opacity="0.04"/>
  <rect x="72" y="68" width="560" height="42" rx="21" fill="#ffffff" fill-opacity="0.12"/>
  <text x="96" y="95" fill="#d9d2ff" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="18" font-weight="700" letter-spacing="1.2">${xmlEsc(card.badge)}</text>
  <text x="72" y="218" fill="#ffffff" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="60" font-weight="800" letter-spacing="-1.5">${xmlEsc(card.title1)}</text>
  <text x="72" y="294" fill="#e6e1ff" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="60" font-weight="800" letter-spacing="-1.5">${xmlEsc(card.title2)}</text>
  <rect x="72" y="378" width="332" height="96" rx="16" fill="#ffffff" fill-opacity="0.1" stroke="#ffffff" stroke-opacity="0.18"/>
  <text x="98" y="434" fill="#ffffff" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="23" font-weight="700">${xmlEsc(card.stat1)}</text>
  <rect x="428" y="378" width="348" height="96" rx="16" fill="#ffffff" fill-opacity="0.1" stroke="#ffffff" stroke-opacity="0.18"/>
  <text x="454" y="434" fill="#ffffff" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="23" font-weight="700">${xmlEsc(card.stat2)}</text>
  <rect x="800" y="378" width="328" height="96" rx="16" fill="#ffffff" fill-opacity="0.14" stroke="#ffffff" stroke-opacity="0.24"/>
  <text x="826" y="434" fill="#a7f3d0" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="23" font-weight="700">${xmlEsc(card.stat3)}</text>
  <text x="72" y="558" fill="#c7c2e8" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="22" font-weight="600">global-startup.org · Primary Citations · Honest Undisclosed Blanks</text>
</svg>`
  return new Response(svg,{headers:{
    ...textHeaders('image/svg+xml; charset=utf-8',3600),
    'Content-Security-Policy':"default-src 'none'; style-src 'none'; frame-ancestors 'none'"
  }})
}

export function renderCompanyBadge(company:{slug:string,name:string,origin?:string,checked?:string,inactiveListing?:unknown,currentListing?:unknown}|undefined):Response|null{
  if(!company||company.origin!=='curated'||company.inactiveListing||company.currentListing)return null
  const name=company.name.slice(0,36)
  const date=/^\d{4}-\d{2}-\d{2}$/.test(company.checked||'')?company.checked!:'verified'
  const right=`${name} · Source ${date}`
  const leftW=118
  const rightW=Math.max(150,Math.min(340,Math.round(right.length*7.4)+24))
  const totalW=leftW+rightW
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="28" viewBox="0 0 ${totalW} 28" role="img" aria-label="${xmlEsc('Global Startup Verified Profile: '+right)}">
  <rect width="${leftW}" height="28" rx="6" fill="#19182b"/>
  <rect x="${leftW-6}" width="${rightW+6}" height="28" rx="6" fill="#5835d4"/>
  <rect x="${leftW-6}" width="6" height="28" fill="#5835d4"/>
  <text x="12" y="18" fill="#ffffff" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="12" font-weight="700">Global Startup</text>
  <text x="${leftW+10}" y="18" fill="#ffffff" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="12" font-weight="600">${xmlEsc(right)}</text>
</svg>`
  return new Response(svg,{headers:{
    ...textHeaders('image/svg+xml; charset=utf-8',3600),
    'Content-Security-Policy':"default-src 'none'; style-src 'none'; frame-ancestors 'none'"
  }})
}
