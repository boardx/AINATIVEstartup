import {
  generateRegistrationOptions, generateAuthenticationOptions,
  verifyRegistrationResponse, verifyAuthenticationResponse,
  type RegistrationResponseJSON, type AuthenticationResponseJSON,
} from '@simplewebauthn/server'
import { isoBase64URL as b64 } from '@simplewebauthn/server/helpers'
import { pickLocale, resolveLocale, type Locale } from './locale.ts'

type User = {id:string,username:string}
type Challenge = {action:'login'|'register'|'add',challenge:string,account_id:string,username:string}
type Passkey = {id:string,account_id:string,public_key:string,counter:number}
const lifetime=14*86400
const encoder=new TextEncoder()
const random=()=>b64.fromBuffer(crypto.getRandomValues(new Uint8Array(32)))
const hash=async(value:string)=>b64.fromBuffer(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))))
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{
  'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'
}})
const fail=(locale:Locale,zh='通行密钥验证失败，请重新操作。',en='Passkey verification failed. Please try again.',status=401)=>
  reply({error:pickLocale(locale,zh,en)},status)

// The root domain also serves a different app. Bind the session to a __Host-
// nonce (which a sibling subdomain cannot plant) AND a separate API-only token.
// Neither cookie alone grants a session. Only their hashes are persisted.
function cookies(req:Request) {
  const url=new URL(req.url)
  const local=url.hostname==='localhost' || url.hostname==='127.0.0.1'
  const browser=local?'gs-browser':'__Host-gs-browser'
  const token=local?'gs-session':'__Secure-gs-session'
  const scope=local && url.pathname.startsWith('/api/')?'/api/':'/venturescope/api/'
  const values=(req.headers.get('cookie')||'').split(';').map(x=>x.trim())
  function read(name:string) {
    const matches=values.filter(v=>v.startsWith(name+'='))
    if(matches.length!==1) return ''
    const value=matches[0].slice(name.length+1)
    return /^[A-Za-z0-9_-]{43}$/.test(value)?value:''
  }
  function set(response:Response,name:string,value:string) {
    const path=name===browser?'/':scope
    const secure=url.protocol==='https:'?'; Secure':''
    response.headers.append('Set-Cookie',`${name}=${value}; Path=${path}; Max-Age=${value?lifetime:0}; HttpOnly; SameSite=Lax${secure}`)
  }
  return {
    allowed:local || (url.origin==='https://global-startup.org' && url.pathname.startsWith(scope)),
    url, browser:read(browser), token:read(token),
    save(response:Response,nonce:string,session?:string) {
      set(response,browser,nonce)
      if(session!==undefined) set(response,token,session)
      return response
    }
  }
}

async function session(c:ReturnType<typeof cookies>,env:Env) {
  if(!c.allowed || !c.browser || !c.token) return null
  return env.DB.prepare(`SELECT a.id,a.username,s.created >= unixepoch()-300 AS recent FROM account_sessions s
    JOIN accounts a ON a.id=s.account_id
    WHERE s.browser_hash=? AND s.token_hash=? AND s.expires>unixepoch()`)
    .bind(await hash(c.browser),await hash(c.token)).first<User & {recent:number}>()
}

export async function currentUser(req:Request,env:Env):Promise<User|null> {
  const user=await session(cookies(req),env)
  return user?{id:user.id,username:user.username}:null
}

async function options(c:ReturnType<typeof cookies>,env:Env,login:boolean,body:Record<string,unknown>,locale:Locale) {
  const nonce=c.browser || random()
  const rpID=c.url.hostname
  const existing=await session(c,env)
  let username='',accountID=''
  let result
  if(login) {
    result=await generateAuthenticationOptions({rpID,userVerification:'required',timeout:120000})
  } else {
    if(existing && body.username!==undefined) return fail(locale,'请先退出当前账户。','Please sign out of the current account first.',409)
    if(existing && !existing.recent) return fail(locale,'添加备用通行密钥前，请先重新登录。','Please sign in again before adding a backup passkey.',403)
    username=existing?.username || (typeof body.username==='string'?body.username.trim():'')
    if(!/^[a-zA-Z0-9_\p{Script=Han}-]{2,32}$/u.test(username))
      return fail(locale,'用户名需为 2 至 32 个汉字、英文字母、数字、下划线或连字符。','Username must be 2 to 32 letters, numbers, underscores, hyphens or Chinese characters.',400)
    if(!existing && await env.DB.prepare('SELECT 1 FROM accounts WHERE username=?').bind(username).first())
      return fail(locale,'该用户名已被使用，请选择其他名称或直接登录。','That username is already taken. Choose another or sign in.',409)
    accountID=existing?.id || crypto.randomUUID()
    const keys=existing?(await env.DB.prepare('SELECT id FROM account_passkeys WHERE account_id=?')
      .bind(accountID).all<{id:string}>()).results:[]
    if(keys.length>=8) return fail(locale,'此账户已绑定 8 个通行密钥。','This account already has 8 passkeys bound.',409)
    result=await generateRegistrationOptions({
      rpID,rpName:'Global Startup',userName:username,userDisplayName:username,userID:encoder.encode(accountID),
      excludeCredentials:keys,timeout:120000,attestationType:'none',
      authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'},
    })
  }
  await env.DB.prepare(`INSERT OR REPLACE INTO auth_challenges
    (browser_hash,challenge,origin,action,account_id,username,expires) VALUES(?,?,?,?,?,?,unixepoch()+300)`)
    .bind(await hash(nonce),result.challenge,c.url.origin,login?'login':existing?'add':'register',accountID,username).run()
  return c.save(reply(result),nonce)
}

async function verify(c:ReturnType<typeof cookies>,env:Env,login:boolean,body:Record<string,unknown>,locale:Locale) {
  if(!c.browser) return fail(locale)
  const browser=await hash(c.browser)
  // Consume before verification. Concurrent verification requests cannot reuse the challenge.
  const attempt=await env.DB.prepare(`DELETE FROM auth_challenges WHERE browser_hash=? AND origin=?
    AND expires>unixepoch() RETURNING action,challenge,account_id,username`)
    .bind(browser,c.url.origin).first<Challenge>()
  if(!attempt || (attempt.action==='login')!==login || !body.credential) return fail(locale)
  const expected={expectedRPID:c.url.hostname,expectedOrigin:c.url.origin,
    expectedChallenge:attempt.challenge,requireUserVerification:true}
  const writes:D1PreparedStatement[]=[]
  let accountID=attempt.account_id
  if(login) {
    const response=body.credential as AuthenticationResponseJSON
    if(typeof response.id!=='string' || !response.response?.userHandle) return fail(locale)
    const key=await env.DB.prepare('SELECT * FROM account_passkeys WHERE id=?').bind(response.id).first<Passkey>()
    if(!key || response.response.userHandle!==b64.fromUTF8String(key.account_id)) return fail(locale)
    const result=await verifyAuthenticationResponse({...expected,response,credential:{
      id:key.id,counter:key.counter,publicKey:b64.toBuffer(key.public_key)
    }}).catch(()=>null)
    if(!result?.verified) return fail(locale)
    accountID=key.account_id
    // Some synced passkeys always report zero. Otherwise retain the highest
    // counter and reject concurrent assertions based on an obsolete value.
    const updated=await env.DB.prepare('UPDATE account_passkeys SET counter=? WHERE id=? AND counter=? RETURNING id')
      .bind(result.authenticationInfo.newCounter,key.id,key.counter).first()
    if(!updated) return fail(locale)
  } else {
    if(attempt.action==='add') {
      const active=await session(c,env)
      if(active?.id!==accountID || !active.recent) return fail(locale,'添加备用通行密钥前，请先重新登录。','Please sign in again before adding a backup passkey.',403)
    } else {
      writes.push(env.DB.prepare('INSERT INTO accounts(id,username) VALUES(?,?)').bind(accountID,attempt.username))
    }
    const response=body.credential as RegistrationResponseJSON
    const result=await verifyRegistrationResponse({...expected,response}).catch(()=>null)
    if(!result?.verified) return fail(locale)
    const key=result.registrationInfo.credential
    if(key.id!==response.id) return fail(locale)
    writes.push(env.DB.prepare('INSERT INTO account_passkeys(id,account_id,public_key,counter) VALUES(?,?,?,?)')
      .bind(key.id,accountID,b64.fromBuffer(key.publicKey),key.counter))
  }
  const token=random()
  writes.push(env.DB.prepare(`INSERT OR REPLACE INTO account_sessions(browser_hash,token_hash,account_id,expires)
    VALUES(?,?,?,unixepoch()+?)`).bind(browser,await hash(token),accountID,lifetime))
  try {
    await env.DB.batch(writes)
  } catch(e) {
    if(String(e).includes('UNIQUE constraint failed')) return fail(locale,'用户名或通行密钥已被使用，请重新登录。','Username or passkey is already registered. Please sign in instead.',409)
    throw e
  }
  return c.save(reply({ok:true}),c.browser,token)
}

export async function accountRoute(req:Request,env:Env,path:string,body:Record<string,unknown>):Promise<Response|null> {
  if(!path.startsWith('/api/auth/')) return null
  const locale=resolveLocale(req,'zh',body.locale)
  const c=cookies(req)
  if(req.method!=='POST') return fail(locale,'不支持这种操作。','Method not allowed.',405)
  if(!c.allowed || req.headers.get('Origin')!==c.url.origin) return fail(locale,'请在 Global Startup 官网操作。','Please open this page on global-startup.org.',403)
  if(path==='/api/auth/logout') {
    if(c.browser) {
      const browser=await hash(c.browser)
      await env.DB.batch([
        env.DB.prepare('DELETE FROM auth_challenges WHERE browser_hash=?').bind(browser),
        env.DB.prepare('DELETE FROM account_sessions WHERE browser_hash=? AND token_hash=?').bind(browser,await hash(c.token))
      ])
    }
    return c.save(reply({ok:true}),'','')
  }
  const route=path.match(/^\/api\/auth\/(login|register)\/(options|verify)$/)
  if(!route) return fail(locale,'找不到该接口。','Endpoint not found.',404)
  return (route[2]==='options'?options:verify)(c,env,route[1]==='login',body,locale)
}

export async function cleanupAccounts(env:Env) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM auth_challenges WHERE expires<=unixepoch()'),
    env.DB.prepare('DELETE FROM account_sessions WHERE expires<=unixepoch()')
  ])
}
