// Executable End-to-End Test Harness for Baseline (R000) & Rounds R001..R100.
// Runs entirely in-memory / local SQLite without touching live Stripe or sending emails.
import assert from 'node:assert/strict'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import Stripe from 'stripe'
import {directoryIndex,findDirectory,directoryDetail,reviewedTasks} from '../public/gtm/directory.js'
import {offer as gtmOffer,decisionPreview} from '../public/gtm/offer.js'
import {evaluate,focus,example} from '../public/gtm/engine.js'
import {parseFeed,claims,primaryProfile,blocks} from '../src/cloud-research.ts'
import {compareMarketValue,publishDigest,marketDigest} from '../src/market-digest.ts'
import {fulfilment} from '../src/autonomy/fulfilment.ts'
import {decide} from '../src/autonomy/strategy.ts'
import {offer as autonomyOffer} from '../src/autonomy/offer.ts'
import {pump} from '../src/briefs.ts'
import {trialPrompt} from '../public/trial-prompts.js'
import {audienceExample} from './m3-input.mjs'
import worker from '../src/index.ts'

const roundArg = process.argv.find(a => a.startsWith('--round='))?.split('=')[1] || 'R000'
const outDir = 'planning/self/iteration-100/runs'
mkdirSync(outDir, {recursive: true})

function makeBinding(connection) {
  return {
    prepare(sql, ...args) {
      const s = connection.prepare(sql)
      return {
        bind: (...values) => this.prepare(sql, ...values),
        first: async () => s.get(...args) ?? null,
        all: async () => ({results: s.all(...args), success: true}),
        run: async () => ({meta: s.run(...args), success: true}),
        _syncRun: () => ({meta: s.run(...args), success: true})
      }
    },
    async batch(statements) {
      connection.exec('BEGIN')
      try {
        const results = statements.map(s => s._syncRun())
        connection.exec('COMMIT')
        return results
      } catch (e) {
        connection.exec('ROLLBACK')
        throw e
      }
    }
  }
}

export async function runE2ESuite(roundId = roundArg) {
  const startedAt = Date.now()
  const results = []
  const record = (id, name, status, metrics = {}) => {
    results.push({id, name, status, metrics})
  }

  // Setup isolated D1 SQLite with all 26 migrations
  const sqlite = new DatabaseSync(':memory:')
  for (const name of readdirSync('migrations').filter(n => n.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync('migrations/' + name, 'utf8'))
  }
  sqlite.exec('UPDATE receipt_controls SET enabled=1')
  const DB = makeBinding(sqlite)
  const now = Math.floor(Date.now() / 1000)

  // Seed representative curated companies for preview & paid report auto-delivery
  const insertCompany = sqlite.prepare(`INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
    VALUES(?,?,?,?,?,?,?,'curated',?)`)
  for (const [path, name, slug] of [
    ['cohorts/asia', 'Decisions Lab', 'org-decisionslab-io'],
    ['portfolio', 'Conveo', 'conveo'],
    ['cohorts/review-a', 'Feedback Intelligence', 'org-feedbackintelligence-ai']
  ]) {
    const row = JSON.parse(readFileSync('data/' + path + '.json', 'utf8')).find(c => c.name === name)
    insertCompany.run(slug, name, row.website, new URL(row.website).hostname, row.summary, row.sector, row.source, row.checked ?? '2026-12-25')
  }

  // E2E-01: Data Enrichment & Source Separation Check
  {
    const idxPath = existsSync('.local/yc-a16z-10x/index.json')
      ? '.local/yc-a16z-10x/index.json'
      : '.local/gs-field-iteration/index.json'
    const rawIdx = JSON.parse(readFileSync(idxPath, 'utf8'))
    const parsedIdx = directoryIndex(rawIdx, 2026)
    const nomiHits = findDirectory(parsedIdx, 'nomi').filter(x => x.name.toLowerCase() === 'nomi')
    assert.ok(nomiHits.length >= 2, 'Must keep YC Nomi and Speedrun NoMi separated')

    // Count YC/a16z unique company coverage by dimension in index
    const byCompany = new Map()
    for (const row of rawIdx.rows) {
      const [id, name, site, ai, flags, lines, pending] = row
      if (!(flags & 15) || pending) continue
      if (!byCompany.has(id)) byCompany.set(id, new Set())
      const dims = byCompany.get(id)
      for (const l of lines) {
        const key = l.split(' · ')[0]
        if (/融资|报道金额|报道轮次|YC 所列报道|SEC Form D|单轮融资|承诺资本|[A-H] 轮|种子轮|天使轮/.test(key)) dims.add('融资')
        if (/估值/.test(key)) dims.add('估值')
        if (/披露指标|收入|ARR|MRR|营收/.test(key)) dims.add('收入')
        if (/公司自述客户|公开客户|订阅用户|客户案例/.test(key)) dims.add('真实客户')
      }
    }
    const counts = {融资: 0, 估值: 0, 收入: 0, 真实客户: 0}
    for (const dims of byCompany.values()) {
      for (const k of Object.keys(counts)) if (dims.has(k)) counts[k]++
    }
    record('E2E-01', 'YC & a16z Data Coverage & Name Disambiguation', 'pass', {
      indexCandidates: parsedIdx.records.length,
      ycA16zIndexed: byCompany.size,
      reviewedTasks: reviewedTasks.length,
      coverage: counts
    })
  }

  // E2E-02: Onboarding, ROI Break-even & Competitor/Open-Source Decision Diagnosis
  {
    const sampleState = {...structuredClone(example), today: '2026-12-30'}
    const evaluated = evaluate({...sampleState, evidenceAsOf: '2026-12-30'})
    const plan = focus(sampleState, evaluated)
    assert.ok(plan.ids.length >= 3)
    const lowRoi = gtmOffer({...sampleState, hours: 2, hourlyRate: 65}, 1)
    assert.equal(lowRoi.plan, 'Team')
    assert.equal(lowRoi.monthly, 199)
    assert.match(lowRoi.advice, /暂不购买/)
    const highRoi = gtmOffer({...sampleState, hours: 10, hourlyRate: 85, proof: '同批实测记录', alternative: '手工检索开源目录'}, 1)
    assert.match(highRoi.advice, /考虑订阅/)
    record('E2E-02', 'Onboarding Diagnosis & Honest ROI Break-Even', 'pass', {
      topPlan: plan.title,
      teamMonthly: lowRoi.monthly
    })
  }

  // E2E-03 & E2E-04 & E2E-05 & E2E-06: Full Funnel -> Preview -> Pending Order -> Signed Stripe Payment -> Auto-Fulfillment -> Receipt -> Retrieval
  {
    const limiter = {limit: async () => ({success: true})}
    const sentReceipts = []
    const stripeKey = ['whsec', randomUUID().replaceAll('-', '')].join('_')
    const stripeConfig = {
      mode: 'live',
      account: 'acct_1KgEjeD1FiAI3FNg',
      team: 'price_1UqOH5D1FiAI3FNgcKVTw7A8',
      studio: 'price_1UqOH6D1FiAI3FNgStudio001',
      webhook: stripeKey,
      portal: 'bpc_1UqOH7D1FiAI3FNgPortal01',
      links: {
        team: {id: 'plink_1UqOMhD1FiAI3FNgOEzXUCJy', url: 'https://buy.stripe.com/live_team_link'},
        studio: {id: 'plink_1UqOMiD1FiAI3FNgStudioLk', url: 'https://buy.stripe.com/live_studio_link'},
        portal: 'https://billing.stripe.com/p/login/live_portal'
      }
    }
    let aiCalls = 0
    const AI = {
      async run() {
        aiCalls++
        if (aiCalls === 1) throw Error('Simulated transient inference timeout')
        return {response: audienceExample.response}
      }
    }
    const RECEIPTS = {
      async notify(payload) {
        sentReceipts.push({kind: payload.kind, plan: payload.plan, locale: payload.locale})
        return 'accepted'
      }
    }
    const env = {
      DB,
      AI,
      RECEIPTS,
      READ_LIMIT: limiter,
      WRITE_LIMIT: limiter,
      AUTH_LIMIT: limiter,
      STRIPE_WEBHOOK_CONFIG: JSON.stringify(stripeConfig)
    }
    const tasks = []
    const ctx = {waitUntil(p) { tasks.push(Promise.resolve(p)) }}

    // Step 3: Anonymous free preview & quote
    const question = trialPrompt('value', true) + ' 请结合可核查证据对比访谈与模拟。'
    const prevReq = new Request('https://global-startup.org/venturescope/api/briefs/preview', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Origin: 'https://global-startup.org'},
      body: JSON.stringify({question, role: 'founder', buyer: 'owner', days: 30, volume: 6, locale: 'zh'})
    })
    const prevRes = await worker.fetch(prevReq, env, ctx)
    await Promise.all(tasks.splice(0))
    assert.equal(prevRes.status, 200)
    const prevJson = await prevRes.json()
    assert.equal(prevJson.examples.length, 3)
    assert.equal(prevJson.plan, 'team')
    assert.equal(prevJson.usd, 199)
    assert.equal(prevJson.qualified, true)
    record('E2E-03', 'Anonymous Free 3-Company Preview & Qualified Quote', 'pass', {
      candidates: prevJson.examples.map(e => e.name),
      quotedUSD: prevJson.usd
    })

    // Step 4: Authenticated session (Passkey account)
    const userId = randomUUID()
    const bToken = randomBytes(32).toString('base64url')
    const sToken = randomBytes(32).toString('base64url')
    const sha = s => createHash('sha256').update(s).digest('base64url')
    sqlite.prepare('INSERT INTO accounts(id,username) VALUES (?,?)').run(userId, 'founder_buyer')
    sqlite.prepare('INSERT INTO account_sessions(browser_hash,token_hash,account_id,expires) VALUES (?,?,?,?)')
      .run(sha(bToken), sha(sToken), userId, now + 7200)
    const cookie = `__Host-gs-browser=${bToken}; __Secure-gs-session=${sToken}`

    // Step 5: Simulate pending order BEFORE saving brief (exact ff10a371 pattern!)
    const checkoutRes = await worker.fetch(new Request('https://global-startup.org/venturescope/api/billing/checkout', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Origin: 'https://global-startup.org', Cookie: cookie},
      body: JSON.stringify({plan: 'team', consent: true})
    }), env, ctx)
    assert.equal(checkoutRes.status, 200)
    const checkoutUrl = new URL((await checkoutRes.json()).url)
    const orderId = checkoutUrl.searchParams.get('client_reference_id')
    assert.ok(orderId && checkoutUrl.origin === 'https://buy.stripe.com')

    // Check fulfilment snapshot while order is pending and unpaid
    const pendingFulfilment = await fulfilment(DB, now + 5)
    assert.equal(pendingFulfilment.orders, 1)
    assert.equal(pendingFulfilment.paid, 0)

    // Save the waiting brief on the same account so payment triggers automatic same-order delivery
    const saveBriefRes = await worker.fetch(new Request('https://global-startup.org/venturescope/api/briefs', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Origin: 'https://global-startup.org', Cookie: cookie},
      body: JSON.stringify({question, role: 'founder', buyer: 'owner', days: 30, volume: 6, locale: 'zh', consent: true})
    }), env, ctx)
    assert.equal(saveBriefRes.status, 201)
    const savedBrief = await saveBriefRes.json()
    assert.equal(savedBrief.status, 'waiting')
    record('E2E-04-05', 'Account Session, Pending Order Creation & Waiting Brief Attachment', 'pass', {
      orderIdPrefix: orderId.slice(0, 8),
      briefStatus: savedBrief.status
    })

    // Step 6: Signed Stripe Webhooks (out-of-order + idempotent duplicate test) -> Auto-Delivery Retry -> Retrieval
    const stripe = new Stripe('sk_test_unused', {apiVersion: '2026-12-16.endive'})
    const subId = 'sub_live_firstcustomer01'
    const cusId = 'cus_live_firstcustomer01'
    const invId = 'in_live_firstcustomer01'
    const sessId = 'cs_live_firstcustomer01'
    const periodEnd = now + 30 * 86400

    async function sendWebhook(id, type, object) {
      const eventTs = Math.floor(Date.now() / 1000)
      const payload = JSON.stringify({
        id,
        object: 'event',
        api_version: '2026-12-16.endive',
        created: eventTs,
        livemode: true,
        type,
        data: {object}
      })
      const sig = await stripe.webhooks.generateTestHeaderStringAsync({
        payload,
        secret: stripeKey,
        cryptoProvider: Stripe.createSubtleCryptoProvider()
      })
      const res = await worker.fetch(new Request('https://global-startup.org/venturescope/api/billing/webhook', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'stripe-signature': sig},
        body: payload
      }), env, ctx)
      await Promise.all(tasks.splice(0))
      assert.equal(res.status, 200)
    }

    // Deliver invoice first (out-of-order), then subscription, then checkout.session.completed (+ duplicate replay)
    await sendWebhook('evt_live_inv_1', 'invoice.paid', {
      id: invId,
      object: 'invoice',
      customer: cusId,
      status: 'paid',
      currency: 'usd',
      subtotal: 19900,
      amount_paid: 19900,
      parent: {subscription_details: {subscription: subId, metadata: {}}},
      lines: {has_more: false, data: [{quantity: 1, amount: 19900, period: {end: periodEnd}, pricing: {price_details: {price: stripeConfig.team}}}]},
      payments: {data: [{status: 'paid', payment: {payment_intent: 'pi_live_first01'}}]}
    })
    await sendWebhook('evt_live_sub_1', 'customer.subscription.updated', {
      id: subId,
      object: 'subscription',
      customer: cusId,
      status: 'active',
      latest_invoice: invId,
      pause_collection: null,
      cancel_at_period_end: false,
      cancel_at: null,
      metadata: {},
      items: {has_more: false, data: [{quantity: 1, current_period_end: periodEnd, price: {id: stripeConfig.team, currency: 'usd', unit_amount: 19900, recurring: {interval: 'month', interval_count: 1}}}]}
    })
    const checkoutPayload = {
      id: sessId,
      object: 'checkout.session',
      payment_link: stripeConfig.links.team.id,
      client_reference_id: orderId,
      customer: cusId,
      subscription: subId,
      mode: 'subscription',
      status: 'complete',
      payment_status: 'paid',
      amount_total: 19900,
      amount_subtotal: 19900,
      currency: 'usd',
      customer_details: {email: 'buyer@independent-company.com'}
    }
    await sendWebhook('evt_live_cs_1', 'checkout.session.completed', checkoutPayload)
    // Duplicate webhook delivery must be a safe no-op
    await sendWebhook('evt_live_cs_1', 'checkout.session.completed', checkoutPayload)

    // First wake() triggered attempt 1 (which threw transient timeout and scheduled retry at +60s).
    // Advance virtual Retry window and run pump() to complete unattended cloud delivery!
    sqlite.prepare("UPDATE agent_briefs SET next_attempt=unixepoch()-1 WHERE id=?").run(savedBrief.id)
    const pumped = await pump(env, 3)
    assert.equal(pumped.delivered, 1)

    // Verify both payment receipt and report-ready notice were accepted once
    assert.deepEqual(sentReceipts.map(r => r.kind), ['payment', 'report'])

    // Retrieve delivered report from a fresh second device session for the same user
    const b2 = randomBytes(32).toString('base64url'), s2 = randomBytes(32).toString('base64url')
    sqlite.prepare('INSERT INTO account_sessions(browser_hash,token_hash,account_id,expires) VALUES (?,?,?,?)')
      .run(sha(b2), sha(s2), userId, now + 7200)
    const inboxRes = await worker.fetch(new Request('https://global-startup.org/venturescope/api/briefs', {
      headers: {Cookie: `__Host-gs-browser=${b2}; __Secure-gs-session=${s2}`}
    }), env, ctx)
    assert.equal(inboxRes.status, 200)
    const inbox = await inboxRes.json()
    assert.equal(inbox.items.length, 1)
    assert.equal(inbox.items[0].status, 'delivered')
    assert.equal(inbox.items[0].report.matches.length, 3)

    const finalFulfilment = await fulfilment(DB, Math.floor(Date.now() / 1000) + 15)
    assert.equal(finalFulfilment.paid, 1)
    assert.equal(finalFulfilment.delivered, 1)
    assert.equal(finalFulfilment.retrieved, 1)
    assert.equal(finalFulfilment.flags, 0)
    record('E2E-06', 'Signed Payment -> Retry Recovery -> Auto-Delivery -> Receipt -> Multi-Device Retrieval', 'pass', {
      paid: finalFulfilment.paid,
      delivered: finalFulfilment.delivered,
      retrieved: finalFulfilment.retrieved,
      receipts: sentReceipts.map(r => r.kind)
    })
  }

  // E2E-07 & E2E-08: Market Digest Financial Comparison & GTM Workspace Guards
  {
    assert.equal(compareMarketValue('披露融资额（待核）', '$5M', '$5.0 million'), 'same')
    assert.equal(compareMarketValue('披露融资额（待核）', '$5M', '$18M'), 'different')
    sqlite.prepare("INSERT INTO directory_meta(id,version,stats) VALUES(1,'gs-test',?)").run(JSON.stringify({revision: 'gs-test'}))
    const card1 = {id: 'yc-24893', key: '24893', name: 'Exa', url: 'https://www.ycombinator.com/companies/exa', site: 'https://exa.ai', flags: 1, ai: true, pending: false, peers: [], fields: [['融资', '披露融资额（待核）', '$17M', '公司自报线索']]}
    const card2 = {...card1, fields: [['融资', '披露融资额（待核）', '$85M', '公司自报线索']]}
    for (const [tok, ts, c] of [['t1', now - 86400, card1], ['t2', now, card2]]) {
      const ins = sqlite.prepare("INSERT INTO enrich_blocks(revision,feed,token,bucket,payload) VALUES('gs-test','yc',?,?,?)")
      blocks([c]).forEach((p, i) => ins.run(tok, i, p))
      sqlite.prepare("INSERT INTO enrich_state(revision,feed,active,checked,lease) VALUES('gs-test','yc',?,?,0) ON CONFLICT(revision,feed) DO UPDATE SET previous=active,active=excluded.active,checked=excluded.checked").run(tok, ts)
      sqlite.prepare("INSERT INTO enrich_history VALUES('gs-test','yc',?,?,'{}')").run(new Date(ts * 1000).toISOString().slice(0, 10), ts)
      await publishDigest(DB, 'gs-test', 'yc', tok, ts, [c])
    }
    const digestRes = await marketDigest(DB, new URL('https://global-startup.org/venturescope/api/market-digest'), now + 10)
    const digestBody = await digestRes.json()
    assert.equal(digestBody.changes.length, 1)
    assert.equal(digestBody.changes[0].after, '$85M')
    record('E2E-07-08', 'Market Digest Precision Diff & Provenance Guard', 'pass', {
      detectedChanges: digestBody.changes.length
    })
  }

  // E2E-09: Autonomous Agent Strategy & Pending Checkout Detection
  {
    const day = 86400
    const t0 = 20800 * day
    const baseEvidence = {
      market: {ranked: [{segment: 'founder', score: 30, confidence: 'low'}, {segment: 'operator', score: 10, confidence: 'low'}, {segment: 'investor', score: 5, confidence: 'low'}]},
      orders: {orders: 1, pending: 1, paid: 0, delivered: 0, renewed: 0, stalled: 0, flags: 0, invalidReports: 0, unverified: 0},
      success: {action: 'wait_for_delivery'},
      stages: {core: 'ok', staff: 'ok', demand: 'ok'},
      funnel: {start: t0 - 7 * day, end: t0, requests: 15, quotes: 0, intents: 0, insufficient: 0},
      continuous: true
    }
    const prior = [{tick: t0 - 8 * day, segment: 'founder', variant: 'problem', action: 'show', outcome: 'first', start_day: t0 - 7 * day, review_at: t0, reason: 'ranked_market'}]
    const decision = decide(t0, 'site', baseEvidence, prior)
    const protectedDecision = decide(t0, 'site', {...baseEvidence, orders: {...baseEvidence.orders, stalled: 1}}, prior)
    assert.equal(protectedDecision.action, 'protect')
    const bilingualOffer = [autonomyOffer('founder', decision.variant, 'zh'), autonomyOffer('founder', decision.variant, 'en')]
    assert.equal(bilingualOffer[0].sources.length, 3)
    record('E2E-09', 'Autonomous Agent Strategy Iteration & Fulfilment Protection', 'pass', {
      nextAction: decision.action,
      nextVariant: decision.variant,
      bottleneck: decision.strategy.bottleneck,
      protectOnIncident: protectedDecision.action === 'protect'
    })
  }

  const summary = {
    round: roundId,
    timestampUTC: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    passed: results.every(r => r.status === 'pass'),
    totalChecks: results.length,
    results
  }
  writeFileSync(`${outDir}/${roundId}.json`, JSON.stringify(summary, null, 2))
  return summary
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const summary = await runE2ESuite(roundArg)
  console.log(JSON.stringify({round: summary.round, passed: summary.passed, durationMs: summary.durationMs, coverage: summary.results[0].metrics.coverage, bottleneck: summary.results.at(-1).metrics.bottleneck}))
}
