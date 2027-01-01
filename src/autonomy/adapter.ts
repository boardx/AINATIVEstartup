import {runAgent} from './engine.ts'
import {present} from './surface.ts'

// Keep the existing report, billing, directory, and customer routes authoritative.
type Original=Required<Pick<ExportedHandler<Env>,'fetch'|'scheduled'>>
export function autonomous(base:Original):Original{
  return {
    async fetch(req,env,ctx){
      const original=await base.fetch(req,env,ctx)
      if(req.method!=='GET')return original
      const url=new URL(req.url)
      if(!['global-startup.org','localhost','127.0.0.1'].includes(url.hostname))return original
      return present(original,url,env.DB)
    },
    async scheduled(controller,env,ctx){
      let failed=true
      try{await base.scheduled(controller,env,ctx);failed=false}
      finally{
        if(controller.cron==='2,7,12,17,22,27,32,37,42,47,52,57 * * * *'){
          try{await runAgent(env.DB,Math.floor(controller.scheduledTime/1000),failed)}
          catch{console.warn({event:'gs_strategy_failed'})}
        }
      }
    }
  }
}
// Project-admin binding only. Neither the public Worker nor the cross-project
// summary gets this method. The UI checks time, shape and all enums again.
export async function status(db:D1Database){
  const row=await db.prepare(`SELECT s.recorded AS observed,c.tick AS decisionAt,c.review_at AS reviewAt,
    p.mode,c.action,c.segment,c.variant,c.outcome,s.core,s.staff,s.demand,s.strategy
    FROM gs_policy p JOIN gs_stages s ON s.tick=(SELECT max(tick) FROM gs_stages)
    JOIN gs_choices c ON c.tick=(SELECT max(tick) FROM gs_choices WHERE revision=p.revision)
    WHERE p.singleton=1 AND p.mode IN ('site','observe') AND p.expires>unixepoch()
    AND s.revision=p.revision AND c.revision=p.revision AND s.tick BETWEEN unixepoch()-900 AND unixepoch()`)
    .first()
  return row?{v:1,project_id:'global-startup',...row}:null
}
