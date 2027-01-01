import {primaryProfile} from './cloud-research.ts'
import type {Card} from './cloud-research.ts'
type Download=(url:string,max:number)=>Promise<string>
type Target={id:string,url:string,key:string,name:string,site:string|null,flags:number,ai:number}

// Bind the same read timestamp twice. An unfinished attempt has no issue,
// and its attempted timestamp is newer than the retained successful card.
export const primaryStatus=`CASE
 WHEN issue IS NOT NULL THEN 'failed'
 WHEN attempted IS NULL THEN 'pending'
 WHEN checked IS NULL OR attempted>checked THEN
   CASE WHEN ?-attempted BETWEEN 0 AND 899 THEN 'checking' ELSE 'interrupted' END
 WHEN card IS NOT NULL AND checked=attempted AND ? BETWEEN checked AND due-1 THEN 'current'
 ELSE 'stale' END`

export async function primary(db:D1Database,now:number,download:Download){
 const rev=(await db.prepare('SELECT version FROM directory_meta WHERE id=1').first<{version:string}>())?.version
 if(!rev)return
 const t=crypto.randomUUID()
 // One primary profile per scheduled tick. Back off the entire lane on a block.
 const pick=await db.prepare(`UPDATE enrich_primary SET token=?,attempted=?,due=?,issue=NULL
   WHERE revision=? AND feed='profile' AND id=(
     SELECT id FROM enrich_primary WHERE revision=? AND feed='profile' AND due<=?
     ORDER BY due,priority,id LIMIT 1)
   AND due<=? AND NOT EXISTS(SELECT 1 FROM enrich_primary WHERE revision=? AND feed='profile'
      AND issue IN ('http_429','http_403','blocked') AND attempted>?)
   RETURNING id,url,external_id AS key`).bind(t,now,now+day,rev,rev,now,now,rev,now-day).first<Pick<Target,'id'|'url'|'key'>>()
 if(!pick)return
 const values=[rev,pick.id,t]
 try{
  const row=await db.prepare('SELECT name,website AS site,ai,kinds AS flags FROM directory_profiles WHERE version=? AND id=?').bind(rev,pick.id).first<Target>()
  if(!row||!/^https:\/\/www\.ycombinator\.com\/companies\/[a-z0-9-]{1,125}$/.test(pick.url))throw Error('identity')
  const html=await download(pick.url,1600000)
  const card:Card={...primaryProfile(html,{...row,...pick},new Date(now*1000).toISOString().slice(0,10)),id:pick.id,
      flags:row.flags,ai:!!row.ai,peers:[],pending:false}
  if(!card.fields.length)throw Error('format')
  await db.prepare(`UPDATE enrich_primary SET checked=?,due=?,card=?,issue=NULL
    WHERE revision=? AND feed='profile' AND id=? AND token=?`).bind(now,now+day*21,JSON.stringify(card),...values).run()
 }catch(e){
  const msg=e instanceof Error?e.message:''
  const code=/^(identity|http_\d{3}|format|oversize)$/.test(msg)?msg:'unavailable'
  await db.prepare(`UPDATE enrich_primary SET issue=? WHERE revision=? AND feed='profile' AND id=? AND token=?`).bind(code,...values).run()
 }
}
const day=86400

// Previously reviewed, dated issuer releases. An assertion disappears from the
// next generation if it no longer matches the issuer's release. No page prose
// is copied, no discovered links, redirects or model calls are followed.
type Claim=['融资'|'估值'|'收入'|'团队'|'客户',string,string,RegExp]
const notices:{id:string,name:string,url:string,date:string,claims:Claim[]}[]=[
 {id:'cursor',name:'Cursor',url:'https://cursor.com/blog/series-d',date:'2025-11-13',claims:[
  ['融资','D 轮','23 亿美元',/Series D of \$2\.3B/i],
  ['估值','投后估值','293 亿美元',/\$29\.3B post.money valuation/i],
  ['收入','年化收入','超过 10 亿美元',/crossed \$1B in annualized revenue/i],
  ['团队','公司规模','超过 300 人',/team of over 300 engineers/i]
 ]},
 {id:'ref-09153b1034a9b69c7e4e59',name:'Anthropic',url:'https://www.anthropic.com/news/series-h',date:'2026-05-28',claims:[
  ['融资','H 轮','650 亿美元',/\$65 (?:billion|bn) in Series H/i],
  ['估值','投后估值','9,650 亿美元',/\$965 billion post.money/i],
  ['收入','收入年化运行率','超过 470 亿美元',/run.rate revenue crossed \$47 billion/i]
 ]},
 {id:'portfolio-pf:370827',name:'OpenAI',url:'https://openai.com/index/accelerating-the-next-phase-ai/',date:'2026-03-31',claims:[
  ['融资','承诺资本','1,220 亿美元',/\$122 billion in committed capital/i],
  ['估值','投后估值','8,520 亿美元',/post money valuation of \$852 billion/i],
  ['收入','当时月收入','20 亿美元',/generating \$2B in revenue per month/i],
  ['客户','订阅用户','超过 5,000 万',/over 50 million subscribers/i]
 ]},
 {id:'elevenlabs',name:'ElevenLabs',url:'https://elevenlabs.io/blog/500m-arr-and-new-investors',date:'2026-05-05',claims:[
  ['收入','年度经常性收入 ARR','超过 5 亿美元',/surpassed \$500 million ARR/i]
 ]}
]
export async function issuers(db:D1Database,now:number,download:Download){
 for(const notice of notices){
  const token=crypto.randomUUID()
  const r=await db.prepare(`INSERT INTO enrich_primary(revision,feed,id,external_id,url,priority,token,due,attempted)
   SELECT m.version,'announcements',p.id,?, ?,0,?,?,? FROM directory_meta m JOIN directory_profiles p ON p.version=m.version
    WHERE m.id=1 AND p.id=? AND p.name=?
   ON CONFLICT(revision,feed,id) DO UPDATE SET token=excluded.token,attempted=excluded.attempted,due=excluded.due,issue=NULL
    WHERE due<=excluded.attempted RETURNING revision`).bind(notice.name,notice.url,token,now+day,now,notice.id,notice.name).first<{revision:string}>()
  if(!r)continue
  let card:Card|null=null,issue=null
  try{
   const raw=await download(notice.url,3500000)
   const copy=raw.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ')
   const fields:Card['fields']=[]
   if(copy.toLowerCase().includes(notice.name.toLowerCase())){
     for(const [cat,k,v,pattern] of notice.claims)if(pattern.test(copy))fields.push([cat,k+' · '+notice.date,v,'公司公告'])
   }
   if(fields.length)card={id:notice.id,name:notice.name,key:notice.id,url:notice.url,site:'',fields,flags:0,ai:true,peers:[],pending:false}
   else issue='format'
  }catch{issue='unavailable'}
  await db.prepare(`UPDATE enrich_primary SET card=coalesce(?,card),checked=CASE WHEN ? IS NULL THEN ? ELSE checked END,
     issue=? WHERE revision=? AND feed='announcements' AND id=? AND token=?`)
    .bind(card?JSON.stringify(card):null,issue,now,issue,r.revision,notice.id,token).run()
 }
}
