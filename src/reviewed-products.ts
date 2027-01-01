import {invoiceGroup} from './invoice-evidence.ts'
import {speedrunGroups} from './speedrun-evidence.ts'
import {domain} from './store.ts'

import {ycMore} from './yc-more.ts'
import {speedrunMore} from './speedrun-more.ts'

export const productGroups=[invoiceGroup,...ycMore,...speedrunGroups,...speedrunMore]
export const ycProfile=(profile:string)=>profile.startsWith('https://www.ycombinator.com/companies/')
type Identity={id:string,name:string,website:string|null,status:string|null,ai:number|boolean}
type Basis={kind:string,source:string,externalId?:string,batch?:string,year?:number}
// A mention by an investor is not evidence of a cohort. Check all identity
// constraints on one enrollment. Do not infer operating status from a URL.
export function reviewFor(row:Identity,links:Basis[]){
  if(!(row.ai===1||row.ai===true)||!row.website||!Array.isArray(links))return
  for(const {companies,key,task,englishTask,sector} of productGroups){
    const product=companies.find(p=>p.id===row.id)
    if(!product||row.name!==product.name)continue
    const yc=ycProfile(product.profile)
    if(!yc&&!product.profile.startsWith('https://speedrun.a16z.com/companies/'))return
    if(yc?row.status!=='Active':![null,'Unknown','Active'].includes(row.status))return
    try{
      const u=new URL(row.website)
      if(u.protocol!=='https:'||u.username||u.password||u.port||domain(u.href)!==product.host)return
    }catch{return}
    const year=product.year
    const entries=links.filter(l=>l?.kind===(yc?'yc':'speedrun'))
    const externalId='externalId' in product?product.externalId:`sr:${product.cohort}:${product.profile.split('/').at(-1)}`
    if(!entries.length||!entries.every(l=>l.externalId===externalId&&l.year===year&&l.batch===product.cohort&&l.source===product.profile))return
    return {key,task,englishTask,sector,product,year,yc}
  }
}
