export const sectors = ['coding', 'legal', 'support', 'health', 'sales', 'voice', 'infra', 'research', 'finance', 'creative', 'operations', 'education', 'other'] as const
export type Sector = typeof sectors[number]
export interface Company {
  slug: string
  name: string
  website: string
  summary: string
  sector: Sector
  source: string
  documentation?: string
  backer: string | null
  funding: number | null
  round: string | null
  announced: string | null
  fundingUrl: string | null
  origin?: 'curated' | 'wikidata' | 'directory'
  checked?: string
  currentListing?: {name:string,summary:string,source:string}
  inactiveListing?: {status:'Inactive',checked:string,source:string|null}
  cohorts?: {program:string, region:string, year:number, batch:string, aiBasis:string, source:string, proof:string|null}[]
  event?: {date:string, text:string, url:string} | null
  events?: {date:string,text:string,url:string}[]
  facts?: {kind:'valuation'|'funding'|'team',value:string|number,date:string|null,detail:string|null,source:string,checked:string}[]
  peers?: {slug:string,topic:string}[]
}
