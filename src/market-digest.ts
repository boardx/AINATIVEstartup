// Read only the generations already committed by cloud-cycle. This module never
// calls a provider, follows an external link or reads a subscriber's watchlist.
import {bucket,feeds} from './cloud-research.ts'
import type {Card,Feed,Field} from './cloud-research.ts'

const day=86400, limit=20
const names=Object.keys(feeds) as Feed[]
const evidence=['目录记录','文本线索','公司自报线索','第三方报道']
const priority=['现状','业务','融资','收入','估值','客户','团队']
const idOK=(id:string)=>typeof id==='string'&&/^[a-zA-Z0-9:_-]{1,142}$/.test(id)
const words=(x:unknown,n=200):x is string=>typeof x==='string'&&x.length<=n&&!!x.trim()&&
  !/[@<>\p{Cc}\p{Cf}]|https?:\/\/|\d(?:[ ().+-]*\d){8}|ignore (?:all |prior |previous )*instructions|system prompt|^(?:none|undefined|null|n\/a|unknown|undisclosed|待核|未知)$/iu.test(x)
const source=(feed:Feed,url:string)=>{
  if(typeof url!=='string'||url.length>380||!/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}\/[-\w./~]+$/i.test(url)||url.includes('..'))return false
  switch(feed){
    case 'yc':return /^https:\/\/www\.ycombinator\.com\/companies\/[-a-z0-9]+$/.test(url)
    case 'portfolio':case 'investment':return url===feeds[feed]
    case 'speedrun':return /^https:\/\/speedrun\.a16z\.com\/companies\/[-a-z0-9]+$/.test(url)
    case 'proof':return /^https:\/\/www\.worknproof\.online\/company\/[-a-z0-9]+\/?$/.test(url)
    case 'india':return /^https:\/\/indiaaistartups\.com\/startups\/[-a-z0-9]+\/?$/.test(url)
    case 'market':return /^https:\/\/www\.ai-market-watch\.com\/company\/[-a-z0-9]+$/.test(url)
    case 'funding':return true // Public article URLs already checked by parseFeed.
  }
}
export type Entry={id:string,name:string,category:string,field:string,before:string,after:string,source:string,previousSource:string,provenance:string}
const labels:Record<string,RegExp>={
  '现状':/^(YC 状态|a16z 披露名单|a16z 组合|发展阶段|投资组合分类|目录阶段|收购方标注（待核）|股票代码标注)$/,
  '业务':/^(工作场景|YC 细分行业|产品标签|Speedrun 赛道|AI Market Watch 分类|产品方向)$/,
  '团队':/^目录团队规模$/,
  '融资':/^(披露融资额（待核）|第三方融资区间（非估值）|报道(?:金额|轮次) · \d{4}-\d\d-\d\d)$/,
  '客户':/^(目标用户|公司自述客户（待核）)$/,
  '收入':/^(披露指标（待核）|项目页披露（待核）)$/,
  '估值':/^披露估值（待核）$/
}
function comparable(fields:Field[]){
  // Duplicate labels, changes of provenance, dates and missing facts do not
  // represent a difference between two unambiguous public observations.
  const output=new Map<string,Field|null>()
  for(const f of fields){
    if(!Array.isArray(f)||f.length!==4)continue
    const [category,label,value,origin]=f
    if(!Object.hasOwn(labels,category)||!labels[category].test(label))continue
    output.set(label,output.has(label)||!words(value)||!evidence.includes(origin)?null:f)
  }
  return output
}
function normal(v:string){
  return v.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ').split('、').sort().join('、')
}
// Compare decimal strings in millionths of one dollar. Persist and display
// the actual source spelling, without floating-point rounding or FX conversion.
function dollars(s:string){
  const match=/^(?:us\$|\$|usd)\s*(\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.(\d{1,6}))?\s*(thousand|million|billion|[kmb])?$/.exec(s.trim())
  if(!match)return null
  const places=match[3]?.startsWith('b')?9:match[3]?.startsWith('m')?6:match[3]?3:0
  return (match[1].replaceAll(',','')+(match[2]||'').padEnd(6+places,'0')).replace(/^0+(?=\d)/,'')
}
function financial(field:string,s:string){
  if(field==='披露指标（待核）'){
    const income=/^(.+) (arr|mrr|(?:annual|monthly)(?: recurring)? revenue)$/.exec(s)
    if(!income)return null
    const unit=income[2]==='annual recurring revenue'?'arr':income[2]==='monthly recurring revenue'?'mrr':income[2]
    const amount=dollars(income[1])
    return amount===null?null:{unit,amount}
  }
  if(field==='第三方融资区间（非估值）'){
    const open=s.endsWith('+'),pieces=(open?s.slice(0,-1):s).split('-')
    const amounts=pieces.map(dollars)
    if(amounts.length>(open?1:2)||amounts.includes(null))return null
    return {unit:'range',amount:amounts.join('-')+(open?'+':'')}
  }
  const amount=dollars(s)
  return amount===null?null:{unit:'usd',amount}
}
export function compareMarketValue(field:string,before:string,after:string):'same'|'different'|'unknown'{
  if(typeof field!=='string'||typeof before!=='string'||typeof after!=='string')return 'unknown'
  // Old Speedrun cards contain bare amounts with no evidence of the issuer.
  // These can still arrive from the original production ingester.
  if(field==='项目页披露（待核）')return 'unknown'
  const a=normal(before),b=normal(after)
  if(field==='披露指标（待核）'||field==='披露融资额（待核）'||field==='披露估值（待核）'||
      field==='第三方融资区间（非估值）'||field.startsWith('报道金额 · ')){
    const x=financial(field,a),y=financial(field,b)
    if(!x||!y||x.unit!==y.unit)return 'unknown'
    return x.amount===y.amount?'same':'different'
  }
  return a===b?'same':'different'
}
function rank(a:Entry,b:Entry){
  return evidence.indexOf(a.provenance)-evidence.indexOf(b.provenance)||
    priority.indexOf(a.category)-priority.indexOf(b.category)||a.id.localeCompare(b.id)||a.field.localeCompare(b.field)
}
function comparison(){
  let compared=0,total=0
  const changes:Entry[]=[]
  return {
    add(feed:Feed,old:Card,card:Card){
      if(!card.ai||card.pending!==false||old?.pending!==false||card.id!==old.id||!idOK(card.id)||
         old.key!==card.key||!card.key||card.name!==old.name||!words(card.name,120)||
         old.site&&card.site&&old.site!==card.site||!source(feed,card.url)||!source(feed,old.url)||
         !Array.isArray(old.fields)||!Array.isArray(card.fields))return
      const previous=comparable(old.fields)
      let countable=false
      for(const [key,current] of comparable(card.fields)){
        const prior=previous.get(key)
        if(!current||!prior||current[0]!==prior[0]||current[3]!==prior[3])continue
        const comparison=compareMarketValue(key,prior[2],current[2])
        if(comparison==='unknown')continue
        countable=true
        if(comparison==='same')continue
        total++
        changes.push({id:card.id,name:card.name,category:current[0],field:key,before:prior[2],after:current[2],
          source:card.url,previousSource:old.url,provenance:current[3]})
        if(changes.length>limit){changes.sort(rank);changes.pop()}
      }
      if(countable)compared++
    },
    snapshot:()=>({compared:compared||null,total:compared?total:null,changes:JSON.stringify(changes.sort(rank))})
  }
}

// Reuse the identical public provenance rules for an exact watched ID, even
// when its change is below the digest's per-source display cap.
export function compareWatched(feed:Feed,old:Card,card:Card){
  const c=comparison()
  c.add(feed,old,card)
  return c.snapshot()
}

type Generation={previous:string|null,previousChecked:number|null}
export async function publishDigest(db:D1Database,revision:string,feed:Feed,token:string,checked:number,cards?:Card[]){
  if(!Object.hasOwn(feeds,feed)||!Number.isSafeInteger(checked)||checked<=0)return
  // Guard against stale invocations, retries, a switched revision or an
  // incomplete publication. If migration 0024 is absent, the caller skips us.
  const current=await db.prepare(`SELECT s.previous,
    (SELECT h.checked FROM enrich_history h WHERE h.revision=s.revision AND h.feed=s.feed
      AND h.day<date(s.checked,'unixepoch') ORDER BY h.day DESC LIMIT 1) AS previousChecked
    FROM enrich_state s JOIN directory_meta m ON m.id=1 AND s.revision=m.version
    WHERE s.revision=? AND s.feed=? AND s.active=? AND s.checked=? AND s.issue IS NULL
    AND NOT EXISTS(SELECT 1 FROM market_digest d WHERE d.revision=s.revision AND d.feed=s.feed AND d.checked=s.checked)`)
    .bind(revision,feed,token,checked).first<Generation>()
  if(!current)return
  const result=comparison()
  const previousChecked=current.previous&&current.previousChecked&&current.previousChecked<checked?current.previousChecked:null
  if(previousChecked&&!cards){
    // Recover from a missed projection using only the two committed sets of
    // blocks. Bound memory, skip compact indexes, and retain original dates.
    for(let i=0;i<64;i+=4){
      const rows=await db.prepare(`SELECT c.bucket,c.payload AS newer,
        CASE WHEN p.payload=c.payload THEN NULL ELSE p.payload END AS older
        FROM enrich_blocks c JOIN enrich_blocks p ON c.revision=p.revision AND p.feed=c.feed AND p.bucket=c.bucket
        WHERE c.revision=? AND c.feed=? AND c.token=? AND p.token=? AND c.bucket>=? AND c.bucket<?`)
        .bind(revision,feed,token,current.previous,i,i+4).all<{bucket:number,newer:string,older:string|null}>()
      if(rows.results.length!==4)return
      for(const row of rows.results){
        const now=JSON.parse(row.newer) as Record<string,Card>
        const prior=row.older===null?now:JSON.parse(row.older) as Record<string,Card>
        for(const [id,card] of Object.entries(now)){
          if(card?.id!==id||bucket(id)!==row.bucket)return
          if(card.ai&&!card.pending&&Object.hasOwn(prior,id))result.add(feed,prior[id],card)
        }
      }
    }
  }else if(previousChecked&&cards){
    const bins:Card[][]=Array.from({length:64},()=>[])
    for(const card of cards)if(card.ai&&!card.pending)bins[bucket(card.id)].push(card)
    // No second copy of the entire directory. Transport only changed old
    // buckets, bounded to eight at a time. Never compare the compact index.
    for(let i=0;i<64;i+=8){
      const batch=await db.prepare(`SELECT p.bucket,CASE WHEN p.payload=c.payload THEN NULL ELSE p.payload END AS old
        FROM enrich_blocks p JOIN enrich_blocks c ON c.revision=p.revision AND c.feed=p.feed AND c.bucket=p.bucket
        WHERE p.revision=? AND p.feed=? AND p.token=? AND c.token=? AND p.bucket>=? AND p.bucket<?`)
        .bind(revision,feed,current.previous,token,i,i+8).all<{bucket:number,old:string|null}>()
      if(batch.results.length!==8)return // Never market a partial comparison as complete.
      for(const row of batch.results){
        const old=row.old===null?null:JSON.parse(row.old) as Record<string,Card>
        for(const card of bins[row.bucket]){
          if(old===null)result.add(feed,card,card)
          else if(Object.hasOwn(old,card.id))result.add(feed,old[card.id],card)
        }
      }
    }
  }
  const {compared,total,changes}=result.snapshot()
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO market_digest(revision,feed,checked,previous_checked,compared,total,changes)
      SELECT s.revision,s.feed,s.checked,?,?,?,? FROM enrich_state s JOIN directory_meta m ON m.id=1 AND m.version=s.revision
      WHERE s.revision=? AND s.feed=? AND s.active=? AND s.previous IS ? AND s.checked=? AND s.issue IS NULL`)
      .bind(previousChecked,compared,total,changes,revision,feed,token,current.previous,checked),
    db.prepare('DELETE FROM market_digest WHERE checked<?').bind(checked-30*day)
  ])
}

export async function projectMarket(db:D1Database,now:number){
  // No downloads or new cron. Prioritise the two major accelerators.
  const queue=await db.prepare(`SELECT s.revision,s.feed,s.active,s.checked FROM directory_meta m
    JOIN enrich_state s ON m.version=s.revision WHERE m.id=1 AND s.issue IS NULL
    AND s.active IS NOT NULL AND s.checked BETWEEN ? AND ? AND s.lease<=?
    AND s.feed IN (SELECT value FROM json_each(?))
    AND NOT EXISTS (SELECT 1 FROM market_digest d WHERE d.revision=s.revision AND d.feed=s.feed AND d.checked=s.checked)
    ORDER BY CASE s.feed WHEN 'yc' THEN 0 WHEN 'speedrun' THEN 1 WHEN 'portfolio' THEN 2 ELSE 3 END,s.feed LIMIT 2`)
    .bind(now-25*3600+1,now,now,JSON.stringify(names)).all<{revision:string,feed:Feed,active:string,checked:number}>()
  for(const {revision,feed,active,checked} of queue.results){
    try{await publishDigest(db,revision,feed,active,checked)}
    catch{console.warn({event:'market_projection_retry',feed})}
  }
}

type SourceRow={feed:Feed,checked:number|null,previousChecked:number|null,issue:string|null,lease:number,changes:string|null,compared:number|null,total:number|null}
type SourceStatus='current'|'stale'|'failed'|'baseline'|'pending'
function unpack(feed:Feed,row:SourceRow){
  const detail:(Entry&{feed:Feed,checked:number,previousChecked:number})[]=[]
  if(!row.changes||!row.checked||!row.previousChecked||row.checked<=row.previousChecked||!row.compared)return {detail,unknown:false}
  const input=JSON.parse(row.changes) as Entry[]
  if(!Array.isArray(input)||input.length!==Math.min(row.total??0,limit))throw Error('digest_schema')
  let unknown=false
  for(const entry of input){
    // Explicit public projection. No generation tokens, original cards, notes
    // or additional columns from future schema versions go into a response.
    const {id,name,category,field,before,after,source:url,previousSource,provenance}=entry
    if(!idOK(id)||!words(name,120)||!Object.hasOwn(labels,category)||
      !words(field)||!labels[category].test(field)||!words(before)||!words(after)||
      !evidence.includes(provenance)||!source(feed,url)||!source(feed,previousSource))throw Error('digest_schema')
    // Revalidate cached public rows from the earlier comparator. Suppress
    // unsupported amounts without disabling other signals or rewriting D1.
    const result=compareMarketValue(field,before,after)
    if(result==='unknown')unknown=true
    if(result==='different')detail.push({feed,id,name,category,field,before,after,source:url,previousSource,provenance,
      checked:row.checked,previousChecked:row.previousChecked})
  }
  return {detail,unknown}
}
export async function marketDigest(db:D1Database,url:URL,now=Math.floor(Date.now()/1000)){
  const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{
    'Cache-Control':status===200?'public,max-age=120':'no-store','X-Content-Type-Options':'nosniff'}})
  if(url.search)return reply({error:'invalid'},400)
  try{
    const rows=(await db.prepare(`SELECT s.feed,s.checked,s.issue,s.lease,
      d.previous_checked AS previousChecked,d.changes,d.compared,d.total
      FROM directory_meta m JOIN enrich_state s ON s.revision=m.version
      LEFT JOIN market_digest d ON d.revision=s.revision AND d.feed=s.feed AND d.checked=s.checked
      WHERE m.id=1`).all<SourceRow>()).results
    const changes:ReturnType<typeof unpack>['detail']=[]
    const sources=names.map(feed=>{
      const row=rows.find(r=>r.feed===feed)
      const checked=row?.checked&&row.checked<=now?row.checked:null
      const available=!!(checked&&row?.changes)
      const {detail,unknown}=available?unpack(feed,row):{detail:[],unknown:false}
      changes.push(...detail)
      const status:SourceStatus=row?.issue||row?.lease&&row.lease<=now?'failed':!available||unknown&&!detail.length?'pending':
        now-checked!>=day+3600?'stale':!row.compared?'baseline':'current'
      const truncated=available&&(row.total??0)>limit
      const total=!available||row.total===null||unknown?null:truncated?(detail.length===limit?row.total:null):detail.length
      return {feed,checked,previousChecked:available?row.previousChecked:null,status,total,
        shown:detail.length,compared:available&&!unknown?row.compared:null,truncated:truncated||unknown}
    })
    const asOf=Math.max(0,...sources.map(s=>s.checked??0))||null
    const status=sources.every(s=>s.status==='current')?'ready':sources.some(s=>s.compared!==null)?'partial':'pending'
    return reply({asOf,status,sources,changes:changes.sort((a,b)=>b.checked-a.checked||rank(a,b))})
  }catch{
    // A missing migration or malformed materialization must never claim zero changes.
    return reply({status:'unavailable',asOf:null,sources:[],changes:[]},503)
  }
}
