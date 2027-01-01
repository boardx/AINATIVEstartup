import {isEnglish, t} from './lang.js'
import {checkoutLanguage} from './handoff.js'
const plans={
  team:{name:'Team',amount:'199',quota:24},
  studio:{name:'Studio',amount:'1,490',quota:240}
}
const labelsZh={
  pending:'等待确认付款状态',processing:'等待收款确认',past_due:'账单逾期',unpaid:'账单未支付',
  canceled:'订阅已结束',expired:'结账已过期',failed:'支付失败',review:'订阅审核中',
  incomplete:'支付待确认',paused:'订阅已暂停'
}
const labelsEn={
  pending:'Awaiting payment confirmation',processing:'Confirming payment',past_due:'Invoice past due',unpaid:'Invoice unpaid',
  canceled:'Subscription ended',expired:'Checkout expired',failed:'Payment failed',review:'Subscription under review',
  incomplete:'Payment incomplete',paused:'Subscription paused'
}
const available=['none','canceled','expired','failed','pending']
const date=seconds=>new Date(seconds*1000).toLocaleDateString(isEnglish()?'en-US':'zh-CN',{year:'numeric',month:'long',day:'numeric'})

export function membership({api,icon,esc,toast,changed}){
  let account=null, request=0, busy=false, selected='team', poll, attempts=0
  const $=s=>document.querySelector(s)
  const channel=typeof window!=='undefined'&&'BroadcastChannel' in window?new BroadcastChannel('gs-account'):null
  const key=()=>account?.user?.id||''
  const canAnalyze=()=>!!account?.active||account?.billing==='off'
  const action=(id,label,style='button')=>`<button type="button" class="${style}" data-member="${id}">${label}</button>`
  const agent=label=>`<a class="button primary" href="#home" data-member="agent">${label} ${icon('arrow-right',16)}</a>`
  const failure=section=>`<p role="alert" class="mb-error" id="mb-${section}-error"></p>`
  function accountPane(){
    if(!account)return `<h2>${t('账户暂时不可用','Account temporarily unavailable')}</h2><p>${t('暂时无法确认登录状态。请检查网络连接后重试。','Unable to verify your sign-in state. Check your connection and retry.')}</p>${action('refresh',t('重新连接','Reconnect'))}`
    if(!['global-startup.org','localhost','127.0.0.1'].includes(typeof location!=='undefined'?location.hostname:'global-startup.org'))return `<h2>${t('登录 Global Startup','Sign in to Global Startup')}</h2><p>${t('请在主站使用通行密钥。','Please use your passkey on global-startup.org.')}</p><a class="button primary" href="https://global-startup.org/#plans">${t('前往主站','Open primary site')} ${icon('arrow-up-right',16)}</a>`
    if(account.user)return `<div class="mb-row"><h2>${esc(account.user.username)}</h2>${action('logout',t('退出登录','Sign out'),'mb-link')}</div>
      <p class="mb-signed">${icon('shield-check',16)} ${t('已通过通行密钥登录','Signed in with passkey')}</p>
      <div class="mb-divider"></div>
      <h3>${t('备用通行密钥','Backup Passkey')}</h3>
      <p>${t('付款前请确保密钥可以恢复。登录后 5 分钟内，可在其他设备或密码管理器中添加备用密钥。丢失所有密钥后无法通过邮箱登录。','Ensure your passkey is recoverable before subscribing. Within 5 minutes of sign-in, you can register a backup passkey on another device or password manager. Lost passkeys cannot be restored by email.')}</p>
      ${action('backup',icon('plus',16)+t('添加备用密钥','Add backup passkey'))}${failure('auth')}`
    return `<h2>${t('登录账户','Sign in')}</h2>
      <p>${t('使用设备指纹、面容或锁屏密码验证身份。','Verify with Touch ID, Face ID, Windows Hello or your password manager.')}</p>
      ${action('login',icon('shield-check')+t('使用通行密钥登录','Sign in with passkey'),'primary')}
      <div class="mb-divider">${t('首次使用','New here')}</div>
      <form id="register">
        <label for="username">${t('创建账户','Create account')}</label>
        <input name="username" id="username" required minlength="2" maxlength="32" autocomplete="username" placeholder="${t('输入用户名','Choose a username')}" aria-describedby="username-help">
        <p id="username-help">${t('2–32 个字符，可用中英文、数字、下划线或连字符。','2–32 characters: letters, numbers, underscores or hyphens.')}</p>
        <button type="submit" class="button">${t('注册并保存通行密钥','Create account with passkey')}</button>
      </form>${failure('auth')}`
  }
  function cost(){
    const p=plans[selected]
    return t(
      `我同意订阅 ${p.name}，每月自动续费 US$${p.amount}，直至取消。可在此管理订阅并取消续费。`,
      `I agree to subscribe to ${p.name}, auto-renewing at US$${p.amount}/month until cancelled. Cancel anytime in the billing portal.`
    )
  }
  function planChoices(enabled){
    return Object.entries(plans).map(([id,p])=>{
      const line=`<strong>${p.name}</strong><span>${t(`每天 ${p.quota} 次深度分析`,`${p.quota} deep analyses / day`)}</span>`
      const price=`<span class="mb-price"><b>$${p.amount}</b> ${t('/ 月','/ mo')}</span>`
      return enabled?`<label class="mb-tier"><input type="radio" name="plan" value="${id}" ${selected===id?'checked':''}><span>${line}</span>${price}</label>`:
        `<div class="mb-tier"><span>${line}</span>${price}</div>`
    }).join('')
  }
  function subscriptionPane(task){
    if(!account)return agent(t('使用免费规则分析','Use free rule analysis'))
    const {billing,user,status,plan,active,until,portal,cancelAtEnd,quota,used}=account
    const demo=billing==='off'
    const labels=isEnglish()?labelsEn:labelsZh
    const waiting=!demo&&user&&!active&&task==='success'&&available.includes(status)&&!['failed','expired','canceled'].includes(status)
    const offer=!active&&!waiting&&available.includes(status)
    const payable=!!user&&!demo
    const title=active?t(`${plans[plan]?.name||''} 订阅`,`${plans[plan]?.name||''} Subscription`):
      offer?(demo?t('订阅方案预览','Plan Preview'):t('选择订阅方案','Choose a Plan')):t('订阅状态','Subscription Status')
    const manage=portal?action('portal',t('管理订阅与账单 ','Manage billing & subscription ')+icon('arrow-up-right',15))+
      `<p class="mb-small">${t('请使用结账时填写的邮箱，在 Stripe 验证身份后查看账单或取消续费。','Verify with your checkout email on Stripe to view invoices, upgrade or cancel renewal.')}</p>`:''
    const checkStatus=action('refresh',icon('refresh-cw',15)+t('刷新状态','Refresh status'))
    const notice=task==='success'&&!user?t('请登录付款时的账户，查看订阅状态。','Sign in to the passkey account used at checkout to check your subscription.'):
      waiting?t('正在核对 Stripe 支付结果，请勿重复付款。','Confirming your Stripe payment. Please do not pay twice.'):
      task==='cancel'&&!active?t('已返回本站，订阅以实际支付结果为准。','Returned from checkout. Access updates once payment is confirmed.'):
      task==='return'?t('已从 Stripe 返回，账单变更可能需要稍等片刻。','Returned from Stripe. Billing updates may take a moment.'):''
    return `<div class="mb-row"><h2>${title}</h2>${active?`<span class="mb-pill">${t('已开通','Active')}</span>`:''}</div>
      ${billing==='test'?`<p class="mb-notice">${t('Stripe 测试环境，仅限测试，不会真实扣款。','Stripe test mode — no real charges.')}</p>`:''}
      ${billing==='live'?`<p class="mb-small">${t('收款商户为 boardx.us，付款由 Stripe 处理。','Merchant of record: boardx.us · Payments processed by Stripe.')}</p>`:''}
      ${notice&&!demo?`<p class="mb-notice" role="status">${notice}</p>`:''}
      ${!active&&labels[status]&&!waiting?`<p class="mb-state">${labels[status]}</p>`:''}
      ${active?`<p>${until?(cancelAtEnd?t('已取消续费，可使用至 ','Cancels at period end — active until '):t('当前计费周期结束于 ','Current billing period ends '))+date(until)+t('。','.'):''}</p>
        <div class="mb-usage"><h3>${t('今日深度分析','Daily Deep Analysis')}</h3><strong>${Math.max(0,quota-used)} <span>/ ${quota} ${t('次可用','available')}</span></strong>
        <progress aria-label="${t('剩余次数','Remaining attempts')}" value="${Math.max(0,quota-used)}" max="${Number(quota)}"></progress>
        <p>${t('每天 UTC 00:00 恢复额度。','Allowance resets daily at 00:00 UTC.')}</p>
        ${plan==='team'?`<p class="mb-small">${used>=12?t('今日用量已过半：','Over 50% of today’s quota used: '):''}${t('如需多赛道批量尽调或跨部门高频选型，点击下方「管理订阅与账单」可在 Stripe 自助升级至 ','Need batch diligence across cohorts or departments? Open “Manage billing & subscription” below to upgrade in Stripe to ')}<strong>${t('Studio（US$1,490 / 月，每天 240 次深度分析）','Studio (US$1,490 / mo · 240 daily analyses)')}</strong>${t('。','.')}</p>`:''}</div>
        <div class="mb-actions">${agent(t('使用 Startup Agent','Open Startup Agent'))}${manage}</div>`:
      offer?`<p>${demo?t('订阅暂未开放。公测期间全站每天共享 24 次免费深度分析。','Subscriptions are paused during preview; 24 shared daily analyses are open site-wide.'):t('用 AI 筛选竞品、评估差异化方向，制定两周验证计划。','Screen primary-sourced competitors, stress-test wedges, and generate 14-day blind pilot briefs.')}</p>
        ${payable&&status==='pending'?`<p class="mb-notice">${t('检测到一笔尚未收到扣款确认的结账请求（当前未扣款）。建议先前往','An unconfirmed checkout session is pending (not charged). First visit ')}<a href="${isEnglish()?'/venturescope/buyer':'#briefs'}">${t('决策简报','Decision Briefs')}</a>${t('免费预览并保存你的业务问题，完成付款后云端会自动关联订单并生成首份报告。只有在尚未付款时才可更换方案，请关闭之前的结账页面。',' to preview and save your workflow question — once paid, our cloud worker automatically delivers your first report. Close any old checkout tab before changing plans.')}</p>${checkStatus}`:''}
        <form id="checkout">${planChoices(payable)}
        <details class="mb-small"><summary>${t('查看包含的交付物、回本门槛与退订保障','See included deliverables, payback math & cancel-anytime terms')}</summary>
          <p>${t('• 云端 30 天保留决策简报 + 两周 30 单脱敏盲测 CSV 评分表 + 有效期内三家公司资料免费复查。','• 30-day cloud-saved Decision Briefs + 2-week blind pilot CSV scorecards + on-demand 3-vendor source rechecks.')}</p>
          <p>${t('• Team（$199/月）每月净省 2 小时调研排雷即回本；Studio（$1,490/月，240 次/日）较传统 $12,000+ 年框库节省逾 85% 固定承诺，按月计费随时可取消。','• Team ($199/mo) pays back in <2 hrs saved/month; Studio ($1,490/mo, 240/day) saves >85% vs. $12k–$60k/yr annual database seats with zero annual lock-in.')}</p>
        </details>
        <p class="mb-small">${t('美元月费，每个方案限一个账户。模型调用按尝试次数计，额度每天 UTC 00:00 重置。','Billed monthly in USD for one account. Model attempts (including retries) reset daily at 00:00 UTC.')}</p>
        ${payable?`<p class="mb-notice">${t('订阅将绑定当前账户 ','Subscription binds to account ')}<strong>${esc(user.username).replace(/([a-zA-Z0-9_-]{10})/g,'$1<wbr>')}</strong>${t('。请只为自己的账户付款，勿分享或使用他人的付款链接，勿重复付款。请填写自己的常用邮箱，以便在 Stripe 管理订阅。','. Pay only for your own account; do not share payment links or pay twice. Enter your active email at Stripe checkout to manage billing.')}</p>
          <p class="mb-small">${t('付款确认和报告领取链接将发到 Stripe 结账邮箱。请确保地址正确。领取报告仍需登录当前账户，邮件不会包含研究正文。','Payment confirmations and brief pickup links are sent to your Stripe email. Sign in with this passkey account to read reports; emails omit private brief text.')}</p>
          <label class="consent"><input type="checkbox" name="consent" required><span>${cost()}</span></label>
          <button type="submit" class="primary">${t('前往 Stripe 结账','Continue to Stripe Checkout')} ${icon('arrow-up-right',16)}</button>`:
          demo?agent(t('免费使用 Startup Agent','Use Startup Agent for free')):`<p class="mb-notice">${t('请先登录或注册，再选择方案前往 Stripe 结账。','Sign in or create a passkey account first to continue to Stripe Checkout.')}</p>`}
        </form>${manage}`:
      `<p>${waiting||status==='processing'?t('收到付款确认后将自动开通。处理可能需要一些时间，请稍后刷新状态，勿重复付款。','Access activates automatically once Stripe confirms payment. Refresh shortly — please do not pay twice.'):t('暂时无法使用深度分析，请检查订阅与账单。','Deep analysis is currently unavailable. Please check your subscription and billing status.')}</p>
      <div class="mb-actions">${checkStatus}${manage}</div>`}
      ${failure('billing')}`
  }
  function page(task,receipts,briefState){
    if(task==='team'||task==='studio')selected=task
    const returnToBrief=task==='briefs'&&!key()
    const editing=returnToBrief&&briefState
    const heading=editing?(briefState==='quote'?t('登录后确认保存需求','Sign in to save your quote'):t('登录后继续编辑问题','Sign in to continue your draft')):
      returnToBrief?t('登录查看我的简报','Sign in to view your briefs'):t('账户与订阅','Account & Plans')
    const subtitle=editing?t('当前草稿仅保留在这个标签页。登录不会自动保存、订阅或扣款。','Your draft stays in this tab only. Signing in never auto-saves or charges you.'):
      returnToBrief?t('请使用提交需求时的账户。领取已生成的报告无需重复付款。','Sign in with the account that saved the brief. Collecting delivered reports requires no second payment.'):
      t('公司库、竞品对比和规则分析免费开放。','The company directory, VentureScope comparison and rule analysis are free.')
    return `<section class="wrap page membership">
      <div class="product-name">${icon('sparkles',16)} Startup Agent</div>
      <h1>${heading}</h1><p class="subtitle">${subtitle}</p>
      <div class="mb-brief">
        <span>${editing?briefState==='quote'?t('登录或注册后会带回本次报价。请核对账户与需求，再决定是否保存。','Signing in returns you to this quote so you can review and save.'):t('登录或注册后会带回草稿。请先预览，再决定是否保存。','Signing in returns your draft so you can preview before saving.'):returnToBrief?t('登录后即可查看和下载报告。','Sign in to read and export your delivered briefs.'):account?.active?t('云端任务可在关页后继续处理，登录此账户即可查收。','Cloud briefs finish even if you close the tab. Sign in anytime to collect them.'):t('用你的业务问题预览竞品与报价。已提交的简报会在订阅生效后自动处理。','Preview 3 sourced vendors & pricing for free. Saved briefs run automatically once your subscription activates.')}</span>
        <a href="${isEnglish()?'/venturescope/buyer':'#briefs'}">${returnToBrief?t('返回简报页','Back to Briefs'):key()?t('我的决策简报','My Decision Briefs'):t('免费预览决策简报','Free Brief Preview')} ${icon('arrow-right',16)}</a>
      </div>
      ${task==='success'||task==='cancel'?`<p class="mb-foot"><a class="button" lang="en" href="/venturescope/buyer#${task==='cancel'?'cancel':'return'}">View my briefs in English →</a></p>`:''}
      <div class="mb-columns">
        <section class="mb-pane mb-account">${accountPane()}</section>
        <section class="mb-pane mb-billing">${subscriptionPane(task)}</section>
      </div>
      <p class="mb-foot">${icon('shield-check',16)}<span>${t('通行密钥由你的设备或密码管理器保管。银行卡信息由 Stripe 处理。','Passkeys stay on your device or password manager. Card details are handled by Stripe.')} <a href="#about">${t('了解数据与隐私','Sources & Privacy')}</a></span></p>
      ${receipts?`<div id="receipts"><h3>${t('此前的试点登记','Prior Pilot Registrations')}</h3><p>${t('登记仅表示意向，不会扣款或开通订阅。','Registrations recorded interest only and never trigger charges.')}</p>${receipts}</div>`:''}
    </section>`
  }

  // Landing on a Stripe return URL never grants access. Only server state does.
  function schedule(){
    clearTimeout(poll)
    if(!account?.user||account.billing==='off'||attempts>=18)return
    const task=location.hash.split('/')[1]
    if(task==='success'&&!account.active&&['none','pending','processing'].includes(account.status)||
       task==='return'&&attempts<3||account.status==='processing'){
      poll=setTimeout(async()=>{
        if(!$('.membership')||busy)return
        attempts++
        await refresh()
        schedule()
      },attempts<6?2500:8000)
    }
  }
  async function refresh(force=false,initial=false,localLogin=false){
    const id=++request
    let next
    try{next=await api('account')}catch{next=null}
    if(id!==request)return
    const old=key(), eligible=canAnalyze()
    const same=JSON.stringify(account)===JSON.stringify(next)
    account=next
    const userChanged=old!==key()
    if(userChanged||initial||(!same&&account?.status==='pending'))selected=plans[account?.plan]?account.plan:'team'
    if(force||!same||initial)changed({userChanged,initial,localLogin,fromGuest:!old,eligibleChanged:eligible!==canAnalyze()})
  }
  async function auth(kind){
    const login=kind==='login'
    if(!window.PublicKeyCredential?.parseCreationOptionsFromJSON||!window.PublicKeyCredential.parseRequestOptionsFromJSON||
      !window.PublicKeyCredential.prototype.toJSON||!navigator.credentials)
      throw Error(t('请在支持通行密钥的新版 Chrome、Safari 或 Firefox 中打开本站。','Please open this site in a modern Chrome, Safari or Firefox browser with passkey support.'))
    const endpoint=login?'auth/login':'auth/register'
    const options=await api(endpoint+'/options',kind==='register'?{username:$('#username').value.trim()}:{})
    const credential=login?
      await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(options)}):
      await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(options)})
    if(!credential)throw Error(t('尚未完成设备验证，请重试。','Device verification did not complete. Please try again.'))
    await api(endpoint+'/verify',{credential:credential.toJSON()})
  }
  async function stripe(kind,body){
    const data=await api('billing/'+kind,body)
    const url=new URL(data.url)
    const refs=url.searchParams.getAll('client_reference_id')
    const paymentLink=url.origin==='https://buy.stripe.com'&&/^\/[A-Za-z0-9_-]+$/.test(url.pathname)&&
      refs.length===1&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(refs[0])
    const allowed=kind==='portal'?url.origin==='https://billing.stripe.com':
      kind==='checkout'&&(url.origin==='https://checkout.stripe.com'||paymentLink)
    if(!allowed||url.protocol!=='https:'||url.username||url.password)throw Error(t('无法验证 Stripe 地址，请重试。','Could not verify the Stripe redirect URL. Please retry.'))
    if(kind==='checkout')checkoutLanguage(isEnglish())
    location.assign(url.href)
  }
  async function run(kind){
    if(busy)return
    const panel=$('.membership')
    const billing=kind==='checkout'||kind==='portal'
    const error=$('#mb-'+(billing?'billing':'auth')+'-error')
    if(error)error.textContent=''
    busy=true
    clearTimeout(poll)
    request++
    const buttons=panel.querySelectorAll('button,input')
    const body=kind==='checkout'?{plan:$('#checkout input[name=plan]:checked')?.value,consent:$('#checkout input[name=consent]').checked}:{}
    if(kind==='checkout'&&(!body.consent||body.plan!==selected)){
      busy=false
      error.textContent=t('请重新选择方案，并确认按月自动续费。','Please re-select a plan and confirm monthly auto-renewal.')
      return
    }
    buttons.forEach(b=>b.disabled=true)
    let redirect=false
    try{
      if(billing){
        await stripe(kind,body)
        redirect=true
        return
      }
      if(kind==='refresh')attempts=0
      if(kind==='logout')await api('auth/logout',{})
      else if(kind!=='refresh')await auth(kind)
      if(kind!=='refresh'){
        channel?.postMessage('refresh')
        if(kind==='logout')window.history.replaceState(null,'','#plans')
      }
      await refresh(true,false,kind==='register'||kind==='login')
      if(!account){toast(t('暂时无法核实登录状态，请刷新页面。','Unable to confirm sign-in state. Please refresh.'));return}
      if(['register','login','backup'].includes(kind)&&!account.user){toast(t('未能保留登录状态，请允许本站使用 Cookie 后重新登录。','Session cookie was not saved. Enable cookies for this site and sign in again.'));return}
      if(kind==='logout'&&account.user){toast(t('退出未完成，请刷新后重试。','Sign-out incomplete. Refresh and try again.'));return}
      if(['register','login'].includes(kind)&&location.hash==='#plans/briefs')location.hash='briefs'
      if(kind!=='refresh')toast(({
        register:t('账户已创建','Account created'),
        backup:t('已添加备用通行密钥','Backup passkey added'),
        login:t('已登录','Signed in'),
        logout:t('已退出登录','Signed out')
      })[kind])
    }catch(e){
      const message=({
        NotAllowedError:t('未完成验证。请确认通行密钥可用，或使用其他设备重试。','Verification cancelled or timed out. Confirm your passkey or try another device.'),
        InvalidStateError:t('此设备可能已注册过通行密钥，请改用登录或换一台设备。','A passkey may already exist on this device. Try signing in instead.'),
        SecurityError:t('当前网址无法使用此通行密钥，请在 global-startup.org 重试。','Passkeys require global-startup.org. Please retry on the primary domain.'),
        TypeError:t('无法完成请求，请检查网络连接和浏览器版本。','Request failed. Check your network connection and browser version.')
      })[e.name]||e.message||t('操作失败，请重试。','Operation failed. Please retry.')
      if(error?.isConnected)error.textContent=message
      else toast(message)
      if(e.status===401||e.status===409)await refresh()
    }finally{
      busy=false
      if(!redirect)buttons.forEach(b=>b.disabled=false)
      schedule()
    }
  }
  function mount(){
    const panel=$('.membership')
    panel.addEventListener('click',e=>{
      const kind=e.target.closest('button[data-member]')?.dataset.member
      if(kind)run(kind)
    })
    panel.addEventListener('submit',e=>{
      e.preventDefault()
      if(e.target.id==='register'||e.target.id==='checkout')run(e.target.id)
    })
    panel.addEventListener('change',e=>{
      if(e.target.name!=='plan')return
      selected=e.target.value
      $('.consent input').checked=false
      $('.consent span').textContent=cost()
    })
    schedule()
  }
  function listen(){
    channel?.addEventListener('message',()=>refresh())
    addEventListener('pageshow',e=>{if(e.persisted)refresh(true)})
    addEventListener('hashchange',()=>{
      clearTimeout(poll)
      attempts=0
      if($('.membership')&&!busy)refresh().then(schedule)
    })
  }
  return {page,mount,key,canAnalyze,refresh,listen,get account(){return account}}
}
