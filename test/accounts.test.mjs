import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomBytes, createHash, generateKeyPairSync, sign} from 'node:crypto'
import {isoCBOR} from '@simplewebauthn/server/helpers'
import {accountRoute, currentUser, cleanupAccounts} from '../src/accounts.ts'

const host='https://global-startup.org'
function setup() {
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../migrations/0005_accounts.sql',import.meta.url),'utf8'))
  const DB={
    prepare(sql,...args){
      const stmt=db.prepare(sql)
      return {
        bind:(...bound)=>DB.prepare(sql,...bound), first:()=>stmt.get(...args) || null,
        run:()=>stmt.run(...args), all:()=>({results:stmt.all(...args)})
      }
    },
    batch(stmts){
      db.exec('BEGIN')
      try {
        const result=stmts.map(s=>s.run())
        db.exec('COMMIT')
        return result
      } catch(e) {
        db.exec('ROLLBACK')
        throw e
      }
    }
  }
  const jar=new Map()
  function request(path='',origin=host,domain=host) {
    const cookie=Array.from(jar,([k,v])=>k+'='+v).join('; ')
    return new Request(domain+'/venturescope/api/auth/'+path,{method:'POST',headers:{cookie,origin}})
  }
  async function send(path,body={},origin,domain) {
    const result=await accountRoute(request(path,origin,domain),{DB},'/api/auth/'+path,body)
    assert.equal(result.headers.get('cache-control'),'no-store')
    const cookies=result.headers.getSetCookie()
    for(const line of cookies) {
      assert.match(line,/; HttpOnly; SameSite=Lax; Secure/)
      assert.doesNotMatch(line,/domain=/i)
      const [name,v]=line.split(';')[0].split('=')
      v?jar.set(name,v):jar.delete(name)
    }
    return {status:result.status,data:await result.json(),cookies}
  }
  return {db,jar,send,env:{DB},me:()=>currentUser(request(),{DB})}
}

// Test-only discoverable credential. The real WebAuthn verifier checks each response.
function authenticator(userHandle) {
  const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'P-256'})
  const jwk=publicKey.export({format:'jwk'})
  const id=randomBytes(32), rawId=id.toString('base64url')
  const hash=data=>createHash('sha256').update(data).digest()
  const encode=data=>Buffer.from(data).toString('base64url')
  const client=(challenge,type,origin=host)=>Buffer.from(JSON.stringify({challenge,type,origin}))
  const rp=hash('global-startup.org')
  const key=isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],[-2,new Uint8Array(Buffer.from(jwk.x,'base64url'))],
    [-3,new Uint8Array(Buffer.from(jwk.y,'base64url'))]]))
  const credential=response=>({credential:{id:rawId,rawId,type:'public-key',response,clientExtensionResults:{}}})
  return {
    register(challenge){
      const authData=Buffer.concat([rp,Buffer.from([0x45]),Buffer.alloc(20),Buffer.from([0,id.length]),id,key])
      const attestation=isoCBOR.encode(new Map([['fmt','none'],['attStmt',new Map()],['authData',new Uint8Array(authData)]]))
      return credential({clientDataJSON:encode(client(challenge,'webauthn.create')),attestationObject:encode(attestation)})
    },
    login(challenge,{flags=5,count=1,origin=host}={}){
      const bytes=client(challenge,'webauthn.get',origin)
      const authData=Buffer.concat([rp,Buffer.from([flags,0,0,0,count])])
      const signature=sign('sha256',Buffer.concat([authData,hash(bytes)]),privateKey)
      return credential({clientDataJSON:encode(bytes),userHandle,authenticatorData:encode(authData),signature:encode(signature)})
    }
  }
}
async function register({send},body={username:'例子-01'}) {
  const {data}=await send('register/options',body)
  assert.equal(data.rp.id,'global-startup.org')
  assert.equal(data.authenticatorSelection.residentKey,'required')
  assert.equal(data.authenticatorSelection.userVerification,'required')
  const key=authenticator(data.user.id)
  const reg=key.register(data.challenge)
  const result=await send('register/verify',reg)
  assert.equal(result.status,200)
  assert.equal(result.cookies.length,2)
  assert.match(result.cookies[1],/^__Secure-gs-session=.*Path=\/venturescope\/api\//)
  assert.equal((await send('register/verify',reg)).status,401)
  return key
}

test('passkeys open a cookie-bound session, support backup login, and revoke on logout or expiry',async()=>{
  const app=setup(), {jar,db,me,send,env}=app
  const key=await register(app)
  const user=await me()
  assert.equal(user.username,'例子-01')
  const original=new Map(jar)
  jar.delete('__Host-gs-browser')
  assert.equal(await me(),null)
  jar.set('__Host-gs-browser',original.get('__Host-gs-browser'))
  const backup=await register(app,{})
  assert.deepEqual(await me(),user)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM account_passkeys').get().n,2)
  const active=new Map(jar)
  assert.notEqual(active.get('__Secure-gs-session'),original.get('__Secure-gs-session'))
  await send('logout')
  assert.equal(jar.size,0)
  for(const [name,value] of active) jar.set(name,value)
  assert.equal(await me(),null)
  for(const device of [key,backup]){
    const {data}=await send('login/options')
    assert.equal(data.userVerification,'required')
    assert.equal(data.allowCredentials,undefined)
    const assertion=device.login(data.challenge)
    assert.equal((await send('login/verify',assertion)).status,200)
    assert.deepEqual(await me(),user)
    assert.equal((await send('login/verify',assertion)).status,401)
  }
  db.exec('UPDATE account_sessions SET created=0')
  assert.equal((await send('register/options')).status,403)
  db.exec('UPDATE account_sessions SET expires=0')
  assert.equal(await me(),null)
  await send('login/options')
  db.exec('UPDATE auth_challenges SET expires=0')
  await cleanupAccounts(env)
  for(const t of ['account_sessions','auth_challenges']) assert.equal(db.prepare('SELECT count(*) n FROM '+t).get().n,0)
})

test('rejects invalid origins, usernames and unsigned or misbound assertions',async()=>{
  const app=setup(), {jar,send,me}=app
  const other='https://other.example'
  assert.equal((await send('login/options',{},other)).status,403)
  assert.equal((await send('login/options',{},other,other)).status,403)
  assert.equal((await send('register/options',{username:'other@example.com'})).status,400)
  const key=await register(app)
  await send('logout')
  assert.equal((await send('register/options',{username:'例子-01'})).status,409)
  for(const invalid of ['origin','uv','handle','signature','browser','challenge']) {
    const {data}=await send('login/options')
    const payload=key.login(invalid==='challenge'?'wrong':data.challenge,
      {flags:invalid==='uv'?1:5,origin:invalid==='origin'?other:host})
    if(invalid==='handle') payload.credential.response.userHandle='d3Jvbmc'
    if(invalid==='signature') payload.credential.response.signature=''
    if(invalid==='browser') jar.clear()
    assert.equal((await send('login/verify',payload)).status,401,invalid)
    assert.equal(await me(),null)
  }
})

test('a reused credential cannot bind to a second account, even with a fresh challenge',async()=>{
  const app=setup(), {db,send,me}=app
  const key=await register(app)
  await send('logout')
  const {data}=await send('register/options',{username:'second'})
  assert.equal((await send('register/verify',key.register(data.challenge))).status,409)
  assert.equal(db.prepare('SELECT count(*) n FROM accounts').get().n,1)
  assert.equal(await me(),null)
})
