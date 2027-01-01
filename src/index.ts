import {marketProfile} from './market-profile.ts'
import {marketDigest} from './market-digest.ts'
import {marketAgent} from './market-agent.ts'
import {runResearchQueue} from './market-run.ts'
import {competitorCheck} from './founder-competitors.ts'
import {decisionAlternatives} from './decision-alternatives.ts'
import {englishAlternatives,englishBrief,englishCompetitorCheck,englishFounderReport,englishScope} from './founder-en.ts'
import {founderGuide} from './founder-guide.ts'
import { founderResearch } from './founder.ts'
import { directory,manifest } from './directory.ts'
import {dailyResearch,cloudRead} from './cloud-cycle.ts'
import { extraCandidates } from './directory-advisor.ts'
import { publicSources } from './demand.ts'
import { health, operate, rss } from './operations.ts'
import { sourceNews } from './refresh.ts'
import { selectPool } from './scope.ts'
import { advise } from './advisor.ts'
import { acquisition,cases,updates } from './acquisition.ts'
import { sectorTrackKey, type SectorHubSlug } from './sector-hubs.ts'
import { renderLlmsTxt, renderLlmsFullTxt, renderOgCard, renderCompanyBadge } from './gtm-growth.ts'
import { marketGuide } from './market-guide.ts'
import { coverageGuide } from './coverage-guide.ts'
import { matchList,recordOutcomes } from './match.ts'
import { briefRoute,count,wake,audienceQuoteAllowed } from './briefs.ts'
import { catalog } from './store.ts'
import { reason, model } from './model.ts'
import { accountRoute } from './accounts.ts'
import { authorizeAnalysis, billingEnabled, billingRoute, webhook } from './billing.ts'
import { normalizeLocale, pickLocale, resolveLocale } from './locale.ts'

const json = (value:unknown, status=200, cache='no-store') => Response.json(value, {
  status,headers:{'Cache-Control':cache,'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}
})
const error = (message:string, status=400)=>json({error:message},status)
const localizedError = (req:Request, zh:string, en:string, status=400, bodyLocale?:unknown) =>
  error(pickLocale(resolveLocale(req,'zh',bodyLocale),zh,en),status)
async function read(request: Request,max=4096):Promise<Record<string,unknown>|null> {
  if (!/^application\/json\b/i.test(request.headers.get('Content-Type')||'') || !request.body) return null
  const reader=request.body.getReader()
  const decoder=new TextDecoder()
  let size=0,raw=''
  while(true) {
    const {done,value}=await reader.read()
    if(done) break
    size+=value.byteLength
    if(size>max) {await reader.cancel(); return null}
    raw+=decoder.decode(value,{stream:true})
  }
  try {
    const body=JSON.parse(raw+decoder.decode())
    return body && typeof body==='object' && !Array.isArray(body) ? body : null
  } catch {return null}
}

async function analyze(req:Request,env:Env,body:Record<string,unknown>,ctx:ExecutionContext) {
  const query=typeof body.query==='string'? body.query.trim():''
  if (query.length<2 || query.length>650) return localizedError(req,'请用 2 到 650 个字符描述想法。','Please describe your idea in 2 to 650 characters.',400,body.locale)
  const explicitLocale=normalizeLocale(body.locale)??normalizeLocale(new URL(req.url).searchParams.get('lang'))??normalizeLocale(req.headers.get('X-GS-Locale'))
  const queryLooksChinese=(query.match(/\p{Script=Han}/gu)?.length??0)>4 &&
    !/\b(?:we|our|build|building|who|how|what|for|startup|team|customers?|review|pilot)\b/i.test(query)
  const english=explicitLocale?explicitLocale==='en':(resolveLocale(req,'zh')==='en'&&!queryLooksChinese)
  const companies=await catalog(env.DB)
  const focus=typeof body.focus==='string'?body.focus:undefined
  if(focus){
    const target=companies.find(c=>c.slug===focus)
    if(!target)return localizedError(req,'未找到这家公司。','Company not found.',404,body.locale)
    if(target.inactiveListing)return localizedError(req,'来源目录将该公司标为 Inactive。可查看历史档案，暂不提供现行竞品分析。','This company is marked Inactive in its source directory. View its historical profile instead.',409,body.locale)
    if(target.currentListing)return localizedError(req,'公司已更名或调整业务，请按现行产品描述重新检索。','This company has renamed or pivoted. Search using its current product description.',409,body.locale)
  }
  companies.push(...await extraCandidates(env.DB,query,focus))
  const {pool:eligibleProfiles,scope}=selectPool(query,companies,focus)
  const rawBrief=advise(query,eligibleProfiles,focus)
  if (scope && rawBrief.matches.length===0) rawBrief.strategy.position='限定范围内暂时没有足够证据。尝试扩大项目或年份，再按同一买家、同一任务比较。'
  const rawFounder=await founderResearch(env.DB,query,rawBrief,eligibleProfiles,scope,body.basis)
  const brief=english?englishBrief(query,rawBrief):rawBrief
  if(english&&scope&&brief.matches.length===0){
    brief.strategy.position='Insufficient evidence within the selected cohort or year scope. Broaden the program or year filter and compare tools serving the same buyer and workflow.'
  }
  const founder=english?englishFounderReport(query,rawBrief,rawFounder,scope):rawFounder
  if(founder.discovery){
    const {basis,checks}=founder.discovery
    const note=english
      ?{synthetic:'AI synthetic personas',observed:'consented behavioral data',starting:'starting from scratch',unknown:''}[basis]
      :{synthetic:'AI 模拟画像',observed:'有授权行为数据',starting:'暂无数据',unknown:''}[basis]
    const proposed=english
      ?query+(note&&!/\bBasis:/i.test(query)?` Basis: ${note}.`:'')
      :query+(note?'。画像来源补充为'+note+'。':'')
    const trialOk=!english||(/\btrials?\b/i.test(proposed)&&/\binterviews?\b/i.test(proposed)&&/\b(?:activation|activated|paying|paid|payment|renewals?)\b/i.test(proposed))
    if(!scope&&trialOk&&checks.length===3&&new Set(checks.map(c=>c.source)).size===3&&proposed.length<=600&&audienceQuoteAllowed(proposed))
      founder.discovery.previewQuestion=proposed
  }
  // The report shows only follow-up questions in this state. Decide from
  // server-side research, never a caller-provided readiness or quota flag.
  const deep=body.localOnly!==true
  const clarify=deep&&!founder.context.ready&&!brief.subject
  const denied=await authorizeAnalysis(req,env,deep,clarify?'clarify':'attempt')
  if(denied)return denied
  if(clarify){
    founder.conclusion=(english?'No AI model was invoked and no deep-analysis quota was consumed. ':'本次未调用模型，未消耗深度分析额度。')+founder.conclusion
  }
  const eligible=!!env.AI && deep && !clarify
  // A conditional upsert serializes admission across all edge locations.
  if(req.headers.get('X-GS-Verification')!=='public-check'||eligible)await env.DB.prepare(`INSERT INTO daily(requests,no_match) VALUES (1,?)
    ON CONFLICT(day) DO UPDATE SET requests=requests+1,no_match=no_match+excluded.no_match`)
    .bind(brief.matches.length?0:1).run()
  const slot=eligible && await env.DB.prepare(`UPDATE daily SET attempts=attempts+1
    WHERE day=CURRENT_DATE AND (?=1 OR attempts<24) RETURNING attempts`).bind(+billingEnabled(env)).first()
  let plan=brief, engine='rules', fallback=clarify?'clarify':eligible?'quota':'local'
  if(slot) {
    try {
      plan=await reason(env.AI,query,brief,english,founder)
      engine=model
      fallback=''
    } catch (e) {
      fallback='unavailable'
      console.warn({event:'inference_fallback', stage:e instanceof SyntaxError?'json':e instanceof Error && ['Rejected field','No text','Bad plan','Unsafe field','Invalid report'].includes(e.message)?e.message:'model'})
    }
    if(engine===model) await env.DB.prepare('UPDATE daily SET generated=generated+1 WHERE day=CURRENT_DATE').run()
  }
  const rawBySlug=new Map(rawBrief.matches.map(m=>[m.company.slug,m.company]))
  const matches=plan.matches.map(m=>{
    const orig=rawBySlug.get(m.company.slug)??m.company
    return {...m,validation:english?englishCompetitorCheck(query,rawBrief,orig):competitorCheck(query,rawBrief,orig)}
  })
  // The entry label is a routing hint, never an identifier, lead or proof of purchase.
  // Only successful supplemental inference counts as a deep founder report.
  if(req.headers.get('X-GS-Verification')!=='public-check'&&ctx?.waitUntil){
    const hint=req.headers.get('X-GS-Entry')
    const source=hint==='founder-refunds'||hint==='founder-code-review'||hint==='founder-first-users'?hint:'founder-direct'
    if(!deep&&hint==='founder-recheck')ctx.waitUntil(count(env.DB,'founder-recheck','previews'))
    else if(!deep||clarify)ctx.waitUntil(count(env.DB,source,founder.context.ready?'previews':'insufficient'))
    else if(founder.aiUsed&&engine===model)ctx.waitUntil(count(env.DB,'founder-deep','previews'))
  }
  // Editorial workflow substitutes do not count as matches and cannot unlock a quote.
  const rawAlternatives=founder.context.ready&&!scope&&!focus?decisionAlternatives(query):[]
  const alternatives=english?englishAlternatives(rawAlternatives):rawAlternatives
  const localizedScope=english?englishScope(scope):scope
  return json({...plan, matches, founder, ...(alternatives.length?{alternatives}:{}), engine, fallback, ...(clarify?{clarification:founder.conclusion}:{}),
    ...(english?{locale:'en'}:{}), time:new Date().toISOString(), scope:localizedScope,count:eligibleProfiles.length})
}

async function route(req:Request,env:Env,ctx:ExecutionContext) {
  const url = new URL(req.url), get=req.method==='GET'
  // Only the bare home and this dedicated prefix are routed from the shared zone.
  const prefix='/venturescope'
  const scoped=url.pathname.startsWith(prefix+'/')
  const path=scoped?url.pathname.slice(prefix.length):url.pathname
  if(scoped&&!path.startsWith('/api/')){
    if(get || req.method==='HEAD'){
      const track=(label:string)=>{
        if(get&&req.headers.get('X-GS-Verification')!=='public-check')ctx.waitUntil(count(env.DB,label,'visits'))
      }
      // Only serve an existing path-scoped IndexNow verification asset. Never echo a request token.
      if(/^\/research\/[0-9a-f]{48}\.txt$/.test(path)){
        url.pathname=path
        return env.ASSETS.fetch(new Request(url,req))
      }
      if(['/research/trial-to-paid/','/trial-check.js','/trial-check.css','/trial-prompts.js'].includes(path)){
        url.pathname=path.endsWith('/')?'/trial-check':path
        return env.ASSETS.fetch(new Request(url,req))
      }
      if(/^\/gtm\/(?:desk\.css|(?:desk|directory|engine|offer|radar|lab|workspace|discovery|strategy|partner|adoption|governance|pilot|funnel|copy|evidence|buyer)\.js)$/.test(path)){
        url.pathname=path
        return env.ASSETS.fetch(new Request(url,req))
      }
      const founderSlug=/^\/research\/(founder-refunds|founder-code-review|first-users)\/$/.exec(path)?.[1]
      if(founderSlug){
        const page=founderGuide(founderSlug)
        if(page){track(founderSlug==='first-users'?'founder-first-users':founderSlug);return page}
      }
      if(path==='/research/code-review-evaluation/'){
        track('guide-coding')
        return marketGuide()
      }
      if(path==='/research/startup-data-evaluation/'){
        track('guide-coverage')
        return coverageGuide()
      }
      if(['/research/competitor-pricing/','/pricing-comparison.js','/pricing-comparison.css'].includes(path)){
        const guide=path==='/research/competitor-pricing/'
        if(guide)track('guide-market')
        url.pathname=guide?'/pricing-comparison':path
        return env.ASSETS.fetch(new Request(url,req))
      }
      if(['/pilot','/pilot.html','/pilot.js','/pilot.css','/pilot-score.js','/trial-import.js','/outcome-form.js'].includes(path)){
        if(path==='/pilot'||path==='/pilot.html'){
          track('pilot')
          url.pathname='/pilot'
        }else url.pathname=path
        return env.ASSETS.fetch(new Request(url,req))
      }
      if(['/match','/match.html','/match.js','/match.css','/shortlist.js','/list-file.js','/handoff.js','/recheck.js','/recheck.css','/trial.js','/brief-example.js','/brief-provenance.js','/brief-example.css','/launch-brief.js','/launch-brief.css'].includes(path)){
        if(path==='/match'||path==='/match.html'){
          track('match')
          if(url.searchParams.get('from')==='coverage')track('coverage-match')
        }
        url.pathname=path==='/match.html'?'/match':path
        return env.ASSETS.fetch(new Request(url,req))
      }
      // GEO / AI Crawler index & branded Open Graph social cards & verified citation badges
      if(path==='/llms.txt'){track('llms-txt');return renderLlmsTxt()}
      if(path==='/llms-full.txt'){track('llms-full');return renderLlmsFullTxt()}
      const ogMatch=/^\/og\/([a-z0-9-]+)\.svg$/.exec(path)
      if(ogMatch){
        const card=renderOgCard(ogMatch[1])
        return card??localizedError(req,'找不到该资源。','Resource not found.',404)
      }
      const badgeMatch=/^\/badge\/([a-z0-9-]+)\.svg$/.exec(path)
      if(badgeMatch){
        if(!env.DB)return localizedError(req,'找不到该资源。','Resource not found.',404)
        const company=(await catalog(env.DB)).find(c=>c.slug===badgeMatch[1])
        const badge=renderCompanyBadge(company)
        if(badge)track('company-badge')
        return badge??localizedError(req,'找不到该资源。','Resource not found.',404)
      }
      if(path==='/updates'||path==='/updates.xml'){
        const items=await sourceNews(env.DB)
        if(path==='/updates.xml')return rss(items)
        track('updates')
        return updates(items,url.searchParams.get('lang')==='en')
      }
      const page=acquisition(path==='/sitemap.xml'?'/research/sitemap.xml':path,url.searchParams.get('lang')==='en')
      if(page){
        const slug=path.slice('/research/'.length)
        if(slug==='launch/')track('launch')
        else if(slug==='benchmarks.json')track('benchmarks-json')
        else if(slug==='yc-a16z-2027-benchmarks/')track('guide-benchmarks')
        else if(slug==='ai-procurement-roi/')track('guide-roi')
        else if(slug==='vc-diligence-workflow/')track('guide-vc')
        else if(Object.hasOwn(sectorTrackKey,slug))track(sectorTrackKey[slug as SectorHubSlug])
        if(path==='/research/' || Object.hasOwn(cases,slug))track(slug||'directory')
        return page
      }
    }
    if(/^\/depth\/(?:index|[0-7][0-9a-f])\.json$/.test(path)){
      url.pathname=path
      return env.ASSETS.fetch(new Request(url,req))
    }
    if(!['/lang.js','/founder-resume.js','/founder-guide.css','/decisions.js','/decisions.css','/decision-store.js','/decision-forms.js','/decision-forms.css','/decision-export.js','/decision-diff.js','/decision-interview.js','/decision-engine.js','/founder.js','/founder.css','/founder-export.js','/catalog.css','/catalog.js','/catalog-notice.txt','/buyer','/buyer.html','/buyer.js','/buyer.css','/app.js','/briefs.js','/briefs.css','/art.js','/land.js','/compare.js','/intelligence.js','/intelligence.css','/membership.js','/membership.css','/style.css','/icons.svg','/logo.svg','/lucide-license.txt'].includes(path))
      return localizedError(req,'找不到该资源。','Resource not found.',404)
    url.pathname=path==='/buyer.html'?'/buyer':path
    return env.ASSETS.fetch(new Request(url,req))
  }
  if(path==='/api/billing/webhook'){
    const received=await webhook(req,env)
    if(received.ok)wake(env,ctx)
    return received
  }
  const auth=path.startsWith('/api/auth/')
  const limit=get?env.READ_LIMIT:auth?env.AUTH_LIMIT:env.WRITE_LIMIT
  const {success}=await limit.limit({key:req.headers.get('cf-connecting-ip')||'local'})
  if (!success) return localizedError(req,'请求较多，请稍等一分钟再试。','Too many requests. Please wait a minute and try again.',429)
  if(path==='/api/match'){
    if(req.method!=='POST')return error('Use POST.',405)
    if(req.headers.get('Origin')!==url.origin)return error('Open this tool on the same site.',403)
    return matchList(env.DB,await read(req,36000),req.headers.get('X-GS-Verification')==='public-check'?undefined:
      totals=>ctx.waitUntil(recordOutcomes(env.DB,totals).catch(()=>console.warn({event:'counter_failed'}))))
  }
  if(get && path==='/api/market-digest')return marketDigest(env.DB,url)
  if(path==='/api/market-profile')return marketProfile(req,env,get?{}:await read(req,8192))
  if(path==='/api/market-agent')return marketAgent(req,env,get?{}:await read(req,4096))
  if(get && path==='/api/research-sources')return json(await publicSources(env.DB),200,'public, max-age=300')
  if(get && (path==='/api/directory'||(path==='/api/companies'&&url.searchParams.has('group'))))return directory(env.DB,url)
  if(get && path==='/api/daily-research')return cloudRead(env.DB,url)
  if(get && path==='/api/operations')return json(await health(env.DB),200,'public, max-age=60')
  if(path==='/api/briefs' || path==='/api/briefs/preview'||path==='/api/briefs/outcome'||path==='/api/briefs/recheck'){
    const input=get?{}:await read(req)
    return input?briefRoute(req,env,ctx,path,input):localizedError(req,'请输入有效内容。','Please enter valid input.')
  }
  if(path==='/api/account' || auth || path.startsWith('/api/billing/')) {
    const input=get?{}:await read(req,auth?16384:4096)
    if(!input)return localizedError(req,'请输入有效内容。','Please enter valid input.')
    if(auth)return (await accountRoute(req,env,path,input))??localizedError(req,'找不到该接口。','Endpoint not found.',404)
    return billingRoute(req,env,path,input)
  }
  if (get && path==='/api/health') {
    const stats=await env.DB.prepare(`SELECT count(*) AS companies, sum(origin='curated') AS curated,
      count(funding) AS rounds, (SELECT COUNT(*) FROM memberships) AS memberships,
      (SELECT count(distinct domain) FROM memberships) AS alumni,
      (SELECT count(DISTINCT program) FROM memberships) AS programs,
      (SELECT count(*) FROM incubator_reviews) AS reviews,
      (SELECT count(DISTINCT domain) FROM company_facts WHERE kind='team') AS teams,
      (SELECT count(DISTINCT domain) FROM company_facts WHERE kind='valuation') AS valuations,
      (SELECT count(*) FROM suggested_peers WHERE matches<>'[]') AS peerProfiles,
      (SELECT count(*) FROM incubator_leads) AS leads, (SELECT count(*) FROM events) AS events, max(checked) AS checked FROM companies`).first()
    const sync=await env.DB.prepare('SELECT finished,state,seen,added FROM syncs ORDER BY id DESC LIMIT 1').first()
    const ok=!!stats?.companies
    const full=await manifest(env.DB)
    return json({ok,...stats,directory:full,sync,modelBound:!!env.AI},ok?200:503)
  }
  if(get && path==='/api/incubators') {
    const leads=(await env.DB.prepare('SELECT * FROM incubator_leads ORDER BY country,name').all()).results
    const rows=(await env.DB.prepare('SELECT * FROM incubator_reviews ORDER BY id').all<{programs:string}>()).results
    const reviews=rows.map(r=>({...r,programs:JSON.parse(r.programs)}))
    return json({leads,reviews},200,'public, max-age=120')
  }
  if(get && path==='/api/companies') {
    // Share only the public directory across reads, never prompts or contacts.
    const key=new Request(new URL('/venturescope/api/companies-v8',url))
    const cache=caches.default
    const hit=await cache.match(key)
    if(hit) return hit
    const response=json({companies:await catalog(env.DB)},200,'public, max-age=120')
    ctx.waitUntil(cache.put(key,response.clone()).catch(()=>console.warn({event:'cache_skipped'})))
    return response
  }
  if (get || !['/api/analyze','/api/interest','/api/feedback'].includes(path)) return localizedError(req,'找不到该接口。','Endpoint not found.',404)
  if (req.method!=='POST' && !(path==='/api/interest' && req.method==='DELETE')) return localizedError(req,'不支持这种操作。','Method not allowed.',405)
  const origin=req.headers.get('Origin')
  if(origin && origin!==url.origin) return localizedError(req,'请在本站操作。','Please submit from this site.',403)
  const body=await read(req)
  if(!body) return localizedError(req,'请输入有效内容。','Please enter valid input.')
  if(path==='/api/analyze') return analyze(req,env,body,ctx)
  if(path==='/api/feedback') {
    if(typeof body.helpful!=='boolean') return localizedError(req,'请提交有效评价。','Please submit valid feedback.')
    await env.DB.prepare(`INSERT INTO daily(helpful,poor) VALUES (?,?)
      ON CONFLICT(day) DO UPDATE SET helpful=helpful+excluded.helpful,poor=poor+excluded.poor`)
      .bind(+body.helpful,+!body.helpful).run()
    return json({ok:true})
  }
  if(req.method==='DELETE') {
    if(typeof body.receipt!=='string' || !/^[0-9a-f-]{36}$/.test(body.receipt)) return localizedError(req,'无效凭证。','Invalid receipt.')
    await env.DB.prepare('DELETE FROM interests WHERE receipt=?').bind(body.receipt).run()
    return json({ok:true})
  }
  return localizedError(req,'试点登记已结束，请前往账户与订阅。','Pilot registration has closed. Visit Account & Plans instead.',410)
}

export default {
  async fetch(req,env,ctx) {
    try {return await route(req,env,ctx)}
    catch {console.error({event:'request_failed'});return localizedError(req,'暂时无法完成请求，请稍后重试。','Unable to complete the request right now. Please try again shortly.',503)}
  },
  async scheduled(controller,env) {
    await operate(env,controller)
    if(controller.cron.startsWith('2,7,12,')){
      try{await dailyResearch(env.DB,Math.floor(controller.scheduledTime/1000))}
      catch{console.error({event:'directory_cycle_failed'})}
      await runResearchQueue(env.DB,Math.floor(controller.scheduledTime/1000))
    }
  }
} satisfies ExportedHandler<Env>
