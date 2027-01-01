import {exact} from '../market-agent.ts'
import {marketDigest} from '../market-digest.ts'
import {day,policyWhere,type Policy} from './stages.ts'

// Company-owned research. Never inherit a customer's profile or favourite,
// never equate a change in a public directory with a buyer or a conversion.
const watch=[
  {id:'yc-32682',url:'https://www.ycombinator.com/companies/lato',task:'market-research'},
  {id:'conveo',url:'https://www.ycombinator.com/companies/conveo',task:'buyer-research'},
  {id:'yc-24893',url:'https://www.ycombinator.com/companies/exa',task:'data-retrieval'}
] as const
type Digest=Parameters<typeof exact>[1]
export async function compareProject(db:D1Database,now:number,view:Digest){
  const comparisons=[]
  for(const peer of watch){
    const {signals,steady}=await exact(db,view,peer.id)
    const proof=[...signals,...steady].find(x=>x.feed==='yc'&&x.source===peer.url&&x.previousSource===peer.url&&
      x.checked<=now&&x.checked>now-25*3600&&x.previousChecked<x.checked&&x.checked-x.previousChecked<=72*3600)
    const changes=signals.filter(x=>proof&&x.feed===proof.feed&&x.checked===proof.checked&&
      x.source===peer.url&&x.previousSource===peer.url)
    const fields=changes.map(x=>x.field).slice(0,8)
    const relevant=changes.find(x=>{
      const p=x.category==='业务'?/用户研究|市场调研|市场研究|竞争情报|竞品分析|market research|user research|competitive intelligence/i:
        x.category==='客户'?/产品团队|创业者|创业团队|founders?|product teams?/i:null
      return p&&['目录记录','文本线索'].includes(x.provenance)&&p.test(x.after)&&!p.test(x.before)
    })
    comparisons.push({id:peer.id,task:peer.task,checked:proof?.checked??null,previous:proof?.previousChecked??null,
      state:!proof?'unknown':fields.length?'changed':'comparable',fields,
      evidence:relevant?{field:relevant.field,provenance:relevant.provenance}:null,
      next:!proof?'await_evidence':relevant?'retest_overlap':
        fields.length?'verify_source':'hold'})
  }
  return comparisons
}

// Attach today's public watch once, without replacing an older policy decision,
// its figures, or the source timestamps. Decisions use fresh evidence directly.
export async function recordProjectWatch(db:D1Database,tick:number,policy:Policy){
  if(policy.mode!=='site'||tick%900!==0)return
  const date=Math.floor(tick/day)
  const row=await db.prepare(`SELECT c.tick,c.action,c.segment,c.variant,c.review_at FROM gs_choices c
    WHERE c.revision=? AND c.tick<=? AND NOT EXISTS(SELECT 1 FROM gs_daily WHERE day=? AND revision=c.revision
      AND json_type(summary,'$.projectWatch') IS NOT NULL) ORDER BY c.tick DESC LIMIT 1`)
    .bind(policy.revision,tick,date).first<{tick:number,action:string,segment:string,variant:string,review_at:number}>()
  if(!row)return
  const resp=await marketDigest(db,new URL('https://global-startup.org/venturescope/api/market-digest'),tick)
  if(!resp.ok)return
  const view=await resp.json<Digest>()
  // Wait for today's natural YC update. If the provider failed, mark the gap
  // on the last hourly window rather than reporting yesterday as today.
  const current=view.sources.some(x=>x.feed==='yc'&&x.status==='current'&&x.checked&&Math.floor(x.checked/day)===date)
  if(!current&&tick%day<23*3600)return
  const peers=current?await compareProject(db,tick,view):watch.map(({id,task})=>({id,task,state:'unknown',next:'await_evidence'}))
  const record=JSON.stringify({asOf:tick,choice:row.tick,action:row.action,segment:row.segment,variant:row.variant,
    reviewAt:row.review_at,peers,goal:'independent_payment_and_same_order_delivery'})
  // If the strategy itself was regenerated today there may be no separate
  // daily checkpoint. Seed that day's summary from the already-committed choice.
  await db.prepare(`INSERT INTO gs_daily(day,revision,tick,choice,summary)
    SELECT ?,p.revision,?,c.tick,json_insert(coalesce(json_extract(c.payload,'$.evidence'),'{}'),'$.projectWatch',json(?))
    FROM (SELECT revision FROM gs_policy WHERE ${policyWhere} AND mode='site' AND expires>unixepoch()) p
    JOIN gs_choices c ON c.revision=p.revision WHERE c.tick=? AND p.revision=? AND
    c.tick=(SELECT max(tick) FROM gs_choices WHERE revision=p.revision)
    AND (SELECT max(tick) FROM gs_stages WHERE revision=p.revision)=?
    AND ? BETWEEN unixepoch()-900 AND unixepoch()+60
    AND (c.tick>=? OR EXISTS(SELECT 1 FROM gs_daily WHERE day=? AND revision=p.revision))
    ON CONFLICT(day,revision) DO UPDATE SET summary=json_insert(gs_daily.summary,'$.projectWatch',json(?))
      WHERE json_type(gs_daily.summary,'$.projectWatch') IS NULL`)
    .bind(date,tick,record,row.tick,policy.revision,tick,tick,date*day,date,record).run()
}
