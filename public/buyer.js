const $=selector=>document.querySelector(selector)
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const topics={
  research:['Startup databases','Our investment team needs to compare startup discovery tools. How should we test coverage and the sources behind each funding round?'],
  refunds:['Refunds','Which Shopify refund tools should we test for cumulative approval limits when a human and an AI agent both process returns?'],
  coding:['Code review','How should we test AI code review tools for false positives across directories with different rules?'],
  contracts:['Contracts','Which contract review tools can help our legal team check for missing clauses using our own playbook?'],
  market:['Competitors','Our product team needs competitor monitoring. How do we tell similar-looking products from alternatives that buyers actually consider?']
}
let source='research',referral=null,routePending=false
function route(){
  if(busy){routePending=true;return}
  routePending=false
  const [slug,token]=location.hash.slice(1).split('/')
  referral=/^[a-f0-9]{24}$/.test(token||'')?token:null
  choose(Object.hasOwn(topics,slug)?slug:'research')
}
const money=n=>Number(n).toLocaleString('en-US')
const form=$('#request')
let draft,quote,account,items=[],busy=false,poll,revision=0
const status=text=>$('#status').textContent=text
const go=el=>$(el).scrollIntoView({block:'start'})
const pending=()=>items.some(b=>['waiting','queued','running'].includes(b.status))
async function api(path,body,method=body?'POST':'GET'){
  const res=await fetch('/venturescope/api/'+path,{method,cache:'no-store',credentials:'same-origin',redirect:'error',
    headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined})
  const data=await res.json()
  if(!res.ok)throw Error((data.error&&/^[a-z]/i.test(data.error)&&!/[一-龥]/.test(data.error))?data.error:({
    401:'Please sign in again.',403:'Please open this page at global-startup.org.',409:'Your account or order changed. Refresh your inbox before trying again.',
    429:'Please wait one minute before retrying.',503:'The service is temporarily unavailable. Please try again later.'
  }[res.status]||'Check your details and try again. For registration, choose a unique username.'))
  return data
}
function evidence(rows){
  return rows.map(m=>{
    const link=/^https:\/\//.test(m.source)?`<a href="${escape(m.source)}" target="_blank" rel="noopener noreferrer">Source ↗</a>`:''
    return `<article><div class="row"><h3>${escape(m.name)}</h3>${link}</div><p>${escape(m.summary)}</p><p>${escape(m.reason)}</p><small>Checked ${escape(m.checked)}</small></article>`
  }).join('')
}
function display(){
  const card=$('#preview')
  if(!quote){
    card.innerHTML=`<div class="eyebrow">Inside your brief</div><h2>From three sources to a decision</h2>
      <div class="line"><h3>01 &nbsp; Compare the alternatives</h3><p>See what each vendor documents and what still needs a live test.</p></div>
      <div class="line"><h3>02 &nbsp; Run a fair trial</h3><p>Choose a baseline, a sample size and a threshold for changing course.</p></div>
      <div class="line"><h3>03 &nbsp; Revisit the decision</h3><p>Save the question to your account. After payment is verified, your AI report can finish while you’re away.</p></div>
      <p>Team · $199/month · 24 attempts a day<br>Studio · $1,490/month · 240 attempts a day</p>
      <small>One account. Renews monthly until cancelled. Preview is free.</small>`
    return
  }
  const name=quote.plan==='studio'?'Studio':'Team'
  card.innerHTML=`<div class="eyebrow">Your shortlist</div><h2>Recommended · ${name} $${money(quote.usd)}/mo</h2><p>${escape(quote.reason)} ${quote.quota} AI attempts per UTC day.</p>${evidence(quote.examples)}
    ${!account?.user?'<button data-act="sign" class="primary">Sign in or register to save →</button>':
      pending()?'<button data-act="inbox">Check your saved request</button>':
      `<form id="save"><label class="accept"><input type="checkbox" required><span>Save this question, purchase needs, referral if present, delivery status and report in Cloudflare D1 for 30 days. Use Workers AI to generate one report when my subscription is active, including up to three attempts from my daily allowance. I can delete it at any time.</span></label><button class="primary">${account.active?'Generate with my plan':'Save request and view checkout →'}</button></form>`}
      <small>Saving does not start a subscription. Price and payment require a separate confirmation.</small>`
}
function choose(key){
  if(busy||!Object.hasOwn(topics,key))return
  source=key
  const hash='#'+key+(referral?'/'+referral:'')
  if(location.hash!==hash)history.replaceState(null,'',hash)
  $('#question').value=topics[key][1]
  $('#choices').innerHTML=Object.entries(topics).map(([id,[name]])=>`<button type="button" data-topic="${id}" aria-pressed="${id===key}">${name}</button>`).join('')
  draft=quote=null;display()
}
function accountPanel(){
  const me=account?.user
  $('#account-link').textContent=me?'My account':'Sign in'
  $('#account').innerHTML=!me?`<div class="row"><h2>Access your briefs</h2><button class="quiet" data-act="login">Sign in with a passkey</button></div>
    <p>New here? Choose a unique username and save your passkey on this device or in your password manager. Keep it available for future sign-ins. A billing email cannot restore access.</p>
    <form id="register"><label>New username<input name="username" autocomplete="username" required minlength="3" maxlength="32" placeholder="3–32 letters, numbers, hyphens or underscores"></label>
    <button class="primary">Create account with passkey</button></form><small>Keep this page open while signing in. Unsaved drafts are lost on refresh. Sessions last up to 14 days.</small>`:
    `<div class="row"><h2>${escape(me.username)}</h2><button data-act="logout">Sign out</button></div>
      <p>${account.active?`Your ${escape(account.plan)} subscription is active. ${account.used} / ${account.quota} attempts used today.`:
        account.status==='none'?'No subscription yet. Save a request above to see the payment options.':'Subscription status · '+escape(account.status)}</p>
      ${account.portal?'<button data-act="portal">Manage billing or cancel</button>':''}
      <button data-act="refresh">Refresh account</button>`
  $('#reports').hidden=!me
  $('#list').innerHTML=items.map(item=>{
    const r=item.report,studio=item.plan==='studio'
    const canPay=item.status==='waiting'&&!account.active&&['none','expired','canceled','failed','pending'].includes(account.status)&&
      (!account.plan||account.status!=='pending'||account.plan===item.plan)&&account.billing!=='off'
    return `<article class="card"><div class="row"><strong>${escape(item.status.toUpperCase())}</strong><button data-remove="${escape(item.id)}">Delete</button></div>
      <h3>${escape(item.question)}</h3><small>Available until ${escape(new Date(item.expires*1000).toLocaleDateString('en-US'))}</small>
      ${canPay?`<form id="checkout" data-plan="${item.plan}"><label class="accept"><input type="checkbox" required><span>I agree to subscribe to ${studio?'Studio at US$1,490':'Team at US$199'} every month for one account. ${studio?240:24} AI attempts per UTC day. Billed by boardx.us via Stripe. Renews automatically until cancelled. Cancel in the billing portal to stop renewal at the end of the period.</span></label>
        <button class="quiet">Continue to Stripe →</button><p>After checkout, Stripe may show the Chinese account page. Return to this page and refresh to view your brief. If you already paid, do not pay again.</p></form>`:''}
      ${r?`<p>AI recommendations · Verify claims before acting.</p>${[['position','Decision'],['workflow','Workflow'],['experiment','Two-week trial'],['pivot','When to change course']].map(([key,title])=>`<h3>${title}</h3><p>${escape(r.strategy[key])}</p>`).join('')}${evidence(r.matches)}<button data-download="${escape(item.id)}">Download brief</button>`:
        `<p>${item.status==='failed'?'Generation stopped. Review your allowance and submit a new request if needed.':item.status==='waiting'?'Waiting for an active subscription. Refresh after payment.':'Generation is queued or running. You can close this page.'}</p>`}
    </article>`
  }).join('')||'<p>Saved requests will appear here.</p>'
}
async function refresh(){
  clearTimeout(poll)
  const seq=++revision
  const next=await api('account')
  const rows=next.user?(await api('briefs')).items:[]
  if(seq!==revision)return
  if(account?.user&&account.user.username!==next.user?.username){draft=quote=null;form.reset()}
  account=next;items=rows;accountPanel()
  if(pending()&&items.some(m=>m.status!=='waiting'||account.active))poll=setTimeout(()=>{if(!busy)run(async()=>{await refresh();display()})},20000)
}
async function passkey(login,username){
  if(!window.PublicKeyCredential?.parseCreationOptionsFromJSON)throw Error('Please use a recent browser with passkey support.')
  const base=login?'auth/login':'auth/register'
  const options=await api(base+'/options',login?{}:{username})
  const credential=login?await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(options)}):
    await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(options)})
  if(!credential)throw Error('Passkey verification did not complete.')
  await api(base+'/verify',{credential:credential.toJSON()})
  await refresh();display();go(quote?'#preview':'#account')
}
async function stripe(kind,data){
  const url=new URL((await api('billing/'+kind,data)).url)
  const payment=url.origin==='https://buy.stripe.com'&&url.searchParams.getAll('client_reference_id').length===1&&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(url.searchParams.get('client_reference_id'))
  if(url.username||url.password||!(kind==='portal'?url.origin==='https://billing.stripe.com':
    payment||url.origin==='https://checkout.stripe.com'))throw Error('Unexpected payment address.')
  location.assign(url.href)
}
async function run(operation){
  if(busy)return
  busy=true;status('')
  const controls=[...document.querySelectorAll('button')]
  controls.forEach(e=>e.disabled=true)
  try{await operation()}catch(e){
    status(e.name==='NotAllowedError'?'Passkey verification was cancelled or timed out.':e.message)
    if(e.message.includes('sign in again')){items=[];account=null;draft=quote=null;accountPanel();display()}
  }finally{busy=false;controls.forEach(e=>e.disabled=false);if(routePending)route()}
}
form.oninput=()=>{draft=quote=null;display()}
document.addEventListener('submit',e=>{
  e.preventDefault()
  const target=e.target,values=new FormData(target)
  run(async()=>{
    if(target===form){
      const input={...Object.fromEntries(values),source,days:Number(values.get('days')),volume:Number(values.get('volume')),
        locale:'en',campaign:referral?'invited':'organic',referral}
      draft=input;quote=null;display()
      const result=await api('briefs/preview',input)
      if(draft!==input)return
      quote=result;display();if(innerWidth<761)go('#preview')
    }else if(target.id==='register')await passkey(false,values.get('username').trim())
    else if(target.id==='save'&&draft&&quote&&target.querySelector('input').checked){
      await api('briefs',{...draft,consent:true});draft=quote=null;display();await refresh();go('#reports')
    }else if(target.id==='checkout'&&target.querySelector('input').checked){
      target.querySelector('input').checked=false
      await stripe('checkout',{plan:target.dataset.plan,consent:true})
    }
  })
})
document.addEventListener('click',e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  if(btn.dataset.topic)return choose(btn.dataset.topic)
  if(btn.id==='account-link'||btn.dataset.act==='sign')return go('#account')
  if(btn.dataset.act==='inbox')return go('#reports')
  if(btn.id==='refresh'||btn.dataset.act==='refresh')return run(async()=>{await refresh();display()})
  if(btn.dataset.act==='login')return run(()=>passkey(true))
  if(btn.dataset.act==='logout')return run(async()=>{
    await api('auth/logout',{});items=[];account=null;accountPanel();chooseAfterLogout();await refresh()
  })
  if(btn.dataset.act==='portal')return run(()=>stripe('portal',{}))
  if(btn.dataset.remove&&confirm('Delete this brief? This cannot be undone. This does not cancel a subscription.'))return run(async()=>{
    await api('briefs',{id:btn.dataset.remove},'DELETE');await refresh();display()
  })
  if(btn.dataset.download){
    const item=items.find(i=>i.id===btn.dataset.download)
    if(!item?.report)return
    const text=[item.question,...Object.values(item.report.strategy),...item.report.matches.map(m=>[m.name,m.summary,m.reason,m.checked,m.source].join('\n'))].join('\n\n')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='Global-Startup-brief.txt';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  }
})
function chooseAfterLogout(){draft=quote=null;form.reset();$('#question').value=topics[source][1];display()}
window.addEventListener('hashchange',route)
route()
run(async()=>{await refresh();display()})
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
