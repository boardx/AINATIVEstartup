import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const read = file => readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
const addresses = ['hello@global-startup.org','support@global-startup.org']
const pages = [
  ['index.html','style.css','id="view"',/咨询与报价/,/账单与报告支持/,/自动回复/,/30 天/,/请勿发送.*支付资料/],
  ['buyer.html','buyer.css','id="account"',/Product questions and pricing/,/billing and report support/,/reply automatically/,/30 days/,/omit.*payment details/]
]
for(const [file,css,content,...notices] of pages){
  test(file+' exposes both service addresses outside dynamic checkout, even without JavaScript',()=>{
    const html=read(file)
    const foot=html.match(/<footer>([\s\S]*?)<\/footer>/)?.[1]
    assert(foot && html.includes(content) && html.indexOf(content)<html.indexOf('<footer>'))
    const section=foot.match(/<section class="[^"]*\bmail-help\b[^"]*" aria-label="[^"]+">([\s\S]*?)<\/section>/)?.[1]
    assert(section)
    // No tracking, pre-filled customer information, CC/BCC or alternate domains.
    const links=[...section.matchAll(/<a href="mailto:([^"]+)">([^<]+)<\/a>/g)]
    assert.deepEqual(links.map(m=>[m[1],m[2]]),addresses.map(address=>[address,address]))
    assert.equal(section.match(/mailto:/g)?.length,addresses.length)
    for(const notice of notices)assert.match(section,notice)
    assert(!html.includes('mailcheck@'))
    assert(html.includes('/venturescope/'+css))
    assert.match(read(css),/\.mail-help a\{[^}]*overflow-wrap:anywhere[^}]*user-select:all/)
  })
}
