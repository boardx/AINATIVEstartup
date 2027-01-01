import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash, randomBytes, randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync, readdirSync} from 'node:fs'
import Stripe from 'stripe'
import worker from '../src/index.ts'
import {pump} from '../src/briefs.ts'
import {evaluate2027Goal} from '../src/autonomy/reconcile.ts'
import {sectorHubSlugs} from '../src/sector-hubs.ts'
import {setLang} from '../public/lang.js'
import {membership} from '../public/membership.js'
import {compare} from '../public/compare.js'

const origin = 'https://global-startup.org'

function makeTestEnv(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const f of readdirSync('migrations').filter(s => s.endsWith('.sql')).sort()) {
    db.exec(readFileSync('migrations/' + f, 'utf8'))
  }
  const ins = db.prepare(`INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked,funding,round,announced,fundingUrl)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  ins.run('cursor', 'Cursor', 'https://cursor.com', 'cursor.com', 'AI code editor for software engineering teams', 'coding', 'https://cursor.com/blog/series-d', 'curated', '2026-12-31', 2300000000, 'Series D', '2025-11-13', 'https://cursor.com/blog/series-d')
  ins.run('legora', 'Legora', 'https://legora.com', 'legora.com', 'Legal AI workspace for law firms and corporate legal', 'legal', 'https://www.ycombinator.com/companies/legora', 'curated', '2026-12-31', 550000000, 'Series D', '2026-04-10', 'https://www.ycombinator.com/companies/legora')
  ins.run('gorgias', 'Gorgias', 'https://gorgias.com', 'gorgias.com', 'Shopify 电商客服自动化，核验退货与订单退款申请', 'support', 'https://docs.gorgias.com/en-US/ai-agent-actions-make-changes-to-shopify-orders-757792', 'curated', '2026-12-31', null, null, null, null)
  ins.run('minimal', 'Minimal AI', 'https://gominimal.ai', 'gominimal.ai', 'Shopify 电商客服自动化，核验退货与订单退款申请', 'support', 'https://gominimal.ai/integrations/shopify', 'curated', '2026-12-31', null, null, null, null)
  ins.run('yuma', 'Yuma AI', 'https://yuma.ai', 'yuma.ai', 'Shopify 电商客服自动化，核验退货与订单退款申请', 'support', 'https://yuma.ai/use-cases/sup002-instantly-process-returns-and-refunds-with-zero-agent-time', 'curated', '2026-12-31', null, null, null, null)
  ins.run('wiki-sample', 'Wiki Sample <X>', 'https://wiki.example', 'wiki.example', 'Unverified open data entry', 'other', 'https://www.wikidata.org/wiki/Q1', 'wikidata', '2026-12-31', null, null, null, null)
  ins.run('grep', 'Old Grep', 'https://grep.example', 'grep.example', 'Renamed historical entry', 'other', 'https://www.ycombinator.com/companies/grep-ai', 'curated', '2026-12-31', null, null, null, null)
  ins.run('inactive-co', 'OldCo', 'https://oldco.example', 'oldco.example', 'Inactive startup', 'other', 'https://www.ycombinator.com/companies/oldco', 'curated', '2026-12-31', null, null, null, null)
  db.prepare(`INSERT OR REPLACE INTO directory_meta VALUES(1,'v1','{"revision":"v1","total":1}')`).run()
  db.prepare(`INSERT INTO directory_profiles(version,id,name,slug,status,ai,tags,links,checked,search,kinds,stamp,priority)
    VALUES('v1','inactive-co','OldCo','inactive-co','Inactive',1,'[]','[{"kind":"yc","source":"https://www.ycombinator.com/companies/oldco"}]','2026-12-31','',1,100,1)`).run()

  const wrap = (stmt, args = []) => ({
    bind: (...next) => wrap(stmt, next),
    first: async () => stmt.get(...args) ?? null,
    all: async () => ({results: stmt.all(...args), success: true}),
    run: async () => ({meta: stmt.run(...args), success: true})
  })
  const DB = {
    prepare: (sql, ...args) => wrap(db.prepare(sql), args),
    async batch(list) {
      db.exec('BEGIN')
      try {
        const res = []
        for (const item of list) res.push(await item.run())
        db.exec('COMMIT')
        return res
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    }
  }
  const secret = 'whsec_' + randomBytes(24).toString('hex')
  const config = {
    mode: 'live',
    account: 'acct_gtm30',
    team: 'price_liveTeam',
    studio: 'price_liveStudio',
    webhook: secret,
    portal: 'bpc_gtm30',
    links: {
      team: {id: 'plink_teamGtm30', url: 'https://buy.stripe.com/teamGtm30'},
      studio: {id: 'plink_studioGtm30', url: 'https://buy.stripe.com/studioGtm30'},
      portal: 'https://billing.stripe.com/p/login/gtm30'
    }
  }
  const okLimit = {limit: async () => ({success: true})}
  const env = {
    DB,
    AI: {
      run: async () => ({
        response: {
          position: '聚焦 Shopify 跨渠道累计退款主管审批防线',
          workflow: '人工与 AI 退款合并计入订单累计门槛，超 50 美元挂起审批',
          experiment: '两周 30 单脱敏售后盲测对比错退率与净复核工时',
          pivot: '出现任何重复打款或节时不足 20% 立即退回仅草稿模式',
          priority: [1, 2, 3]
        }
      })
    },
    ASSETS: {
      fetch: async req => {
        const p = new URL(req.url).pathname
        const fileMap = {
          '/': 'public/index.html',
          '/buyer': 'public/buyer.html',
          '/match': 'public/match.html',
          '/pilot': 'public/pilot.html',
          '/pricing-comparison': 'public/pricing-comparison.html',
          '/trial-check': 'public/trial-check.html'
        }
        if (fileMap[p]) return new Response(readFileSync(fileMap[p]), {headers: {'Content-Type': 'text/html; charset=utf-8'}})
        return new Response('Not found', {status: 404})
      }
    },
    STRIPE_WEBHOOK_CONFIG: JSON.stringify(config),
    READ_LIMIT: okLimit,
    WRITE_LIMIT: okLimit,
    AUTH_LIMIT: okLimit
  }
  const pending = []
  const ctx = {waitUntil: p => pending.push(Promise.resolve(p))}
  const flush = async () => {
    while (pending.length) await Promise.all(pending.splice(0))
  }
  return {db, DB, env, ctx, flush, secret, config}
}

test('Directions 1–4 (R101–R112): GEO llms.txt/benchmarks.json, 6 bilingual vertical hubs, EN bounce fix & 1200x630 OG SVG cards', async t => {
  const {db, env, ctx, flush} = makeTestEnv(t)

  // R101-R103: GEO feeds (/venturescope/llms.txt, llms-full.txt, research/benchmarks.json)
  const llms = await worker.fetch(new Request(origin + '/venturescope/llms.txt'), env, ctx)
  assert.equal(llms.status, 200)
  assert.match(llms.headers.get('content-type'), /^text\/markdown/)
  const llmsText = await llms.text()
  assert.ok(llmsText.includes('23,979') && llmsText.includes('1,480') && llmsText.includes('/venturescope/buyer'))

  const llmsFull = await worker.fetch(new Request(origin + '/venturescope/llms-full.txt'), env, ctx)
  assert.equal(llmsFull.status, 200)
  const fullText = await llmsFull.text()
  assert.ok(fullText.includes('Cursor') && fullText.includes('Exa') && fullText.includes('Undisclosed (kept explicitly blank)'))

  const benchRes = await worker.fetch(new Request(origin + '/venturescope/research/benchmarks.json'), env, ctx)
  assert.equal(benchRes.status, 200)
  const bench = await benchRes.json()
  assert.equal(bench.coverage.primaryEnrichedYcA16z, 1480)
  assert.equal(bench.flagshipBenchmarks.find(b => b.slug === 'exa').revenue, null)

  // Public-check probe must NOT increment visit counters
  await worker.fetch(new Request(origin + '/venturescope/llms.txt', {headers: {'X-GS-Verification': 'public-check'}}), env, ctx)
  await flush()
  const geoVisits = Object.fromEntries(db.prepare('SELECT source, visits FROM acquisition_daily').all().map(r => [r.source, r.visits]))
  assert.equal(geoVisits['llms-txt'], 1)
  assert.equal(geoVisits['llms-full'], 1)
  assert.equal(geoVisits['benchmarks-json'], 1)

  // R104-R106: 6 bilingual vertical hubs + 308 slashless canonical redirects + CSV scorecards
  assert.equal(sectorHubSlugs.length, 6)
  for (const slug of sectorHubSlugs) {
    const redir = await worker.fetch(new Request(origin + '/venturescope/research/' + slug.slice(0, -1)), env, ctx)
    assert.equal(redir.status, 308)
    assert.equal(redir.headers.get('location'), origin + '/venturescope/research/' + slug)

    const zh = await worker.fetch(new Request(origin + '/venturescope/research/' + slug), env, ctx)
    const en = await worker.fetch(new Request(origin + '/venturescope/research/' + slug + '?lang=en'), env, ctx)
    assert.equal(zh.status, 200)
    assert.equal(en.status, 200)
    const zhHtml = await zh.text(), enHtml = await en.text()
    assert.ok(zhHtml.includes('lang="zh-CN"') && zhHtml.includes('data:text/csv;charset=utf-8,'))
    assert.ok(enHtml.includes('lang="en"') && enHtml.includes('/venturescope/buyer#'))
    assert.doesNotMatch(zhHtml + enHtml, /<script|<iframe|<style|<form/i)
  }

  // R107-R109: English ?lang=en research hub, workflow cases, launch guide & software updates
  for (const path of ['/venturescope/research/?lang=en', '/venturescope/research/refunds?lang=en', '/venturescope/research/contracts?lang=en', '/venturescope/research/coding?lang=en', '/venturescope/research/launch/?lang=en', '/venturescope/updates?lang=en']) {
    const r = await worker.fetch(new Request(origin + path, {headers: {'X-GS-Verification': 'public-check'}}), env, ctx)
    assert.equal(r.status, 200, path)
    const html = await r.text()
    assert.ok(html.includes('lang="en"'), path + ' missing lang=en')
    assert.ok(html.includes('/venturescope/buyer'), path + ' missing English Buyer Desk CTA')
  }

  // R110-R112: 7 branded 1200x630 OG SVG social preview cards & entry HTML OG tags
  for (const card of ['default', 'benchmarks', 'studio-vc', 'procurement-roi', 'sectors', 'buyer', 'founder']) {
    const r = await worker.fetch(new Request(origin + `/venturescope/og/${card}.svg`), env, ctx)
    assert.equal(r.status, 200, card)
    assert.match(r.headers.get('content-type'), /^image\/svg\+xml/)
    const svg = await r.text()
    assert.ok(svg.includes('width="1200" height="630"'))
  }
  assert.equal((await worker.fetch(new Request(origin + '/venturescope/og/unknown.svg'), env, ctx)).status, 404)
  for (const file of ['public/index.html', 'public/buyer.html', 'public/match.html', 'public/pilot.html', 'public/pricing-comparison.html', 'public/trial-check.html']) {
    const raw = readFileSync(file, 'utf8')
    assert.match(raw, /property="og:image" content="https:\/\/global-startup\.org\/venturescope\/og\/[a-z0-9-]+\.svg"/, file)
    assert.match(raw, /name="twitter:card" content="summary_large_image"/, file)
  }
})

test('Directions 5–9 (R113–R127): Verified company citation badges, tool-to-brief bridges, CFO memo & bilingual #plans', async t => {
  const {db, env, ctx, flush} = makeTestEnv(t)

  // R113: Verified profile SVG badge serves curated active companies ONLY, rejecting wikidata/inactive/unknown
  const okBadge = await worker.fetch(new Request(origin + '/venturescope/badge/cursor.svg'), env, ctx)
  assert.equal(okBadge.status, 200)
  const badgeSvg = await okBadge.text()
  assert.ok(badgeSvg.includes('Global Startup') && badgeSvg.includes('Cursor · Source 2026-12-31'))
  for (const denied of ['wiki-sample', 'inactive-co', 'grep', 'nonexistent']) {
    const r = await worker.fetch(new Request(origin + `/venturescope/badge/${denied}.svg`), env, ctx)
    assert.equal(r.status, 404, denied + ' must not receive a verified badge')
  }
  await flush()
  assert.equal(db.prepare("SELECT visits FROM acquisition_daily WHERE source='company-badge'").get().visits, 1)

  // R114-R121: Verify UI modules expose shareable citations, VentureScope bridges & 1-click Budget Approval Memos
  const appJs = readFileSync('public/app.js', 'utf8')
  assert.ok(appJs.includes('data-copy-cite=') && appJs.includes('data-copy-badge=') && appJs.includes('Vertical AI Buyer Hubs'))
  const briefsJs = readFileSync('public/briefs.js', 'utf8')
  assert.ok(briefsJs.includes('data-copy-memo') && briefsJs.includes('复制预算立项请示单'))
  const buyerJs = readFileSync('public/buyer.js', 'utf8')
  assert.ok(buyerJs.includes('data-act="memo"') && buyerJs.includes('Copy budget approval memo'))
  const deskJs = readFileSync('public/gtm/desk.js', 'utf8')
  assert.ok(deskJs.includes('十大无骚扰高意向 GTM 曝光与转化自检清单'))

  // R116: VentureScope compare() renders both #vs-share and 3-Vendor Brief CTA in ZH and EN
  const sampleCompanies = [
    {slug: 'cursor', name: 'Cursor', website: 'https://cursor.com', summary: 'AI code editor', sector: 'coding', source: 'https://cursor.com/blog/series-d', origin: 'curated', peers: [{slug: 'legora', topic: 'enterprise AI'}]},
    {slug: 'legora', name: 'Legora', website: 'https://legora.com', summary: 'Legal AI', sector: 'legal', source: 'https://www.ycombinator.com/companies/legora', origin: 'curated', peers: []}
  ]
  for (const en of [false, true]) {
    const view = compare({
      companies: sampleCompanies,
      lookup: s => sampleCompanies.find(c => c.slug === s),
      esc: String, icon: () => '', link: (u, l) => `<a href="${u}">${l}</a>`,
      brand: c => c.name[0], money: n => '$' + n, facts: () => [],
      sectors: {coding: 'Coding', legal: 'Legal'}, weak: () => false, saveCSV: () => {}, english: en
    }, 'cursor')
    assert.ok(view.html.includes('id="vs-share"'))
    assert.ok(view.html.includes(en ? '/venturescope/buyer#market/v5' : '#briefs/market/v5'))
  }

  // R122-R124: Bilingual #plans membership page renders native ZH and EN while preserving all form IDs
  const mem = membership({
    api: async () => ({user: null, billing: 'live', status: 'none', active: false}),
    icon: () => '', esc: String, toast: () => {}, changed: () => {}
  })
  await mem.refresh(true, true)
  setLang('zh')
  const zhPlans = mem.page('', '', '')
  assert.ok(zhPlans.includes('账户与订阅') && zhPlans.includes('id="register"') && zhPlans.includes('查看包含的交付物'))
  setLang('en')
  const enPlans = mem.page('', '', '')
  assert.ok(enPlans.includes('Account & Plans') && enPlans.includes('Create account with passkey') && enPlans.includes('id="register"') && enPlans.includes('See included deliverables'))
  setLang('zh')
})

test('Direction 10 (R128–R130): Full GTM discovery -> preview -> saved brief -> signed Stripe webhook -> cloud delivery -> Studio upgrade reconciliation', async t => {
  const {db, DB, env, ctx, flush, secret, config} = makeTestEnv(t)

  // 1. Visitor lands on new Customer Support AI vertical hub, then previews 3 sourced refund tools
  const hubRes = await worker.fetch(new Request(origin + '/venturescope/research/customer-support-ai/'), env, ctx)
  assert.equal(hubRes.status, 200)

  const prevRes = await worker.fetch(new Request(origin + '/venturescope/api/briefs/preview', {
    method: 'POST',
    headers: {Origin: origin, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      locale: 'zh',
      source: 'refunds',
      role: 'product',
      buyer: 'owner',
      days: 30,
      volume: 5,
      question: '我们做 Shopify 电商客服，如何比较售后退货与退款自动化产品，验证多次退款能否累计触发审批？'
    })
  }), env, ctx)
  assert.equal(prevRes.status, 200)
  const quote = await prevRes.json()
  assert.equal(quote.plan, 'team')
  assert.equal(quote.usd, 199)
  assert.equal(quote.qualified, true)
  assert.equal(quote.examples.length, 3)

  // 2. Authenticated buyer saves the brief, completes Stripe Checkout, and receives signed webhook
  const accId = randomUUID()
  const browser = randomBytes(32).toString('base64url'), token = randomBytes(32).toString('base64url')
  const hash = v => createHash('sha256').update(v).digest('base64url')
  db.prepare('INSERT INTO accounts(id,username,created) VALUES(?,?,?)').run(accId, 'buyer_gtm30', Date.UTC(2027, 0, 15) / 1000)
  db.prepare('INSERT INTO account_sessions(browser_hash,token_hash,account_id,expires) VALUES(?,?,?,unixepoch()+3600)')
    .run(hash(browser), hash(token), accId)
  const cookie = `__Host-gs-browser=${browser}; __Secure-gs-session=${token}`

  const saveRes = await worker.fetch(new Request(origin + '/venturescope/api/briefs', {
    method: 'POST',
    headers: {Origin: origin, Cookie: cookie, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      locale: 'zh',
      source: 'refunds',
      role: 'product',
      buyer: 'owner',
      days: 30,
      volume: 5,
      consent: true,
      question: '我们做 Shopify 电商客服，如何比较售后退货与退款自动化产品，验证多次退款能否累计触发审批？'
    })
  }), env, ctx)
  assert.equal(saveRes.status, 201)
  const saved = await saveRes.json()
  assert.ok(saved.id)

  const scope = `${config.account}/live`
  const p1Start = Date.UTC(2027, 0, 15) / 1000, p1End = Date.UTC(2027, 1, 15) / 1000
  const checkoutRes = await worker.fetch(new Request(origin + '/venturescope/api/billing/checkout', {
    method: 'POST',
    headers: {Origin: origin, Cookie: cookie, 'Content-Type': 'application/json'},
    body: JSON.stringify({plan: 'team', consent: true})
  }), env, ctx)
  assert.equal(checkoutRes.status, 200)
  const checkoutJson = await checkoutRes.json()
  const ordId = new URL(checkoutJson.url).searchParams.get('client_reference_id')
  assert.ok(ordId)
  db.prepare('UPDATE billing_orders SET consent_at=?, updated=? WHERE id=?').run(p1Start, p1Start, ordId)

  const sendWebhook = async payloadObj => {
    const payload = JSON.stringify(payloadObj)
    const sig = await Stripe.webhooks.generateTestHeaderStringAsync({payload, secret})
    const res = await worker.fetch(new Request(origin + '/venturescope/api/billing/webhook', {
      method: 'POST',
      headers: {'stripe-signature': sig, 'Content-Type': 'application/json'},
      body: payload
    }), env, ctx)
    assert.equal(res.status, 200)
    await flush()
  }

  await sendWebhook({
    id: 'evt_gtm30_cs',
    type: 'checkout.session.completed',
    account: config.account,
    livemode: true,
    created: p1Start + 10,
    data: {
      object: {
        id: 'cs_live_gtm30',
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        status: 'complete',
        currency: 'usd',
        amount_subtotal: 19900,
        amount_total: 19900,
        client_reference_id: ordId,
        payment_link: config.links.team.id,
        customer: 'cus_live_gtm30',
        subscription: 'sub_live_gtm30',
        customer_details: {email: 'cfo@buyer-gtm30.example'}
      }
    }
  })
  await sendWebhook({
    id: 'evt_gtm30_inv1',
    type: 'invoice.paid',
    account: config.account,
    livemode: true,
    created: p1Start + 12,
    data: {
      object: {
        id: 'in_live_gtm30_1',
        object: 'invoice',
        status: 'paid',
        currency: 'usd',
        subtotal: 19900,
        amount_paid: 19900,
        customer: 'cus_live_gtm30',
        parent: {subscription_details: {subscription: 'sub_live_gtm30', metadata: {app: 'global-startup.org'}}},
        lines: {
          has_more: false,
          data: [{
            quantity: 1,
            amount: 19900,
            period: {start: p1Start, end: p1End},
            pricing: {price_details: {price: config.team}}
          }]
        }
      }
    }
  })
  await sendWebhook({
    id: 'evt_gtm30_sub1',
    type: 'customer.subscription.updated',
    account: config.account,
    livemode: true,
    created: p1Start + 14,
    data: {
      object: {
        id: 'sub_live_gtm30',
        object: 'subscription',
        status: 'active',
        customer: 'cus_live_gtm30',
        latest_invoice: 'in_live_gtm30_1',
        cancel_at_period_end: false,
        metadata: {app: 'global-startup.org'},
        items: {
          has_more: false,
          data: [{
            quantity: 1,
            current_period_end: p1End,
            price: {
              id: config.team,
              currency: 'usd',
              unit_amount: 19900,
              recurring: {interval: 'month', interval_count: 1}
            }
          }]
        }
      }
    }
  })

  // 3. Cloud pump auto-delivers the saved brief & queues pickup receipt
  await pump(env)
  const briefRow = db.prepare('SELECT status, order_id, report FROM agent_briefs WHERE id=?').get(saved.id)
  assert.equal(briefRow.status, 'delivered')
  assert.equal(briefRow.order_id, ordId)
  assert.ok(JSON.parse(briefRow.report).matches.length === 3)

  // 4. Month 2: Buyer upgrades Team ($199) -> Studio ($1,490) via Billing Portal & reconciles cleanly in 2027 Ledger
  const p2Start = p1End, p2End = Date.UTC(2027, 2, 15) / 1000
  db.prepare("UPDATE billing_orders SET plan='studio', price=?, paid_until=?, updated=? WHERE id=?").run(config.studio, p2End, p2Start, ordId)
  db.prepare("UPDATE link_subscriptions SET price=?, invoice='in_live_gtm30_2', until_ts=?, stamp=? WHERE scope=? AND sub='sub_live_gtm30'")
    .run(config.studio, p2End, p2Start, scope)
  db.prepare("INSERT INTO link_invoices(scope,invoice,customer,sub,price,status,stamp,until_ts) VALUES(?,'in_live_gtm30_2','cus_live_gtm30','sub_live_gtm30',?,'paid',?,?)")
    .run(scope, config.studio, p2Start + 10, p2End)

  const evalRes = await evaluate2027Goal(DB, {basis: 'live', asOf: '2027-04-01T00:00:00Z'})
  // $199.00 + $1,490.00 = $1,689.00 = 168,900 cents fully recognized before April 2027!
  assert.equal(evalRes.economics.actual.cashCents, 168_900)
  assert.equal(evalRes.economics.actual.netCents, 168_900)
})
