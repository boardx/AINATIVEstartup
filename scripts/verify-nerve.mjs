// Offline only. Run with Node 22: node --experimental-strip-types scripts/verify-nerve.mjs
// The sibling agent-nerve-center checkout supplies the actual collector and its schema.
import assert from 'node:assert/strict'
import {createHash, randomBytes} from 'node:crypto'
import {readFileSync, readdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'

const center = process.argv[2] ? pathToFileURL(resolve(process.argv[2])+'/') :
  new URL('../../agent-nerve-center/', import.meta.url)
const project = 'global-startup'
const hash = value => createHash('sha256').update(value).digest('hex')
const secret = () => randomBytes(32).toString('hex')
const sqlite = new DatabaseSync(':memory:')
const source = new DatabaseSync(':memory:')

// Just the D1 calls made by the central ingest and metrics handlers. SQL and
// uniqueness constraints come from the central Worker and its actual migrations.
const DB = {
  prepare(sql) {
    return {bind(...values) {
      const statement = sqlite.prepare(sql)
      return {
        first: () => statement.get(...values),
        execute: () => statement.columns().length
          ? {results: statement.all(...values)}
          : {meta: statement.run(...values)}
      }
    }}
  },
  batch(queries) {
    sqlite.exec('BEGIN')
    try {
      const results = queries.map(query => query.execute())
      sqlite.exec('COMMIT')
      return results
    } catch (error) {
      sqlite.exec('ROLLBACK')
      throw error
    }
  }
}

let step = 'load'
let outbound = 0
globalThis.fetch = async () => { outbound++; throw Error('network_disabled') }
async function verify() {
  const {default: collector} = await import(new URL('src/worker.mjs', center))
  const {validateBatch, EVENT_TYPES} = await import(new URL('src/contract.mjs', center))
  const {syntheticExample} = await import('../src/nerve.ts')
  const {scheduleProbe} = await import('../src/nerve-staging.ts')
  const appDir = new URL('../migrations/', import.meta.url)
  for (const file of readdirSync(appDir).filter(file => file.endsWith('.sql')).sort())
    source.exec(readFileSync(new URL(file, appDir), 'utf8'))
  source.exec(`INSERT INTO companies(slug,name,website,domain,summary,sector,source,origin,checked)
    VALUES('fixture','fixture','fixture.invalid','fixture.invalid','fixture','fixture','fixture','curated',CURRENT_DATE);
    PRAGMA query_only = ON`)
  let reads=0
  const isolated = {DB:{prepare(sql){
    assert.match(sql,/^\s*SELECT /i)
    reads++
    return {first:()=>source.prepare(sql).get()}
  }},READ_LIMIT:{limit:()=>({success:true})}}
  const migrationDir = new URL('migrations/', center)
  const migrations = readdirSync(migrationDir).filter(file => file.endsWith('.sql')).sort()
  assert(migrations.length > 0)
  for (const file of migrations) sqlite.exec(readFileSync(new URL(file, migrationDir), 'utf8'))
  const token = secret(), other = secret(), admin = secret()
  const env = {
    DB, INGEST_ENABLED: 'true', LIVE_ENABLED: 'false', ADMIN_TOKEN_SHA256: hash(admin),
    PROJECT_TOKEN_HASHES: JSON.stringify({[project]: hash(token), proofx: hash(other)})
  }
  const handle = request => collector.fetch(request, env, {})
  const proof = {project, mode: 'offline_worker_sqlite_memory', basis: 'synthetic',
    worker_sha256: hash(readFileSync(new URL('src/worker.mjs', center)))}

  step = 'contract'
  // Only validate the shapes in memory. Business examples must never go to ingest.
  const examples=syntheticExample([
    {type:'heartbeat',status:'ok'},
    {type:'journey',stage:'visit',route:'landing',channel:'direct'},
    {type:'request',route:'other',status:'blocked',duration_ms:1},
    {type:'web_vital',route:'landing',metric:'LCP',duration_ms:1},
    {type:'agent_run',stage:'activation',status:'timeout',duration_ms:1},
    {type:'payment',amount_cents:1}, {type:'refund',amount_cents:1},
    {type:'delivery',status:'rejected',duration_ms:1},
    {type:'human_intervention',stage:'activation'},
    {type:'cost',metric:'model',amount_cents:1}
  ])
  const checked=validateBatch(examples,Date.now(),false)
  assert(checked.every(e=>e.basis==='synthetic'))
  assert.deepEqual(checked.map(e=>e.type).sort(),[...EVENT_TYPES].sort())
  proof.schema_only=checked.map(e=>e.type)

  step = 'probe'
  let calls = 0, original, batch, first, task
  const options={VO_ENV:'staging',VO_SYNTHETIC_ENABLED:'true',VO_LIVE_ENABLED:'false',
    VO_COLLECTOR_ORIGIN:'https://collector.invalid', VO_PROJECT_TOKEN:token}
  const ctx={waitUntil(promise){task=promise}}
  const at=Date.now()
  const deliver=async request => {
    calls++
    assert(request instanceof Request)
    assert.equal(request.method, 'POST')
    const url = new URL(request.url)
    assert.equal(url.protocol, 'https:')
    assert.equal(url.pathname, '/api/v1/events')
    assert(!url.search && !url.hash && !url.username && !url.password)
    assert.equal(request.headers.get('X-Venture-Project'), project)
    assert(request.headers.get('Authorization') === 'Bearer ' + token)
    for (const key of ['Cookie','Origin','Referer','X-Forwarded-For']) assert(!request.headers.has(key))
    original = request.clone()
    batch = await request.clone().json()
    assert.deepEqual(batch.events.map(event => event.type).sort(), ['heartbeat','request'])
    for (const event of batch.events) {
      assert.equal(event.basis, 'synthetic')
      assert.equal(event.status, 'ok')
    }
    const response = await handle(request)
    first = {status: response.status, ...await response.clone().json()}
    return response
  }
  scheduleProbe(ctx, isolated, at, {}, deliver)
  assert.equal((await task).state,'disabled')
  assert.equal(calls,0)
  assert.equal(reads,0)
  scheduleProbe(ctx, isolated, at, options, deliver)
  const receipt=await task
  assert.equal(receipt.state,'acknowledged')
  assert.equal(receipt.accepted,2)
  assert(reads>0)
  proof.internal_health = {synthetic:true, read_only:true, reads, disabled_reads:0}
  assert.equal(calls, 1)
  assert.deepEqual(first, {status:202, accepted:2, submitted:2, project})
  proof.ingest = first

  step = 'replay'
  scheduleProbe(ctx, isolated, at, options, deliver)
  const duplicate=await task
  assert.equal(duplicate.state,'acknowledged')
  assert.equal(duplicate.accepted,0)
  assert.equal(calls,2)
  assert.equal(first.status,202)
  const {status,...replayed}=first
  proof.replay=replayed
  assert.deepEqual(proof.replay, {accepted:0, submitted:2, project})

  const refused = {}
  async function reject(name, expected, headers, body = batch) {
    step = name
    const fields = new Headers(original.headers)
    for (const [key,value] of Object.entries(headers)) {
      if (value === null) fields.delete(key)
      else fields.set(key, value)
    }
    const response = await handle(new Request(original.url, {method:'POST', headers:fields, body:JSON.stringify(body)}))
    assert.equal(response.status, expected)
    refused[name] = response.status
  }
  await reject('anonymous', 401, {Authorization:null})
  await reject('other_project_token', 401, {Authorization:'Bearer ' + other})
  await reject('other_project_header', 401, {'X-Venture-Project':'proofx'})
  await reject('browser_origin', 403, {Origin:'https://client.invalid'})
  await reject('unknown_field', 400, {}, {events:[{...batch.events[0], unexpected:true}]})
  await reject('live_disabled', 400, {}, {events:[{...batch.events[0], basis:'live'}]})
  proof.rejected = refused

  step = 'metrics'
  function metrics(basis, credential) {
    const url = new URL('/api/v1/metrics', original.url)
    url.searchParams.set('project', project)
    if (basis) url.searchParams.set('basis', basis)
    return handle(new Request(url, {headers:credential ? {Authorization:'Bearer ' + credential} : {}}))
  }
  refused.anonymous_metrics = (await metrics('synthetic')).status
  refused.project_metrics = (await metrics('synthetic', token)).status
  assert.equal(refused.anonymous_metrics, 401)
  assert.equal(refused.project_metrics, 401)
  for (const basis of ['synthetic','live',null]) {
    const response = await metrics(basis, admin)
    assert.equal(response.status, 200)
    const {scope, connected, counts, statuses, funnels, vitals} = await response.json()
    assert(connected)
    assert.equal(scope, basis || 'live')
    const expected = basis === 'synthetic' ? ['heartbeat','request'] : []
    for (const rows of [counts, statuses]) {
      assert.deepEqual(rows.map(row => row.event_type).sort(), expected)
      assert(rows.every(row => row.project === project && row.events === 1))
    }
    assert(statuses.every(row => row.status === 'ok'))
    assert.deepEqual(funnels, [])
    assert.deepEqual(vitals, [])
    proof[(basis || 'default') + '_metric_rows'] = counts.length
  }
  step = 'isolation'
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM events').get().n, 2)
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM events WHERE project=? AND basis='synthetic'").get(project).n, 2)
  assert.equal(outbound, 0)
  return {...proof, outbound, ok:true, observed_at:new Date().toISOString()}
}

try {
  console.log(JSON.stringify(await verify(), null, 2))
} catch {
  // Never echo request objects, temporary credentials or collector response bodies.
  console.log(JSON.stringify({ok:false, step, outbound}))
  process.exitCode = 1
} finally {
  source.close()
  sqlite.close()
}
