const plans={
  team:{name:'Team',amount:'199',quota:24},
  studio:{name:'Studio',amount:'1,490',quota:240}
}
const labels={
  pending:'等待确认付款状态',processing:'等待收款确认',past_due:'账单逾期',unpaid:'账单未支付',
  canceled:'订阅已结束',expired:'结账已过期',failed:'支付失败',review:'订阅审核中',
  incomplete:'支付待确认',paused:'订阅已暂停'
}
const available=['none','canceled','expired','failed','pending']
const date=seconds=>new Date(seconds*1000).toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric'})

export function membership({api,icon,esc,toast,changed}){
  let account=null, request=0, busy=false, selected='team', poll, attempts=0
  const $=s=>document.querySelector(s)
  const channel='BroadcastChannel' in window?new BroadcastChannel('gs-account'):null
  const key=()=>account?.user?.id||''
  const canAnalyze=()=>!!account?.active||account?.billing==='off'
  const action=(id,label,style='button')=>`<button type="button" class="${style}" data-member="${id}">${label}</button>`
  const agent=label=>`<a class="button primary" href="#home" data-member="agent">${label} ${icon('arrow-right',16)}</a>`
  const failure=section=>`<p role="alert" class="mb-error" id="mb-${section}-error"></p>`
  function accountPane(){
    if(!account)return `<h2>账户暂时不可用</h2><p>暂时无法确认登录状态。请检查网络连接后重试。</p>${action('refresh','重新连接')}`
    if(!['global-startup.org','localhost','127.0.0.1'].includes(location.hostname))return `<h2>登录 Global Startup</h2><p>请在主站使用通行密钥。</p><a class="button primary" href="https://global-startup.org/#plans">前往主站 ${icon('arrow-up-right',16)}</a>`
    if(account.user)return `<div class="mb-row"><h2>${esc(account.user.username)}</h2>${action('logout','退出登录','mb-link')}</div>
      <p class="mb-signed">${icon('shield-check',16)} 已通过通行密钥登录</p>
      <div class="mb-divider"></div>
      <h3>备用通行密钥</h3>
      <p>付款前请确保密钥可以恢复。登录后 5 分钟内，可在其他设备或密码管理器中添加备用密钥。丢失所有密钥后无法通过邮箱登录。</p>
      ${action('backup',icon('plus',16)+'添加备用密钥')}${failure('auth')}`
    return `<h2>登录账户</h2>
      <p>使用设备指纹、面容或锁屏密码验证身份。</p>
      ${action('login',icon('shield-check')+'使用通行密钥登录','primary')}
      <div class="mb-divider">首次使用</div>
      <form id="register">
        <label for="username">创建账户</label>
        <input name="username" id="username" required minlength="2" maxlength="32" autocomplete="username" placeholder="输入用户名" aria-describedby="username-help">
        <p id="username-help">2–32 个字符，可用中英文、数字、下划线或连字符。</p>
        <button type="submit" class="button">注册并保存通行密钥</button>
      </form>${failure('auth')}`
  }
  function cost(){
    const p=plans[selected]
    return `我同意订阅 ${p.name}，每月自动续费 US$${p.amount}，直至取消。可在此管理订阅并取消续费。`
  }
  function planChoices(enabled){
    return Object.entries(plans).map(([id,p])=>{
      const line=`<strong>${p.name}</strong><span>每天 ${p.quota} 次深度分析</span>`
      const price=`<span class="mb-price"><b>$${p.amount}</b> / 月</span>`
      return enabled?`<label class="mb-tier"><input type="radio" name="plan" value="${id}" ${selected===id?'checked':''}><span>${line}</span>${price}</label>`:
        `<div class="mb-tier"><span>${line}</span>${price}</div>`
    }).join('')
  }
  function subscriptionPane(task){
    if(!account)return agent('使用免费规则分析')
    const {billing,user,status,plan,active,until,portal,cancelAtEnd,quota,used}=account
    const demo=billing==='off'
    const waiting=!demo&&user&&!active&&task==='success'&&available.includes(status)&&!['failed','expired','canceled'].includes(status)
    const offer=!active&&!waiting&&available.includes(status)
    const payable=!!user&&!demo
    const title=active?`${plans[plan]?.name||''} 订阅`:offer?(demo?'订阅方案预览':'选择订阅方案'):'订阅状态'
    const manage=portal?action('portal','管理订阅与账单 '+icon('arrow-up-right',15))+
      '<p class="mb-small">请使用结账时填写的邮箱，在 Stripe 验证身份后查看账单或取消续费。</p>':''
    const checkStatus=action('refresh',icon('refresh-cw',15)+'刷新状态')
    const notice=task==='success'&&!user?'请登录付款时的账户，查看订阅状态。':waiting?'正在核对 Stripe 支付结果，请勿重复付款。':task==='cancel'&&!active?'已返回本站，订阅以实际支付结果为准。':task==='return'?'已从 Stripe 返回，账单变更可能需要稍等片刻。':''
    return `<div class="mb-row"><h2>${title}</h2>${active?'<span class="mb-pill">已开通</span>':''}</div>
      ${billing==='test'?'<p class="mb-notice">Stripe 测试环境，仅限测试，不会真实扣款。</p>':''}
      ${billing==='live'?'<p class="mb-small">收款商户为 boardx.us，付款由 Stripe 处理。</p>':''}
      ${notice&&!demo?`<p class="mb-notice" role="status">${notice}</p>`:''}
      ${!active&&labels[status]&&!waiting?`<p class="mb-state">${labels[status]}</p>`:''}
      ${active?`<p>${until?(cancelAtEnd?'已取消续费，可使用至 ':'当前计费周期结束于 ')+date(until)+'。':''}</p>
        <div class="mb-usage"><h3>今日深度分析</h3><strong>${Math.max(0,quota-used)} <span>/ ${quota} 次可用</span></strong>
        <progress aria-label="剩余次数" value="${Math.max(0,quota-used)}" max="${Number(quota)}"></progress>
        <p>每天 UTC 00:00 恢复额度。</p></div>
        <div class="mb-actions">${agent('使用 Startup Agent')}${manage}</div>`:
      offer?`<p>${demo?'订阅暂未开放。公测期间全站每天共享 24 次免费深度分析。':'用 AI 筛选竞品、评估差异化方向，制定两周验证计划。'}</p>
        ${payable&&status==='pending'?`<p class="mb-notice">如已付款，请刷新状态并等待开通。只有在尚未付款时才可更换方案，请关闭之前的结账页面。</p>${checkStatus}`:''}
        <form id="checkout">${planChoices(payable)}
        <p class="mb-small">美元月费，每个方案限一个账户。模型调用按尝试次数计，额度每天 UTC 00:00 重置。</p>
        ${payable?`<p class="mb-notice">订阅将绑定当前账户 <strong>${esc(user.username).replace(/([a-zA-Z0-9_-]{10})/g,'$1<wbr>')}</strong>。请只为自己的账户付款，勿分享或使用他人的付款链接，勿重复付款。请填写自己的常用邮箱，以便在 Stripe 管理订阅。</p>
          <label class="consent"><input type="checkbox" name="consent" required><span>${cost()}</span></label>
          <button type="submit" class="primary">前往 Stripe 结账 ${icon('arrow-up-right',16)}</button>`:
          demo?agent('免费使用 Startup Agent'):'<p class="mb-notice">请先登录或注册，再选择方案前往 Stripe 结账。</p>'}
        </form>${manage}`:
      `<p>${waiting||status==='processing'?'收到付款确认后将自动开通。处理可能需要一些时间，请稍后刷新状态，勿重复付款。':'暂时无法使用深度分析，请检查订阅与账单。'}</p>
      <div class="mb-actions">${checkStatus}${manage}</div>`}
      ${failure('billing')}`
  }
  function page(task,receipts){
    if(task==='team'||task==='studio')selected=task
    const returnToBrief=task==='briefs'&&!key()
    return `<section class="wrap page membership">
      <div class="product-name">${icon('sparkles',16)} Startup Agent</div>
      <h1>账户与订阅</h1><p class="subtitle">公司库、竞品对比和规则分析免费开放。</p>
      <div class="mb-brief">
        <span>${returnToBrief?'登录后将返回简报草稿。刷新页面会清除草稿。':account?.active?'云端任务可在关页后继续处理，登录此账户即可查收。':'用你的业务问题预览竞品与报价。已提交的简报会在订阅生效后自动处理。'}</span>
        <a href="#briefs">${returnToBrief?'返回草稿':key()?'我的决策简报':'免费预览决策简报'} ${icon('arrow-right',16)}</a>
      </div>
      <div class="mb-columns">
        <section class="mb-pane mb-account">${accountPane()}</section>
        <section class="mb-pane mb-billing">${subscriptionPane(task)}</section>
      </div>
      <p class="mb-foot">${icon('shield-check',16)}<span>通行密钥由你的设备或密码管理器保管。银行卡信息由 Stripe 处理。<a href="#about">了解数据与隐私</a></span></p>
      ${receipts?`<div id="receipts"><h3>此前的试点登记</h3><p>登记仅表示意向，不会扣款或开通订阅。</p>${receipts}</div>`:''}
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
  async function refresh(force=false,initial=false){
    const id=++request
    let next
    try{next=await api('account')}catch{next=null}
    if(id!==request)return
    const old=key(), eligible=canAnalyze()
    const same=JSON.stringify(account)===JSON.stringify(next)
    account=next
    const userChanged=old!==key()
    if(userChanged||initial||(!same&&account?.status==='pending'))selected=plans[account?.plan]?account.plan:'team'
    if(force||!same||initial)changed({userChanged,initial,eligibleChanged:eligible!==canAnalyze()})
  }
  async function auth(kind){
    const login=kind==='login'
    if(!window.PublicKeyCredential?.parseCreationOptionsFromJSON||!window.PublicKeyCredential.parseRequestOptionsFromJSON||
      !window.PublicKeyCredential.prototype.toJSON||!navigator.credentials)
      throw Error('请在支持通行密钥的新版 Chrome、Safari 或 Firefox 中打开本站。')
    const endpoint=login?'auth/login':'auth/register'
    const options=await api(endpoint+'/options',kind==='register'?{username:$('#username').value.trim()}:{})
    const credential=login?
      await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(options)}):
      await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(options)})
    if(!credential)throw Error('尚未完成设备验证，请重试。')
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
    if(!allowed||url.protocol!=='https:'||url.username||url.password)throw Error('无法验证 Stripe 地址，请重试。')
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
      error.textContent='请重新选择方案，并确认按月自动续费。'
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
      await refresh(true)
      if(!account){toast('暂时无法核实登录状态，请刷新页面。');return}
      if(['register','login','backup'].includes(kind)&&!account.user){toast('未能保留登录状态，请允许本站使用 Cookie 后重新登录。');return}
      if(kind==='logout'&&account.user){toast('退出未完成，请刷新后重试。');return}
      if(['register','login'].includes(kind)&&location.hash==='#plans/briefs')location.hash='briefs'
      if(kind!=='refresh')toast(({register:'账户已创建',backup:'已添加备用通行密钥',login:'已登录',logout:'已退出登录'})[kind])
    }catch(e){
      const message=({
        NotAllowedError:'未完成验证。请确认通行密钥可用，或使用其他设备重试。',
        InvalidStateError:'此设备可能已注册过通行密钥，请改用登录或换一台设备。',
        SecurityError:'当前网址无法使用此通行密钥，请在 global-startup.org 重试。',
        TypeError:'无法完成请求，请检查网络连接和浏览器版本。'
      })[e.name]||e.message||'操作失败，请重试。'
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
