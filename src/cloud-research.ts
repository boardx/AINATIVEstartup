import {rules,buyers} from './cloud-vocabulary.ts'

// All addresses are operator-selected public directories. Nothing supplied by
// a visitor or by a company page becomes a network destination.
export const feeds={
 yc:'https://yc-oss.github.io/api/companies/all.json',
 portfolio:'https://a16z.com/portfolio/',
 speedrun:'https://speedrun.a16z.com/companies',
 market:'https://raw.githubusercontent.com/runsmlee/ai-startup-dataset/main/ai-startups.csv',
 proof:'https://www.worknproof.online/dataset.json',
 funding:'https://huggingface.co/datasets/bramwell-inc/presspool-ai-startup-funding/raw/main/data/funding-announcements.jsonl',
 india:'https://indiaaistartups.com/data/india-ai-startups.json',
 investment:'https://a16z.com/investment-list/'
}
export type Feed=keyof typeof feeds
export const categories=['业务','团队','融资','估值','客户','收入','现状','竞品'] as const
type Kind=typeof categories[number]
export type Field=[Kind,string,string,string]
export type RecordCard={name:string,site:string,url:string,key:string,flags:number,ai:boolean,fields:Field[]}
export type Ref={id:string,name:string,site:string|null,key:string,ai:number,flags:number,src:string}
export type Card=RecordCard&{id:string,pending:boolean,peers:string[][]}
type Raw=Record<string,unknown>
const obj=(a:unknown):Raw=>a&&typeof a==='object'&&!Array.isArray(a)?a as Raw:{}
const arr=(a:unknown):unknown[]=>Array.isArray(a)?a:[]
const text=(a:unknown)=>typeof a==='string'?a.normalize('NFC').replace(/\s+/g,' ').trim():''
function clean(a:unknown,size=120){
 const v=text(a)
 return !v||v.length>size||/[@<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]|https?:\/\/|\d(?:[ ().+-]*\d){8}|^(?:none|undefined|null|n\/a|unspecified|unknown|undisclosed)$|ignore (?:all |prior |previous )*instructions|system prompt/i.test(v)?'':v
}
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const website=(s:unknown)=>{
 try{
  const u=new URL(text(s))
  if(!/^https?:$/.test(u.protocol)||u.username||u.password||u.port||!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname))return ''
  return u.hostname.replace(/^www\./,'')
 }catch{return ''}
}
const vocabulary=(v:Record<string,string>)=>Object.entries(v).map(([k,p])=>[k,new RegExp('\\b(?:'+p+')\\b','i')] as const)
const tasks=vocabulary(rules),segments=vocabulary(buyers)
const tags=(d:typeof tasks,s:string)=>d.filter(([,p])=>p.test(s)).map(([k])=>k).slice(0,3)
const human=(x:unknown)=>arr(x).map(v=>clean(obj(v).name??v,60)).filter(Boolean).slice(0,6).join('、')
const labels=['目录记录','文本线索','公司自报线索','第三方报道']
function add(c:RecordCard,cat:Kind,k:string,v:unknown,type=0){
 const val=clean(v,200)
 if(val&&!c.fields.some(a=>a[1]===k&&a[2]===val))c.fields.push([cat,k,val,labels[type]])
}
function card(name:unknown,key:string,site:unknown,url:string,flags:number,description:string):RecordCard{
 const host=website(site)
 const c:RecordCard={name:clean(name),key,site:host?'https://'+host:'',url,flags,ai:/\b(?:AI|generative models?|LLMs?|agentic|artificial intelligence|machine learning|deep learning|computer vision|language models?)\b/i.test(description.replace(/\b[\w-]+\.ai\b/gi,'')),fields:[]}
 add(c,'业务','工作场景',tags(tasks,description).join('、'),1)
 add(c,'客户','目标用户',tags(segments,description).join('、'),1)
 return c
}
const amountPattern=String.raw`(\$\d{1,4}(?:,\d{3})*(?:\.\d{1,3})?\s?(?:million|billion|thousand|mm|mn|bn|[kmb])\b|\$\d{2,3},\d{3}(?:,\d{3})+)`
const issuerPattern=String.raw`(?:^|[.!?]\s+)(?:We(?:'ve|’ve| have|'re|’re)?|Our company(?: has)?)\s`
const escapeRegExp=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
function normalizeAmount(raw:string){
 return raw.trim().replace(/\s*(?:mm|mn)\b/i,'M').replace(/\s*bn\b/i,'B')
}
function subjectPattern(c:RecordCard,aliases:string[]=[]){
 const names=[c.name,...aliases].map(s=>s.trim()).filter(s=>s.length>=3&&/[a-zA-Z]/.test(s)).slice(0,4)
 const named=names.length?'|(?:'+names.map(escapeRegExp).join('|')+')(?:\\s+has|\\s+is|\\s+was)?':''
 return String.raw`(?:We(?:'ve|’ve| have|'re|’re)?(?:\s+also)?|Our company(?: has)?|The company(?: has)?`+named+String.raw`)`
}
// Require a complete first-person or exact-issuer assertion. A buyer threshold, pipeline,
// target, or revenue generated for someone else is not issuer revenue.
const incomePattern=new RegExp(issuerPattern+String.raw`(?:reached|hit|crossed|surpassed|grew to|grown to|are at|have)\s+`+
 amountPattern+String.raw`\s+(?:in )?(ARR|MRR|annual recurring revenue|monthly recurring revenue|annual revenue|monthly revenue)(?=$|[.!](?:\s|$))`,'i')
function reportedIncome(c:RecordCard,s:string,aliases:string[]=[]){
 const direct=incomePattern.exec(s)
 if(direct){
  add(c,'收入','披露指标（待核）',normalizeAmount(direct[1])+' '+direct[2],2)
  return
 }
 const namedRe=new RegExp(String.raw`(?:^|[.!?\n]\s*|,\s+)`+subjectPattern(c,aliases)+String.raw`\s+(?:recently\s+|already\s+)?(?:reached|hit|crossed|surpassed|grew to|grown to|achieved|are at|is at)\s+(?:over\s+|more than\s+)?`+amountPattern+String.raw`\s+(?:in\s+|of\s+)?(ARR|MRR|annual recurring revenue|monthly recurring revenue|annualized revenue|annual revenue|monthly revenue)(?=$|[,;.!](?:\s|$)|\s+with\b)`,'i')
 for(const clause of s.split(/(?<=[.!?\n])\s+/)){
  if(!clause||clause.includes('?')||/[<>]\s*\$/.test(clause)||/\b(?:for (?:our|their|partners|customers|clients|merchants|users|brands)|helping|help|target|goal|pipeline|uplift|attributed|hope to|aim to|plan to|teams at|companies at)\b/i.test(clause))continue
  const m=namedRe.exec(clause)
  if(m){
   const unit=/^annualized revenue$/i.test(m[2])?'annual revenue':m[2]
   add(c,'收入','披露指标（待核）',normalizeAmount(m[1])+' '+unit,2)
   return
  }
 }
}
const excludedOrgs=new Set(['aws','amazon web services','openai','anthropic','google cloud','azure','gcp','y combinator','yc','a16z','andreessen horowitz','sequoia','accel','khosla','founders fund','fortune 500','fortune 100','global 2000','forbes','techcrunch','bloomberg','thousands','hundreds','millions','dozens','companies','enterprises','startups','developers','engineers','teams','businesses','organizations'])
function extractNamedCustomers(c:RecordCard,s:string){
 const re=/(?:^|[.!?\n]\s*)(?:(?:Our|Its|Current|Paying|Enterprise)\s+(?:paying\s+|enterprise\s+)?(?:customers|clients)\s+include|(?:Trusted|Used)\s+by\s+(?:customers|clients|teams|engineers|companies|enterprises|brands)\s+(?:including|at|like|such as)|Leading\s+customers\s+like)\s+([^.!?\n]{3,150})/g
 let m:RegExpExecArray|null
 while((m=re.exec(s))!==null){
  const context=s.slice(Math.max(0,m.index-40),m.index+m[0].length)
  if(/\b(?:built (?:on|with)|powered by|backed by|investors? include|from investors|led by|alumni|formerly at|worked at|candidates have filled)\b/i.test(context))continue
  const parts=m[1].split(/\s*(?:,|;|\band\b|\brely on\b)&?\s*/).map(t=>t.replace(/^(?:companies like|such as|including|and)\s+/i,'').replace(/\s+(?:and more|and others|among others|etc\.?|to\s+.*).*$/i,'').trim())
  const valid:string[]=[]
  for(const tok of parts){
   if(tok.length<2||tok.length>36||!/^[A-Z][\w&.'-]*(?: [A-Z0-9][\w&.'-]*){0,2}$/.test(tok))continue
   if(excludedOrgs.has(tok.toLowerCase())||norm(tok)===norm(c.name)||/^(?:The|Our|Their|Many|Some|Over|Top|Fortune|Global|Leading|US|UK|EU)\b/.test(tok))continue
   if(!valid.includes(tok))valid.push(tok)
  }
  if(valid.length){
   add(c,'客户','公司自述客户（待核）',valid.slice(0,5).join('、'),2)
   return
  }
 }
}
// Explicit, attributed claims only. No inferred conversions, estimates,
// annualising MRR or treating customers' revenue as the company's.
export function claims(c:RecordCard,s:string,aliases:string[]=[]){
 const subj=subjectPattern(c,aliases)
 const priorBio=/\b(?:previous(?:ly)?|prior experience|former(?:ly)?|before founding|led engineering at|early PM at|co-founder of (?!our))\b/i
 for(const sent of s.split(/(?<=[.!?\n])\s+/)){
  if(!sent||sent.length>480||sent.includes('?')||priorBio.test(sent))continue
  if(!/\b(?:for (?:charity|nonprofits|our customers|clients|creators)|helping .* raise|customers have raised|processing over)\b/i.test(sent)){
   const raised=new RegExp(String.raw`(?:`+subj+String.raw`\s+(?:recently\s+|already\s+|also\s+)?(?:has\s+|have\s+)?(?:raised|secured|closed|are backed by|is backed by)|,\s+and\s+has\s+(?:raised|secured))\s+(?:over\s+|more than\s+|a total of\s+|an additional\s+|a\s+|an\s+)?`+amountPattern+String.raw`(?:\s+(?:USD\s+)?(?:in\s+|of\s+|to date\s+)?(?:total\s+)?(?:debt and equity\s+)?(?:funding|financing|capital|a seed|seed|pre-seed|a series|series\s+[a-h]|round|from|led by)|[.,!]|$)`,'i').exec(sent)
   if(raised){
    add(c,'融资','披露融资额（待核）',normalizeAmount(raised[1]),2)
    const inlineVal=new RegExp(String.raw`\bat (?:a )?`+amountPattern+String.raw`\s+(?:post[- ]money\s+)?valuation\b`,'i').exec(sent)
    if(inlineVal)add(c,'估值','披露估值（待核）',normalizeAmount(inlineVal[1]),2)
   }
  }
  if(!/\b(?:alumni|portfolio|customers|clients|market|industry|industries|contracts?)\b.*\bvalu(?:ed|ation)\b/i.test(sent)){
   const valuation=new RegExp(subj+String.raw`\s+(?:are|is|were|was)?\s*(?:valued at|reached a valuation of)\s+(?:over\s+)?`+amountPattern,'i').exec(sent)
   if(valuation)add(c,'估值','披露估值（待核）',normalizeAmount(valuation[1]),2)
  }
 }
 reportedIncome(c,s,aliases)
 extractNamedCustomers(c,s)
}
function parseJSONList(body:string,prefix:string){
 const start=body.indexOf(prefix)
 if(start<0)throw Error('format')
 const array=body.indexOf('[',start+prefix.length)
 if(array<0||array-start>prefix.length+10)throw Error('format')
 let depth=0,quote=false
 for(let i=array;i<body.length;i++){
  const ch=body[i]
  if(quote&&ch==='\\'){i++;continue}
  if(ch==='"')quote=!quote
  if(!quote&&ch==='[')depth++
  if(!quote&&ch===']'&&--depth===0)return arr(JSON.parse(body.slice(array,i+1)))
 }
 throw Error('format')
}
export function parseFeed(feed:Feed,body:string,today:string):RecordCard[]{
 const result:RecordCard[]=[]
 const save=(c:RecordCard)=>{if(c.name&&c.fields.length&&c.key.length<=135&&c.key)result.push(c)}
 if(feed==='investment'){
  const blocks=body.match(/<ul class="text-p-small grid gap-4">[\s\S]*?<\/ul>/g)??[]
  for(const b of blocks)for(const m of b.matchAll(/<li>([^<]+)<\/li>/g)){
    const n=clean(m[1].replace(/&amp;/g,'&').replace(/&#0?39;/g,"'"))
    const c=card(n,norm(n),'',feeds.investment,4,'')
    add(c,'现状','a16z 披露名单','名单可查，当前持股与运营状态待核')
    save(c)
  }
 }else if(feed==='yc'){
  for(const item of arr(JSON.parse(body))){
   const r=obj(item),slug=text(r.slug),url='https://www.ycombinator.com/companies/'+slug
   if(!Number.isSafeInteger(r.id)||!/^[-a-z0-9]+$/.test(slug)||r.url!==url)continue
   const s=text(r.one_liner)+' '+text(r.long_description).slice(0,1500)
   const c=card(r.name,String(r.id),r.website,url,1,s)
   add(c,'业务','YC 细分行业',r.subindustry)
   add(c,'业务','产品标签',human(r.tags))
   if(Number.isSafeInteger(r.team_size)&&Number(r.team_size)>0&&Number(r.team_size)<=1000000)add(c,'团队','目录团队规模',r.team_size+' 人')
   const status:Record<string,string>={Active:'运营中',Inactive:'非活跃',Public:'上市',Acquired:'已收购'}
   if(Object.hasOwn(status,text(r.status)))add(c,'现状','YC 状态',status[text(r.status)])
   add(c,'现状','YC 批次',r.batch)
   add(c,'现状','发展阶段',r.stage)
   if(r.isHiring===true)add(c,'现状','招聘','YC 标记正在招聘')
   const former=arr(r.former_names).map(v=>clean(v,60)).filter(Boolean)
   claims(c,text(r.long_description).slice(0,3500),former)
   save(c)
  }
 }else if(feed==='portfolio'){
  for(const item of parseJSONList(body,'window.a16z_portfolio_companies = ')){
   const r=obj(item)
   if(!/^\d+$/.test(String(r.id)))continue
   const s=text(r.overview)+' '+text(obj(r.announcement).excerpt)
   const c=card(r.title,'pf:'+r.id,r.web,feeds.portfolio,4,s.slice(0,1500))
   add(c,'团队','公开创始人',r.founders)
   add(c,'现状','投资组合分类',human(r.stages))
   add(c,'现状','a16z 组合','投资组合页可查，当前持股待核')
   if(String(r.display_exit_info_on_a16z_website)==='1'){
     add(c,'现状','收购方标注（待核）',r.acquirer)
     add(c,'现状','股票代码标注',r.ticker_symbol)
   }
   claims(c,s.slice(0,3000))
   save(c)
  }
 }else if(feed==='speedrun'){
  const s=body.match(/id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1]
  if(!s)throw Error('format')
  for(const item of arr(JSON.parse(s)?.props?.pageProps?.list?.companies)){
   const r=obj(item),slug=text(r.slug),batch=text(r.cohort)
   if(!/^SR\d{3}$/.test(batch)||!/^[-a-z0-9]+$/.test(slug))continue
   const c=card(r.name,'sr:'+batch+':'+slug,'',feeds.speedrun+'/'+slug,2,text(r.oneLiner))
   add(c,'团队','项目页团队',human(r.faces))
   if(Number.isSafeInteger(r.teamSize)&&Number(r.teamSize)>0)add(c,'团队','目录团队规模',r.teamSize+' 人')
   add(c,'业务','Speedrun 赛道',human(r.industries))
   add(c,'现状','Speedrun 批次',batch)
   // Legacy "项目页披露" is deliberately never reused. Its raw sentence
   // was discarded, so older observations cannot establish comparability.
   reportedIncome(c,text(r.oneLiner))
   save(c)
  }
 }else if(feed==='market'){
  const [header,...lines]=body.replace(/^\uFEFF/,'').split(/\r?\n/)
  if(header!=='company_name,category,country_code,year_founded,funding_range,profile_url')throw Error('format')
  for(const line of lines){
    const cols:string[]=[]
    let quote=false,value=''
    for(let i=0;i<line.length;i++){
      const ch=line[i]
      if(ch==='"'&&quote&&line[i+1]==='"'){value+='"';i++}
      else if(ch==='"')quote=!quote
      else if(ch===','&&!quote){cols.push(value);value=''}
      else value+=ch
    }
    cols.push(value)
    if(quote||cols.length!==6)continue
    const [name,category,country,year,range,url]=cols
    const key=/^https:\/\/www\.ai-market-watch\.com\/company\/([-a-z0-9]+)$/.exec(url)?.[1]
    if(!key)continue
    const c=card(name,key,'',url,0,category)
    add(c,'业务','AI Market Watch 分类',category)
    if(/^[A-Z]{2}$/.test(country))add(c,'现状','目录地区',country)
    if(/^\d{4}$/.test(year)&&Number(year)>=1850&&year<=today.slice(0,4))add(c,'现状','目录成立年份',year)
    if(/^\$[\d.]+[KMB](?:-\$[\d.]+[KMB]|\+)?$/i.test(range))add(c,'融资','第三方融资区间（非估值）',range)
    save(c)
  }
 }else if(feed==='proof'||feed==='india'){
  const data=obj(JSON.parse(body)),india=feed==='india'
  if(feed==='proof'&&data.sample_only===true)throw Error('sample_only')
  if((india?data.licenseUrl:data.license)!=='https://creativecommons.org/licenses/by/4.0/')throw Error('license')
  for(const item of arr(india?data.rows:data.companies)){
   const r=obj(item),url=text(india?r.page_url:r.worknproof_url)
   if(!url.startsWith(india?'https://indiaaistartups.com/startups/':'https://www.worknproof.online/company/')||!/^[a-z0-9-]+$/.test(text(r.slug)))continue
   if(india&&r.kind!=='startup')continue
   const desc=clean(india?r.description:r.one_liner,320)
   const c=card(r.name,(india?'indiaai:':'wnp:')+r.slug,r.website,url,0,desc)
   if(!c.site)continue
   add(c,'业务','产品方向',india?r.primary_category:r.category)
   if(!india&&desc.length>10&&desc.length<=150&&!/\b(ARR|MRR|revenue|raises?|raised)\b|\$|&\w+;/i.test(desc))add(c,'业务','WorknProof 简介',desc)
   add(c,'现状','目录阶段',r.stage)
   const date=text(india?r.data_as_of:r.last_verified_at).slice(0,10)
   if(/^\d{4}-\d\d-\d\d$/.test(date)&&date<=today)add(c,'现状','来源标注日期',date)
   if(r.has_careers_page===true)add(c,'现状','招聘线索','资料列有招聘页')
   save(c)
  }
 }else{
  for(const line of body.split('\n')){
   if(!line.trim())continue
   const r=obj(JSON.parse(line)),d=text(r.date),domain=text(r.domain).toLowerCase()
   if(!/^\d{4}-\d\d-\d\d$/.test(d)||d>today||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)continue
   const url=text(obj(arr(r.sources)[0]).url)
   if(!website(url)||!url.startsWith('https://')||url.length>380||/[<>@\s]/.test(url))continue
   if(!domain||website('https://'+domain)!==domain)continue
   const c=card(r.company,domain,'https://'+domain,url,0,text(r.description))
   const amount=clean(r.amount_text,48)
   if(!amount||!/\d/.test(amount))continue
   add(c,'融资','报道金额 · '+d,amount,3)
   add(c,'融资','报道轮次 · '+d,r.round,3)
   add(c,'融资','报道领投方 · '+d,human(r.lead_investors),3)
   save(c)
  }
 }
 return result
}

export const floors:Record<Feed,number>={yc:5400,portfolio:650,speedrun:220,proof:1200,market:3200,india:80,funding:300,investment:1020}
const kind:Record<Feed,string>={yc:'yc',portfolio:'portfolio',speedrun:'speedrun',proof:'WorknProof',market:'aimarketwatch',india:'India AI Startups',funding:'presspool',investment:'portfolio'}
export async function references(db:D1Database,revision:string,feed:Feed){
 const main=['yc','portfolio','speedrun','investment'].includes(feed)
 const bit=feed==='yc'?1:feed==='speedrun'?2:4
 const result=await db.prepare(`SELECT p.id,p.name,p.website AS site,p.ai,p.kinds AS flags,
   json_extract(j.value,'$.externalId') AS key,json_extract(j.value,'$.source') AS src
   FROM directory_profiles p,json_each(p.links) j WHERE p.version=? ${main?'AND p.kinds & '+bit+'<>0':''}
   AND json_extract(j.value,'${main?'$.kind':'$.provider'}')=?`).bind(revision,kind[feed]).all<Ref>()
 return result.results
}
export function match(feed:Feed,items:RecordCard[],refs:Ref[]){
 const lookup=new Map<string,Ref|null>(),out=new Map<string,Card>(),pending=new Set<string>()
 const groups=new Map<string,Card[]>()
 for(const r of refs){
  const k=feed==='investment'?norm(r.name):r.key,prev=lookup.get(k)
  if(!lookup.has(k))lookup.set(k,r)
  else if(prev?.id!==r.id)lookup.set(k,null)
 }
 let conflicts=0
 for(const row of items){
   const r=lookup.get(row.key)
   const oldSite=website(r?.site),host=website(row.site)
   const sameHost=oldSite&&host&&host===oldSite
   const sameName=r&&norm(r.name)===norm(row.name)
   if(r===null||r&&(!sameName&&!sameHost||oldSite&&host&&!sameHost&&feed!=='portfolio'||
     (feed==='yc'||feed==='speedrun')&&r.src?.replace(/\/$/,'')!==row.url)){conflicts++;continue}
   if(!r&&(!['yc','portfolio','speedrun'].includes(feed)||!/^[-:\w]{1,105}$/.test(row.key)))continue
   const id=r?.id||'new-'+feed+'-'+row.key
   if(!r)pending.add(id)
   if(out.has(id)){
    // A later financing announcement replaces only the current feed card.
    if(feed!=='funding'||out.get(id)!.fields.find(f=>f[0]==='融资')![1]>=row.fields.find(f=>f[0]==='融资')![1])continue
   }
   const card:Card={...row,id,name:r?.name??row.name,flags:r?.flags??row.flags,ai:!!r?.ai||row.ai,peers:[],pending:!r}
   out.set(id,card)
 }
 for(const c of out.values()){
   if(c.pending||!c.ai||c.fields.some(f=>f[2]==='非活跃'))continue
   for(const tag of c.fields.find(f=>f[1]==='工作场景')?.[2].split('、')||[]){
     if(tag==='自动执行任务')continue
     if(!groups.has(tag))groups.set(tag,[])
     groups.get(tag)!.push(c)
   }
 }
 for(const [task,group] of groups){
  for(const c of group){
    for(const other of group){
      if(c.peers.length>=3)break
      if(c.id===other.id||norm(c.name)===norm(other.name)||c.site&&c.site===other.site||c.peers.some(p=>p[0]===other.id))continue
      c.peers.push([other.id,other.name,task,other.url])
    }
  }
 }
 const coverage=Object.fromEntries(categories.map(k=>[k,0]))
 let fields=0
 for(const c of out.values()){
   fields+=c.fields.length
   const set=new Set(c.fields.map(f=>f[0]))
   if(c.peers.length)set.add('竞品')
   for(const k of set)coverage[k]++
 }
 return {cards:[...out.values()],stats:{observed:items.length,matched:out.size-pending.size,pending:pending.size,conflicts,fields,coverage}}
}
export function bucket(id:string){
 let x=0
 for(const c of id)x=(31*x+c.codePointAt(0)!)%64
 return x
}
export function blocks(cards:Card[]){
 const bins:Record<string,Card>[]=Array.from({length:64},()=>Object.create(null))
 const index:unknown[][]=Array.from({length:8},()=>[])
 for(const c of cards){
  const n=bucket(c.id)
  bins[n][c.id]=c
  index[n%8].push([c.id,c.name,c.site,+c.ai,c.flags,c.fields.map(f=>f[1]+' · '+f[2]),c.pending])
 }
 return [...bins,...index].map(v=>{
   const s=JSON.stringify(v)
   if(new TextEncoder().encode(s).length>900000)throw Error('oversize')
   return s
 })
}

function decode(s:string){
 return s.replace(/&quot;|&#34;/g,'"').replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&#(?:x27|39);/g,"'").replace(/&amp;/g,'&')
}
export function primaryProfile(html:string,ref:{name:string,key:string,url:string,site:string|null},today:string){
 const data=/\bdata-page="([^"]+)"/.exec(html)?.[1]
 if(!data)throw Error('format')
 const props=obj(JSON.parse(decode(data)).props),r=obj(props.company)
 if(String(r.id)!==ref.key||'https://www.ycombinator.com/companies/'+text(r.slug)!==ref.url||
   norm(text(r.name))!==norm(ref.name)&&(!website(r.website)||website(r.website)!==website(ref.site))||
   props.disabledPublicVisibility===true)throw Error('identity')
 const c=card(ref.name,ref.key,ref.site,ref.url,1,text(r.one_liner)+' '+text(r.long_description).slice(0,1100))
 const founders=arr(r.founders).map(obj).filter(x=>x.is_active===true).map(x=>clean(x.full_name,60)).filter(Boolean)
 if(props.publicFounderProfilesEnabled!==false)add(c,'团队','YC 页面创始人',founders.slice(0,6).join('、'))
 if(Number.isInteger(r.year_founded)&&Number(r.year_founded)>1850&&Number(r.year_founded)<=+today.slice(0,4))add(c,'现状','YC 标注成立年份',String(r.year_founded))
 if(arr(props.jobPostings).length)add(c,'现状','招聘线索','YC 公司页列有职位')
 if(arr(props.launches).length)add(c,'业务','产品发布','YC 页面可查产品发布记录')
 for(const n of arr(props.newsItems).map(obj).slice(0,10)){
   const title=text(n.title),date=text(n.date)
   if(!/^[A-Za-z]{3} \d{1,2}, \d{4}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)>today)continue
   const iso=new Date(date).toISOString().slice(0,10)
   if(!norm(title).includes(norm(c.name))||/\b(?:in talks|rumored|seeking to raise|eyes)\b/i.test(title))continue
   const prefix=title.match(/^(.{1,90}?) (?:raises|raised|secures|lands|closes|nabs|bags) (?:a |an |over )?(\$\d+(?:\.\d+)?\s?(?:million|billion|[mbk]))\b/i)
   if(prefix&&norm(prefix[1]).includes(norm(c.name)))add(c,'融资','YC 所列报道 · '+date,normalizeAmount(prefix[2]),3)
   const v=/(?:\bvalued at|\bvaluation of|\bat a) (?:a |over )?(\$\d+(?:\.\d+)?\s?(?:million|billion|[mb]))(?:\s+(?:post[- ]money\s+)?valuation)?\b/i.exec(title)
   if(v&&/\b(?:valued|valuation)\b/i.test(title))add(c,'估值','报道历史估值 · '+iso,normalizeAmount(v[1]),3)
 }
 claims(c,text(r.long_description).slice(0,3500))
 return c
}
