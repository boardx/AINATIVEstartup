import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {releaseSources, syncSources, sourceNews, sourceHealth} from '../src/refresh.ts'

const now=Date.parse('2026-12-25T04:17:00Z')/1000
const hour=3600
const domains=releaseSources.map(s=>s.domain)
const count=domains.length
function fixture(t,alreadyRun=true) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const name of ['0001_init','0010_sources'])db.exec(readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8'))
  for (const domain of domains) db.prepare(`INSERT INTO companies(slug,name,domain,website,summary,sector,source,origin,checked)
    VALUES(?,?,?,?,'Editorial text','coding','https://example.org/','curated','2026-12-23')`)
    .run(domain,domain,domain,'https://'+domain)
  if(alreadyRun)db.prepare("INSERT INTO syncs(finished,state,seen,added) VALUES(datetime(?,'unixepoch'),'ok',429,0)").run(now)
  const DB={
    prepare(sql,...args){
      const q=db.prepare(sql)
      return {bind:(...params)=>DB.prepare(sql,...params),first:()=>q.get(...args),
        run:()=>({meta:q.run(...args)}),all:()=>({results:q.all(...args)})}
    },
    batch(queries){
      db.exec('BEGIN')
      try{const result=queries.map(q=>q.run());db.exec('COMMIT');return result}
      catch(e){db.exec('ROLLBACK');throw e}
    }
  }
  const requests=[]
  let handler=valid
  t.mock.method(globalThis,'fetch',async(raw,options)=>{
    const url=new URL(raw)
    assert.equal(options.redirect,'error')
    requests.push(url)
    return handler(url)
  })
  return {db,DB,requests,stub:f=>handler=f,run:(time=now)=>syncSources({DB},time)}
}

function valid(url) {
  if(url.hostname==='query.wikidata.org'){
    const value=value=>({value})
    return Response.json({results:{bindings:[{
      item:value('http://www.wikidata.org/entity/Q1234'),web:value('https://fooai.com/'),
      name:value('FooAI'),year:value('2024'),description:value('AI software company for developer tools')
    }]}})
  }
  assert.equal(url.hostname,'api.github.com')
  const repo=url.pathname.split('/').slice(2,4).join('/')
  const tag=repo==='langchain-ai/langchain'?'langchain-core==1.9.6':repo==='n8n-io/n8n'?'n8n@3.1.0':'v1.0.2'
  const row={draft:false,prerelease:false,tag_name:tag,name:'Not trusted <script> unescaped',
    published_at:'2026-12-24T10:30:22Z',html_url:'https://github.com/'+repo+'/releases/tag/'+encodeURIComponent(tag)}
  return Response.json([row,row,{...row,draft:true},{...row,prerelease:true},
    {...row,tag_name:'v0.0.1',html_url:row.html_url.replace('github.com','github.com.example.org')},
    {...row,tag_name:'v0.0.3',html_url:'https://github.com/'+repo+'/releases/tag/v0.0.3',published_at:'2099-01-01T00:00:00Z'},
    {...row,tag_name:'v0.0.4',html_url:'https://github.com/'+repo+'/releases/tag/v0.0.4',published_at:'2026-02-30T00:00:00Z'}])
}

test('new sources run immediately, reuse Wikidata success, and never overwrite editorial facts',async t=>{
  const {db,DB,run,requests}=fixture(t)
  const stats=await run()
  assert.deepEqual(stats,{attempted:count,succeeded:count,failed:0,seen:count,added:count})
  assert.equal(requests.length,count)
  const news=await sourceNews(DB)
  assert.equal(news.length,count)
  assert(!JSON.stringify(news).includes('script'))
  assert(news.every(n=>n.date==='2026-12-24' && n.url.startsWith('https://github.com/')))
  assert.equal((await run(now+hour)).attempted,0)
  const health=await sourceHealth(DB)
  assert.equal(health.items,count)
  assert.equal(health.nextRun,now+24*hour)
  assert.equal(health.lastSuccess,now)
  assert.equal(db.prepare("SELECT count(*) n FROM companies WHERE checked='2026-12-23' AND summary='Editorial text'").get().n,count)
  assert.equal(db.prepare("SELECT count(*) n FROM events").get().n,0)
  const secondDay=await run(now+24*hour)
  assert.equal(secondDay.succeeded,count+1)
  assert.equal(secondDay.added,1)
  assert.equal((await sourceNews(DB)).length,count)
  assert.equal(db.prepare("SELECT origin FROM companies WHERE domain='fooai.com'").get().origin,'wikidata')
})

test('04:17 UTC is preserved, concurrent invocations claim each feed once',async t=>{
  const {run,requests}=fixture(t,false)
  await Promise.all([run(now-hour),run(now-hour)])
  assert.equal(requests.length,count)
  assert.equal((await run(now)).attempted,1)
  assert.equal(requests.at(-1).hostname,'query.wikidata.org')
  assert.equal((await run(now)).attempted,0)
})

test('one unavailable feed retains its last good rows, backs off independently and recovers',async t=>{
  const {run,db,DB,stub}=fixture(t)
  await run()
  stub(url=>url.pathname.includes('browser-use')?new Response('unavailable',{status:503}):valid(url))
  const at=now+24*hour
  assert.equal((await run(at)).failed,1)
  assert.equal((await sourceNews(DB)).length,count)
  assert.equal((await run(at+60)).attempted,0)
  assert.equal((await run(at+hour)).failed,1)
  assert.equal((await run(at+2*hour)).attempted,0)
  assert.equal(db.prepare("SELECT last_ok FROM source_status WHERE source='browser-use.com'").get().last_ok,now)
  assert.equal((await sourceHealth(DB)).failed,1)
  stub(valid)
  assert.equal((await run(at+3*hour)).succeeded,1)
  assert.equal((await sourceHealth(DB)).failed,0)
  assert.equal((await sourceNews(DB)).length,count)
})

test('PyPI only admits current official package release links on GitHub outage',async t=>{
  const {run,DB,stub}=fixture(t)
  stub(url=>{
    if(url.hostname==='pypi.org'){
      const prefix='https://pypi.org/project/browser-use/'
      const item=(tag,url)=>'<item><title>'+tag+'</title><link>'+url+'</link><pubDate>Tue, 08 Dec 2026 21:35:27 GMT</pubDate></item>'
      return new Response('<rss><channel><link>'+prefix+'</link>'+item('1.0.2',prefix+'1.0.2/')+
        item('2.0.0','https://example.org/')+item('1.0.4','https://pypi.org/project/mem0ai/1.0.4/')+'</channel></rss>')
    }
    if(url.pathname.includes('browser-use'))return new Response('bad',{status:429})
    return valid(url)
  })
  assert.equal((await run()).added,count)
  const row=(await sourceNews(DB)).find(n=>n.name==='browser-use.com')
  assert.equal(row.url,'https://pypi.org/project/browser-use/1.0.2/')
  stub(valid)
  await run(now+24*hour)
  assert.equal((await sourceNews(DB)).length,count)
})

test('failed Wikidata does not hide repository releases, recovers at +1 hour',async t=>{
  const {run,DB,db,stub}=fixture(t,false)
  stub(url=>url.hostname==='query.wikidata.org'?Response.json({results:{bindings:[]}}):valid(url))
  assert.equal((await run()).failed,1)
  assert.equal(db.prepare('SELECT state FROM syncs').get().state,'failed')
  assert.equal((await sourceNews(DB)).length,count)
  stub(valid)
  assert.equal((await run(now+hour)).added,1)
  assert.equal((await sourceHealth(DB)).failed,0)
  assert.equal(db.prepare("SELECT next_run FROM source_status WHERE source='wikidata'").get().next_run,now+24*hour)
})

test('n8n Atom fallback verifies the tag URL and distinguishes update times from stable releases',async t=>{
  const {run,DB,stub}=fixture(t)
  stub(url=>{
    if(url.hostname==='github.com'){
      assert.equal(url.href,'https://github.com/n8n-io/n8n/releases.atom')
      const item=(tag,link)=>'<entry><updated>2026-12-24T08:21:19Z</updated><link href="'+link+'"/><title>'+tag+'</title></entry>'
      return new Response('<feed><link href="'+url.href+'"/>'+item('n8n@3.1.0','https://github.com/n8n-io/n8n/releases/tag/n8n%403.1.0')+
        item('n8n@3.2.1','https://github.com/unrelated/releases/tag/n8n%403.2.1')+'</feed>')
    }
    if(url.pathname.includes('n8n'))return new Response('unavailable',{status:503})
    return valid(url)
  })
  assert.equal((await run()).added,count)
  assert.match((await sourceNews(DB)).find(n=>n.name==='n8n.io').title,/更新.+预发布/)
  stub(valid)
  await run(now+24*hour)
  assert.equal((await sourceNews(DB)).length,count)
})

test('an inactive historical source cannot cover up a missing feed or receive another poll',async t=>{
  const {db,DB,run,requests}=fixture(t)
  await run()
  db.exec("UPDATE source_status SET source='historic.example',next_run=0,failures=1 WHERE source='reducto.ai'")
  assert.equal((await sourceHealth(DB)).sources,count)
  const start=requests.length
  const stats=await run(now+hour)
  assert.equal(stats.attempted,1)
  assert.equal(stats.succeeded,1)
  assert.equal(requests.length,start+1)
  assert.match(requests.at(-1).pathname,/reductoai/)
  assert.equal((await sourceHealth(DB)).sources,count+1)
  assert.equal((await sourceHealth(DB)).failed,0)
  assert.equal(db.prepare("SELECT failures FROM source_status WHERE source='historic.example'").get().failures,1)
})
