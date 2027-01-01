import {marketDigest,type Entry} from '../market-digest.ts'
import type {Feed} from '../cloud-research.ts'
import type {Segment} from './strategy.ts'
import {compareProject} from './watch.ts'

// Map newly observed tasks to the three existing approved examples only.
// A change of public label is a reason to test evidence, not buyer demand.
const patterns:Record<Segment,RegExp>={
  founder:/用户研究|市场调研|竞品分析|竞争情报|\b(?:user research|customer interviews|market research|competitive intelligence)\b/i,
  operator:/财务处理|应付账款|发票处理|\b(?:invoice processing|accounts payable|invoice automation)\b/i,
  investor:/模拟用户|用户模拟|合成用户|\b(?:user simulation|synthetic users?|simulated users?)\b/i
}
type Source={feed:Feed,checked:number,previousChecked:number,status:string,truncated:boolean}
type Signal=Entry&Pick<Source,'feed'|'checked'|'previousChecked'>
type Basis=Pick<Signal,'feed'|'checked'|'previousChecked'|'id'|'field'|'provenance'>
export type Research={coverage:'partial'|'complete',current:number,topics:Partial<Record<Segment,Basis>>}

// Same validated projection as the public feed. No outbound request, per-user
// settings or raw descriptions. The reference locates a published digest row.
export async function research(db:D1Database,now:number):Promise<Research|null>{
  try{
    const r=await marketDigest(db,new URL('https://global-startup.org/venturescope/api/market-digest'),now)
    if(!r.ok)return null
    const view=await r.json<{status:string,sources:Source[],changes:Signal[]}>()
    const {sources,changes}=view
    const current=sources.filter(s=>s.status==='current')
    if(!current.length)return null
    const topics:Research['topics']={}
    for(const x of changes){
      if(x.category!=='业务'||x.source!==x.previousSource||
        !['目录记录','文本线索'].includes(x.provenance)||
        !Number.isSafeInteger(x.checked)||!Number.isSafeInteger(x.previousChecked)||
        x.previousChecked<=0||x.checked-x.previousChecked>72*3600||
        !current.some(s=>s.feed===x.feed&&s.checked===x.checked&&s.previousChecked===x.previousChecked))continue
      for(const segment of Object.keys(patterns) as Segment[]){
        const pattern=patterns[segment]
        if(topics[segment]||pattern.test(x.before)||!pattern.test(x.after))continue
        const {feed,id,field,provenance,checked,previousChecked}=x
        topics[segment]={feed,id,field,provenance,checked,previousChecked}
      }
    }
    const partial=current.length!==sources.length||current.some(s=>s.truncated)
    // A focused product or customer change may warrant a different proof
    // experiment even if it fell outside the source's top twenty examples.
    if(!topics.founder&&current.some(s=>s.feed==='yc')){
      const peers=await compareProject(db,now,view).catch(()=>[])
      const changed=peers.find(x=>x.next==='retest_overlap'&&x.task!=='data-retrieval')
      if(changed?.checked&&changed.previous&&changed.evidence){
        topics.founder={feed:'yc',id:changed.id,checked:changed.checked,previousChecked:changed.previous,
          field:changed.evidence.field,provenance:changed.evidence.provenance}
      }
    }
    return {coverage:partial?'partial':'complete',current:current.length,topics}
  }catch{return null}
}
