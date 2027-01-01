import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {additionalSources} from '../src/release-sources.ts'
import {releaseSources,syncSources} from '../src/refresh.ts'
import {selectedResearch} from '../src/selection.ts'
import {domain} from '../src/store.ts'

// Minimal release fields observed on the two official feeds, 2026-12-26 UTC.
const reviews=[
  {name:'AgentMail',batch:'S25',domain:'agentmail.to',repo:'agentmail-to/agentmail-python',pypi:'agentmail',
    tag:'2.0.39',published:'2026-12-25T01:41:53Z',uploaded:'Fri, 25 Dec 2026 01:43:16 GMT'},
  {name:'Reducto',batch:'W24',domain:'reducto.ai',repo:'reductoai/reducto-python-sdk',pypi:'reductoai',
    tag:'v0.28.0',published:'2026-12-08T00:57:26Z',uploaded:'Tue, 08 Dec 2026 00:57:40 GMT'},
  {name:'Magic Hour',batch:'W24',domain:'magichour.ai',repo:'magichourhq/magic-hour-python',pypi:'magic-hour',
    tag:'v0.113.0',published:'2026-12-23T17:45:02Z',uploaded:'Wed, 23 Dec 2026 17:45:54 GMT'}
]

function session(db){
  return {
    prepare(sql,...args){
      const q=db.prepare(sql)
      return {bind:(...values)=>this.prepare(sql,...values),first:()=>q.get(...args),
        all:()=>({results:q.all(...args)}),run:()=>({meta:q.run(...args)})}
    },
    batch(queries){
      db.exec('BEGIN')
      try{const result=queries.map(q=>q.run());db.exec('COMMIT');return result}
      catch(error){db.exec('ROLLBACK');throw error}
    }
  }
}

test('each reviewed SDK is uniquely mapped to one company, repository and fallback',()=>{
  assert.deepEqual(additionalSources,reviews.map(({domain,repo,pypi})=>({domain,repo,pypi})))
  for(const source of additionalSources){
    for(const field of ['domain','repo','pypi']){
      assert.deepEqual(releaseSources.filter(s=>s[field]===source[field]),[source])
    }
  }
})

test('reviewed SDKs correspond to selectable, active YC AI products in both languages',
  {skip:!existsSync('exports/venturescope.sqlite')||!existsSync('exports/directory.sqlite')},async t=>{
    const db=new DatabaseSync('exports/venturescope.sqlite',{readOnly:true})
    t.after(()=>db.close())
    db.exec("ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS dir")
    const revision=db.prepare('SELECT version FROM dir.directory_meta WHERE id=1').get().version
    const ids=reviews.map(r=>{
      const match=db.prepare(`SELECT c.slug,c.website,d.website AS directoryWebsite FROM companies c
        JOIN memberships m USING(domain) JOIN dir.directory_profiles d ON d.id=c.slug AND d.slug=c.slug
        WHERE c.domain=? AND c.origin='curated' AND c.name=? AND d.name=c.name AND d.ai=1 AND d.status='Active'
        AND m.aiBasis='product' AND m.program='Y Combinator (YC)' AND m.batch=?`).get(r.domain,r.name,r.batch)
      assert.ok(match,r.domain)
      assert.equal(domain(match.website),r.domain)
      assert.equal(domain(match.directoryWebsite),r.domain)
      return match.slug
    })
    for(const en of [true,false]){
      const question=en?'Compare these three products by buyer type and acceptance tests.':'比较这三家产品的适用客户和验收方法。'
      const result=await selectedResearch(session(db),question,en,{revision,ids})
      assert.deepEqual(result?.matches.map(m=>m.company.name),reviews.map(r=>r.name))
    }
  })

const github=r=>'https://api.github.com/repos/'+r.repo+'/releases?per_page=10'
const rss=r=>'https://pypi.org/rss/project/'+r.pypi+'/releases.xml'
const release=r=>'https://github.com/'+r.repo+'/releases/tag/'+r.tag
const version=r=>r.tag.replace(/^v/,'')

for(const outageFirst of [false,true]){
  test('same SDK release survives '+(outageFirst?'GitHub recovery':'GitHub outage')+' once, without financing changes',async t=>{
    const db=new DatabaseSync(':memory:')
    t.after(()=>db.close())
    for(const migration of ['0001_init','0010_sources'])
      db.exec(readFileSync(new URL('../migrations/'+migration+'.sql',import.meta.url),'utf8'))
    const DB=session(db),now=Date.parse('2026-12-26T04:17:00Z')/1000,day=86400
    // All other sources are already up to date.
    for(const source of ['wikidata',...releaseSources.map(s=>s.domain)]){
      if(!reviews.some(r=>r.domain===source))
        db.prepare('INSERT INTO source_status(source,next_run,last_ok) VALUES(?,?,?)').run(source,now+3*day,now)
    }
    for(const r of reviews)db.prepare(`INSERT INTO companies(slug,name,domain,website,summary,sector,source,origin,checked)
      VALUES(?,?,?,?,'Reviewed','coding','https://example.org/','curated','2026-12-24')`)
      .run(r.domain,r.name,r.domain,'https://'+r.domain)
    const original=db.prepare('SELECT * FROM companies ORDER BY domain').all()
    let outage=outageFirst
    const requests=[]
    t.mock.method(globalThis,'fetch',async(url,init)=>{
      requests.push(url)
      assert.equal(init.redirect,'error')
      const gh=reviews.find(r=>github(r)===url)
      if(gh)return outage?new Response(null,{status:503}):Response.json([{
        draft:false,prerelease:false,tag_name:gh.tag,published_at:gh.published,html_url:release(gh)
      }])
      const r=reviews.find(row=>rss(row)===url)
      assert.ok(r,url)
      const prefix='https://pypi.org/project/'+r.pypi+'/'
      return new Response(`<rss><channel><link>${prefix}</link><item><title>${version(r)}</title>
        <link>${prefix}${version(r)}/</link><pubDate>${r.uploaded}</pubDate></item></channel></rss>`)
    })
    for(const time of [now,now+day]){
      requests.length=0
      // Accommodate a bounded batch without making a second request for successful sources.
      for(let i=0;i<reviews.length;i++){
        const stats=await syncSources({DB},time)
        assert.equal(stats.failed,0)
        if(!stats.attempted)break
      }
      assert.deepEqual(requests.sort(),reviews.flatMap(r=>outage?[github(r),rss(r)]:[github(r)]).sort())
      assert.equal(db.prepare('SELECT count(*) n FROM source_news').get().n,reviews.length)
      for(const r of reviews){
        const status=db.prepare('SELECT * FROM source_status WHERE source=?').get(r.domain)
        assert.equal(status.feed,outage?rss(r):github(r))
        assert.equal(status.last_seen,1)
        assert.equal(status.last_added,time===now?1:0)
        const news=db.prepare('SELECT * FROM source_news WHERE domain=?').get(r.domain)
        assert.equal(news.version,version(r))
        assert.equal(news.date,r.published.slice(0,10))
        assert.equal(news.url,outageFirst?'https://pypi.org/project/'+r.pypi+'/'+version(r)+'/':release(r))
      }
      assert.deepEqual(db.prepare('SELECT * FROM companies ORDER BY domain').all(),original)
      assert.equal(db.prepare('SELECT count(*) n FROM events').get().n,0)
      outage=!outage
    }
  })
}
