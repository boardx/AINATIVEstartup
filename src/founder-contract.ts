import type {FounderContext} from './founder-context.ts'
import type {Market} from './founder-market.ts'
import type {Trend} from './founder-trends.ts'

export type RouteId='service'|'partner'|'product'
export type Path={
  id:RouteId,title:string,offer:string,why:string,tradeoff:string,
  // Verifiable conditions set by the founder, not predictions of revenue.
  milestones:{period:string,action:string,gate:string}[],
  stop:string,moveTo:RouteId,trendId:string,
  aiNote?:string
}
export type Choice={
  key:'fit'|'revenue'|'control'|'reach',label:string,order:RouteId[],
  why:string,condition:string
}
export type Founder={
  discovery?:import('./audience.ts').Discovery,
  unified?:boolean,
  version:1,context:FounderContext,market:Market,
  // May be empty only for an unclear request. Show questions instead.
  paths:Path[],choices:Choice[],trends:Trend[],
  headline:string,conclusion:string,unknown:string,
  design:{input:string,ai:string,approval:string,feedback:string},
  economics:{unit:string,formula:string,metric:string,counter:string},
  aiUsed:boolean
}
/* report.founder.context = {task,buyer,buyerKnown,stage:'idea'|'pilot'|'selling'|'scale'|'unknown',
 signals:[{key,label,quote}],questions:string[],ready:boolean}
 market = {revision,checked,scope,pool:number,comparable:number,knownFunding:number,summary,limitation,
 signals:[{title,detail,url,date}]}.
 trends = [{id,title,publisher,date,url,observation,scenario,implication,watch,sectors:string[]}]
 choices[0] = fit; choices[*].order is best first. Each choice is a scenario, not a probability.
 Paths have no score. Paths[*].aiNote is optional best-effort conditional analysis from Workers AI.
 Include no separate download/print button in this view. app.js adds buttons.
*/
