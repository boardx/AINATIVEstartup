import { currentUser } from './accounts.ts'
import { pickLocale, resolveLocale, type Locale } from './locale.ts'

// Only a public description can travel between devices. Workspace history,
// company observations, drafts and authorization decisions stay on the device.
const fields=['product','audience','pain','buyer','alternative','goal','sector','region','stage','keywords'] as const
type Profile=Record<typeof fields[number],string>
type Row={profile:string|null,revision:string,updated:number}
const allowed=new Set<string>(fields)
const contact=/[<>@\p{Cc}\p{Cf}\p{Cs}]|https?:\/\/|www\.|mailto:|tel:|(?:^|\D)(?:\+?\d[ .()-]*){10,}(?:$|\D)/iu
const labelled=/(?:api[ _-]?key|secret|pass(?:word|code)|token|密钥|密码|验证码|微信号?|联系方式|联系人|手机号?|电话)(?:\s*[:=]|\s+\S{4,})/iu
const credential=/\bbearer\s+\S|\b(?:sk|rk|pk)[-_][a-z0-9_-]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY|\beyJ[\w-]+\.[\w-]+\.[\w-]+/iu
const validRevision=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
function validate(raw:unknown):Profile|null {
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!allowed.has(k)))return null
  const result={} as Profile
  for(const field of fields){
    const value=Object.hasOwn(raw,field)?(raw as Record<string,unknown>)[field]:''
    if(typeof value!=='string'||value.length>150)return null
    const text=value.normalize('NFKC')
    if(contact.test(text)||labelled.test(text)||credential.test(text))return null
    result[field]=value.trim()
  }
  return result.product&&result.audience&&result.pain&&['reach','activate','sell','retain'].includes(result.goal)?result:null
}
function reply(data:unknown,status=200){
  return Response.json(data,{status,headers:{
    'Cache-Control':'no-store',
    'Cross-Origin-Resource-Policy':'same-origin',
    'X-Content-Type-Options':'nosniff'
  }})
}
const fail=(error:string,status:number)=>reply({error},status)
const failLocale=(locale:Locale,zh:string,en:string,status:number)=>fail(pickLocale(locale,zh,en),status)
const unavailable=(locale:Locale='zh')=>failLocale(locale,'企业画像暂时不可用，请稍后重试。本机内容不受影响。','Company profile is temporarily unavailable. Local data is unaffected.',503)
const conflict=(locale:Locale='zh')=>failLocale(locale,'账户或企业画像版本已更改，请重新读取后再确认。','Account or profile revision changed. Reload before confirming.',409)

function snapshot(actor:string,row:Row|null,locale:Locale='zh'){
  const profile=row?.profile==null?null:validate(JSON.parse(row.profile))
  if(row?.profile!=null&&!profile)return unavailable(locale)
  return reply({actor,profile,revision:row?.revision??null,updated:row?new Date(row.updated*1000).toISOString():null})
}

export async function marketProfile(req:Request,env:Env,body:Record<string,unknown>|null):Promise<Response>{
  const {method}=req,url=new URL(req.url)
  const locale=resolveLocale(req,'zh')
  if(!['GET','POST','DELETE'].includes(method))return failLocale(locale,'不支持这种操作。','Method not allowed.',405)
  if(url.search)return failLocale(locale,'请勿使用查询参数传递企业画像。','Do not pass company profile fields in query parameters.',400)
  const origin=req.headers.get('Origin')
  if((method!=='GET'||origin!==null)&&origin!==url.origin)return failLocale(locale,'请在本站操作。','Please submit from this site.',403)
  if(method!=='GET'&&!/^application\/json\s*(?:;|$)/i.test(req.headers.get('Content-Type')||''))return failLocale(locale,'请使用 JSON 提交。','Submit JSON content.',415)
  try{
    const user=await currentUser(req,env)
    if(!user)return failLocale(locale,'请先登录，再使用跨设备企业画像。','Please sign in before syncing a company profile across devices.',401)
    const id=user.id
    if(method==='GET'){
      return snapshot(id,await env.DB.prepare('SELECT profile,revision,updated FROM market_profiles WHERE account_id=?').bind(id).first<Row>(),locale)
    }
    const keys=method==='POST'?['actor','revision','consent','profile']:['actor','revision','consent']
    if(!body||Object.keys(body).length!==keys.length||!keys.every(k=>Object.hasOwn(body,k)))return failLocale(locale,'请核对需要提交的字段。','Check the required request fields.',400)
    if(body.actor!==id)return conflict(locale)
    if(body.consent!==true)return failLocale(locale,'请明确确认本次操作。','Explicit confirmation is required.',403)
    const expected=body.revision
    if(expected!==null&&(typeof expected!=='string'||!validRevision.test(expected)))return failLocale(locale,'版本信息无效，请重新读取。','Invalid revision. Reload and try again.',400)
    const profile=method==='POST'?validate(body.profile):null
    if(method==='POST'&&!profile)return failLocale(locale,'请填写公开业务描述、目标用户、任务及目标。每项最多 150 字，不含联系方式、网址或凭据。','Enter a public product description, audience, task and goal (max 150 characters each, without contact info, URLs or credentials).',400)
    if(method==='DELETE'&&expected===null)return conflict(locale)

    // Every successful change returns the exact row committed by that change.
    // Never convert a failed update to a blind insert or overwrite a newer edit.
    const revision=crypto.randomUUID()
    const payload=profile?JSON.stringify(profile):null
    const stmt=expected===null?
      env.DB.prepare(`INSERT INTO market_profiles(account_id,revision,profile) VALUES(?,?,?)
        ON CONFLICT(account_id) DO NOTHING RETURNING profile,revision,updated`).bind(id,revision,payload):
      env.DB.prepare(`UPDATE market_profiles SET revision=?,profile=?,updated=unixepoch()
        WHERE account_id=? AND revision=? AND (?=0 OR profile IS NOT NULL)
        RETURNING profile,revision,updated`).bind(revision,payload,id,expected,Number(method==='DELETE'))
    const row=await stmt.first<Row>()
    return row?snapshot(id,row,locale):conflict(locale)
  }catch{return unavailable(locale)}
}
