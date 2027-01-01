// Server only. Closed subset of Agent Nerve Center v1.
// No network default, browser relay, customer identifiers or production target.
const project = 'global-startup'
const localOrigin = 'https://collector.invalid'
const routes = ['landing','product','search','signup','onboarding','checkout','workspace','report','delivery','settings','other'] as const
const stages = ['visit','signup','activation','qualified_lead','checkout','paid','delivered','repeat'] as const
const channels = ['direct','organic','referral','partner','social','email','other'] as const
const outcomes = ['ok','error','timeout','blocked','cancelled','pending'] as const
const deliveryStates = ['pending','accepted','rejected','error','timeout','blocked','cancelled'] as const
const vitals = ['TTFB','LCP','INP','CLS'] as const
const costs = ['model','hosting','payment_fee','fulfillment','other'] as const
type Route = typeof routes[number]
type Stage = typeof stages[number]
type Outcome = typeof outcomes[number]

export type Observation =
  | {type:'heartbeat', status:'ok'|'error'}
  | {type:'request', route:Route, status:Outcome, duration_ms:number}
  | {type:'web_vital', route:Route, metric:typeof vitals[number], duration_ms:number}
  | {type:'journey', stage:Stage, route:Route, channel:typeof channels[number]}
  | {type:'agent_run', stage:Stage, status:Outcome, duration_ms:number}
  | {type:'delivery', status:typeof deliveryStates[number], duration_ms:number}
  | {type:'payment'|'refund', amount_cents:number}
  | {type:'cost', metric:typeof costs[number], amount_cents:number}
  | {type:'human_intervention', stage:Stage}

const integer = (x:unknown, min:number, max:number) =>
  typeof x==='number' && Number.isSafeInteger(x) && min<=x && x<=max
const validTime = (at:number, now=Date.now()) => integer(at,now-86_400_000,now+120_000)
const member = (values:readonly string[]) => (x:unknown) => typeof x==='string' && values.includes(x)
const duration = (x:unknown) => integer(x,0,3_600_000)
const amount = (x:unknown) => integer(x,1,100_000_000)
const stage = member(stages), route = member(routes), status = member(outcomes)
const rules: Record<Observation['type'],Record<string,(x:unknown)=>boolean>> = {
  heartbeat: {status:member(['ok','error'])},
  request: {route,status,duration_ms:duration},
  journey: {stage,route,channel:member(channels)},
  web_vital: {route,metric:member(vitals),duration_ms:duration},
  agent_run: {stage,status,duration_ms:duration},
  delivery: {status:member(deliveryStates),duration_ms:duration},
  human_intervention: {stage},
  payment: {amount_cents:amount}, refund: {amount_cents:amount},
  cost: {metric:member(costs),amount_cents:amount}
}
const randomId = () => crypto.randomUUID().replaceAll('-','')

// Reconstruct primitives from own data properties. No spreads of caller data,
// arbitrary extension fields, user-supplied sessions, IDs, timestamps or basis.
function fields(input:Observation) {
  if (!input || typeof input!=='object' || Object.getPrototypeOf(input)!==Object.prototype) return null
  const type = Object.getOwnPropertyDescriptor(input,'type')?.value as Observation['type']
  if (typeof type!=='string' || !Object.hasOwn(rules,type)) return null
  const entries = Object.entries(rules[type])
  if (Reflect.ownKeys(input).length!==entries.length+1) return null
  const result:Record<string,unknown> = {type}
  for (const [key,check] of entries) {
    const value:unknown = Object.getOwnPropertyDescriptor(input,key)?.value
    if (!check(value)) return null
    result[key] = value
  }
  return result
}

// Local contract fixtures only, never queued for transport. One synthetic
// journey per batch. No mapping between sessions and real users or accounts.
export function syntheticExample(observations:readonly Observation[]) {
  if (!Array.isArray(observations) || !observations.length || observations.length>20) return null
  const at = Date.now(), events = []
  let session:string|undefined
  for (const observation of observations) {
    const data = fields(observation)
    if (!data) return null
    if (data.type==='journey') data.session = session ??= randomId()
    events.push({v:1, id:randomId(), at, basis:'synthetic', ...data})
  }
  return {events}
}

export type Transport = (request:Request)=>Promise<Response>
export type ProbeConfig = {
  VO_ENV?:string, VO_SYNTHETIC_ENABLED?:string, VO_LIVE_ENABLED?:string,
  VO_COLLECTOR_ORIGIN?:string, VO_PROJECT_TOKEN?:string
}
type Health = (signal:AbortSignal)=>Promise<boolean>
const disabled = {state:'disabled', attempts:0, accepted:0, dropped:0} as const

// Bound our wait even if a test double, database read or body reader ignores
// cancellation. Do not launch overlapping retries for a hung operation.
async function bounded<T>(work:(signal:AbortSignal)=>Promise<T>) {
  const controller=new AbortController()
  let timer:ReturnType<typeof setTimeout>|undefined
  const timeout=new Promise<undefined>(resolve=>{
    timer=setTimeout(()=>{resolve(undefined); controller.abort()},2000)
  })
  try {return await Promise.race([work(controller.signal),timeout])}
  finally {clearTimeout(timer)}
}

async function eventId(at:number, type:string) {
  // Same project, synthetic tick and type => same ID even after a Cron redelivery.
  const digest = await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(`venture-synthetic-v1:${project}:${at}:${type}`))
  return Array.from(new Uint8Array(digest,0,16),n=>n.toString(16).padStart(2,'0')).join('')
}

async function receipt(response:Response) {
  if (!response.body || !response.headers.get('content-type')?.startsWith('application/json')) return null
  const reader=response.body.getReader()
  const bytes=new Uint8Array(1024)
  let size=0
  try {
    for (;;) {
      const {value,done}=await reader.read()
      if (done) break
      if (size+value.length>bytes.length) return null
      bytes.set(value,size)
      size+=value.length
    }
    const data=JSON.parse(new TextDecoder().decode(bytes.subarray(0,size)))
    return data?.project===project && data.submitted===2 && integer(data.accepted,0,2)
      ? data.accepted as number : null
  } catch {return null}
  finally {await reader.cancel().catch(()=>{})}
}

// Staging-only, one bounded pair per scheduled invocation. No external
// transport is installed. Both a new pin and a reviewed binding are required
// before an isolated remote trial. Production flags can never select this path.
export async function runSyntheticProbe(transport:Transport, config:ProbeConfig, at:number, health:Health) {
  const token=config.VO_PROJECT_TOKEN
  if (config.VO_ENV!=='staging' || config.VO_SYNTHETIC_ENABLED!=='true' ||
      (config.VO_LIVE_ENABLED!==undefined && config.VO_LIVE_ENABLED!=='false') ||
      config.VO_COLLECTOR_ORIGIN!==localOrigin || typeof transport!=='function' ||
      typeof token!=='string' || !/^[a-zA-Z0-9_-]{32,160}$/.test(token) || !validTime(at)) return disabled
  const started=Date.now()
  let healthResult:boolean|undefined=false
  try {healthResult=await bounded(health)} catch { /* never forward errors */ }
  const status=healthResult===true?'ok':'error'
  const elapsed=Math.min(3_600_000,Math.max(0,Date.now()-started))
  const probe=syntheticExample([{type:'heartbeat',status},
    {type:'request',route:'other',status:healthResult===undefined?'timeout':status,duration_ms:elapsed}])
  let attempts=0
  const dropped=()=>({state:'dropped',attempts,accepted:0,dropped:2} as const)
  if (!probe) return dropped()
  for (const [index,event] of probe.events.entries()) {
    event.at=at
    event.id=await eventId(at,index===0?'heartbeat':'request')
  }
  const body=JSON.stringify(probe)
  if (new TextEncoder().encode(body).length>16384) return dropped()
  while (attempts<3 && validTime(at)) {
    if (attempts) {
      const delay=100*2**(attempts-1) + crypto.getRandomValues(new Uint8Array(1))[0]%50
      await new Promise(resolve=>setTimeout(resolve,delay))
    }
    attempts++
    try {
      const result=await bounded(async signal=>{
        const response=await transport(new Request(localOrigin+'/api/v1/events',{
          method:'POST',redirect:'error',signal,body,
          headers:{'Content-Type':'application/json','X-Venture-Project':project,Authorization:'Bearer '+token}
        }))
        if (response.status===202) return receipt(response)
        await response.body?.cancel().catch(()=>{})
        return [502,503,504].includes(response.status)?'retry' as const:null
      })
      if (result==='retry') continue
      if (result==null) return dropped()
      return {state:'acknowledged',attempts,accepted:result,dropped:0} as const
    } catch { /* Retry with identical bytes, never log an exception or credential. */ }
  }
  return dropped()
}
