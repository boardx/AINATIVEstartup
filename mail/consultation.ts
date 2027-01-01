import {allowances,prices} from '../src/plans.ts'
import {decisionTask} from '../src/decision-task.ts'
import {researchReply} from './research.ts'
import type {answer} from './answers.ts'

const topics=new Set(['coding','refunds','contracts','invoice','industrial-quotes','user-simulation','support-tickets','knowledge-retrieval'])
const money=(value:number)=>(value/100).toLocaleString('en-US')

// The subject and message are separate lines so a quote at the beginning
// of the body cannot become part of the current request.
function currentMessage(text:string){
  return text.normalize('NFKC').split(/^[ \t]*(?:>|--[ \t]*$|On .{0,240} wrote:|From:|发件人:|在.{0,240}写道:|-{2,}[ \t]*(?:Original Message|Forwarded message|原始邮件|转发邮件)|Begin forwarded message:)/im,1)[0]
}

// Only an explicit daily analysis count can recommend a plan. Headcounts,
// document volume and an organization's budget are not AI usage.
export function dailyVolume(query:string):number|null{
  const normalized=currentMessage(query).toLowerCase()
    .replace(/(?:https?:\/\/|www\.)\S+|[^\s@,;:。]+@[^\s@,;:。]+|\[gs-[a-z0-9]{7,16}\]|(?:bearer|password|passcode|验证码|密码)\s*[:=]?\s*\S+/gi,' ')
    .replace(/\b[a-z]+\d+[a-z]+\b/g,' ') // Product terms such as B2B or a16z are not separate quantities.
  // Avoid quoting a numeric suffix of a range, fraction or grouped number.
  // Unclear quantities leave the visitor free to choose the volume on site.
  if(normalized.match(/\p{Nd}+/gu)?.length!==1||/[+\p{Pd}−±]\s*\d/u.test(normalized))return null
  const counts=[...normalized.matchAll(/(?:每天|每日|一天|日均)(?:预计|预估|大约|大概|需要|约|进行|做|用|发起|\s){0,10}([1-9]\d{0,4})\s*次\s*(?:ai\s*)?(?:深度)?(?:分析|研究|调研|请求)|\b([1-9]\d{0,4})\s+(?:ai\s+)?(?:deep\s+)?(?:requests?|analys[ei]s|research requests?)\s+(?:a day|per day|daily)\b/g)]
  if(counts.length!==1)return null
  if(counts[0][2]&&counts[0].index&&!/[\s:(]/.test(normalized[counts[0].index-1]))return null
  return Number(counts[0][1]||counts[0][2])
}

export function quoteFor(query:string, task:string|null) {
  query=currentMessage(query)
  query=currentMessage(query)
  const zh=/\p{Script=Han}/u.test(query)
  const daily=dailyVolume(query)
  const plan=daily&&daily<=allowances.studio?(daily<=allowances.team?'team':'studio'):null
  const name=plan==='team'?'Team':'Studio'
  const key=task&&(topics.has(task)||!zh&&['market','research'].includes(task))?task:null
  const hint=plan?'/v'+daily:''
  // The link may contain a fixed, public example and the bounded usage hint.
  // Never interpolate the message, ticket, company or the sender's question.
  const trial=(!key||key==='research'||key==='market')&&/试用|\btrials?\b/i.test(query)&&
    /激活|转化|转付费|付费率|同事|邀请|\b(?:activation|activate|conversions?|convert|coworkers?|teammates?|onboarding)\b/i.test(query)
  const stage=/同事|协作|邀请|\b(?:coworkers?|teammates?|invitations?|invite)\b/i.test(query)?'teamwork':'review'
  const link=trial?(zh?'https://global-startup.org/#briefs/trial/':'https://global-startup.org/venturescope/buyer#trial/')+stage+hint:
    zh?'https://global-startup.org/#briefs'+(key||hint?'/'+(key||'direct')+hint:''):
    'https://global-startup.org/venturescope/buyer'+(key||hint?'#'+(key||'research')+hint:'')
  const above=!!daily&&daily>allowances.studio
  const price=plan?(zh?
    `按每天 ${daily} 次分析，建议 ${name}，每月 US$${money(prices[plan])}，每天最多 ${allowances[plan]} 次。`:
    `For ${daily} analyses a day, ${name} is US$${money(prices[plan])}/month for up to ${allowances[plan]} attempts per day.`):
    above?(zh?'您提出的每日分析次数超过两个方案的上限，请先不要付款。':'Your requested usage exceeds both plans. Please do not purchase for that volume.'):
    (zh?`Team 每月 US$${money(prices.team)}，每天最多 ${allowances.team} 次。Studio 每月 US$${money(prices.studio)}，每天最多 ${allowances.studio} 次。`:
    `Team is US$${money(prices.team)}/month for up to ${allowances.team} attempts a day. Studio is US$${money(prices.studio)}/month for up to ${allowances.studio}.`)
  const terms=zh?'深度分析按尝试次数计，含重试，每天 UTC 00:00 重置额度。每个方案限一个账户，按月自动续费，可取消。':
    'Each deep analysis attempt counts, including retries. Limits reset daily at 00:00 UTC. Plans cover one account, renew monthly and can be canceled.'
  const steps=zh?'免费预览后，使用通行密钥登录并确认保存需求。请从这份待处理的简报进入 Stripe 结账。订阅生效后会自动生成，登录同一账户即可查收和下载。已有有效订阅无需重复付款。':
    'Preview for free, sign in with a passkey and confirm saving the request. Check out with Stripe from that saved request. Once your subscription is active, the brief runs automatically. Sign back in to retrieve it. Existing subscribers do not need to pay again.'
  const edit=zh?'请核对示例，改成自己的问题。邮件内容不会自动填入。':'Edit the example to match your question. Your email content is not transferred.'
  return {plan,link,text:above?price:[price+' '+terms,edit+'\n'+link,steps].join('\n\n')}
}

export async function consult(env:Pick<Env,'CATALOG'|'AI'>,subject:string,body:string,reply:ReturnType<typeof answer>,ticket:string){
  const original={...reply,model:false,matched:0,plan:null as string|null}
  if(reply.stop||!env.CATALOG||!env.AI)return original
  const message=currentMessage(body)
  const query=(subject+'\n'+message).slice(0,600)
  const task=decisionTask(query)
  const isWorkflow=!!task && /对比|竞品|比较|选型|调研|研究|compare|competitor|benchmark|alternatives?/i.test(query)
  if (!['research','pricing'].includes(reply.topic) && !isWorkflow) return original
  if (/取消续费|退订|账户被盗|取消订阅|申请退款|cancel my|refund my|unsubscribe|cannot log in/i.test(query))return original
  const zh=/\p{Script=Han}/u.test(query)
  const quote=quoteFor(query,task)
  const result=await researchReply(env,subject,message,false)
  if(!result.matched && reply.topic!=='pricing')return original
  const signature=zh?'Global Startup 自动助手':'Global Startup automated assistant'
  return {...reply,topic:result.matched?'research':reply.topic,
    subject:'Global Startup | '+(result.matched?'Competitor research and pricing':'Pricing')+' ['+ticket+']',
    text:[result.text,quote.text,signature+' ['+ticket+']'].filter(Boolean).join('\n\n'),
    matched:result.matched,model:result.model,plan:quote.plan}
}
