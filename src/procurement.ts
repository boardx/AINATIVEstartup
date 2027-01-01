import type { Signal } from './demand.ts'
import {sourceJSON,clip} from './requests.ts'

// UK Cabinet Office, Open Government Licence v3. Each source advertises its
// own snapshot boundary with the opaque cursor. Never fetch a response URL.
const sources={
  finder:{endpoint:'https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search',limit:50,until:'publishedTo',
    notice:/^([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})-\d{1,16}$/i,
    process:/^ocds-b5fd17-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i},
  tender:{endpoint:'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages',limit:80,until:'updatedTo',
    notice:/^(\d{6}-20\d{2})$/,process:/^ocds-h6vhtk-[a-f0-9]{6}$/i}
}
type Kind=keyof typeof sources
type Release={
  id?:unknown,ocid?:unknown,date?:unknown,tag?:unknown,
  tender?:{status?:string,title?:unknown,description?:unknown,tenderPeriod?:{endDate?:unknown}}
}

// Date.parse alone accepts impossible dates and local clock times. An end
// date without a time is conservatively closed at midnight UTC.
function instant(value:unknown){
  if(typeof value!=='string'||!/^20\d\d-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/.test(value))return NaN
  const day=value.slice(0,10),midnight=Date.parse(day)
  if(!Number.isFinite(midnight)||new Date(midnight).toISOString().slice(0,10)!==day)return NaN
  return Date.parse(value)/1000
}

function continuation(first:URL,next:unknown,kind:Kind){
  const {endpoint,until}=sources[kind]
  const invalid=()=>Error('Unexpected procurement pagination')
  if(typeof next!=='string'||next.length>1024||!next.startsWith(endpoint+'?')||/[\s#]/.test(next))throw invalid()
  const params=new URL(next).searchParams
  for(const key of params.keys()){
    if(!['stages','limit',until,'cursor'].includes(key)||params.getAll(key).length!==1)throw invalid()
    if(first.searchParams.has(key)&&params.get(key)!==first.searchParams.get(key))throw invalid()
  }
  const cursor=params.get('cursor'),boundary=params.get(until)
  if(!cursor||cursor.length>300||!/^[A-Za-z0-9+/]+={0,2}$/.test(cursor))throw invalid()
  const url=new URL(first.href)
  if(boundary!==null){
    const utc=kind==='finder'?boundary:boundary+'Z'
    if(utc.length!==20||!Number.isFinite(instant(utc)))throw invalid()
    url.searchParams.set(until,boundary)
  }
  url.searchParams.set('cursor',cursor)
  return url
}

const retired=new Set(['tenderCancellation','award','awardUpdate','awardCancellation','contract','contractUpdate','contractAmendment','contractTermination'])
const inactive=new Set(['withdrawn','cancelled','unsuccessful','complete','closed','expired'])
function parse(item:Release,kind:Kind,now:number):Signal|undefined{
  const {endpoint,notice,process}=sources[kind]
  const id=typeof item?.id==='string'&&item.id.match(notice)?.[1]?.toLowerCase()
  const date=instant(item?.date)
  if(!id||!Number.isFinite(date)||date>now||date<=now-30*86400||!Array.isArray(item.tag))return
  if(item.ocid!==undefined&&(typeof item.ocid!=='string'||!process.test(item.ocid)))return
  const procurementId=item.ocid?.toLowerCase()
  const url=new URL('/Notice/'+id,endpoint).href
  const ref={url,date:Math.floor(date),...(procurementId?{procurementId}:{})}
  const tender=item.tender,deadline=Math.floor(instant(tender?.tenderPeriod?.endDate))
  const openTag=item.tag.some(t=>t==='tender'||t==='tenderAmendment'||t==='tenderUpdate')
  const closed=item.tag.some(t=>retired.has(t))||inactive.has(tender?.status??'')||openTag&&deadline<=now
  // A missing OCID can identify one public notice only. Never retire a
  // different notice or infer a process identifier from its release ID.
  if(closed)return procurementId?{...ref,closed:true,title:'',excerpt:''}:undefined
  if(!openTag)return
  const title=clip(tender?.title,180)
  if(title&&tender?.status==='active'&&Number.isFinite(deadline))
    return {...ref,deadline,title,excerpt:clip(tender.description,400)}
  // An incomplete correction blocks the earlier version in this window.
  // Without confirmation of closure, keep it out of the downstream feed.
  if(procurementId)return {...ref,title:'',excerpt:''}
}

function prefer(a:Signal,b:Signal){
  if(a.date!==b.date)return a.date>b.date
  if(a.closed!==b.closed)return !!a.closed
  if(a.deadline!==b.deadline)return (a.deadline??0)<(b.deadline??0)
  return a.url>b.url
}

export async function notices(now:number,kind:Kind){
  const {endpoint,limit}=sources[kind]
  let url=new URL(endpoint)
  url.search=new URLSearchParams({stages:'tender',limit:String(limit)}).toString()
  const latest=new Map<string,Signal>(),identified=new Set<string>()
  for(let page=0;page<2;page++){
    // Allow for a 20s cold response from Contracts Finder. Bound the total
    // well below the 180s lease. Failed pages trigger provider backoff.
    const data=await sourceJSON(url,kind==='finder'?25000:12000)
    if(!Array.isArray(data?.releases)||data.releases.length>limit)throw Error('Unexpected procurement response')
    for(const item of data.releases){
      const row=parse(item,kind,now)
      if(!row)continue
      if(row.procurementId)identified.add(row.url)
      const key=row.procurementId??row.url,previous=latest.get(key)
      // Page order is by source update, not necessarily publication time.
      // For ties prefer a retirement, then the earlier deadline.
      if(!previous||prefer(row,previous))latest.set(key,row)
    }
    if(page||data.links?.next==null)break
    url=continuation(url,data.links.next,kind)
  }
  return [...latest.values()].filter(row=>(row.closed||row.deadline!==undefined)&&
    (row.procurementId||!identified.has(row.url)))
}
export const procurementSources={contracts_finder:(now:number)=>notices(now,'finder'),find_a_tender:(now:number)=>notices(now,'tender')}
