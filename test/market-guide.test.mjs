import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {marketGuide} from '../src/market-guide.ts'
import {caseEvidence} from '../src/acquisition.ts'
import {englishCandidates} from '../src/buyer.ts'
import {merge} from '../scripts/merge.mjs'
import {briefRoute} from '../src/briefs.ts'

const canonical='https://global-startup.org/venturescope/research/code-review-evaluation/'
const codingQuestion=()=>readFileSync('public/buyer.js','utf8').match(/coding:\s*\[\s*['"]Code review['"],\s*['"]([^'"]+)['"]/)[1]
test('public engineering worksheet has a canonical address and sends no scores',async()=>{
  const res=marketGuide()
  assert.equal(res.status,200)
  assert.match(res.headers.get('content-type'),/^text\/html/)
  const html=await res.text()
  assert.ok(html.includes(`rel="canonical" href="${canonical}"`))
  assert.match(html,/<html lang="en">/)
  assert.doesNotMatch(html,/<script|<iframe|<form|\son\w+=|(?:src|stylesheet" href)="https?:/i)
  const digest=createHash('sha256').update(html.match(/<style>([\s\S]+?)<\/style>/)[1]).digest('base64')
  const csp=res.headers.get('content-security-policy')
  assert.ok(csp.includes(`style-src 'sha256-${digest}'`))
  for(const key of ['default-src','form-action','script-src','frame-ancestors'])assert.ok(csp.includes(key+" 'none'"))
  assert.equal(res.headers.get('referrer-policy'),'no-referrer')
})
test('buyer handoff uses the current English question and the same three sourced candidates',async()=>{
  const html=await marketGuide().text()
  assert.ok(html.includes('href="/venturescope/buyer#coding/guide"'))
  assert.doesNotMatch(html,/stripe\.com|referral=|utm_|#coding\/guide\/|#coding\/[a-f0-9]{24}/)
  const question=codingQuestion()
  const candidates=englishCandidates(question,merge().records).matches.map(m=>m.company)
  assert.equal(candidates.length,3)
  assert.deepEqual(candidates.map(c=>c.name),caseEvidence.coding.map(c=>c.name))
  for(const {name,source} of candidates){
    const card=html.split('<article>').find(item=>item.startsWith(`<h3>${name}</h3>`))?.split('</article>')[0]
    assert.ok(card?.includes(`href="${source}"`),name)
    assert.equal(card.match(/<select /g).length,3)
    assert.equal(card.match(/<option value="open">Untested/g).length,3)
    assert.doesNotMatch(card,/\sselected\b/)
  }
})
test('an organic guide preview counts once, a verification probe never counts, neither saves a question',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const f of readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+f,'utf8'))
  const add=db.prepare(`INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
    VALUES(?,?,?,?,?,?,?, 'curated',CURRENT_DATE)`)
  for(const row of merge().records.filter(r=>caseEvidence.coding.some(v=>v.name===r.name))){
    add.run(row.slug,row.name,row.website,new URL(row.website).hostname,row.summary,row.sector,row.source)
  }
  const DB={prepare:(sql,...args)=>({
    bind:(...values)=>DB.prepare(sql,...values),
    all:async()=>({results:db.prepare(sql).all(...args)}),
    run:async()=>({meta:db.prepare(sql).run(...args)})
  })}
  const promises=[]
  const input={locale:'en',role:'product',buyer:'exploring',source:'guide-coding',question:codingQuestion(),volume:5,days:90}
  for(const probe of [false,true]){
    const headers={Origin:new URL(canonical).origin}
    if(probe)headers['X-GS-Verification']='public-check'
    const path='/api/briefs/preview'
    const req=new Request(headers.Origin+'/venturescope'+path,{headers,method:'POST'})
    const res=await briefRoute(req,{DB},{waitUntil:p=>promises.push(p)},path,input)
    assert.equal(res.status,200)
    const data=await res.json()
    assert.equal(data.qualified,false)
    assert.equal(data.usd,199)
    assert.deepEqual(data.examples.map(v=>v.source),caseEvidence.coding.map(v=>v.source))
  }
  await Promise.all(promises)
  assert.deepEqual(db.prepare('SELECT source,measured,intent,insufficient FROM acquisition_daily').all().map(r=>({...r})),
    [{source:'organic-en-guide-coding',measured:1,intent:0,insufficient:0}])
  for(const table of ['agent_briefs','billing_orders'])assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0)
})
test('the downloadable CSV is a blank evaluation template with two vendor citations per row',async()=>{
  const html=await marketGuide().text()
  const rows=decodeURIComponent(html.match(/href="data:text\/csv;charset=utf-8,([^"]+)"/)[1]).trim().split('\r\n').map(s=>s.split(','))
  assert.equal(rows.length,4)
  assert.equal(rows[0].length,9)
  const setup=['docs.codeant.ai','docs.coderabbit.ai','www.greptile.com']
  for(const [i,{name,source}] of caseEvidence.coding.entries()){
    const [vendor,url,reference,...scores]=rows[i+1]
    assert.equal(vendor,name)
    assert.equal(new URL(url).origin,'https://'+setup[i])
    assert.equal(reference,source)
    assert.deepEqual(scores,['Untested','Untested','Untested','','',''])
  }
})
