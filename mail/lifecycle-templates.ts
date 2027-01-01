// Offline E1 fixtures. The caller must verify consent, the account and the
// event before rendering. No ticket, address or customer prose is interpolated.
type Locale='zh'|'en'
const copy={
  welcome:{
    zh:['账户已创建','欢迎使用 Global Startup。请用注册时保存的通行密钥登录账户。'],
    en:['Your account is ready','Welcome to Global Startup. Sign in with the passkey you saved when you registered.']
  },
  membership:{
    zh:['订阅已生效','您的订阅已生效。请登录结账时使用的账户，查看方案和可用额度。'],
    en:['Your subscription is active','Your subscription is active. Sign in with the account you used at checkout to check your plan and available quota.']
  },
  report:{
    zh:['决策简报已生成','请用保存需求的同一账户登录，在「我的简报」中查看或下载报告。'],
    en:['Your decision brief is ready','Sign in with the same account you used to save your request. Open Your briefs to view or download the report.']
  },
  support:{
    zh:['已收到您的支持请求','我们已收到您的支持请求。您可以登录账户查看订阅状态。请勿通过邮件发送密码、验证码或支付信息。'],
    en:['Support request received','We received your support request. You can sign in to check your subscription status. Please keep passwords, verification codes and payment details out of email.']
  },
  complaint:{
    zh:['投诉已登记','您的投诉已登记，等待审核。您可以登录账户核对当前状态。请勿通过邮件发送身份证件或支付信息。'],
    en:['Complaint received','We recorded your complaint for review. Sign in to check your current account status. Please keep identity documents and payment details out of email.']
  }
} as const
export type LifecycleKind=keyof typeof copy
const escapeHtml=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')

export function renderLifecycle(kind:LifecycleKind,locale:Locale) {
  if(typeof kind!=='string'||!Object.hasOwn(copy,kind)||(locale!=='zh'&&locale!=='en'))
    throw new TypeError('Invalid lifecycle template')
  const [title,body]=copy[kind][locale]
  const zh=locale==='zh'
  const href=zh?'https://global-startup.org/#plans'+(kind==='report'?'/briefs':''):
    'https://global-startup.org/venturescope/buyer#account'
  const label=zh?'打开 Global Startup 账户':'Open your Global Startup account'
  const signature=zh?'Global Startup 自动助手':'Global Startup automated assistant'
  return {
    version:'v1',
    subject:'Global Startup | '+title,
    text:[body,label+'\n'+href,signature].join('\n\n'),
    html:`<div lang="${locale}"><p>${escapeHtml(body)}</p><p><a href="${escapeHtml(href)}">${label}</a></p><p>${signature}</p></div>`
  }
}
