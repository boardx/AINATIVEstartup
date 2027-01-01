// All state, migrations, customers and Stripe events are local, even in --real-ai mode.
// Optional remote AI. Explicit M3_RECEIPTS=owned also exercises two pre-armed
// test messages to the project's fixed sink. No customer data or live billing.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

assert(process.argv.length===2||(process.argv.length===3&&process.argv[2]==='--real-ai'),'Usage: node scripts/verify-m3.mjs [--real-ai]')
const liveAI=process.argv.includes('--real-ai')
const receipts=process.env.M3_RECEIPTS
if(receipts)assert(['owned','mock'].includes(receipts)&&process.env.M3_MAIL==='yes'&&
  process.env.M3_LAUNCH==='yes'&&process.env.M3_EN!=='yes'&&(receipts!=='owned'||liveAI))
const selection=process.env.M3_SELECTION==='yes'
const audience=process.env.M3_AUDIENCE==='yes'
if(audience)assert(!liveAI&&!selection&&receipts==='mock'&&process.env.M3_FOUNDER!=='yes','Audience requires the isolated offline mock')
const founder=process.env.M3_FOUNDER==='yes'
if(founder)assert(!liveAI&&!selection&&process.env.M3_EN!=='yes','M3_FOUNDER requires the Chinese offline fixture alone')
assert(!(selection&&liveAI),'M3_SELECTION is an offline-only fixture')
if(selection)assert(existsSync('exports/directory.sqlite'),'Build the local directory with npm run snapshot first')
const mode=liveAI?'real-ai':'offline'
const probe=createServer().listen(0,'127.0.0.1')
await once(probe,'listening')
const {port}=probe.address()
await new Promise(resolve=>probe.close(resolve))
mkdirSync('.local',{recursive:true})
const scratch=mkdtempSync(resolve('.local/m3-run-'))
const state=join(scratch,'state'), config=join(scratch,'wrangler.checkout.local.jsonc')
const wrangler=resolve('node_modules/wrangler/bin/wrangler.js')
const common=['--config',config,'--persist-to',state]
const env={...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_WRITE_LOGS:'false',
  CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false',WRANGLER_LOG_PATH:join(scratch,'wrangler.log')}
for(const key of Object.keys(env))if(/STRIPE/.test(key))delete env[key]
function run(...args){
  const result=spawnSync(process.execPath,args,{cwd:scratch,env,stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:120000})
  if(result.status!==0)throw result.error??Error('Temporary D1 setup failed at '+args.slice(0,3).join(' '))
}
let server,test
function stop(){
  if(test&&test.exitCode===null)test.kill()
  if(server?.pid&&server.exitCode===null)try{process.kill(-server.pid,'SIGTERM')}catch{}
}
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
try{
  console.log('M3 / '+mode+' / Stripe simulated. Seeding a fresh local D1 database.')
  cpSync('data',join(scratch,'data'),{recursive:true})
  cpSync('wrangler.jsonc',join(scratch,'wrangler.jsonc'))
  run(resolve('scripts/local.mjs'),'--checkout-test')
  const {compatibility_date,compatibility_flags,assets,vars,ratelimits}=JSON.parse(readFileSync(config,'utf8'))
  const cfg={name:'m3-loopback',main:resolve('scripts/m3-worker.ts'),workers_dev:false,preview_urls:false,
    compatibility_date,compatibility_flags,assets:{...assets,directory:resolve(assets.directory)},
    d1_databases:[{binding:'DB',database_name:'m3-scratch',database_id:crypto.randomUUID(),migrations_dir:resolve('migrations')}],
    ratelimits,vars:{...vars,M3_PORT:String(port),M3_MODE:mode,M3_EN:process.env.M3_EN==='yes'?'yes':'no',
      M3_SELECTION:selection?'yes':'no',M3_FOUNDER:founder?'yes':'no'}}
  if(receipts)cfg.vars.M3_RECEIPTS=receipts
  if(audience)cfg.vars.M3_AUDIENCE='yes'
  writeFileSync(config,JSON.stringify(cfg))
  run('--experimental-strip-types',resolve('scripts/seed.mjs'))
  const seed=join(scratch,'.local/seed.sql')
  if(process.env.M3_LAUNCH==='yes'){
    // Initialise the same fresh D1 in one local invocation on busy machines.
    // Keep migration order, schema checks and the subsequent delivery assertions.
    const ddl=readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort()
    assert(ddl.length>0)
    const schema=join(scratch,'schema.sql')
    writeFileSync(schema,ddl.map(f=>readFileSync(resolve('migrations',f),'utf8')).join('\n'))
    run(wrangler,'d1','execute','DB','--local','--file',schema,...common)
  }else run(wrangler,'d1','migrations','apply','DB','--local',...common)
  const files=readdirSync(state,{recursive:true}).filter(f=>f.endsWith('.sqlite')&&!f.endsWith('metadata.sqlite'))
  assert.equal(files.length,1)
  // Seed only the disposable migrated fixture, before starting workerd. A
  // single transaction avoids thousands of local CLI round trips.
  const fixture=new DatabaseSync(join(state,files[0]),{open:true})
  try{
    assert.equal(fixture.prepare('SELECT count(*) AS n FROM companies').get().n,0)
    fixture.exec('PRAGMA foreign_keys=ON; BEGIN;\n'+readFileSync(seed,'utf8')+
      '\nCREATE TABLE m3_calls (id INTEGER PRIMARY KEY, mode TEXT, model TEXT, started INTEGER DEFAULT(unixepoch()), finished INTEGER, result TEXT); COMMIT;')
    if(selection){
      // Copy only the public directory. Run matches against the entire release
      // so a duplicate name or domain cannot be hidden by a hand-picked seed.
      const columns=fixture.prepare('PRAGMA table_info(directory_profiles)').all().map(c=>c.name).join(',')
      fixture.exec(`ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS snap;
        BEGIN;
        INSERT INTO directory_meta SELECT * FROM snap.directory_meta;
        INSERT INTO directory_profiles(${columns}) SELECT ${columns} FROM snap.directory_profiles;
        COMMIT;
        DETACH DATABASE snap;`)
      assert(fixture.prepare(`SELECT 1 FROM directory_meta WHERE id=1 AND version=json_extract(stats,'$.revision')
        AND json_extract(stats,'$.total')=(SELECT count(*) FROM directory_profiles WHERE version=directory_meta.version)`).get())
    }
    assert(fixture.prepare('SELECT count(*) AS n FROM companies').get().n>=2149)
    if(receipts)fixture.exec('UPDATE receipt_controls SET enabled=1')
    assert.equal(fixture.prepare('PRAGMA foreign_key_check').all().length,0)
    console.log('Loaded disposable D1 on port',port)
  }finally{fixture.close()}
  if(receipts==='owned')cfg.services=[{binding:'RECEIPTS',service:'global-startup-mail',entrypoint:'Receipts',remote:true}]
  if(liveAI)writeFileSync(config,JSON.stringify({...cfg,ai:{binding:'AI',remote:true}}))
  server=spawn(process.execPath,[wrangler,'dev',...common,...(liveAI?[]:['--local']),'--ip','127.0.0.1',
    '--port',String(port),'--inspector-port','0','--test-scheduled'],{cwd:scratch,env,detached:true,stdio:'ignore'})
  for(let n=0;;n++){
    if(n>120||server.exitCode!==null||server.signalCode!==null)
      throw Error('Local Worker startup failed.'+(liveAI?' Check Wrangler login and Workers AI access.':''))
    const result=await fetch('http://localhost:'+port+'/venturescope/api/account',{redirect:'error',signal:AbortSignal.timeout(1500)}).catch(()=>null)
    // During startup the dev server may serve the HTML shell before the
    // worker routes are active. Accept only a positive test-billing response.
    if(result?.ok&&result.headers.get('Content-Type')?.includes('application/json')&&
      (await result.json().catch(()=>null))?.billing==='test')break
    if(result?.body&&!result.bodyUsed)await result.body.cancel()
    await sleep(350)
  }
  const browserEnv=Object.fromEntries(Object.entries(env).filter(([key])=>!/CLOUDFLARE|CF_|TOKEN|SECRET|KEY|PASSWORD/i.test(key)))
  test=spawn(process.execPath,['--experimental-strip-types',resolve('scripts/checkout-e2e.mjs')],{stdio:'inherit',
    env:{...browserEnv,M3_PORT:String(port),M3_TEST_DB:join(state,files[0]),M3_MODE:mode,M3_EN:process.env.M3_EN==='yes'?'yes':'no'}})
  const [code]=await once(test,'exit')
  assert.equal(code,0,'M3 verification failed')
} finally {
  stop()
  if(server?.pid&&server.exitCode===null)await Promise.race([once(server,'exit'),sleep(1000)])
  rmSync(scratch,{recursive:true,force:true})
}
