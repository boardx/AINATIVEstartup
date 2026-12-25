import type { Signal } from './demand.ts'
import {sourceJSON,clip} from './requests.ts'

// UK Open Government Licence. Read active OCDS notices only. The public URL is
// reconstructed from the notice ID to prevent arbitrary external redirects.
export async function notices(now:number,kind:'finder'|'tender'){
  const url=new URL(kind==='finder'?'https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search':
    'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages')
  url.search=new URLSearchParams({stages:'tender',limit:kind==='finder'?'50':'80'}).toString()
  const data=await sourceJSON(url)
  if(!Array.isArray(data.releases))throw Error('Unexpected procurement response')
  const rows:Signal[]=[]
  for(const item of data.releases.slice(0,100)){
    if(!item?.tender||item.tender.status!=='active'||!Array.isArray(item.tag)||!item.tag.some((t:unknown)=>t==='tender'||t==='tenderAmendment'))continue
    const date=Date.parse(item.date)/1000
    // A day without a closing time is conservatively removed at midnight UTC.
    const deadline=Date.parse(item.tender.tenderPeriod?.endDate)/1000
    if(!Number.isFinite(date)||date>now||date<=now-30*86400||!Number.isFinite(deadline)||deadline<=now)continue
    const title=clip(item.tender.title,180),excerpt=clip(item.tender.description,400)
    if(!title||typeof item.id!=='string')continue
    const id=kind==='finder'?item.id.match(/^([a-f0-9-]{36})-\d+$/i)?.[1]:item.id.match(/^(\d{6}-20\d{2})$/)?.[1]
    if(!id)continue
    rows.push({url:(kind==='finder'?'https://www.contractsfinder.service.gov.uk/Notice/':'https://www.find-tender.service.gov.uk/Notice/')+id,
      date:Math.floor(date),deadline:Math.floor(deadline),title,excerpt})
  }
  return rows
}
export const procurementSources={contracts_finder:(now:number)=>notices(now,'finder'),find_a_tender:(now:number)=>notices(now,'tender')}
