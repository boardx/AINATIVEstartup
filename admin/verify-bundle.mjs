// Local workerd with an isolated, simulated issuer. No browser cookies, external calls or real keys.
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare'
import {generateKeyPair,SignJWT,exportJWK} from '../.local/gs-admin-v1/access-jwt/node_modules/jose/dist/webapi/index.js'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {order} from '../scripts/admin-reader.mjs'
const scriptPath='.local/gs-admin-v1/bundle/worker.js'
const script=readFileSync(scriptPath)
const {privateKey,publicKey}=await generateKeyPair('RS256')
const key={...await exportJWK(publicKey),alg:'RS256',kid:'fixture'}
const issuer='https://local-example.cloudflareaccess.com', owner='user@example.invalid', audience='b'.repeat(64)
const base='https://global-startup.org/venturescope/admin'
const now=Math.floor(Date.now()/1000)
const bindings={GS_ADMIN_ENABLED:'identity-only',GS_ADMIN_UNTIL_MS:String(Date.now()+60000),GS_ADMIN_OWNER:owner,GS_ADMIN_ISSUER:issuer,GS_ADMIN_AUD:audience}
const issue=(aud=audience)=>new SignJWT({email:owner,type:'app',sub:'synthetic-only',iat:now-3,nbf:now-3,exp:now+180,iss:issuer,aud:[aud]})
 .setProtectedHeader({alg:'RS256',kid:key.kid}).sign(privateKey)
const jwt=await issue()
let intercepted=0,rejected=0
const runtime=new Miniflare(convertV4MiniflareOptions({modules:true,scriptPath,compatibilityDate:'2026-12-24',bindings,host:'127.0.0.1',
 outboundService:async req=>{
  if(req.method!=='GET'||req.url!==issuer+'/cdn-cgi/access/certs'){rejected++;return new Response(null,{status:403})}
  intercepted++
  return Response.json({keys:[key]})
 }}))
const checks=[]
async function probe(route,status,token=jwt,method='GET'){
 const res=await runtime.dispatchFetch(base+route,{method,headers:token?{'Cf-Access-Jwt-Assertion':token}:{}})
 const body=await res.text()
 assert.equal(res.status,status)
 assert.match(res.headers.get('Cache-Control'),/no-store/)
 assert(!body.includes(owner)&&!body.includes(issuer)&&!body.includes(jwt))
 if(status===403)assert.equal(body,'Forbidden')
 else if(route.startsWith('/api/'))assert.deepEqual(JSON.parse(body),{v:1,project_id:'global-startup',area:route.slice(5),state:'unknown',count:null})
 else {assert.equal(body.match(/<strong class="">待核实/g)?.length,9);assert(!body.includes('模拟数据'))}
 checks.push([method,route,status])
}
try{
 await probe('/',403,null)
 await probe('/api/overview',403,null)
 await probe('/api/finance',403,jwt,'POST')
 assert.equal(intercepted,0)
 await probe('/',403,await issue('e'.repeat(64)))
 await probe('',200)
 await probe('/',200)
 for(const area of order)await probe('/api/'+area,200)
 assert.equal(intercepted,1)
 assert.equal(rejected,0)
 const receipt={time:new Date().toISOString(),mode:'workerd, synthetic identity, intercepted JWKS only',sha256:createHash('sha256').update(script).digest('hex'),intercepted,rejected,checks}
 writeFileSync('planning/admin/workerd.json',JSON.stringify(receipt,null,2))
 console.log(checks.length,'local bundle checks passed')
}finally{await runtime.dispose()}

