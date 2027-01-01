import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {marketProfile} from '../src/market-profile.ts'
import {fixture} from './autonomy-fixture.mjs'

const origin='https://global-startup.org',url=origin+'/venturescope/api/market-profile'
const profile={product:'文稿复核',audience:'产品负责人',pain:'试用后不清楚如何复用',buyer:'业务主管',alternative:'手工清单',
  goal:'retain',sector:'开发工具',region:'欧洲',stage:'首批用户',keywords:'复用，审批'}
const create={actor:'one',profile,consent:true,revision:null}
const hash=value=>createHash('sha256').update(value).digest('base64url')

function setup(t,worker){
  const {DB,db}=fixture(t)
  function device(actor){
    db.prepare('INSERT OR IGNORE INTO accounts(id,username) VALUES(?,?)').run(actor,'demo-'+actor)
    const browser=randomBytes(32).toString('base64url'),token=randomBytes(32).toString('base64url')
    db.prepare('INSERT INTO account_sessions(browser_hash,token_hash,account_id,expires) VALUES(?,?,?,unixepoch()+300)')
      .run(hash(browser),hash(token),actor)
    const cookie='__Host-gs-browser='+browser+'; __Secure-gs-session='+token
    return async(method='GET',body={},expected=200,opts={})=>{
      const headers=new Headers({cookie, ...method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'},...opts.headers})
      for(const key of opts.omit||[])headers.delete(key)
      const req=new Request(opts.url||url,{method,headers,...method==='GET'?{}:{body:JSON.stringify(body)}})
      const limiter={limit:async()=>({success:true})}
      const response=worker?await worker.fetch(req,{DB,READ_LIMIT:limiter,WRITE_LIMIT:limiter},
        {waitUntil(){throw Error('Unexpected background work')}}):await marketProfile(req,{DB},body)
      assert.equal(response.status,expected)
      assert.equal(response.headers.get('Cache-Control'),'no-store')
      assert.equal(response.headers.get('Cross-Origin-Resource-Policy'),'same-origin')
      assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff')
      const result=await response.json()
      if(expected===200)assert.equal(result.actor,actor)
      else assert.deepEqual(Object.keys(result),['error'])
      return result
    }
  }
  return {db,device,send:device('one')}
}

test('market profile is opt-in, readable on another device and scoped to one signed-in account',async t=>{
  const {db,send,device}=setup(t)
  const other=device('two'),second=device('one')
  assert.deepEqual(await send(),{actor:'one',profile:null,revision:null,updated:null})
  assert.equal(db.prepare('SELECT count(*) n FROM market_profiles').get().n,0)
  const saved=await send('POST',create)
  assert.deepEqual(saved.profile,profile)
  assert.match(saved.updated,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.000Z$/)
  assert.equal(saved.revision.length,36)
  assert.deepEqual(await second(),saved)
  assert.equal((await other()).profile,null)
  await other('POST',{...create,revision:saved.revision},409)
  await other('POST',{...create,actor:'two',revision:saved.revision},409)
  await other('DELETE',{actor:'one',consent:true,revision:saved.revision},409)
  assert.deepEqual(await send(),saved)
  await other('POST',{...create,actor:'two',profile:{...profile,product:'另一个产品'}})
  db.prepare('DELETE FROM accounts WHERE id=?').run('one')
  assert.equal(db.prepare("SELECT count(*) n FROM market_profiles WHERE account_id='one'").get().n,0)
  assert.equal((await other()).profile.product,'另一个产品')
  await send('GET',{},401)
})

test('market profile writes require current session, matching origin, JSON and per-action consent',async t=>{
  const {db,send}=setup(t)
  await send('GET',{},401,{omit:['cookie']})
  await send('GET',{},403,{headers:{Origin:'https://other.invalid'}})
  await send('GET',{},400,{url:url+'?actor=one'})
  await send('POST',create,403,{omit:['Origin']})
  await send('POST',create,403,{headers:{Origin:'https://other.invalid'}})
  await send('POST',create,415,{headers:{'Content-Type':'text/plain'}})
  await send('POST',create,401,{omit:['cookie']})
  await send('POST',create,401,{url:origin+'/api/market-profile'})
  await send('PUT',create,405)
  await send('POST',null,400)
  await send('POST',{...create,consent:'true'},403)
  await send('POST',{actor:'one',profile,revision:null},400)
  await send('POST',{...create,revision:'old'},400)
  await send('POST',{...create,settings:{scope:'all'}},400)
  const saved=await send('POST',create)
  const del={actor:'one',revision:saved.revision,consent:true}
  await send('DELETE',{...del,consent:false},403)
  await send('DELETE',del,403,{omit:['Origin']})
  await send('DELETE',del,403,{headers:{Origin:'https://other.invalid'}})
  await send('DELETE',{...del,profile},400)
  assert.deepEqual(await send(),saved)
  db.exec('UPDATE account_sessions SET expires=unixepoch()-1')
  await send('POST',{...create,revision:saved.revision},401)
  await send('DELETE',del,401)
  await send('GET',{},401)
})

test('market profile never serializes contacts, credentials, additional workspace data or unsupported goals',async t=>{
  const {db,send}=setup(t)
  for(const delta of [{product:'  '},{audience:null},{pain:[]},{buyer:0},{stage:false},{goal:'marketing'},
    {keywords:'a'.repeat(151)},{keywords:'secret=local-test'},{buyer:'user＠example.org'},{product:'密码 demo-credential'},{buyer:'微信 example-name'},{buyer:'电话：１２３４５６７８９０'},
    {alternative:'Bearer demo'},{pain:'https://example.invalid/a'}, {region:'<em>test</em>'},{product:'x\u0000'},
    {paid:4},{timing:{}},{competitors:[]},{experiment:[]},{consent:true},{actor:'two'}]){
    await send('POST',{...create,profile:{...profile,...delta}},400)
  }
  assert.equal(db.prepare('SELECT count(*) n FROM market_profiles').get().n,0)
  const saved=await send('POST',{...create,profile:{product:'   示例   ',audience:'使用人',pain:'需求',goal:'sell'}})
  assert.deepEqual(Object.keys(saved.profile),Object.keys(profile))
  assert.equal(saved.profile.product,'示例')
  assert.equal(saved.profile.keywords,'')
  const row=db.prepare('SELECT profile FROM market_profiles').get()
  assert.deepEqual(JSON.parse(row.profile),saved.profile)
})

test('market profile CAS covers concurrent creation, edits, deletion, and explicit re-creation',async t=>{
  const {db,send,device}=setup(t)
  const other=device('one')
  const first=await send('POST',create)
  await other('POST',create,409)
  const {revision}=first
  const changed=await other('POST',{...create,revision,profile:{...profile,product:'新版本'}})
  assert.notEqual(changed.revision,revision)
  await send('POST',{...create,revision},409)
  await send('DELETE',{actor:'one',revision,consent:true},409)
  assert.deepEqual(await send(),changed)
  const del={actor:'one',revision:changed.revision,consent:true}
  const deleted=await send('DELETE',del)
  assert.equal(deleted.profile,null)
  assert.notEqual(deleted.revision,changed.revision)
  assert.equal(db.prepare('SELECT profile FROM market_profiles').get().profile,null)
  assert.deepEqual(await other(),deleted)
  await other('DELETE',del,409)
  await other('DELETE',{...del,revision:deleted.revision},409)
  await other('POST',{...create,revision:changed.revision},409)
  await send('POST',create,409)
  const restored=await send('POST',{...create,revision:deleted.revision})
  assert.deepEqual(restored.profile,profile)
  await other('DELETE',{...del,revision:deleted.revision},409)
  assert.deepEqual(await other(),restored)
})

test('market profile fails closed on missing schema or malformed stored data',async t=>{
  const {db,send}=setup(t)
  await send('POST',create)
  db.prepare('UPDATE market_profiles SET profile=?').run(JSON.stringify({...profile,privateNotes:'do not disclose'}))
  await send('GET',{},503)
  db.exec('DROP TABLE market_profiles')
  await send('GET',{},503)
  await send('POST',create,503)
})

test('market profile edits and deletion revoke old watch preferences, while a rejected draft does not',async t=>{
  const {db,send}=setup(t)
  const {revision}=await send('POST',create)
  const pending=()=>db.prepare("SELECT count(*) n FROM market_agents WHERE account_id='one'").get().n
  const enroll=version=>db.prepare("INSERT INTO market_agents(account_id,revision,profile_revision,watch,history) VALUES('one',?,?,?,?)")
    .run(crypto.randomUUID(),version,'["example"]','[{"sample":true}]')
  assert.equal(pending(),0)
  enroll(revision)
  await send('POST',create,409)
  assert.equal(pending(),1)
  const changed=await send('POST',{...create,revision,profile:{...profile,region:'亚洲'}})
  assert.equal(pending(),0)
  enroll(changed.revision)
  await send('DELETE',{actor:'one',revision:changed.revision,consent:true})
  assert.equal(pending(),0)
})

test('market profile through scoped Worker accepts bounded JSON, reopens and deletes on a second device',async t=>{
  const {default:worker}=await import('../src/index.ts')
  const {send,device}=setup(t,worker)
  const other=device('one')
  const huge={...create,profile:{...profile,pain:'例'.repeat(3000)}}
  await send('POST',huge,400)
  assert.equal((await other()).profile,null)
  const large={...create,profile:Object.fromEntries(Object.keys(profile).map(k=>[k,k==='goal'?'activate':'试'.repeat(150)]))}
  assert(Buffer.byteLength(JSON.stringify(large))>4096)
  const saved=await send('POST',large)
  assert.deepEqual(await other(),saved)
  const cleared=await other('DELETE',{actor:'one',revision:saved.revision,consent:true})
  assert.equal(cleared.profile,null)
  assert.deepEqual(await send(),cleared)
})
