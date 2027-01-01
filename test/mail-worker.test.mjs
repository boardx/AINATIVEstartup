// No external connections. Incoming messages are disposable MIME streams.
// Only the reply method of the original incoming message can accept a reply.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {test} from 'node:test'
import worker from '../mail/worker.ts'

const schema=readFileSync(new URL('../mail/schema.sql',import.meta.url),'utf8')
const hello='hello@global-startup.org'
const support='support@global-startup.org'

// Use the actual D1 schema, constraint checks and SQL predicates in memory.
function fixture(t,{enabled=true,services={}}={}) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(schema)
  db.exec(readFileSync(new URL('../mail/consultations.sql',import.meta.url),'utf8'))
  if(enabled)db.exec('UPDATE controls SET service_replies=1')
  const prepare=(sql,args=[])=>{
    const stmt=db.prepare(sql)
    const execute=()=>{
      const before=db.prepare('SELECT total_changes() AS n').get().n
      const results=stmt.columns().length?stmt.all(...args):(stmt.run(...args),[])
      const changes=db.prepare('SELECT total_changes() AS n').get().n-before
      return {success:true,results,meta:{changes}}
    }
    return {
      bind:(...values)=>prepare(sql,values),
      async first(column) {
        const row=stmt.get(...args)
        return (column==null?row:row?.[column])??null
      },
      run:async()=>execute(),all:async()=>execute(),execute
    }
  }
  const MAIL={
    prepare,
    async batch(statements){
      db.exec('BEGIN')
      try{
        const results=statements.map(s=>s.execute())
        db.exec('COMMIT')
        return results
      }catch(error){db.exec('ROLLBACK');throw error}
    }
  }
  const checks=[]
  const env={...services,MAIL,PROBE_REPLY:{async send(payload){checks.push(payload);return {messageId:'<self@test.example>'}}}}
  const rows=()=>db.prepare('SELECT * FROM inbox ORDER BY rowid').all()
  const replies=[],rejects=[]
  let sequence=0
  async function receive({
    to=hello,from='buyer@test.example',id='test-'+(++sequence),
    subject='Pricing',body='How much is the Team plan?',headers={},fail=false
  }={}){
    const fields={
      'Message-ID':'<'+id+'@test.example>',
      'From':'Prospective buyer <'+from+'>','To':to,Subject:subject,
      'MIME-Version':'1.0','Content-Type':'text/plain; charset=utf-8',
      ...headers
    }
    const wire=Object.entries(fields).map(([key,value])=>key+': '+value).join('\r\n')+'\r\n\r\n'+body+'\r\n'
    const bytes=new TextEncoder().encode(wire)
    const message={
      to,from,headers:new Headers(fields),raw:new Response(bytes).body,rawSize:bytes.length,
      setReject(reason){rejects.push(reason)},
      async reply(builder){
        replies.push({builder,to:from,id})
        if(fail)throw Error('Synthetic SMTP failure, no real connection')
        return {messageId:'<reply-'+id+'@global-startup.org>'}
      }
    }
    await worker.email(message,env,{})
  }
  return {db,receive,rows,replies,rejects,checks,cleanup:()=>worker.scheduled({},env,{})}
}

test('default settings save an unsent draft, never retroactively reply on replay',async t=>{
  const {db,receive,rows,replies}=fixture(t,{enabled:false})
  await receive({id:'default'})
  assert.equal(rows().length,1)
  const [mail]=rows()
  assert.equal(mail.source,'customer')
  assert.equal(mail.state,'draft')
  assert.equal(mail.recipient,'hello')
  assert.equal(mail.attempted,null)
  assert.match(mail.draft_text,/199/)
  assert.match(mail.draft_text,/1,490/)
  assert.equal(replies.length,0)
  db.exec('UPDATE controls SET service_replies=1')
  await receive({id:'default'})
  assert.equal(replies.length,0)
  assert.equal(rows().length,1)
})

test('enabled customer service replies only in-thread with fixed text and one receipt',async t=>{
  const {receive,rows,replies,rejects}=fixture(t)
  await receive({id:'billing-help',to:support,subject:'Cancel my paid subscription',body:'customer-private-marker'})
  assert.deepEqual(rejects,[])
  assert.equal(replies.length,1)
  const [{builder,to}]=replies
  assert.equal(to,'buyer@test.example')
  assert.equal(typeof builder.from==='string'?builder.from:builder.from.email,support)
  for(const key of ['to','cc','bcc'])assert.equal(key in builder,false)
  assert.doesNotMatch(JSON.stringify(builder),/customer-private-marker/)
  assert.match(builder.text,/Stripe/)
  const [mail]=rows()
  assert.equal(mail.topic,'billing')
  assert.equal(mail.state,'accepted')
  assert.equal(mail.recipient,'support')
  assert.ok(mail.attempted&&mail.replied&&mail.receipt)
  await receive({id:'billing-help',to:support,subject:'Cancel my paid subscription',body:'customer-private-marker'})
  assert.equal(replies.length,1)
  assert.equal(rows().length,1)
})

test('duplicate concurrent deliveries reserve at most one reply',async t=>{
  const {receive,rows,replies}=fixture(t)
  await Promise.all([receive({id:'duplicate'}),receive({id:'duplicate'})])
  assert.equal(rows().length,1)
  assert.equal(replies.length,1)
})

test('a refusal suppresses later mail from that address across both aliases',async t=>{
  const {receive,rows,replies,db}=fixture(t)
  await receive({subject:'Unsubscribe',body:'Please do not contact me.'})
  assert.equal(rows()[0].state,'stopped')
  const keys=db.prepare('SELECT sender_key FROM suppressions').all()
  assert.equal(keys.length,1)
  assert.ok(!keys[0].sender_key.includes('@'))
  await receive({to:support})
  assert.equal(replies.length,0)
  await receive({from:'another@test.example'})
  assert.equal(replies.length,1)
  assert.equal(replies[0].to,'another@test.example')
})

test('automated and mailing-list traffic never creates a reply loop',async t=>{
  const {receive,replies}=fixture(t)
  await receive({headers:{'Auto-Submitted':'auto-replied'}})
  await receive({from:'list@test.example',headers:{'List-Id':'Example <list.test.example>'}})
  assert.equal(replies.length,0)
})

test('daily customer cap is shared by addresses, including concurrent deliveries',async t=>{
  const {receive,rows,replies}=fixture(t)
  await Promise.all(Array.from({length:5},(_,i)=>receive({to:i%2?hello:support,from:'customer'+i+'@test.example'})))
  assert.equal(replies.length,3)
  assert.equal(rows().filter(row=>row.state==='accepted').length,3)
  assert.equal(rows().filter(row=>row.attempted!==null).length,3)
  assert.equal(rows().length,5)
})

test('a failed attempt is not replayed or resent by scheduled cleanup',async t=>{
  const {receive,replies,rows,cleanup}=fixture(t)
  await receive({id:'failure',fail:true})
  assert.equal(replies.length,1)
  assert.ok(['failed','uncertain'].includes(rows()[0].state))
  assert.equal(rows()[0].replied,null)
  await receive({id:'failure'})
  await cleanup()
  assert.equal(replies.length,1)
  assert.equal(rows().length,1)
})

test('retention removes old message data without reviving a suppressed address',async t=>{
  const {receive,db,rows,replies,cleanup}=fixture(t)
  await receive({subject:'Stop',body:'No thanks'})
  db.exec('UPDATE inbox SET created=unixepoch()-31*86400')
  await receive({from:'new@test.example'})
  await cleanup()
  assert.equal(rows().length,1)
  assert.equal(rows()[0].sender,'new@test.example')
  await receive()
  assert.equal(replies.length,1)
  assert.equal(replies[0].to,'new@test.example')
})

test('unknown aliases and non-project recipient domains are rejected without storage',async t=>{
  const {receive,replies,rejects,rows}=fixture(t)
  await receive({to:'hello@other.example'})
  await receive({to:'nobody@global-startup.org'})
  assert.equal(replies.length,0)
  assert.equal(rows().length,0)
  assert.equal(rejects.length,2)
})

test('incoming followups, groups and alternate return addresses are held',async t=>{
  const {receive,replies,rows}=fixture(t)
  const variants=[
    {'In-Reply-To':'<previous@test.example>'},
    {'Cc':'another@test.example'},
    {'Reply-To':'different@test.example'},
    {'Message-ID':''}
  ]
  for (const [i,headers] of variants.entries()) await receive({from:'hold'+i+'@test.example',headers})
  assert.equal(replies.length,0)
  assert.equal(rows().length,variants.length)
  for (const row of rows()){
    assert.equal(row.state,'held')
    assert.equal(row.attempted,null)
  }
})

test('customer cooldown crosses aliases and leaves a second request in draft',async t=>{
  const {receive,replies,rows,db}=fixture(t)
  await receive()
  await receive({to:support,subject:'How do I sign in?'})
  assert.equal(replies.length,1)
  assert.equal(rows()[1].state,'draft')
  assert.equal(rows()[1].reason,'rate_limit')
  db.exec('UPDATE inbox SET attempted=unixepoch()-601 WHERE attempted IS NOT NULL')
  await receive({to:support})
  assert.equal(replies.length,2)
  assert.equal(rows()[2].state,'accepted')
  assert.equal(rows()[1].attempted,null)
})

test('recipient opt-out is honored even when automatic service replies are off',async t=>{
  const {db,receive,replies,rows}=fixture(t,{enabled:false})
  await receive({body:'请不要再给我发邮件了。'})
  db.exec('UPDATE controls SET service_replies=1')
  await receive({to:support})
  assert.equal(replies.length,0)
  assert.equal(rows()[0].state,'stopped')
  assert.equal(rows()[1].state,'stopped')
})

test('retention marks a stale in-flight reply uncertain without sending it again',async t=>{
  const {db,receive,replies,rows,cleanup}=fixture(t,{enabled:false})
  await receive()
  db.exec("UPDATE inbox SET state='sending', attempted=unixepoch()-601")
  await cleanup()
  assert.equal(rows()[0].state,'uncertain')
  assert.equal(replies.length,0)
})

test('stored content is bounded and common sensitive values are redacted',async t=>{
  const {receive,replies,rows,rejects}=fixture(t)
  await receive({subject:'Password: example-secret',body:'verification code: 987654\n'+'A'.repeat(10000)})
  const [row]=rows()
  assert.ok(row.body.length<=8192)
  assert.doesNotMatch(JSON.stringify([row,replies]),/example-secret|987654/)
  await receive({body:'B'.repeat(512*1024)})
  assert.equal(rejects.length,1)
  assert.equal(rows().length,1)
})

test('pre-authorized self-check works with service off, and the receipt cannot start another reply',async t=>{
  const {db,rows,replies,receive}=fixture(t,{enabled:false})
  const from='mailcheck@global-startup.org'
  const nonce=crypto.randomUUID().replaceAll('-','')
  const subject='GS-CHECK '+nonce
  await receive({from,id:'unarmed',subject})
  assert.equal(replies.length,0)
  db.prepare('INSERT INTO probes(nonce) VALUES(?)').run(nonce)
  await receive({from,id:'test',subject})
  assert.equal(replies.length,1)
  const reply=replies[0].builder
  assert.equal(rows().find(r=>r.source==='probe').state,'accepted')
  await receive({from,id:'copy',subject})
  await receive({to:from,from:hello,subject:reply.subject,body:'wrong'})
  assert.equal(db.prepare('SELECT returned FROM probes').get().returned,null)
  await receive({to:from,from:hello,subject:reply.subject,body:reply.text,headers:{'In-Reply-To':'<test@test.example>'}})
  assert.equal(db.prepare('SELECT threaded FROM probes').get().threaded,1)
  assert.equal(replies.length,1)
})

test('unrelated From and envelope leave the question for review, never redirect responses', async t=>{
  const {receive,rows,replies}=fixture(t)
  await receive({headers:{From:'other@elsewhere.example'}})
  assert.equal(rows()[0].reason,'address_mismatch')
  assert.equal(replies.length,0)
})

test('managed DSN self-check is single use, original customer replies cannot access the send binding',async t=>{
  const {db,receive,rows,replies,checks}=fixture(t)
  const nonce=crypto.randomUUID().replaceAll('-','')
  db.prepare('INSERT INTO probes(nonce) VALUES(?)').run(nonce)
  const fields={to:support,from:'tracking@cf-bounce.global-startup.org',
    subject:'GS-CHECK '+nonce, headers:{From:'mailcheck@global-startup.org'}}
  await receive({...fields,from:'bad@test.example'})
  await receive({...fields,id:'reply'})
  await receive({...fields,id:'tryagain'})
  await receive({subject:'pricing'})
  assert.equal(replies.length,1)
  assert.equal(checks.length,1)
  const [result]=checks
  assert.equal(result.from,support)
  assert.equal(result.to,'mailcheck@global-startup.org')
  assert.equal(result.headers['In-Reply-To'],'<reply@test.example>')
  assert.equal(rows().filter(r=>r.source==='probe').length,1)
  const config=JSON.parse(readFileSync(new URL('../mail/wrangler.jsonc',import.meta.url),'utf8'))
  assert.deepEqual(config.send_email,[{name:'TRANSACTIONAL',allowed_sender_addresses:[support]},
    {name:'PROBE_REPLY',allowed_sender_addresses:[hello,support],
    allowed_destination_addresses:['mailcheck@global-startup.org']}])
})

test('an armed external round trip uses the real customer reply path without attributing a new lead',async t=>{
  const {createHash}=await import('node:crypto')
  const marker='A01B23C45D67E89F01A23B45'
  const from='buyer@test.example'
  const nonce=createHash('sha256').update('external-test\n'+from+'\n'+marker).digest('hex')
  let url,inputs
  const services={
    CATALOG:{async fetch(request){url=request
      return Response.json({companies:['CodeAnt AI','CodeRabbit','Greptile'].map((name,i)=>({
        name,slug:'app-'+i,sector:'coding',summary:'执行代码审查，检查团队规范。',origin:'curated',
        source:'https://'+['codeant.ai','coderabbit.ai','greptile.com'][i]+'/product',
        website:'https://'+['codeant.ai','coderabbit.ai','greptile.com'][i],checked:'2026-12-25',cohorts:[],peers:[],facts:[],events:[]
      }))})}},
    AI:{async run(_model,input){inputs=input;return {response:{priority:'312'}}}}
  }
  const {receive,db,replies,rows,checks}=fixture(t,{services})
  db.prepare('INSERT INTO probes(nonce) VALUES (?)').run(nonce)
  const subject='[GS-VERIFY '+marker+'] Code review pricing'
  await receive({subject,body:'Compare AI code review competitors for PRIVATE_DEMO. 25 analyses per day.'})
  assert.equal(url,'https://global-startup.org/venturescope/api/companies')
  assert(!JSON.stringify(inputs).includes('PRIVATE_DEMO'))
  assert.equal(rows()[0].source,'probe')
  assert.equal(rows()[0].state,'accepted')
  const row=db.prepare('SELECT * FROM agent_consultations').get()
  assert.equal(row.model,1)
  assert.equal(row.matched,3)
  assert.equal(row.plan,'studio')
  assert.equal(row.external_test,1)
  assert.equal(replies.length,1)
  assert.equal(checks.length,0)
  assert.equal(replies[0].to,from)
  assert.match(replies[0].builder.text,/buyer#coding\/v25/)
  assert.match(replies[0].builder.text,/1,490/)
  assert.doesNotMatch(replies[0].builder.text,/PRIVATE_DEMO|GS-VERIFY|@test.example/)
  const own=crypto.randomUUID().replaceAll('-','')
  db.prepare('INSERT INTO probes(nonce) VALUES (?)').run(own)
  await receive({to:support,from:'tracking@cf-bounce.global-startup.org',id:'own-agent',
    subject:'GS-CHECK '+own,headers:{From:'mailcheck@global-startup.org'},
    body:'Compare AI code review competitors. 5 analyses per day.'})
  assert.equal(checks.length,1)
  assert.equal(checks[0].to,'mailcheck@global-startup.org')
  assert.equal(checks[0].from,support)
  assert.match(checks[0].text,/buyer#coding\/v5/)
  assert(!JSON.stringify(inputs).includes(own))
  const metrics=readFileSync(new URL('../mail/status.sql',import.meta.url),'utf8').split(';')
    .find(x=>x.includes('AS customer_requests'))
  assert.equal(db.prepare(metrics).get().customer_requests,0)
  assert.equal(db.prepare('SELECT sum(model) AS n FROM agent_consultations').get().n,2)
  await receive({subject,from:'other@test.example'})
  assert.equal(rows().at(-1).source,'customer')
  assert.equal(db.prepare(metrics).get().customer_requests,1)
})

test('disabled customer service never runs AI, including an external request with a test-like subject',async t=>{
  let accessed=0
  const {receive,replies}=fixture(t,{enabled:false,services:{
    CATALOG:{fetch(){accessed++;throw Error()}},AI:{run(){accessed++;throw Error()}}
  }})
  await receive({subject:'[GS-VERIFY A01B23C45D67E89F01A23B45] compare AI code review tools'})
  assert.equal(accessed,0)
  assert.equal(replies.length,0)
})
