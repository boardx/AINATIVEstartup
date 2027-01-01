import {publishDigest} from './market-digest.ts'
import {bucket,blocks,feeds,parseFeed,match,references,floors} from './cloud-research.ts'
import type {Feed} from './cloud-research.ts'
import {primary,issuers,primaryStatus} from './cloud-primary.ts'

const day=86400
type State={feed:Feed,attempts:number,checked:number|null,attempted:number,due:number,lease:number,stats:string|null,issue:string|null}
const names=Object.keys(feeds) as Feed[]
const thresholds:Record<Feed,number>={yc:5400,portfolio:700,speedrun:235,investment:950,proof:700,market:2750,funding:400,india:80}
const active='FROM enrich_blocks b JOIN enrich_state s ON b.revision=s.revision AND b.feed=s.feed AND b.token=s.active'
const stamp=(seconds:number)=>new Date(seconds*1000).toISOString().slice(0,10)
async function download(url:string,max:number):Promise<string>{
 const r=await fetch(url,{headers:{'User-Agent':'GlobalStartupBot/1.0 (+https://global-startup.org/)',Accept:'application/json,text/html,text/plain,*/*'},signal:AbortSignal.timeout(18000),redirect:'manual'})
 if(!r.ok||!r.body){await r.body?.cancel();throw Error('http_'+r.status)}
 const reader=r.body.getReader(),decoder=new TextDecoder()
 let bytes=0,body=''
 for(;;){
   const chunk=await reader.read()
   if(chunk.done)break
   bytes+=chunk.value.length
   if(bytes>max){await reader.cancel();throw Error('oversize')}
   body+=decoder.decode(chunk.value,{stream:true})
 }
 return body+decoder.decode()
}
export async function collect(feed:Feed,date:string){
 const base=feeds[feed]
 const raw=await download(base,feed==='yc'?16_000_000:6_000_000)
 const rows=parseFeed(feed,raw,date)
 if(feed==='speedrun'){
  const s=raw.match(/id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1]
  const keys:unknown=JSON.parse(s||'{}')?.props?.pageProps?.options?.cohorts
  if(!Array.isArray(keys)||keys.length>15||keys.length<7||!keys.every(k=>/^SR\d\d\d$/.test(k)))throw Error('format')
  for(const k of new Set(keys)){
    const prefix='sr:'+k+':'
    if(rows.some(c=>c.key.startsWith(prefix)))continue
    const other=parseFeed(feed,await download(base+'?cohort='+k,2400000),date)
    if(!other.length||other.some(c=>!c.key.startsWith(prefix)))throw Error('format')
    rows.push(...other)
  }
 }
 return rows
}
export function isDue(row:State|undefined,now:number){
 return !row||row.lease<=now&&row.due<=now
}
export async function dailyResearch(db:D1Database,now:number){
 await cycle(db,now)
 await primary(db,now,download)
 const due=await db.prepare("SELECT count(*) n FROM enrich_primary WHERE revision=(SELECT version FROM directory_meta WHERE id=1) AND feed='announcements' AND due>?").bind(now).first<{n:number}>()
 if(!due||due.n<4)await issuers(db,now,download)
}
export async function cycle(db:D1Database,now:number,collectFeed=collect){
 const meta=await db.prepare('SELECT version FROM directory_meta WHERE id=1').first<{version:string}>()
 if(!meta)return
 const rev=meta.version
 const results=await db.prepare('SELECT feed,attempts,checked,attempted,due,lease,stats,issue FROM enrich_state WHERE revision=?').bind(rev).all<State>()
 const state=new Map(results.results.map(r=>[r.feed,r]))
 const due=names.filter(f=>isDue(state.get(f),now)).sort((a,b)=>(state.get(a)?.due??0)-(state.get(b)?.due??0))
 if(!due.length)return
 // Limit work on every cron invocation. Paid delivery runs first.
 for(const f of due.slice(0,3)){
   const token=crypto.randomUUID()
   const locked=await db.prepare(`INSERT INTO enrich_state(revision,feed,token,lease,attempted,attempts)
    VALUES(?,?,?,?,?,1) ON CONFLICT(revision,feed) DO UPDATE SET
    token=excluded.token,lease=excluded.lease,attempted=excluded.attempted,attempts=attempts+1
    WHERE lease<=excluded.attempted AND due<=excluded.attempted RETURNING attempts,stats`)
    .bind(rev,f,token,now+900,now).first<{attempts:number,stats:string|null}>()
   if(!locked)continue
   try{
     const records=await collectFeed(f,stamp(now))
     if(records.length<floors[f]||records.length>18000)throw Error('volume')
     const refs=await references(db,rev,f)
     const {cards,stats}=match(f,records,refs)
     if(stats.matched<thresholds[f]||stats.conflicts>Math.max(5,records.length*.025)||
       (locked.stats&&stats.matched<JSON.parse(locked.stats).matched*.9))throw Error('identity')
     const payloads=blocks(cards)
     const insert=`INSERT INTO enrich_blocks(revision,feed,token,bucket,payload) VALUES(?,?,?,?,?)`
     // Write a private generation, then publish it with one compare-and-swap.
     let batch:D1PreparedStatement[]=[],size=0
     for(let n=0;n<payloads.length;n++){
       const s=payloads[n]
       if(size+s.length>380000||batch.length>=15){if(batch.length)await db.batch(batch);batch=[];size=0}
       batch.push(db.prepare(insert).bind(rev,f,token,n,s));size+=s.length
     }
     if(batch.length)await db.batch(batch)
     const done=JSON.stringify(stats)
     await db.batch([
       db.prepare(`UPDATE enrich_state SET previous=active,active=token,lease=0,attempts=0,issue=NULL,
         checked=?,due=?,stats=? WHERE revision=? AND feed=? AND token=? AND
         (SELECT count(*) FROM enrich_blocks WHERE revision=? AND feed=? AND token=?)=72`)
         .bind(now,now+day,done,rev,f,token,rev,f,token),
       db.prepare(`INSERT OR REPLACE INTO enrich_history(revision,feed,day,checked,stats)
          SELECT revision,feed,?,checked,stats FROM enrich_state WHERE revision=? AND feed=? AND active=?`)
          .bind(stamp(now),rev,f,token),
       db.prepare(`DELETE FROM enrich_blocks WHERE revision=? AND feed=? AND created<? AND token NOT IN
         (SELECT active FROM enrich_state WHERE revision=? AND feed=? UNION SELECT coalesce(previous,'') FROM enrich_state WHERE revision=? AND feed=?)`)
         .bind(rev,f,now-3600,rev,f,rev,f),
       db.prepare('DELETE FROM enrich_history WHERE revision=? AND feed=? AND day<?').bind(rev,f,stamp(now-90*day))
     ])
     // The published generation remains authoritative if its derivative is unavailable.
     await publishDigest(db,rev,f,token,now,cards).catch(()=>console.warn({event:'market_digest_skipped',feed:f}))
   }catch(e){
     const code=e instanceof Error?e.message:''
     const issue=/^(http_\d{3}|format|volume|oversize|identity|license|sample_only)$/.test(code)?code:
       code.includes('D1_')?'database':e instanceof SyntaxError?'format':'unavailable'
     const delay=issue==='sample_only'?7*day:[1800,7200,21600][locked.attempts-1]??day
     await db.prepare(`UPDATE enrich_state SET lease=0,issue=?,due=? WHERE revision=? AND feed=? AND token=? AND active IS NOT ?`)
       .bind(issue,now+delay,rev,f,token,token).run()
     console.warn({event:'directory_source_retry',feed:f,issue})
   }
 }
}

function directoryStatus(row:Pick<State,'lease'|'issue'|'checked'>|undefined,now:number){
 const age=row?.checked?now-row.checked:null
 const fresh=age!==null&&age>=0&&age<day+3600
 const status=row?.lease?(row.lease>now?'checking':'interrupted')
   :row?.issue?'failed':age===null?'pending':fresh?'current':'stale'
 return {fresh,status}
}

export async function cloudRead(db:D1Database,u:URL){
 const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':status===200?'public,max-age=120':'no-store','X-Content-Type-Options':'nosniff'}})
 const query=u.searchParams,id=query.get('id')
 if(query.size>1||query.size&&!(id&&/^[a-zA-Z0-9:_-]{1,142}$/.test(id)||query.get('index')==='1'))return reply({error:'invalid'},400)
 const revision=(await db.prepare('SELECT version FROM directory_meta WHERE id=1').first<{version:string}>())?.version
 if(!revision)return reply({error:'pending'},503)
 const now=Math.floor(Date.now()/1000)
 if(!query.size){
   const records=(await db.prepare(`SELECT feed,checked,attempted,due,issue,stats,lease,
     (SELECT h.checked FROM enrich_history h WHERE h.revision=s.revision AND h.feed=s.feed
       AND h.day<date(s.checked,'unixepoch') ORDER BY h.day DESC LIMIT 1) AS previousChecked
     FROM enrich_state s WHERE revision=?`).bind(revision).all<State & {previousChecked:number|null}>()).results
   const sources=names.map(feed=>{
     const r=records.find(s=>s.feed===feed)
     const previousChecked=r?.previousChecked??null
     const gap=r?.checked&&previousChecked?r.checked-previousChecked:null
     const {fresh,status}=directoryStatus(r,now)
     const dailyVerified=status==='current'&&gap!==null&&gap>=day&&gap<day+3600
     const lateRecovery=status==='current'&&gap!==null&&gap>=day+3600
     return {feed,previousChecked,dailyVerified,lateRecovery,status,checked:r?.checked??null,due:r?.due??null,issue:r?.issue??null,
       fresh,stats:r?.stats?JSON.parse(r.stats):null}
   })
   const primary=(await db.prepare(`SELECT feed,count(*) queued,count(attempted) attempted,count(checked) confirmed,
     count(issue) issues,max(checked) lastCheck,
     count(*) FILTER(WHERE status='current') AS current,count(*) FILTER(WHERE status='failed') AS failed,
     count(*) FILTER(WHERE status='checking') AS checking,count(*) FILTER(WHERE status='interrupted') AS interrupted,
     count(*) FILTER(WHERE status='stale') AS stale,count(*) FILTER(WHERE status='pending') AS pending
     FROM (SELECT feed,attempted,checked,issue,${primaryStatus} AS status FROM enrich_primary WHERE revision=?) GROUP BY feed`)
     .bind(now,now,revision).all()).results
   return reply({revision,sources,primary})
 }
 if(id){
   const result=(await db.prepare(`SELECT s.feed,s.checked,s.lease,s.issue,b.payload ${active} WHERE s.revision=? AND b.bucket=? ORDER BY s.feed`).bind(revision,bucket(id)).all<Pick<State,'feed'|'lease'|'issue'|'checked'>&{payload:string}>()).results
   const sources=result.flatMap(r=>{
     const cards=JSON.parse(r.payload)
     return Object.hasOwn(cards,id)?[{feed:r.feed,checked:r.checked,status:directoryStatus(r,now).status,card:cards[id]}]:[]
   })
   const direct=(await db.prepare(`SELECT feed,checked,card,${primaryStatus} AS status FROM enrich_primary WHERE revision=? AND feed IN ('announcements','profile') AND id=? AND card IS NOT NULL`)
     .bind(now,now,revision,id).all<{feed:string,checked:number,status:string,card:string}>()).results
   return reply({revision,id,sources:[...direct.map(r=>({...r,card:JSON.parse(r.card)})),...sources]})
 }
 const result=await db.prepare(`SELECT b.payload ${active} WHERE s.revision=? AND b.bucket>=64 ORDER BY s.feed,b.bucket`).bind(revision).all<{payload:string}>()
 const extra=await db.prepare(`SELECT id,json_extract(card,'$.name') name,json_extract(card,'$.flags') flags,
    json_extract(card,'$.ai') ai,json_extract(card,'$.fields') fields FROM enrich_primary
    WHERE revision=? AND card IS NOT NULL`).bind(revision).all<{id:string,name:string,flags:number,ai:number,fields:string}>()
 const more=extra.results.map(r=>JSON.stringify([r.id,r.name,'',r.ai,r.flags,JSON.parse(r.fields).map((f:string[])=>f[1]+' · '+f[2]),false]))
 return new Response('{"revision":'+JSON.stringify(revision)+',"rows":['+[...result.results.map(r=>r.payload.slice(1,-1)),...more].filter(Boolean).join(',')+']}',{headers:{'Content-Type':'application/json','Cache-Control':'public,max-age=600','X-Content-Type-Options':'nosniff'}})
}
