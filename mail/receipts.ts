import {prices} from '../src/plans.ts'
import {recipient,sink,type Receipt,type Result} from '../src/receipt-contract.ts'
const support='support@global-startup.org'
async function hash(s:string){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}

export function noticeContent(r:Receipt){
  if(!['team','studio'].includes(r.plan)||!['payment','report'].includes(r.kind)||!['zh','en'].includes(r.locale)||
     !recipient(r.to,r.mode))throw Error('Invalid receipt')
  const zh=r.locale==='zh',paid=r.kind==='payment'
  const plan=r.plan==='team'?'Team':'Studio'
  const amount='US$'+(prices[r.plan]/100).toLocaleString('en-US')
  const heading=paid?(zh?'付款成功':'Payment confirmed'):(zh?'你的研究报告已生成':'Your research brief is ready')
  const title=(r.mode==='test'?'[TEST] ':'')+'Global Startup | '+heading
  const detail=paid?(zh?`已收到 ${plan} 本期订阅款 ${amount}，收款商户为 boardx.us。已保存的待处理简报会自动生成，完成后我们会另发领取链接。`:
    `We received ${amount} for this ${plan} subscription period through boardx.us. If you saved a pending brief, we will email you when it is ready.`):
    zh?'请使用保存需求时的通行密钥登录，在「我的简报」中查看或下载。报告从提交需求之日起最多保留 30 天。':
    'Sign in with the passkey you used to save the request. View or download your brief in your account. Briefs are kept for up to 30 days from submission.'
  const label=zh?(paid?'查看账户':'领取报告'):(paid?'View account':'Get your brief')
  const href=zh?'https://global-startup.org/#plans'+(paid?'':'/briefs'):'https://global-startup.org/venturescope/buyer#account'
  const help=zh?'如非本人操作，请联系 support@global-startup.org。请勿发送密码、验证码或银行卡资料。':
    'If you did not request this, contact support@global-startup.org. Never send passwords, verification codes or card details.'
  return {subject:title,text:[detail,label+'\n'+href,help].join('\n\n'),
    html:`<div lang="${r.locale}" style="font:16px/1.65 system-ui,sans-serif;color:#201e32;max-width:540px;margin:32px auto"><strong style="color:#623be3">Global Startup</strong><h2>${heading}</h2><p>${detail}</p><p><a href="${href}" style="display:inline-block;background:#382790;color:white;padding:10px 20px;border-radius:8px">${label} →</a></p><small>${help}</small></div>`}
}
export const testDigest=(subject:string,text:string)=>hash('receipt-v1\n'+subject+'\n'+text.replace(/\r\n/g,'\n').trim())
export async function acceptTest(db:D1Database,subject:string,text:string){
  await db.prepare(`UPDATE probes SET returned=unixepoch() WHERE nonce=? AND returned IS NULL
    AND inbound IS NOT NULL AND started>=unixepoch()-1800`).bind(await testDigest(subject,text)).run()
}
export async function sendReceipt(env:{MAIL:D1Database,TRANSACTIONAL:SendEmail,PROBE_REPLY:SendEmail},r:Receipt):Promise<Result>{
  const content=noticeContent(r)
  const to=recipient(r.to,r.mode)!
  if(r.mode==='test'){
    const token=await testDigest(content.subject,content.text)
    if(to!==sink||!await env.MAIL.prepare(`UPDATE probes SET inbound=unixepoch()
      WHERE nonce=? AND inbound IS NULL AND started>=unixepoch()-900 RETURNING nonce`).bind(token).first())return 'suppressed'
  }else{
    const key=await hash('stop\n'+to.toLowerCase())
    if(await env.MAIL.prepare('SELECT 1 FROM suppressions WHERE sender_key=?').bind(key).first())return 'suppressed'
  }
  try{
    const sender=r.mode==='test'?env.PROBE_REPLY:env.TRANSACTIONAL
    const accepted=await sender.send({from:{email:support,name:'Global Startup'},to,...content,headers:{'Auto-Submitted':'auto-generated'}})
    return accepted?.messageId?'accepted':'uncertain'
  }catch(error){
    if(error instanceof Error&&/\b429\b/.test(error.message))return 'limited'
    return 'uncertain'
  }
}
