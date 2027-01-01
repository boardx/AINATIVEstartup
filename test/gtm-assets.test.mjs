import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import worker from '../src/index.ts'
import './gtm/engine.test.mjs'
import './gtm/discovery.test.mjs'
import './gtm/strategy.test.mjs'
import './gtm/partner.test.mjs'
import './gtm/adoption.test.mjs'
import './gtm/governance.test.mjs'
import './gtm/pilot.test.mjs'
import './gtm/funnel.test.mjs'
import './gtm/copy.test.mjs'
import './gtm/evidence.test.mjs'
import './gtm/buyer.test.mjs'
import './gtm/offer.test.mjs'
import './gtm/preview.test.mjs'
import './gtm/lab.test.mjs'
import './gtm/radar.test.mjs'

test('Every workspace module loads via the existing scoped Worker with no DB, event or AI binding',async()=>{
  const url='https://global-startup.org/venturescope/gtm/'
  const dir=new URL('../public/gtm/',import.meta.url)
  const files=readdirSync(dir).filter(k=>/\.(js|css)$/.test(k))
  const ctx={waitUntil(){throw Error('unexpected background work')}}
  let hits=0
  const env={ASSETS:{fetch(request){
    const name=new URL(request.url).pathname.slice('/gtm/'.length)
    assert(files.includes(name))
    hits++
    return new Response(readFileSync(new URL(name,dir)))
  }}}
  for(const file of files){
    const r=await worker.fetch(new Request(url+file),env,ctx)
    assert.equal(r.status,200,file)
    assert.equal(await r.text(),readFileSync(new URL(file,dir),'utf8'))
  }
  for(const name of ['desk.css.map','bench.json','test/engine.js','admin.js']){
    const r=await worker.fetch(new Request(url+name),env,ctx)
    assert.equal(r.status,404)
  }
  assert.equal(hits,files.length)
})
