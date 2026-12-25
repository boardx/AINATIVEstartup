import { publicSources } from './demand.ts'
import { health, operate, rss } from './operations.ts'
import { sourceNews } from './refresh.ts'
import { selectPool } from './scope.ts'
import { advise } from './advisor.ts'
import { acquisition,cases,updates } from './acquisition.ts'
import { briefRoute,count,wake } from './briefs.ts'
import { catalog } from './store.ts'
import { reason, model } from './model.ts'
import { accountRoute } from './accounts.ts'
import { authorizeAnalysis, billingEnabled, billingRoute, webhook } from './billing.ts'

const json = (value:unknown, status=200, cache='no-store') => Response.json(value, {
  status,headers:{'Cache-Control':cache,'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}
})
const error = (message:string, status=400)=>json({error:message},status)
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

async function analyze(req:Request,env:Env,body:Record<string,unknown>) {
  const query=typeof body.query==='string'? body.query.trim():''
  if (query.length<2 || query.length>650) return error('请用 2 到 650 个字符描述想法。')
  const companies=await catalog(env.DB)
  const focus=typeof body.focus==='string'?body.focus:undefined
  if(focus && !companies.some(c=>c.slug===focus)) return error('未找到这家公司。',404)
  const denied=await authorizeAnalysis(req,env,body.localOnly!==true)
  if(denied)return denied
  const {pool:eligibleProfiles,scope}=selectPool(query,companies,focus)
  const brief=advise(query,eligibleProfiles,focus)
  if (scope && brief.matches.length===0) brief.strategy.position='限定范围内暂时没有足够证据。尝试扩大项目或年份，再按同一买家、同一任务比较。'
  const eligible=!!env.AI && body.localOnly!==true
  // A conditional upsert serializes admission across all edge locations.
  await env.DB.prepare(`INSERT INTO daily(requests,no_match) VALUES (1,?)
    ON CONFLICT(day) DO UPDATE SET requests=requests+1,no_match=no_match+excluded.no_match`)
    .bind(brief.matches.length?0:1).run()
  const slot=eligible && await env.DB.prepare(`UPDATE daily SET attempts=attempts+1
    WHERE day=CURRENT_DATE AND (?=1 OR attempts<24) RETURNING attempts`).bind(+billingEnabled(env)).first()
  let plan=brief, engine='rules', fallback=eligible?'quota':'local'
  if(slot) {
    try {
      plan=await reason(env.AI,query,brief)
      engine=model
      fallback=''
    } catch (e) {
      fallback='unavailable'
      console.warn({event:'inference_fallback', stage:e instanceof SyntaxError?'json':e instanceof Error && ['Rejected field','No text','Bad plan'].includes(e.message)?e.message:'model'})
    }
    if(engine===model) await env.DB.prepare('UPDATE daily SET generated=generated+1 WHERE day=CURRENT_DATE').run()
  }
  return json({...plan, engine, fallback, time:new Date().toISOString(), scope,count:eligibleProfiles.length})
}

async function route(req:Request,env:Env,ctx:ExecutionContext) {
  const url = new URL(req.url), get=req.method==='GET'
  // Only the bare home and this dedicated prefix are routed from the shared zone.
  const prefix='/venturescope'
  const scoped=url.pathname.startsWith(prefix+'/')
  const path=scoped?url.pathname.slice(prefix.length):url.pathname
  if(scoped&&!path.startsWith('/api/')){
    if(get || req.method==='HEAD'){
      if(path==='/updates'||path==='/updates.xml'){
        const items=await sourceNews(env.DB)
        if(path==='/updates.xml')return rss(items)
        if(get)ctx.waitUntil(count(env.DB,'updates','visits'))
        return updates(items)
      }
      const page=acquisition(path==='/sitemap.xml'?'/research/sitemap.xml':path)
      if(page){
        const slug=path.slice('/research/'.length)
        if(get && (path==='/research/' || Object.hasOwn(cases,slug)))ctx.waitUntil(count(env.DB,slug||'directory','visits'))
        return page
      }
    }
    if(!['/buyer','/buyer.html','/buyer.js','/buyer.css','/app.js','/briefs.js','/briefs.css','/art.js','/land.js','/compare.js','/intelligence.js','/intelligence.css','/membership.js','/membership.css','/style.css','/icons.svg','/logo.svg','/lucide-license.txt'].includes(path))
      return error('找不到该资源。',404)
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
  if (!success) return error('请求较多，请稍等一分钟再试。',429)
  if(get && path==='/api/research-sources')return json(await publicSources(env.DB),200,'public, max-age=300')
  if(get && path==='/api/operations')return json(await health(env.DB),200,'public, max-age=60')
  if(path==='/api/briefs' || path==='/api/briefs/preview'){
    const input=get?{}:await read(req)
    return input?briefRoute(req,env,ctx,path,input):error('请输入有效内容。')
  }
  if(path==='/api/account' || auth || path.startsWith('/api/billing/')) {
    const input=get?{}:await read(req,auth?16384:4096)
    if(!input)return error('请输入有效内容。')
    if(auth)return (await accountRoute(req,env,path,input))??error('找不到该接口。',404)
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
    return json({ok,...stats,sync,modelBound:!!env.AI},ok?200:503)
  }
  if(get && path==='/api/incubators') {
    const leads=(await env.DB.prepare('SELECT * FROM incubator_leads ORDER BY country,name').all()).results
    const rows=(await env.DB.prepare('SELECT * FROM incubator_reviews ORDER BY id').all<{programs:string}>()).results
    const reviews=rows.map(r=>({...r,programs:JSON.parse(r.programs)}))
    return json({leads,reviews},200,'public, max-age=120')
  }
  if(get && path==='/api/companies') {
    // Share only the public directory across reads, never prompts or contacts.
    const key=new Request(new URL('/venturescope/api/companies-v3',url))
    const cache=caches.default
    const hit=await cache.match(key)
    if(hit) return hit
    const response=json({companies:await catalog(env.DB)},200,'public, max-age=120')
    ctx.waitUntil(cache.put(key,response.clone()).catch(()=>console.warn({event:'cache_skipped'})))
    return response
  }
  if (get || !['/api/analyze','/api/interest','/api/feedback'].includes(path)) return error('找不到该接口。',404)
  if (req.method!=='POST' && !(path==='/api/interest' && req.method==='DELETE')) return error('不支持这种操作。',405)
  const origin=req.headers.get('Origin')
  if(origin && origin!==url.origin) return error('请在本站操作。',403)
  const body=await read(req)
  if(!body) return error('请输入有效内容。')
  if(path==='/api/analyze') return analyze(req,env,body)
  if(path==='/api/feedback') {
    if(typeof body.helpful!=='boolean') return error('请提交有效评价。')
    await env.DB.prepare(`INSERT INTO daily(helpful,poor) VALUES (?,?)
      ON CONFLICT(day) DO UPDATE SET helpful=helpful+excluded.helpful,poor=poor+excluded.poor`)
      .bind(+body.helpful,+!body.helpful).run()
    return json({ok:true})
  }
  if(req.method==='DELETE') {
    if(typeof body.receipt!=='string' || !/^[0-9a-f-]{36}$/.test(body.receipt)) return error('无效凭证。')
    await env.DB.prepare('DELETE FROM interests WHERE receipt=?').bind(body.receipt).run()
    return json({ok:true})
  }
  return error('试点登记已结束，请前往账户与订阅。',410)
}

export default {
  async fetch(req,env,ctx) {
    try {return await route(req,env,ctx)}
    catch {console.error({event:'request_failed'});return error('暂时无法完成请求，请稍后重试。',503)}
  },
  async scheduled(controller,env) {
    await operate(env,controller)
  }
} satisfies ExportedHandler<Env>
