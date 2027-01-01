import test from 'node:test'
import assert from 'node:assert/strict'
import { merge } from '../scripts/merge.mjs'
import { advise } from '../src/advisor.ts'
import { acquisition, cases, caseEvidence, updates } from '../src/acquisition.ts'

const site = 'https://global-startup.org'
const base = '/venturescope/research/'
const slugs = ['refunds','contracts','coding']

async function page(slug) {
  const response = acquisition('/research/' + slug)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /^text\/html/)
  assert.match(response.headers.get('content-security-policy'), /script-src 'none'/)
  const html = await response.text()
  assert.ok(html.includes(`rel="canonical" href="${site + base + slug}"`))
  assert.ok(html.includes(`rel="stylesheet" href="${base}theme.css"`))
  assert.doesNotMatch(html, /<script|<iframe|<style|<form|(?:src|stylesheet" href)="https?:/i)
  assert.match(html, /<time datetime="\d{4}-\d\d-\d\d">/)
  return html
}

test('research index and sitemap expose all public case pages and updates', async () => {
  assert.deepEqual(Object.keys(cases), slugs)
  const index = await page('')
  const map = acquisition('/research/sitemap.xml')
  assert.match(map.headers.get('content-type'), /^application\/xml/)
  const xml = await map.text()
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
  const hubs = ['open-source-vs-paid-data/','ai-coding-tools/','legal-ai-tools/','customer-support-ai/','voice-clinical-ai/','ai-search-infra/']
  const links = [base, ...slugs.map(s => base + s), '/venturescope/updates',base+'code-review-evaluation/',base+'startup-data-evaluation/',base+'founder-refunds/',base+'founder-code-review/',base+'launch/','/venturescope/pilot','/venturescope/match','/venturescope/buyer',base+'competitor-pricing/',base+'first-users/',base+'trial-to-paid/',base+'no-card-trial/',base+'no-card-trial/zh/',base+'yc-a16z-2027-benchmarks/',base+'ai-procurement-roi/',base+'vc-diligence-workflow/',...hubs.map(h=>base+h)]
  for (const link of links) assert.ok(index.includes(`href="${link}"`), `index missing ${link}`)
  assert.deepEqual(urls, links.map(link => site + link))
  for (const g of ['yc-a16z-2027-benchmarks/','ai-procurement-roi/','vc-diligence-workflow/',...hubs]) {
    const zhHtml = await page(g)
    assert.match(zhHtml, /download="Global-Startup-.*\.csv"/)
    assert.match(zhHtml, /property="og:image" content="https:\/\/global-startup\.org\/venturescope\/og\/[a-z0-9-]+\.svg"/)
    const enRes = acquisition('/research/' + g, true)
    assert.equal(enRes.status, 200)
    const enHtml = await enRes.text()
    assert.ok(enHtml.includes('lang="en"'))
    assert.doesNotMatch(enHtml, /<script|<iframe|<style|<form/i)
  }
  const enIndex = await acquisition('/research/', true).text()
  assert.ok(enIndex.includes('lang="en"') && enIndex.includes('href="/venturescope/buyer"'))
  for (const s of [...slugs, 'launch/']) {
    const enCase = await acquisition('/research/' + s, true).text()
    assert.ok(enCase.includes('lang="en"') && enCase.includes('/venturescope/buyer#'), s)
    assert.doesNotMatch(enCase, /<script|<iframe|<style|<form/i)
  }
  const benchJson = await acquisition('/research/benchmarks.json').json()
  assert.equal(benchJson.coverage.primaryEnrichedYcA16z, 1480)
  assert.equal(benchJson.flagshipBenchmarks.length, 6)
  const guide=await acquisition('/research/launch/').text()
  for(const slug of slugs)assert(guide.includes('href="/#briefs/launch-'+slug+'"'))
  for(const example of caseEvidence.coding)assert(guide.includes(example.source))
  const css = acquisition('/research/theme.css')
  assert.match(css.headers.get('content-type'), /^text\/css/)
  assert.match(await css.text(), /@media\(max-width:/)
})

test('case evidence matches actual curated companies returned by each default question', async () => {
  const { records } = merge()
  for (const slug of slugs) {
    const { title, question } = cases[slug]
    const shortlist = advise(question, records).matches.filter(m => m.kind === 'direct' && m.company.origin === 'curated')
    const html = await page(slug)
    assert.ok(html.includes(`<h1>${title}</h1>`))
    assert.ok(html.includes(`href="${site}/#briefs/${slug}"`))
    assert.match(html, /建议通过条件/)
    assert.match(html, /未经过独立实测/)
    assert.equal(new Set(caseEvidence[slug].map(e => e.name)).size, 3)
    for (const { name, summary, source } of caseEvidence[slug]) {
      assert.ok(shortlist.some(m => m.company.name === name), name)
      assert.equal(new URL(source).protocol, 'https:')
      assert.ok(html.includes(`href="${source}"`))
      assert.ok(html.includes(name) && html.includes(summary))
    }
  }
})

test('only explicitly published slugs can generate a page', () => {
  const redirect = acquisition('/research')
  assert.equal(redirect.status, 308)
  assert.equal(redirect.headers.get('location'), site + base)
  for (const path of ['/research/__proto__','/research/constructor','/research/../billing','/research/unknown','/research/refunds/more','/api/research']) {
    assert.equal(acquisition(path), null)
  }
})

test('updates allow only trusted HTTPS origins and escape remote release text', async () => {
  const sample = {name:'A & <B>',title:'"v1" <script>alert(1)</script>',date:'2026-12-25T12:00:00Z'}
  const unsafe = [
    'https://github.com.example.org/', 'javascript:alert(1)', 'https://pypi.org@evil.example/',
    'https://user@github.com/', 'http://github.com/', 'https://github.com:8080/', 'blob:https://github.com/1',
    'https://evil.example/', 'invalid'
  ].map(url => ({...sample,url}))
  const html = await updates([
    ...unsafe,
    {...sample,url:'https://github.com/demo/demo/releases?x=1&y=2'},
    {...sample,url:'https://pypi.org/project/demo/1.0/'}
  ]).text()
  assert.equal(html.match(/<li>/g).length, 2)
  assert.match(html,/A &amp; &lt;B&gt;/)
  assert.match(html,/&quot;v1&quot; &lt;script&gt;/)
  assert.match(html,/x=1&amp;y=2/)
  assert.doesNotMatch(html, /<script|evil\.example/)
  assert.ok(html.includes(`rel="canonical" href="${site}/venturescope/updates"`))
  assert.ok(html.includes('href="/venturescope/updates.xml"'))
  assert.ok(html.includes(`href="${site}/#briefs"`))
  assert.match(await updates(unsafe).text(), /暂时没有/)
})
