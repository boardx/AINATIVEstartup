import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {classify,scanDemand,scanAllDemand,publicSources} from '../src/demand.ts'
import {clip,ask} from '../src/requests.ts'
import {notices} from '../src/procurement.ts'
import {readBuyer} from '../src/buyer.ts'

const now=Math.floor(Date.now()/1000)
const signal={date:now-500,title:'Ask HN: What do you use for startup discovery?',excerpt:'Can vendors email us at user@example.org?',url:'https://news.ycombinator.com/item?id=1'}
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const m of readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+m,'utf8'))
  const DB={prepare(sql,...args){
    const stmt=db.prepare(sql)
    return {bind:(...values)=>DB.prepare(sql,...values),first:async()=>stmt.get(...args)??null,
      all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:stmt.run(...args)})}
  },batch:arr=>Promise.all(arr.map(q=>q.run()))}
  return {db,DB}
}
test('Public questions never authorize replies, notices must still be open',()=>{
  assert.equal(classify(signal,now).channel,0)
  assert.equal(classify(signal,now).topic,'research')
  for(const patch of [{deadline:now},{date:now+1},{date:now-31*86400},{title:'Show HN: I built startup discovery software'},
      {title:'Looking for competitor research. No sales'},{title:'New code review tool',excerpt:''},
      {url:signal.url+'&email=test'},{url:'https://news.ycombinator.com.fake.org/item?id=1'},
      {url:'https://www.find-tender.service.gov.uk/Notice/123456-2026?user=mail'},
      {url:'https://www.contractsfinder.service.gov.uk/Notice/unknown'}]){
    assert.equal(classify({...signal,...patch},now),null)
  }
  assert.doesNotMatch(clip('<b>Hi</b> user@example.org +1 555 123 4567 https://test.test',200),/[@<:]|555/)
})
test('D1 scans deduplicate concurrent runs, exclude messages and isolate a failing provider',async t=>{
  const {db,DB}=setup(t)
  let hits=0
  const providers={ask_hn:async()=>{hits++;return [signal,signal]},bad:async()=>{throw Error('sensitive error')}}
  t.mock.method(globalThis,'fetch',()=>assert.fail('Unexpected dispatch'))
  await Promise.all([scanAllDemand(DB,now,providers),scanAllDemand(DB,now,providers)])
  assert.equal(hits,1)
  assert.equal(db.prepare('SELECT first_seen FROM demand_history WHERE source=?').get('ask_hn').first_seen,1)
  const result=await publicSources(DB)
  assert.equal(result.items.length,1)
  assert.doesNotMatch(JSON.stringify(result),/example.org|channel_hint|sensitive|excerpt|title|What do you/)
  assert.equal(result.checks.find(x=>x.source==='bad').next_run,now+900)
  assert.equal(await scanDemand(DB,now+899,providers),undefined)
  await scanDemand(DB,now+901,{bad:async()=>[]})
  assert.equal(db.prepare("SELECT failures FROM demand_checks WHERE source='bad'").get().failures,0)
  await scanDemand(DB,now+21600,providers)
  assert.equal(hits,2)
  assert.equal(db.prepare("SELECT sum(first_seen) n FROM demand_history").get().n,1)
  await scanDemand(DB,now+15*86400,providers)
  for(const table of ['demand_signals','agent_briefs','billing_orders','accounts','agent_usage','acquisition_daily'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0)
})
test('OCDS and HN parsers build canonical links from IDs, strip private text and reject closed notices',async t=>{
  const notice={date:new Date((now-300)*1000).toISOString(),tag:['tender'],id:'123456-2026',
    tender:{title:'Market mapping',status:'active',description:'Open. Contact user@example.org',
      tenderPeriod:{endDate:new Date((now+3600)*1000).toISOString()}}}
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    assert.equal(opt.redirect,'error')
    if(url.hostname==='hn.algolia.com')return Response.json({hits:[{objectID:'1',created_at_i:now-1,title:signal.title,story_text:signal.excerpt}]})
    return Response.json({releases:[notice,{...notice,id:'123456-2026@evil'},{...notice,tag:['award']},
      {...notice,tender:{...notice.tender,status:'withdrawn'}},{...notice,id:'aabbbccc-1111-3333-4444-111111111111-01'}]})
  })
  for(const rows of [await ask(now),await notices(now,'finder'),await notices(now,'tender')]){
    assert.equal(rows.length,1)
    assert.doesNotMatch(JSON.stringify(rows),/example.org/)
    assert(classify(rows[0],now))
  }
})
test('English decision briefs reject fragments and invented citations',()=>{
  const input={position:'Compare the trial with the existing research workflow at your firm.',
    workflow:'Assign a human reviewer to check each source for accuracy.',experiment:'Use 30 samples to compare against the manual process.',
    pivot:'If 2 sources cannot be verified, narrow the scope.',priority:[1]}
  const brief={strategy:{},sector:'finance',matches:[{company:{name:'Harmonic'}}]}
  assert.equal(readBuyer(input,brief).strategy.position,input.position)
  for(const patch of [{position:'Buy'},{pivot:input.pivot+' Harmonic'},{experiment:'Trust the results of the trial unconditionally.'},
    {workflow:input.workflow+' https://bad.example'}])assert.throws(()=>readBuyer({...input,...patch},brief))
})

