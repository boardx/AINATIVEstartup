// A question or a tender is a discovery signal only. No message is sent by this Worker.
// No scraped content is placed in prompts, customer records or the public feed.
import { demandSources } from './requests.ts'
import { procurementSources } from './procurement.ts'

export type Signal={url:string,title:string,excerpt:string,date:number,deadline?:number,procurementId?:string,closed?:boolean}
type Sources=Record<string,(now:number)=>Promise<Signal[]>>
const sources:Sources={...demandSources,...procurementSources}
const day=86400
const topics=[
  ['contracts',/\b(legaltech|contract (?:review|intelligence|analysis|lifecycle)|legal ai|ai (?:contract|legal)|legalon|luminance)\b/i],
  ['coding',/\b(code reviews?|pull request review|review bot|coderabbit|greptile|codeant)\b/i],
  ['refunds',/\b(shopify|gorgias|returns automation|refund automation|e-?commerce (?:support|returns)|customer service automation|ai customer support)\b/i],
  // Include investment data subscriptions and explicit tool comparisons. Avoid
  // portfolio administration and personal-finance trackers in this new branch.
  ['research',/^(?!.*\b(?:real estate|pensions?|personal finance|crypto(?:currency)?)\b).*\b(?:investment[ -]tracking (?:databases?|datasets?|apis?)|(?:private (?:markets?|equity|investment)|venture (?:capital|funding)|start[ -]?up funding) (?:data|databases?|datasets?))\b/i],
  ['market',/\bai (?:tools?|software) (?:comparison|evaluation|selection|shortlist)\b/i],
  ['research',/\b(start-?up (?:databases?|scouting|intelligence|data|discovery)|private (?:company|market) data|venture (?:capital )?(?:data|sourcing)|technology (?:scouting|landscape|horizon scanning)|innovation scouting|deal sourcing|ai (?:startup|vendor)s?)\b/i],
  ['market',/\b(competit(?:ive|or) (?:landscape|intelligence|analys[ie]s|research|mapping|monitoring)|competitor(?:s)? (?:data|tracking)|market (?:map(?:ping)?|landscape|intelligence platform)|vendor (?:evaluation|shortlist|selection)|build (?:or|v[.]?s[.]?) buy)\b/i]
] as const

// Reject invalid metadata before it can change the state of an older notice.
function reference(row:Signal,now:number){
  if(!Number.isSafeInteger(row.date)||row.date>now||row.date<=now-30*day||
    row.deadline!==undefined&&!Number.isSafeInteger(row.deadline))return null
  let link:URL
  try{link=new URL(row.url)}catch{return null}
  if(link.protocol!=='https:'||link.username||link.password||link.port||link.href.length>280||
    link.origin+link.pathname+link.search!==row.url)return null
  if(link.hostname==='news.ycombinator.com'&&/^\/item\?id=\d{1,12}$/.test(link.pathname+link.search)){
    if(row.deadline!==undefined||row.procurementId!==undefined||row.closed||row.date<=now-14*day)return null
    return {url:link.href,id:null,procurement:false}
  }
  if(link.search||!(
    link.hostname==='www.find-tender.service.gov.uk'&&/^\/Notice\/\d{6}-20\d{2}$/.test(link.pathname)||
    link.hostname==='www.contractsfinder.service.gov.uk'&&/^\/Notice\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(link.pathname)
  ))return null
  if(row.procurementId!==undefined&&!/^ocds-[a-z0-9]{6}-[a-z0-9_-]{1,96}$/i.test(row.procurementId))return null
  return {url:link.href,id:row.procurementId?.toLowerCase()??null,procurement:true}
}

// An estimated future award date or an extension is not evidence of closure.
const ended=/\b(?:award(?:ed)? notice|notice of (?:award|withdrawal|cancell?ation)|(?:contract|tender|lot|has been|was|already) awarded|closed tender|(?:tender|bidding|submissions?|competition) (?:has |is )?closed|deadline (?:has )?(?:passed|expired)|withdrawn|cancell?ed|cancell?ation notice|no longer (?:open|accepting)|procurement termination)\b/i
const unsuitable=/\b(?:show hn|launch hn|hiring|job opening|we sell|no (?:vendors?|sales|pitches|marketing|software|subscriptions?|saas))\b/i
const introduction=/\b(?:my startup|i (?:built|made|launched)|we (?:built|launched))\b/i
// An HN poster describing their own work can still be asking for a decision.
// Do not let a pitch, a job, or a withdrawn request through either HN branch.
const nonBuyer=[
  /\b(?:tell hn|jobs?|vacanc(?:y|ies)|recruit(?:ing|er)?|open roles?|join (?:us|our team)|send (?:your )?(?:cv|resume)|co[- ]?founder wanted)\b/i,
  /\b(?:looking for|seeking|need|want to hire)\s+(?:an? |our )?(?:[a-z-]+ ){0,3}(?:co[- ]?founder|marketer|engineer|intern|employee|sales rep|head of growth)\b/i,
  /\b(?:i|we)\s+(?:offer|provide|help (?:founders|teams|startups|ai startups)|can help you)\b|\b(?:try (?:my|our|it)|check out|sign up|join (?:our|the) waitlist|book a demo|free trial|promo code|drop your (?:link|startup)|subscribe to|dm me for|wrote (?:a|this) (?:guide|post|tutorial))\b/i,
  /\b(?:(?:not|no longer) (?:looking|seeking|asking|interested|need)|(?:don['’ ]t|do not) (?:want|need) (?:advice|help)|already (?:found|picked|chose|hired)|(?:request|position) (?:closed|filled))\b/i
]
const aiProduct=/\b(?:ai|genai|llms?|generative ai|machine learning|language models?)\b/i
const maker=/\b(?:(?:i|we)\b.{0,32}\b(?:building|developing|built|founded|launched|run|running|working on|(?:co[- ]?)?founders?)|(?:my|our)\s+(?:[\w-]+ ){0,4}(?:start[- ]?up|company|product|tool|service|app|agent|platform|saas|assistant|business))\b/i
const strategy=[
  // Only inside a maker's explicit AI product question. A discussion of
  // poor conversion or ICP is never permission to contact the author.
  /\b(?:which (?:trial users?|users?|customers?|buyers?|prospects?) (?:should|could|do|would) (?:i|we) interview|who (?:should|could|do|would) (?:i|we) interview first|(?:find|define|narrow down|validate|choose|identify) (?:our |my |the |an? )?(?:ideal customer profile|icp|beachhead market))\b/i,
  /\b(?:convert (?:our |my |more )?(?:free |trial |beta )?(?:users?|trials?) (?:to|into) (?:paid|paying)|(?:improve|fix|increase) (?:our |my )?(?:trial[- ]to[- ]paid|free[- ]to[- ]paid) conversion)\b/i,
  /\b(?:go[- ]to[- ]market|gtm|market[- ]entry|distribution (?:strategy|channels?)|distribute (?:[\w-]+ ){0,4}(?:products?|apps?|tools?|assistants?|agents?|saas)|first (?:\d+ )?(?:paying )?(?:customers?|users?))\b/i,
  /\b(?:target (?:market|audience|segment)|wrong audience|(?:which|what) (?:market|niche|vertical|customer segment|audience) (?:should|do|would|to|first)|enter (?:[\w-]+ ){0,3}market)\b/i,
  /\b(?:positioning|position (?:my|our|the|this)|differentiat(?:e|ion)|competitive (?:landscape|analysis|positioning|research)|competitor (?:research|analysis|mapping))\b/i,
  /\b(?:(?:identify|compare|map|mapping|assess|evaluate|find) (?:our |my |the )?(?:direct )?competitors?|who (?:are|else are) (?:our|my) competitors)\b/i,
  /\b(?:(?:tech(?:nical|nology)?|product|model|ai) (?:roadmap|strategy|direction|architecture|stack)|build (?:or|vs\.?) buy)\b/i
]
const options=[
  /\bfine[- ]?tun(?:e|ing)\b/i,/\b(?:rag|retrieval[- ]augmented generation)\b/i,
  /\b(?:self[- ]host(?:ing|ed)?|open[- ]source (?:models?|llms?))\b/i,
  /\b(?:hosted|managed|proprietary) (?:models?|apis?|llms?)\b/i,/\bon[- ]device models?\b/i
]
const question=/\b(?:(?:how|what|which|who|where|why|should|would|can|could|did|do|does|is|are)\b[^.!?]{0,160}\?|(?:how (?:to|can|should|do|would)|should (?:i|we)|any (?:tips|advice|feedback)|tips (?:for|on|to)|(?:advice|feedback|recommendations?) (?:for|on|about)|need (?:help|advice|an?|feedback)|looking for|seeking|can anyone)\b)/i
function founderQuestion(row:Signal){
  // Keep the title and body separate. Clipping at the provider can turn
  // HTML-encoded contractions into "I m" or "we re".
  const parts=[row.title.slice(0,200),row.excerpt.slice(0,400)]
    .flatMap(s=>s.replace(/['’]/g,' ').replace(/\bvs\./gi,'vs').replace(/\s+/g,' ').match(/[^.!?]+[.!?]?/g)??[])
  if(!parts.some(s=>aiProduct.test(s)&&maker.test(s)))return false
  return parts.some(s=>{
    if(question.test(s)&&strategy.some(re=>re.test(s)))return true
    return (question.test(s)||s.endsWith('?'))&&/\b(?:compare|vs|versus|or|between|instead of|rather than)\b/i.test(s)&&
      options.filter(re=>re.test(s)).length>=2
  })
}
const servicesOnly=/\b(?:(?:training|consultancy|consulting|implementation|advisory) (?:services )?only|(?:mandatory|required) (?:on[- ]site|in[- ]person) (?:training|delivery|meetings?)|(?:on[- ]site|in[- ]person) (?:training|delivery|meetings?) (?:is |are )?(?:mandatory|required)|(?:shopify|e-?commerce) (?:store |website )?(?:design|development|migration))\b/i
function screen(row:Signal,now:number){
  const ref=reference(row,now)
  if(!ref)return null
  const {url,id,procurement}=ref
  const retired={url,id,date:row.date,deadline:0,closed:true,item:null}
  if(row.closed||row.deadline!==undefined&&row.deadline<=now)return procurement?retired:null
  const text=(row.title.slice(0,200)+' '+row.excerpt.slice(0,400)).replace(/\s+/g,' ')
  if(ended.test(text)||/^\s*(?:contract award|awarded)(?:\s*[:-]|\s+(?:for|of|to)\b|\s*$)/i.test(row.title))
    return procurement?retired:null
  if(procurement&&row.deadline===undefined)return null
  const item=candidate(row,now,text,procurement,url)
  return {url,id,date:row.date,deadline:row.deadline??null,closed:false,item}
}
function candidate(row:Signal,now:number,text:string,procurement:boolean,url:string){
  if(unsuitable.test(text)||servicesOnly.test(text)||!procurement&&nonBuyer.some(re=>re.test(text)))return null
  const founder=!procurement&&founderQuestion(row)
  if(!founder&&introduction.test(text))return null
  // "AI startup" describes a poster as often as a research subject. Keep
  // explicit startup data/discovery requests and procurement topics intact.
  const subject=procurement?text:text.replace(/\bai (?=startups?\b)/gi,'')
  const topic=founder?'market':topics.find(([,re])=>re.test(subject))?.[0]
  if(!topic)return null
  const request=procurement||/\b(seeking|looking (?:for|to)|in search of|need (?:help|a|an|to)|any(?:one)? (?:recommend|tried|using)|how (?:are|do|can) you|what (?:do you|are you|is the best)|evaluating|shortlisting|recommendations?|request for (?:proposal|information|quotation)|rfi|rfp|invites? (?:bids?|tenders?|vendors?))\b/i.test(text)
  if(!founder&&!request)return null
  const channel=Number(procurement&&/\b((?:email|send|submit) (?:me|us|your|an?|proposals?|responses?|bids?|at|to)|vendors? (?:can|may|please)|reach out (?:to|at)|invite (?:vendors?|proposals?))\b/i.test(text))
  const urgency=Number(/\b(?:by next|this month|this quarter|budget|paying|purchase|paid|procure|procurement|deadline|tender)\b/i.test(text))
  const score=20+channel*25+urgency*15+Number(procurement)*10+Number(now-row.date<7*day)*10+
    Number(['research','market'].includes(topic))*10
  return {url,topic,score,channel,date:row.date,deadline:row.deadline??null,
    expires:Math.min(row.deadline??Infinity,row.date+(procurement?30:14)*day)}
}
export function classify(row:Signal,now:number){
  return screen(row,now)?.item??null
}

type Revision={url:string,id:string|null,date:number,deadline:number|null}
type Stored=Revision&{observed:number}
// Zero denotes a retired listing. On a tie retain the more conservative
// deadline, then break ties consistently regardless of page order.
function newer(a:Revision,b:Revision){
  return a.date!==b.date?a.date>b.date:a.deadline!==b.deadline?
    (a.deadline??Infinity)<(b.deadline??Infinity):a.url>=b.url
}
async function reconcile(db:D1Database,raw:Signal[],now:number){
  const reports=raw.slice(0,200).map(row=>screen(row,now)).filter(r=>r!==null)
  // A URL first seen before the migration may now have an OCID. Resolve the
  // alias before collapsing releases so the original first_seen is preserved.
  const ids=new Map(reports.filter(r=>r.id).map(r=>[r.url,r.id]))
  const prior=reports.length?(await db.prepare(`SELECT url,procurement_id AS id,published AS date,deadline,observed
    FROM demand_signals WHERE url IN (SELECT value FROM json_each(?))
    OR procurement_id IN (SELECT value FROM json_each(?))`)
    .bind(JSON.stringify(reports.map(r=>r.url)),JSON.stringify([...ids.values()])).all<Stored>()).results:[]
  for(const row of prior)if(row.id)ids.set(row.url,row.id)
  const known=new Map<string,Stored>()
  for(const row of prior){
    const key=row.id??ids.get(row.url)??row.url,old=known.get(key)
    if(!old||newer(row,old))known.set(key,row)
  }
  const latest=new Map<string,typeof reports[number]>()
  for(const r of reports){
    const id=ids.get(r.url)??null
    if(r.id&&id!==r.id)continue
    const key=id??r.url,current=latest.get(key)??known.get(key)
    if(!current||newer(r,current))latest.set(key,{...r,id})
  }
  const candidates=[...latest.values()].filter(r=>!r.closed).length
  const updates=[]
  for(const [key,r] of latest){
    const old=known.get(key)
    // Never store unrelated titles. A revised scope can invalidate an earlier match.
    if(!r.item&&!r.closed&&(!old||r.deadline===null))continue
    const item=r.item??{url:r.url,date:r.date,deadline:0,topic:'',expires:0,score:0,channel:0}
    updates.push({...item,id:r.id,observed:old?.observed||(r.item?now:0)})
  }
  // New imports have a budget. A closure or revision to an existing listing
  // must still take effect if this scan has many higher-scored candidates.
  let fresh=0
  const rows=updates.sort((a,b)=>b.score-a.score)
    .filter(r=>!r.expires||known.has(r.id??r.url)||fresh++<40)
  const legacy=prior.filter(r=>!r.id&&latest.has(ids.get(r.url)??'')).map(r=>r.url)
  return {rows,legacy,candidates,relevant:rows.filter(r=>r.expires>now).length}
}

// Never compete with billing jobs for an unbounded number of requests. Schedule
// at most one call per provider per cycle. Failures back off independently.
export async function scanDemand(db:D1Database,now:number,providers:Sources=sources){
  const configured=Object.keys(providers)
  if(!configured.length)return
  const checks=(await db.prepare('SELECT source,next_run,lease_until,failures FROM demand_checks').all<
    {source:string,next_run:number,lease_until:number,failures:number}>()).results
  const source=configured.find(name=>{
    const row=checks.find(r=>r.source===name)
    return !row||row.next_run<=now&&row.lease_until<=now
  })
  if(!source)return
  const token=crypto.randomUUID()
  const held=await db.prepare(`INSERT INTO demand_checks(source,next_run,lease_until,lease,attempted)
    VALUES(?,0,?,?,?) ON CONFLICT(source) DO UPDATE SET lease_until=excluded.lease_until,lease=excluded.lease,attempted=excluded.attempted
    WHERE next_run<=? AND lease_until<=? RETURNING failures`).bind(source,now+180,token,now,now,now).first<{failures:number}>()
  if(!held)return
  try{
    const raw=await providers[source](now)
    const {rows,legacy,candidates,relevant}=await reconcile(db,raw,now)
    await db.batch([
      // Keep an expired procurement privately for the remainder of its 30-day
      // input window. Otherwise an older page could bring it back to life.
      db.prepare(`DELETE FROM demand_signals WHERE expires<=? AND (deadline IS NULL OR published<=?)`).bind(now,now-30*day),
      db.prepare(`DELETE FROM demand_history WHERE day<date('now','-90 days')`),
      db.prepare(`DELETE FROM demand_signals WHERE procurement_id IS NULL AND url IN (SELECT value FROM json_each(?))
        AND EXISTS (SELECT 1 FROM demand_checks WHERE source=? AND lease=?)`).bind(JSON.stringify(legacy),source,token),
      db.prepare(`INSERT INTO demand_signals(url,source,topic,published,observed,expires,score,channel_hint,deadline,procurement_id)
        SELECT json_extract(value,'$.url'),?,json_extract(value,'$.topic'),json_extract(value,'$.date'),json_extract(value,'$.observed'),
          json_extract(value,'$.expires'),json_extract(value,'$.score'),json_extract(value,'$.channel'),
          json_extract(value,'$.deadline'),json_extract(value,'$.id')
        FROM json_each(?) WHERE EXISTS (SELECT 1 FROM demand_checks WHERE source=? AND lease=?)
        ON CONFLICT DO UPDATE SET url=excluded.url,source=excluded.source,topic=excluded.topic,published=excluded.published,
          observed=coalesce(nullif(demand_signals.observed,0),excluded.observed),procurement_id=excluded.procurement_id,
          expires=excluded.expires,score=excluded.score,channel_hint=excluded.channel_hint,deadline=excluded.deadline
        WHERE excluded.published>published OR (excluded.published=published AND coalesce(excluded.deadline,0)<=coalesce(deadline,0))`)
        .bind(source,JSON.stringify(rows),source,token),
      db.prepare(`INSERT INTO demand_history(source,runs,clean_candidates,first_seen)
        SELECT source,1,?,(SELECT count(*) FROM demand_signals WHERE source=? AND observed=?) FROM demand_checks WHERE source=? AND lease=?
        ON CONFLICT(day,source) DO UPDATE SET runs=runs+1,clean_candidates=clean_candidates+excluded.clean_candidates,
          first_seen=first_seen+excluded.first_seen`).bind(candidates,source,now,source,token),
      db.prepare(`UPDATE demand_checks SET success=?,next_run=?,lease=NULL,lease_until=0,failures=0,candidates=?,relevant=?
        WHERE source=? AND lease=?`).bind(now,now+21600,candidates,relevant,source,token)
    ])
    return {source,candidates,relevant}
  }catch{
    await db.batch([
      db.prepare(`INSERT INTO demand_history(source,runs,failures) SELECT source,1,1 FROM demand_checks WHERE source=? AND lease=?
        ON CONFLICT(day,source) DO UPDATE SET runs=runs+1,failures=failures+1`).bind(source,token),
      db.prepare(`UPDATE demand_checks SET failures=failures+1,lease=NULL,lease_until=0,next_run=? WHERE source=? AND lease=?`)
        .bind(now+Math.min(21600,900*2**Math.min(held.failures,5)),source,token)
    ])
    console.warn({event:'public_demand_retry',source})
    return {source,failed:true}
  }
}

export async function publicSources(db:D1Database){
  const checks=(await db.prepare('SELECT source,attempted,success,next_run,failures FROM demand_checks ORDER BY source').all()).results
  const items=(await db.prepare(`SELECT source,topic,url,published,deadline FROM demand_signals WHERE expires>unixepoch()
    AND (deadline IS NULL OR deadline>unixepoch())
    ORDER BY score DESC,published DESC LIMIT 16`).all()).results
  return {description:'Public research references only. No buyer identity, commercial intent or permission to contact is verified.',checks,items}
}

export async function scanAllDemand(db:D1Database,now:number,providers:Sources=sources){
  // A cap of three providers, six HTTP requests, no fan-out on results.
  const results=await Promise.allSettled(Object.entries(providers).slice(0,3)
    .map(([source,get])=>scanDemand(db,now,{[source]:get})))
  if(results.some(r=>r.status==='rejected'))console.warn({event:'demand_scan_failed'})
  const attempted=results.filter(r=>r.status==='rejected'||r.value!==undefined)
  const failed=attempted.filter(r=>r.status==='rejected'||r.value?.failed).length
  if(!attempted.length)return 'idle' as const
  if(!failed)return 'ok' as const
  return failed===attempted.length?'failed' as const:'partial' as const
}
