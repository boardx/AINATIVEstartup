// Fixed service replies only. Incoming text may select a topic, never a URL,
// recipient, subject line, account action or piece of outgoing prose.
const plans = 'https://global-startup.org/#plans'
const inbox = 'https://global-startup.org/#plans/briefs'
const preview = 'https://global-startup.org/#briefs'

const buyer = 'https://global-startup.org/venturescope/buyer'
const templates = {
  pricing: {
    title: 'Pricing',
    en: `Team is US$199 per month for up to 24 deep analysis attempts a day. Studio is US$1,490 per month for up to 240. Each plan covers one account and renews monthly until canceled. Daily limits reset at 00:00 UTC.\n\nPreview the brief, sign in and save the request before checkout. Once your subscription is active, the report runs automatically.\n${buyer}`,
    zh: `Team 每月 199 美元，每天最多尝试 24 次深度分析。Studio 每月 1,490 美元，每天最多尝试 240 次。每个方案限一个账户，按月自动续费，可取消。额度每天 UTC 00:00 重置。\n\n请先预览简报，登录并确认保存需求，再从待处理简报进入结账。订阅生效后自动生成报告。\n${preview}`
  },
  account: {
    title: 'Account access',
    en: `Open the account page and sign in with the passkey saved when you registered. If this is your first visit, choose a username and save a passkey. Email cannot be used to sign in.\n\n${buyer}#account\n\nIf you already paid, check the subscription status on the account used for checkout. Please do not pay again.`,
    zh: `在账户页选择「使用通行密钥登录」。首次使用请填写用户名并保存通行密钥。邮箱无法用于登录。\n\n${plans}\n\n如果已付款，请在结账时使用的账户中核对订阅状态，勿重复付款。`
  },
  reports: {
    title: 'Finding your report',
    en: `Sign in with the account that saved the request. Open Your briefs to check progress or download a completed brief. Saved briefs are available for up to 30 days from submission.\n\n${buyer}#account\n\nFor an advisor report saved in your browser, open your research history on the original device and browser.\nhttps://global-startup.org/#history`,
    zh: `请用保存需求的账户登录，在「我的简报」查看进度或下载已交付的简报。简报从提交之日起最多保留 30 天。\n\n${inbox}\n\n如果是创业顾问生成的本地报告，请在原设备的同一浏览器中查看「研究记录」。\nhttps://global-startup.org/#history`
  },
  research: {
    title: 'Starting a competitor study',
    en: `Open the decision brief form. Describe the buyer, the task and the decision you need to make in 10 to 600 characters. Leave out confidential data. Select your timeline and choose the free preview to compare candidates and check their sources.\n\n${buyer}`,
    zh: `请在决策简报页用 10 至 600 字说明目标客户、具体任务和要做的决定，避免填写机密资料。选好决策时间后，点击「免费预览与报价」查看候选公司及来源。\n\n${preview}`
  },
  billing: {
    title: 'Billing and cancellation',
    en: `To cancel renewal, sign in to the account used for checkout and select Manage billing or cancel. Verify your checkout email with Stripe and confirm cancellation there.\n\n${buyer}#account\n\nThis automated reply does not cancel a subscription or issue a refund. Keep your card details and verification codes private.`,
    zh: `如需取消续费，请用结账时的账户登录，打开「管理订阅与账单」。在 Stripe 用结账邮箱验证身份后确认取消。\n\n${plans}\n\n这封自动回复不会取消订阅或办理退款。请勿通过邮件发送银行卡信息或验证码。`
  },
  support: {
    title: 'Support',
    en: `Thanks for contacting Global Startup. This is an automatic acknowledgment. For account or subscription help, open the account page.\n${buyer}#account\n\nKeep your passwords, verification codes and payment details private.`,
    zh: `已收到您的来信。如需查看账户或订阅状态，请打开账户页。\n${plans}\n\n请勿通过邮件发送密码、验证码或支付资料。`
  }
} as const

// A billing question is not an opt-out. Explicit no-contact requests always win.
function optOut(input:string) {
  if (/不要再?(?:给我)?(?:发|寄|联系|打扰|回复)|别再?(?:发|寄|联系|打扰|回复)|(?:请勿|停止|禁止|不再|无需|拒绝)(?:再|给我|向我)?(?:发|寄|联系|联络|来信|打扰|推送|回复|发送)|(?:取消(?:订阅)?|退订)(?:所有|这些|此类|营销|推广|通知|你们的|您的)*(?:邮件|来信|消息|通讯)|不感兴趣|没兴趣|没有兴趣|不需要了|拒绝邀请|拒绝合作|不希望再?(?:联系|接收|收到)|谢绝|不用了|不再接收|请不要再来信|退订所有|请移除我|请把我移出|无需再联系/.test(input)) return true
  if (/\b(?:do not|don['’]?t|never|stop|no more)\s+(?:ever\s+)?(?:send(?:ing)?|contact(?:ing)?|e-?mail(?:ing|s)?|messag(?:ing|es)|reach(?:ing)? out|reply(?:ing)?|follow(?:ing)? up)|\b(?:opt[ -]?out|not interested|no[, ]+thanks|no thank you|remove (?:me|us|my (?:e-?mail|address))|take (?:me|us) off|leave (?:us|me) alone)\b/.test(input)) return true
  if (/\bunsubscribe\b(?!\s+from\s+(?:my |the )?(?:paid |team |studio )?(?:plan|subscription|membership)\b)/.test(input)) return true
  return /^\s*(?:(?:re|fw|fwd|回复)\s*[:：]\s*)?(?:please\s+)?(?:stop|(?:i |we )?decline|no|退订|拒绝|请退订|不需要|不要联系|不用了)[.!！。\s]*$/m.test(input)
}

function classify(input:string):keyof typeof templates {
  if (/取消|退款|退费|退钱|不续费|停止续费|关闭续费|扣款|退订|账单|发票|\b(?:cancel(?:lation|ling|ing|led|ed)?|unsubscribe|refunds?|billing(?!\s+e-?mail)|charges?|invoices?|stop (?:my )?(?:renewal|subscription))\b/.test(input)) return 'billing'
  if (/查收|下载|收件箱|已交付|研究记录|简报在哪里|报告在哪里|我的简报|我的报告|报告进度|简报进度|找不到|未收到|没收到|\b(?:download|inbox|history|delivery|delivered|missing|retrieve|(?:my|our|the) (?:brief|report)|(?:report|brief) status)\b/.test(input)) return 'reports'
  if (/价格|报价|多少[钱美]|收费|费用|定价|月费|价钱|套餐|额度|\b(?:prices?|pricing|quotes?|costs?|fees?|how much|quotas?|subscription plans?|limits?)\b/.test(input)) return 'pricing'
  if (/登[录陆]|注册|密钥|密码|账号|账户|订阅|支付|付款|开通|\b(?:log[ -]?in|sign[ -]?(?:in|up)|passkeys?|password|register|accounts?|subscriptions?|subscribe|checkout|paid|payment)\b/.test(input)) return 'account'
  if (/竞品|竞争|调研|研究|战略|对手|分析|简报|报告|\b(?:research|competitors?|competitive|competition|rivals?|market|analysis|briefs?|reports?|strategy)\b/.test(input)) return 'research'
  return 'support'
}

export function answer(subject:string,text:string,ticket:string):{topic:string,subject:string,text:string,stop:boolean} {
  const input = (subject.slice(0,512)+'\n'+text.slice(0,32768)).normalize('NFKC').toLowerCase()
  if (optOut(input)) return {topic:'stop',subject:'',text:'',stop:true}
  const topic=classify(input)
  const template=templates[topic]
  const zh=/\p{Script=Han}/u.test(input)
  const ref=/^GS-[A-Z0-9]{7,16}$/.test(ticket) ? ' ['+ticket+']' : ''
  const signature=zh?'Global Startup 自动助手':'Global Startup automated assistant'
  return {
    topic, stop:false,
    subject:'Global Startup | '+template.title+ref,
    text:(zh?template.zh:template.en)+'\n\n'+signature+ref
  }
}
