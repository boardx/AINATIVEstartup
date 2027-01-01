import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {directory} from '../src/directory.ts'
import {TOP18_INVESTORS as BACKEND_TOP18, TOP16_VCS as BACKEND_TOP16, TOP16_VC_IDS} from '../src/top-investors.ts'
import {TOP18_INVESTORS as FRONTEND_TOP18, TOP16_VCS as FRONTEND_TOP16, directoryLinks, directoryView} from '../public/catalog.js'
import {renderLlmsTxt, renderBenchmarksJson} from '../src/gtm-growth.ts'

test('Top 18 Investment Institutions registry is synchronized across backend and frontend', () => {
  assert.equal(BACKEND_TOP18.length, 18)
  assert.equal(BACKEND_TOP16.length, 16)
  assert.equal(FRONTEND_TOP18.length, 18)
  assert.equal(FRONTEND_TOP16.length, 16)
  assert.deepEqual(
    FRONTEND_TOP18.map(x => x.id),
    BACKEND_TOP18.map(x => x.id)
  )
  for (const inv of BACKEND_TOP18) {
    assert.ok(inv.website.startsWith('https://'), inv.id)
    assert.ok(inv.portfolioSource.startsWith('https://'), inv.id)
  }
})

test('Directory API filters Top 18, Top 16 VCs, and each individual VC on a single evidence link', async t => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const name of readdirSync('migrations').filter(n => n.endsWith('.sql')).sort()) {
    db.exec(readFileSync('migrations/' + name, 'utf8'))
  }
  const ins = db.prepare(`INSERT INTO directory_profiles
    (version,id,name,summary,ai,aiBasis,tags,links,checked,search,kinds,stamp,priority)
    VALUES (?,?,?,?,?,?,?,?,'2026-12-31',?,?,?,?)`)
  const add = (id, name, kinds, links, ai = 1) => {
    ins.run(
      'v18',
      id,
      name,
      name + ' AI agent platform',
      ai,
      ai ? 'product-keyword' : null,
      JSON.stringify(ai ? ['coding'] : ['other']),
      JSON.stringify(links),
      [name, ...links.map(l => l.investorId || l.kind)].join(' ').toLowerCase(),
      kinds,
      2026,
      0
    )
  }

  // Add one company for YC, one for a16z, and companies across the 16 VCs (including multi-VC co-investments)
  add('c-yc', 'YcOnly', 1, [{kind: 'yc', year: 2025, batch: 'W25', source: 'https://www.ycombinator.com/companies/yconly'}])
  add('c-a16z', 'A16zOnly', 4, [{kind: 'portfolio', year: 2025, source: 'https://a16z.com/portfolio/'}])
  add('c-multi', 'MultiBacked', 1 | 128, [
    {kind: 'yc', year: 2024, batch: 'S24', source: 'https://www.ycombinator.com/companies/multibacked'},
    {kind: 'vc', investorId: 'sequoia', investor: 'Sequoia Capital', year: 2024, batch: 'Seed', source: 'https://sequoiacap.com/companies/multibacked/'},
    {kind: 'vc', investorId: 'lightspeed', investor: 'Lightspeed Venture Partners', year: 2026, batch: 'Series B', source: 'https://www.lsvp.com/companies/multibacked'}
  ])

  const vcsStats = {sequoia: 1, lightspeed: 1}
  for (const vc of BACKEND_TOP16) {
    add(`c-${vc.id}`, `Co-${vc.short}`, 128, [
      {kind: 'vc', investorId: vc.id, investor: vc.name, year: 2025, batch: 'Series A', source: vc.portfolioSource}
    ], vc.id !== 'nea' ? 1 : 0)
    vcsStats[vc.id] = (vcsStats[vc.id] || 0) + 1
  }

  const meta = {
    revision: 'v18',
    total: 19,
    ai: 18,
    yc: 2,
    a16z: 1,
    topvc: 17,
    top18: 19,
    vcs: vcsStats,
    batches: []
  }
  db.prepare('INSERT INTO directory_meta VALUES(1,?,?)').run('v18', JSON.stringify(meta))

  const prepare = (sql, ...args) => {
    const stmt = db.prepare(sql)
    return {
      bind: (...vals) => prepare(sql, ...vals),
      first: async () => stmt.get(...args) ?? null,
      all: async () => ({results: stmt.all(...args)})
    }
  }
  const DB = {prepare}
  const queryDir = async params => {
    const r = await directory(DB, new URL('https://global-startup.org/venturescope/api/directory?' + new URLSearchParams(params)))
    assert.equal(r.status, 200, JSON.stringify(params))
    return r.json()
  }

  const top18 = await queryDir({group: 'top18'})
  assert.equal(top18.total, 19)
  const topvc = await queryDir({group: 'topvc'})
  assert.equal(topvc.total, 17)

  // Every single one of the 16 VCs filters accurately
  for (const vc of BACKEND_TOP16) {
    assert.ok(TOP16_VC_IDS.has(vc.id))
    const res = await queryDir({group: vc.id})
    const expected = vc.id === 'sequoia' || vc.id === 'lightspeed' ? 2 : 1
    assert.equal(res.total, expected, vc.id)
    assert.equal(res.items.length, expected, vc.id)
  }

  // Single-record evidence rule: MultiBacked has Sequoia in 2024 and Lightspeed in 2026 —
  // querying group=sequoia&year=2026 MUST NOT match MultiBacked!
  const seq2026 = await queryDir({group: 'sequoia', year: '2026'})
  assert.equal(seq2026.total, 0)
  const seq2024 = await queryDir({group: 'sequoia', year: '2024'})
  assert.deepEqual(seq2024.items.map(x => x.id), ['c-multi'])
  const lsvp2026 = await queryDir({group: 'lightspeed', year: '2026', batch: 'series b'})
  assert.deepEqual(lsvp2026.items.map(x => x.id), ['c-multi'])
})

test('Frontend directoryLinks & directoryView render bilingual Top 18 VC pills and titles cleanly', () => {
  const stats = {
    revision: 'v18',
    total: 23979,
    ai: 10780,
    yc: 6383,
    a16z: 1718,
    topvc: 967,
    top18: 8816,
    vcs: Object.fromEntries(FRONTEND_TOP16.map((v, i) => [v.id, 15 + i]))
  }
  const zhTabs = directoryLinks(stats, 'sequoia', false)
  assert.ok(zhTabs.includes('16 大 VC') && zhTabs.includes('18 家顶级机构'))
  assert.ok(zhTabs.includes('href="#cohorts/sequoia"') && zhTabs.includes('aria-current="page"'))
  assert.ok(zhTabs.includes('href="#cohorts/benchmark"') && zhTabs.includes('href="#cohorts/nea"'))

  const enTabs = directoryLinks(stats, 'benchmark', true)
  assert.ok(enTabs.includes('16 Top VCs') && enTabs.includes('Top 18 VCs:'))
  assert.doesNotMatch(enTabs, /[\u4e00-\u9fff]/)

  const baseCtx = {
    esc: s => String(s ?? ''),
    icon: () => '',
    brand: () => '',
    health: {companies: 4113, directory: stats},
    lookup: () => null,
    saveCSV: () => {}
  }
  const viewEn = directoryView({...baseCtx, english: true}, 'sequoia', true)
  assert.ok(viewEn.html.includes('<h1>Sequoia Capital</h1>'))
  assert.doesNotMatch(viewEn.html, /[\u4e00-\u9fff]/)

  const viewZh = directoryView({...baseCtx, english: false}, 'topvc', true)
  assert.ok(viewZh.html.includes('16 家顶级 VC 近三年投资（2024–2026）'))
})

test('GEO benchmark feeds and local D1 SQLite verification artifacts reflect all 18 Top Investors', async () => {
  const llmsTxt = await renderLlmsTxt().text()
  assert.ok(llmsTxt.includes('Top 18 Global Investment Institutions'))
  assert.ok(llmsTxt.includes('23,979') && llmsTxt.includes('8,816') && llmsTxt.includes('4,113'))

  const bench = await renderBenchmarksJson().json()
  assert.equal(bench.coverage.top18Institutions.length, 18)
  assert.equal(bench.coverage.top16VcCount, 16)
  assert.equal(bench.coverage.top16Vcs2024To2026, 967)

  // If local compiled verification replicas are present, verify every VC count > 0
  if (existsSync('.local/top18-vc/verify-directory.sqlite') && existsSync('.local/top18-vc/verify-main.sqlite')) {
    const dbDir = new DatabaseSync('.local/top18-vc/verify-directory.sqlite')
    const metaRow = dbDir.prepare('SELECT version, stats FROM directory_meta WHERE id=1').get()
    const stats = JSON.parse(metaRow.stats)
    assert.equal(stats.revision, metaRow.version)
    assert.equal(stats.topvc, 967)
    assert.equal(stats.top18, 8816)
    for (const vc of BACKEND_TOP16) {
      assert.ok(stats.vcs[vc.id] >= 15, `${vc.id} count=${stats.vcs[vc.id]}`)
    }
    dbDir.close()

    const dbMain = new DatabaseSync('.local/top18-vc/verify-main.sqlite')
    const cCount = dbMain.prepare('SELECT COUNT(*) AS n FROM companies').get().n
    const vLeads = dbMain.prepare("SELECT COUNT(*) AS n FROM incubator_leads WHERE kind='vc'").get().n
    assert.equal(cCount, 4113)
    assert.equal(vLeads, 16)
    dbMain.close()
  }
})
