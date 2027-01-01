// Test entry only. No public route, no business Cron, no production binding.
// Enqueue only from an isolated scheduled handler with a throwaway database.
import app from './index.ts'
import {runSyntheticProbe, type ProbeConfig, type Transport} from './nerve.ts'

export function scheduleProbe(ctx:ExecutionContext, env:Env, at:number, config:ProbeConfig,
                              transport:Transport) {
  const task=runSyntheticProbe(transport,config,at,async signal=>{
    const request=new Request<unknown,never>('https://startup.invalid/venturescope/api/health',{signal})
    const response=await app.fetch(request,env,ctx)
    // Application health returns 200 only for a nonempty catalog. Discard the
    // entire response: neither its contents nor a URL enter the event batch.
    await response.body?.cancel()
    return response.status===200
  }).catch(()=>({state:'dropped',attempts:0,accepted:0,dropped:2} as const))
  ctx.waitUntil(task.then(result=>{
    if (result.dropped) console.warn({event:'synthetic_probe_dropped',count:result.dropped})
    return result
  }))
}
