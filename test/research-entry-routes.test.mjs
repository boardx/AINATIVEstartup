import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import worker from '../src/index.ts'

const origin='https://global-startup.org'
const root='/venturescope/research/'
const check={'X-GS-Verification':'public-check'}
const ctx={waitUntil(){throw Error('Unexpected tracking or background job')}}
const env={ASSETS:{fetch(req){
  assert.equal(new URL(req.url).pathname,'/trial-check')
  return new Response(readFileSync(new URL('../public/trial-check.html',import.meta.url)))
}}}
function read(path,method='GET',headers={}){
  return worker.fetch(new Request(origin+root+path,{method,headers}),env,ctx)
}

test('research hub separates the Chinese calculator from the English canonical link',async()=>{
  const hub=await (await read('','GET',check)).text()
  const links=[...hub.matchAll(/<a ([^>]*href="\/venturescope\/research\/trial-to-paid\/[^"]*"[^>]*)>([^<]*)<\/a>/g)]
  assert.equal(links.length,2)
  const [[,zh,cnLabel],[,en,enLabel]]=links
  assert(zh.includes('href="'+root+'trial-to-paid/#zh"'))
  assert.match(cnLabel,/免费试用转付费诊断/)
  assert(en.includes('lang="en"')&&en.includes('href="'+root+'trial-to-paid/"'))
  assert.match(enLabel,/Trial-to-paid calculator/)
  const xml=await (await read('sitemap.xml')).text()
  assert.equal(xml.split('<loc>'+origin+root+'trial-to-paid/</loc>').length-1,1)
  assert(!xml.includes('#zh'))
})

for(const slug of ['first-users','trial-to-paid']){
  test(slug+' canonical redirect is read-only, fixed and drops the query',async()=>{
    for(const method of ['GET','HEAD']){
      const response=await read(slug+'?next=https://redirect.invalid/&question=PRIVATE_FIXTURE',method)
      assert.equal(response.status,308)
      assert.equal(response.headers.get('location'),origin+root+slug+'/')
      assert.equal(response.headers.get('set-cookie'),null)
      assert.equal(await response.text(),'')
      const canonical=await read(slug+'/',method,check)
      assert.equal(canonical.status,200)
      if(method==='GET')assert((await canonical.text()).includes('rel="canonical" href="'+origin+root+slug+'/"'))
    }
  })
  test(slug+' only admits the exact slashless read route',async()=>{
    for(const method of ['POST','PUT','DELETE']){
      const response=await read(slug,method)
      assert.equal(response.status,404)
      assert.equal(response.headers.get('location'),null)
    }
    for(const suffix of ['/private','%2Fprivate','-other','//']){
      assert.equal((await read(slug+suffix)).status,404)
    }
  })
}
