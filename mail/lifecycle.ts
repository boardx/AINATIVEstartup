// Local rehearsal only. No imports from this module exist in Worker entry
// points. Only synthetic event IDs are accepted. There is no network sender.
import {renderLifecycle,type LifecycleKind} from './lifecycle-templates.ts'

const project='global-startup'
type Kind=LifecycleKind|'marketing'
type Locale='zh'|'en'
type Event={
  project:typeof project,event:string,recipient:string,kind:Kind,locale:Locale
}
type Proof={
  owner:string, requested?:boolean, verifiedAccount?:boolean, registered?:boolean,
  signedPaidInvoice?:boolean, subscriptionActive?:boolean, ready?:boolean,
  originalSender?:boolean, authenticated?:boolean, group?:boolean, automated?:boolean,
  risk?:'safe'|'injection'|'privacy'|'refund'|'fraud'|'unknown', noContact?:boolean,
  alreadyCompleted?:boolean, doubleOptIn?:boolean, confirmedAt?:number
}
type Outcome='accepted'|'rate_limited'|'transient'|'uncertain'|'rejected'|'failed'
type ProviderEvent='queued'|'delivered'|'bounced'|'complained'|'failed'|'rejected'
type State='pending'|'retry'|'review'|'blocked'|'uncertain'|'accepted'|ProviderEvent
type Item={event:Event,state:State,attempts:number,due:number,since:number,version:string}
type Ticket='open'|'escalated'|'closed'|'reopened'
const id=/^fixture-[0-9a-z-]{1,45}$/
const isSupport=(kind:Kind)=>kind==='support'||kind==='complaint'
const day=86400000
const allKinds:Kind[]=['welcome','membership','report','support','complaint','marketing']
const fields=new Set(['project','event','recipient','kind','locale'])
const hardStop=new Set<State>(['rejected','bounced','complained','failed','blocked','review'])

// All proof flags represent server-side facts in the fixture. No mail content,
// model output or client assertion is converted into these facts.
export class LifecycleFixture {
  private outbox=new Map<string,Item>()
  private events=new Map<string,string>()
  private tickets=new Map<string,Ticket>()
  private optedOut=new Set<string>()
  private suppressed=new Set<string>()
  private history=new Map<string,number[]>()
  private traces:{kind:Kind,state:State,version:string,attempt:number,at:number,elapsedMs:number}[]=[]
  enabled=false
  // Even a fully consented candidate may only exercise a local fake adapter.
  mockMarketing=false
  private gate(e:Event,p:Proof,now:number):State {
    const kind=e.kind
    if(p.owner!==e.recipient||p.alreadyCompleted||this.suppressed.has(e.recipient))return 'blocked'
    if(p.noContact){this.suppress(e.recipient);return 'blocked'}
    if(isSupport(kind)){
      if(!p.originalSender||!p.authenticated||p.group||p.automated)return 'blocked'
      if(kind==='complaint')this.unsubscribe(e.recipient)
      if(p.risk!=='safe')return 'review'
      return 'pending'
    }
    if(kind==='marketing'){
      const sent=this.history.get(e.recipient)??[]
      if(!this.mockMarketing||this.optedOut.has(e.recipient)||!p.doubleOptIn||
          !p.confirmedAt||!Number.isSafeInteger(p.confirmedAt)||p.confirmedAt<=0||p.confirmedAt>now||
          sent.some(t=>now-t<7*day)||sent.filter(t=>now-t<31*day).length>=4)return 'blocked'
      return 'pending'
    }
    if(!p.verifiedAccount||!p.requested)return 'blocked'
    if(kind==='welcome')return p.registered?'pending':'blocked'
    if(!p.signedPaidInvoice||!p.subscriptionActive)return 'blocked'
    return kind==='membership'||p.ready?'pending':'blocked'
  }
  private set(row:Item,state:State,now:number){
    row.state=state
    this.traces.push({kind:row.event.kind,state,version:row.version,attempt:row.attempts,
      at:now,elapsedMs:Math.max(0,now-row.since)})
    return state
  }
  queue(event:Event,proof:Proof,now:number){
    if(!event||event.project!==project||!allKinds.includes(event.kind)||
        !id.test(event.event)||!id.test(event.recipient)||!['zh','en'].includes(event.locale)||
        Object.keys(event).some(k=>!fields.has(k))||event.recipient!==proof.owner)
      throw Error('Invalid fixture scope')
    const e={...event}
    const version=e.kind==='marketing'?'mock-only':renderLifecycle(e.kind,e.locale).version
    const key=[e.project,e.event,e.kind,e.recipient,version].join('|')
    const original=this.events.get(e.event)
    if(original && original!==key)throw Error('Mismatched event replay')
    if(original)return key
    const row:Item={event:e,version,state:'pending',attempts:0,due:now,since:now}
    const state=this.gate(e,proof,now)
    this.outbox.set(key,row)
    this.events.set(e.event,key)
    if(isSupport(e.kind)&&state!=='blocked')
      this.tickets.set(key,state==='review'||e.kind==='complaint'?'escalated':'open')
    this.set(row,state,now)
    return key
  }
  private get(key:string){
    const row=this.outbox.get(key)
    if(!row)throw Error('Unknown fixture event')
    return row
  }
  inspect(key:string){
    const {state,attempts,due}=this.get(key)
    return {state,attempts,due,ticket:this.tickets.get(key)}
  }
  ticket(key:string,action:'close'|'reopen',authorized:boolean){
    const current=this.tickets.get(key)
    if(!authorized||!current)return false
    if(action==='close'&&current!=='closed')this.tickets.set(key,'closed')
    else if(action==='reopen'&&current==='closed')this.tickets.set(key,'reopened')
    else return false
    return true
  }
  private cancel(recipient:string,all:boolean){
    for(const row of this.outbox.values()){
      if(row.event.recipient===recipient&&(all||row.event.kind==='marketing')&&
        ['pending','retry'].includes(row.state))this.set(row,'blocked',Date.now())
    }
  }
  unsubscribe(recipient:string){this.optedOut.add(recipient);this.cancel(recipient,false)}
  suppress(recipient:string){this.suppressed.add(recipient);this.cancel(recipient,true)}
  attempt(key:string,p:Proof,now:number,simulate:Outcome,jitter=Math.random()){
    const row=this.get(key)
    if(!['pending','retry'].includes(row.state)||row.due>now||!this.enabled)return row.state
    const gate=this.gate(row.event,p,now)
    if(gate!=='pending'){
      if(gate==='review')this.tickets.set(key,'escalated')
      return this.set(row,gate,now)
    }
    if(this.tickets.get(key)==='closed')return this.set(row,'blocked',now)
    row.attempts++
    if(simulate==='transient'||simulate==='rate_limited'){
      if(row.attempts>=3)return this.set(row,'failed',now)
      row.due=now+1000*2**(row.attempts-1)+Math.floor(500*Math.min(1,Math.max(0,jitter)))
      return this.set(row,'retry',now)
    }
    if(simulate==='rejected'){
      this.set(row,'rejected',now)
      this.suppress(row.event.recipient)
      return row.state
    }
    if(simulate==='accepted'&&row.event.kind==='marketing'){
      const recipient=row.event.recipient
      this.history.set(recipient,[...this.history.get(recipient)??[],now])
    }
    return this.set(row,simulate==='accepted'||simulate==='failed'?simulate:'uncertain',now)
  }
  provider(key:string,status:ProviderEvent,authenticated:boolean,now:number){
    const row=this.get(key)
    if(!authenticated||!row.attempts||!['accepted','uncertain','queued','delivered','bounced','failed'].includes(row.state)||
        !['queued','delivered','bounced','complained','failed','rejected'].includes(status)||
        status===row.state)return false
    const stop=status==='bounced'||status==='complained'||status==='rejected'
    if((hardStop.has(row.state)||row.state==='delivered')&&!stop)return false
    this.set(row,status,now)
    if(stop)this.suppress(row.event.recipient)
    return true
  }
  aggregate(){
    const rows=[...this.outbox.values()]
    const times=this.traces.filter(t=>t.state==='accepted').map(t=>t.elapsedMs).sort((a,b)=>a-b)
    return {project,mode:'fixture',attempts:rows.reduce((n,r)=>n+r.attempts,0),
      accepted:times.length,delivered:rows.filter(r=>r.state==='delivered').length,
      needsReview:rows.filter(r=>['failed','uncertain','review','rejected','bounced','complained'].includes(r.state)||
        this.tickets.get(this.events.get(r.event.event)??'')==='escalated').length,
      p95ms:times.length?times[Math.ceil(times.length*.95)-1]:null,
      verifiedRead:null,realRevenue:null,trace:this.traces.map(t=>({...t}))}
  }
}

// One-use capability for the isolated ticket fixture. The key and nonce
// claims exist only for the lifetime of this rehearsal. Never authenticates
// a customer or grants report, billing or account access.
export async function fixtureThreads(){
  const key=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
  if(!('type' in key)||key.type!=='secret')throw Error('Unexpected key type')
  const enc=new TextEncoder()
  const used=new Set<string>()
  const bind=(event:Event,nonce:string,expires:number)=>enc.encode(JSON.stringify([
    event.project,event.event,event.recipient,event.kind,nonce,expires
  ]))
  return {
    async issue(event:Event,now:number){
      if(event.project!==project||!isSupport(event.kind)||!id.test(event.event)||
        !id.test(event.recipient)||!Number.isSafeInteger(now))throw Error('Not a fixture ticket')
      const nonce=crypto.randomUUID(),expires=now+day
      const sig=await crypto.subtle.sign('HMAC',key,bind(event,nonce,expires))
      return {nonce,expires,sig}
    },
    async claim(event:Event,token:{nonce:string,expires:number,sig:ArrayBuffer},now:number){
      if(!token||!Number.isSafeInteger(now)||now>=token.expires||used.has(token.nonce))return false
      if(!await crypto.subtle.verify('HMAC',key,token.sig,bind(event,token.nonce,token.expires)))return false
      if(used.has(token.nonce))return false
      used.add(token.nonce)
      return true
    }
  }
}
