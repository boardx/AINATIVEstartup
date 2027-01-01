import {projectMarket} from './market-digest.ts'
import {runMarketAgent} from './market-agent.ts'

export async function runResearchQueue(db:D1Database,now:number){
  try{await projectMarket(db,now)}
  catch{console.warn({event:'market_digest_deferred'})}
  if(new Date(now*1000).getUTCMinutes()===57)await runMarketAgent(db,now)
}
