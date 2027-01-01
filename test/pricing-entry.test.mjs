import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {prices,allowances} from '../src/plans.ts'

const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8')
const html=read('pricing-comparison.html')
const calculator=read('pricing-comparison.js')

test('the no-script cost comparison matches all three editable examples and highlights the tie',()=>{
  const plans=[...calculator.matchAll(/\[(\d+),(\d+),(\.\d+)\]/g)].map(m=>m.slice(1).map(Number))
  assert.equal(plans.length,3)
  const rows=html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1].match(/<tr>.*?<\/tr>/g)
  const start=Number(html.match(/id="units" value="(\d+)"/)[1])
  assert.equal(rows.length,3)
  for(const [i,row] of rows.entries()){
    const units=Number(row.match(/scope="row">([\d,]+)</)[1].replaceAll(',',''))
    assert.equal(units,[start,4500,start*2][i])
    const totals=plans.map(([fee,included,extra])=>fee+Math.max(0,units-included)*extra)
    const cells=[...row.matchAll(/<td>(.*?)<\/td>/g)].map(m=>m[1])
    assert.deepEqual(cells,totals.map(amount=>amount===Math.min(...totals)?
      '<strong>$'+amount+'</strong>':'$'+amount))
  }
  assert.match(html,/<noscript>.*by hand/)
  assert.match(html,/table stays fixed/)
  assert.match(html,/\$149 \+ \(6,000 − 2,500\) × \$0\.05 = \$324/)
})

test('the calculator leads to research tools and identifies whose subscription is quoted',()=>{
  const links=[...html.matchAll(/<a [^>]*href="([^"]*#market[^"]*)"[^>]*>([^<]+)<\/a>/g)]
  assert.equal(links.length,2)
  for(const [,href,label] of links){
    assert.equal(href,'/venturescope/buyer#market/guide')
    assert.match(label,/research tools/i)
  }
  assert.match(html,/You check vendor prices yourself/)
  assert.match(html,/Global Startup’s optional AI decision brief subscription/)
  assert(html.includes('US$'+prices.team/100+' per month for one account with '+allowances.team+' analysis attempts'))
  assert.match(html,/including retries.*00:00 UTC.*Renews monthly until cancelled/)
  assert.match(html,/href="\/venturescope\/research\/no-card-trial\/"/)
})

test('comparison inputs remain on the page and cannot populate outbound links',()=>{
  assert.match(html,/Your inputs stay on this page/)
  assert.doesNotMatch(html,/<form|<iframe|<script[^>]*https?:|\shref="[^"]*\?/)
  assert.doesNotMatch(calculator,/fetch\(|sendBeacon|XMLHttpRequest|\b(?:localStorage|sessionStorage|location|cookie|href)\b/)
})
