import {proofText} from './brief-provenance.js'
import {takeSelection,sameSelection,supported,checkoutLanguage,confirmedSave,validTerms,activePlan,consistentOffer,waitText,pollDelay} from './handoff.js'
const $=selector=>document.querySelector(selector)
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
import {briefExample,trialValue} from './brief-example.js'
import {trialPrompt,trialDraft} from './trial-prompts.js'
const topics={
  trial:['Trial conversion',trialPrompt('review',false)],
  'support-tickets':['YC · Support tickets','Compare YC 2024 AI tools for triaging customer support tickets and routing exceptions to a human agent.'],
  'user-simulation':['Speedrun · User simulation','Compare a16z Speedrun tools that simulate how users will react to a redesigned interface before launch.'],
  'knowledge-retrieval':['Speedrun · Internal search','Compare a16z Speedrun tools that answer questions from internal company documents and cite the original sources.'],
  invoice:['YC · Invoices','Compare YC 2025 invoice processing tools for our accounts payable team. Which vendor controls should we test before approving an invoice?'],
  'industrial-quotes':['Speedrun · Quoting','Compare a16z Speedrun AI companies for industrial RFQ quoting, with sales review before sending quotes.'],
  research:['Startup databases','Our investment team needs to compare startup discovery tools. How should we test coverage and the sources behind each funding round?'],
  refunds:['Refunds','Which Shopify refund tools should we test for cumulative approval limits when a human and an AI agent both process returns?'],
  coding:['Code review','How should we test AI code review tools on GitLab for missed rules, false positives across directories, and repeat comments after fixes?'],
  contracts:['Contracts','Which contract review tools can help our legal team check for missing clauses using our own playbook?'],
  market:['Competitors','Our product team needs competitor monitoring. How do we tell similar-looking products from alternatives that buyers actually consider?']
}
let returning=false,checks=0
let source='research',referral=null,routePending=false,fromGuide=false,shortlist
function route(reused=null){
  if(busy){routePending=true;return}
  routePending=false
  const [slug,token]=location.hash.slice(1).split('/')
  returning=slug==='return'
  if(slug==='trial'&&token){
    const preset=trialDraft(location.hash,false)
    referral=null;fromGuide=false
    form.reset()
    choose('trial')
    form.elements.namedItem('volume').value=String(preset?.volume??1)
    form.elements.namedItem('role').value='founder'
    $('#question').value=preset?.question||''
    return
  }
  if(slug==='account'){
    if(!$('#question').value)choose('research',true)
    go('#account')
    return
  }
  if(returning||slug==='cancel'){
    checks=0
    choose('research',true)
    return
  }
  if(slug==='selected'){
    shortlist=reused?.selection?reused:takeSelection(true)
    if(reused?.selection)form.reset()
    source='shortlist';draft=quote=referral=null;fromGuide=false
    $('#choices').innerHTML=shortlist?`<div data-selected><h3>Only these three companies</h3>
      <p>${shortlist.names.map(escape).join(' · ')}</p>
      <p>Add your workflow and acceptance criteria. If a source is missing, we will stop before quoting.</p>
      <a href="/venturescope/match?lang=en">Change selection →</a></div>`:
      '<p>This list has expired or was already opened. <a href="/venturescope/match?lang=en">Choose three companies again →</a> · <a href="#research">Start without a list</a></p>'
    $('#question').value=shortlist?.question??''
    form.querySelector('[type=submit]').hidden=!shortlist
    display()
    return
  }
  fromGuide=['coding','market'].includes(slug)&&token==='guide'?slug:false
  referral=/^[a-f0-9]{24}$/.test(token||'')?token:null
  const volume=/^v([1-9]\d{0,2})$/.exec(token||'')
  if(volume&&Number(volume[1])<=240&&Object.hasOwn(topics,slug)){
    choose(slug,true)
    form.elements.namedItem('volume').value=volume[1]
    return
  }
  choose(Object.hasOwn(topics,slug)?slug:'research')
}
const money=n=>Number(n).toLocaleString('en-US')
const form=$('#request')
let draft,quote,account,items=[],busy=false,poll,revision=0,inboxIssue=''
class InboxUnavailable extends Error {}
const status=text=>$('#status').textContent=text
const go=el=>$(el).scrollIntoView({block:'start'})
const pending=()=>items.some(b=>['waiting','queued','running'].includes(b.status))
async function api(path,body,method=body?'POST':'GET'){
  const res=await fetch('/venturescope/api/'+path,{method,cache:'no-store',credentials:'same-origin',redirect:'error',
    headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined})
  // An expired session may return a non-JSON error page. Keep its status so
  // the inbox never mistakes an authorization failure for temporary downtime.
  const data=res.ok?await res.json():await res.json().catch(()=>({}))
  if(!res.ok)throw Object.assign(Error((data?.error&&/^[a-z]/i.test(data.error)&&!/[一-龥]/.test(data.error))?data.error:({
    401:'Please sign in again.',403:'Please open this page at global-startup.org.',409:'Your account or order changed. Refresh your inbox before trying again.',
    429:'Please wait one minute before retrying.',503:'The service is temporarily unavailable. Please try again later.'
  }[res.status]||'Check your details and try again. For registration, choose a unique username.')),{status:res.status})
  return data
}
function evidence(rows){
  return rows.map(m=>{
    const link=/^https:\/\//.test(m.source)?`<a href="${escape(m.source)}" target="_blank" rel="noopener noreferrer">Source ↗</a>`:''
    const docs=/^https:\/\//.test(m.documentation)?`<a href="${escape(m.documentation)}" target="_blank" rel="noopener noreferrer">Product evidence ↗</a>`:''
    return `<article><div class="row"><h3>${escape(m.name)}</h3>${docs?link.replace('Source ↗','Cohort ↗'):link}</div><p>${escape(m.summary)}</p>${docs}
      <p>${escape(m.reason)}</p><small>Checked ${escape(m.checked)}</small></article>`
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
  const subscription=activePlan(account,true)
  const name=quote.plan==='studio'?'Studio':'Team'
  card.innerHTML=`<div class="eyebrow">Your shortlist</div>${subscription?`<p data-active-plan>${escape(subscription.text)}</p>`:''}${account?.active&&account?.plan==='team'&&(quote.plan==='studio'||subscription?.remaining===0)?`<p><small>Need 240 daily attempts for batch diligence? Open <a href="#account">Account &amp; Billing</a> to upgrade from Team to Studio (US$1,490/mo) in Stripe.</small></p>`:''}<h2>${subscription?'Usage estimate':'Recommended'} · ${name} $${money(quote.usd)}/mo</h2><p>${escape(quote.reason)} ${quote.quota} AI attempts per UTC day.</p>${evidence(quote.examples)}
    <p data-trial-limits>One account. Up to ${quote.quota} attempts per day, including retries. Resets at 00:00 UTC. ${subscription?'This is the public price for comparison.':'Renews monthly until cancelled.'}</p>
    ${trialValue(quote,true)}
    ${quote.focus?`<h3>What to test first</h3><p>${escape(quote.focus)}</p>`:''}
    ${quote.discovery?'<p>These are examples of three research methods. Compare what each can tell you with what users actually do.</p>':''}
    ${briefExample(true,quote.examples)}
    ${shortlist||quote.examples.some(c=>c.documentation)?'<p>While your delivered brief is available, recheck its three companies on demand at no extra cost. Software updates cover select companies.</p>':''}
    <p><button type="button" class="quiet" data-act="memo">Copy budget approval memo (Slack / Email)</button></p>
    <a href="/venturescope/pilot?lang=en" target="_blank" rel="noopener noreferrer">Compare results of a pilot ↗</a>
    ${inboxIssue?'<button data-act="sign">Check account and saved briefs</button>':
      account?.billing==='off'?'<p>Preview only. Saving and subscriptions are unavailable.</p>':
      !account?.user?'<button data-act="sign" class="primary">Sign in or register to save →</button>':
      pending()?'<button data-act="inbox">Check your saved request</button>':
      `<form id="save"><label class="accept"><input type="checkbox" required><span>Save this question, ${shortlist||quote.examples.some(c=>c.documentation)?'three companies and a copy of their evidence, ':''}purchase needs, referral if present, delivery status and report in Cloudflare D1 for 30 days. Use Workers AI to generate one report when my subscription is active, including up to three attempts from my daily allowance. I can delete it at any time.</span></label><button class="primary">${account.active?subscription?.remaining===0?'Save and wait for quota':'Generate with my plan':'Save request and view checkout →'}</button></form>`}
      <small>${account?.active?'No additional payment is needed. Your brief will run when your subscription is active and quota is available. Sign in with this account to collect it.':'Saving does not start a subscription. Price and payment require a separate confirmation.'}</small>`
}
function choose(key,keepRoute=false){
  if(!Object.hasOwn(topics,key))return
  shortlist=null
  form.querySelector('[type=submit]').hidden=false
  source=key
  if(key!==fromGuide)fromGuide=false
  const hash='#'+key+(referral?'/'+referral:fromGuide?'/guide':'')
  if(!keepRoute&&location.hash!==hash)history.replaceState(null,'',hash)
  $('#question').value=fromGuide==='market'?
    'Which competitor monitoring tools can our product team use to find comparable vendors for the same buyer and workflow before checking their original pricing pages?':topics[key][1]
  $('#choices').innerHTML=Object.entries(topics).map(([id,[name]])=>`<button type="button" data-topic="${id}" aria-pressed="${id===key}">${name}</button>`).join('')
  draft=quote=null;display()
}
function accountPanel(){
  if(inboxIssue){
    const signed=inboxIssue==='briefs'
    $('#account-link').textContent='Account'
    $('#reports').hidden=true
    $('#list').replaceChildren()
    $('#account').innerHTML=`<h2>${signed?'You’re signed in':'Account check unavailable'}</h2>
      <p role="alert">${signed?'We couldn’t load your saved briefs.':'We couldn’t verify your account.'} If you already paid, do not pay again. Retry to check your account and load your briefs.</p>
      <button class="primary" data-inbox-retry>Retry loading briefs</button>
      ${signed?'<button data-act="logout">Sign out</button>':''}`
    return
  }
  const me=account?.user
  $('#account-link').textContent=me?'My account':'Sign in'
  $('#account').innerHTML=!me?`<div class="row"><h2>Access your briefs</h2><button class="quiet" data-act="login">Sign in with a passkey</button></div>
    <p>New here? Choose a unique username and save your passkey on this device or in your password manager. Keep it available for future sign-ins. A billing email cannot restore access.</p>
    <form id="register"><label>New username<input name="username" autocomplete="username" required minlength="2" maxlength="32" placeholder="2–32 letters, numbers, hyphens or underscores"></label>
    <button class="primary">Create account with passkey</button></form><small>Keep this page open while signing in. Unsaved drafts are lost on refresh. Sessions last up to 14 days.</small>`:
    `<div class="row"><h2>${escape(me.username)}</h2><button data-act="logout">Sign out</button></div>
      <p>${account.active?`Your ${escape(account.plan)} subscription is active. ${account.used} / ${account.quota} attempts used today.`:
        account.status==='none'?'No subscription yet. Save a request above to see the payment options.':'Subscription status · '+escape(account.status)}</p>
      ${account.portal?'<button data-act="portal">Manage billing or cancel</button>':''}
      <button data-act="refresh">Refresh account</button>`
  if(returning||location.hash==='#cancel'){
    const note=document.createElement('p')
    note.setAttribute('role','status')
    note.dataset.checkoutReturn=''
    note.textContent=!me?'Sign in with the passkey used at checkout to see your subscription and saved requests.':
      account.active?'Subscription confirmed. Your saved requests and delivery status appear below.':
      !returning?'Checkout closed. Check your subscription status before continuing.':
      ['none','pending','processing','incomplete'].includes(account.status)?
        (checks>=12?'Payment is still unconfirmed. Use Refresh account to check again. Please do not pay twice.':
          'Checking with Stripe. Please do not pay again. Your saved request will start when your subscription is confirmed.'):
        'We could not confirm an active subscription. Check your billing status before continuing.'
    $('#account').prepend(note)
  }
  $('#reports').hidden=!me
  $('#list').innerHTML=items.map(item=>{
    const r=item.report,studio=item.plan==='studio',wait=waitText(item,true)
    const canPay=!returning&&validTerms(item)&&item.status==='waiting'&&!account.active&&['none','expired','canceled','failed','pending'].includes(account.status)&&
      (!account.plan||account.status!=='pending'||account.plan===item.plan)&&account.billing!=='off'
    return `<article class="card"><div class="row"><strong>${escape(item.status.toUpperCase())}</strong><button data-remove="${escape(item.id)}">Delete</button></div>
      <h3>${escape(item.question)}</h3><small>Available until ${escape(new Date(item.expires*1000).toLocaleDateString('en-US'))}</small>
      ${validTerms(item)?`<div data-brief-receipt>
        ${item.receipt.names?`<p>Saved companies · ${item.receipt.names.map(escape).join(' · ')}<br>Directory version · ${escape(item.receipt.revision)}</p>`:''}
        <p>You requested ${escape(item.receipt.volume)} analyses per day. We recommend ${studio?'Studio':'Team'} at US$${money(item.receipt.usd)} per month for up to ${escape(item.receipt.quota)} attempts per UTC day.${returning||account.active?'':' To change your request, delete it and preview again.'}</p>
        <p>One account. Retries count toward the limit. Resets at 00:00 UTC. Renews monthly until cancelled.</p>
      </div>`:item.status==='waiting'?'<p>We could not verify your quote. Refresh your account before paying.</p>':''}
      ${canPay?`<form id="checkout" data-plan="${item.plan}"><label class="accept"><input type="checkbox" required><span>I agree to subscribe to ${studio?'Studio at US$1,490':'Team at US$199'} every month for one account. ${studio?240:24} AI attempts per UTC day. Billed by boardx.us via Stripe. Renews automatically until cancelled. Cancel in the billing portal to stop renewal at the end of the period.</span></label>
        <p>Use your own email at Stripe checkout. We keep it in Cloudflare D1 for payment confirmations and brief links during your subscription. Sign in with this same passkey account to get your report.</p>
        <button class="quiet">Continue to Stripe →</button><p>After checkout, check your saved request here. On the Chinese account page, choose “View my briefs in English”. If you already paid, do not pay again.</p></form>`:''}
      ${r?`<p>AI recommendations · Verify claims before acting.</p><div data-brief-proof><h3>Source dates</h3>${proofText(r,true).map(line=>`<p>${escape(line)}</p>`).join('')}</div>${[['position','Decision'],['workflow','Workflow'],['experiment','Two-week trial'],['pivot','When to change course']].map(([key,title])=>`<h3>${title}</h3><p>${escape(r.strategy[key])}</p>`).join('')}${evidence(r.matches)}
      ${r.trial?`<h3>Trial worksheet</h3><p>${escape(r.trial.decision)}</p><p>${escape(r.trial.experiment)}</p><p>${escape(r.trial.metric)}</p>
        <button type="button" data-trial-cohort="${escape(item.id)}">Download two-group worksheet · CSV</button>
        <small>Use this sheet locally for the control and variant. The separate company worksheet compares research methods.</small>`:''}
      ${r.revision?`<p>Selected list version · ${escape(r.revision)}</p>`:''}
      <button data-download="${escape(item.id)}">Download brief</button> <button data-trial="${escape(item.id)}">${r.trial?'Three-company worksheet':'Two-week trial worksheet'} · CSV</button>
      ${item.reviewedFrom&&r.revision?`<button type="button" data-recheck="${escape(item.id)}">Recheck these three</button>`:''}
      ${r.matches.length===3?`<button type="button" data-review="${escape(item.id)}">${item.outcome?'Review trial · Feedback saved':'Review trial &amp; give feedback'}</button>`:''}`:
        wait?`<p data-brief-wait role="status">${escape(wait)}</p>`:
        item.status==='failed'?'<p>Automatic retries have stopped. Check your plan and quota. Already paid? <a href="mailto:support@global-startup.org">Contact support</a> before submitting again. No new subscription is needed.</p>':
        item.status==='waiting'&&!validTerms(item)?'':
        `<p>${item.status==='waiting'?(account.active?'Your subscription is active. Waiting for the next cloud run.':returning?'You can close this page and sign back in later.':'Waiting for an active subscription. Refresh after payment.'):'Generation is queued or running. You can close this page.'}</p>`}
    </article>`
  }).join('')||'<p>Saved requests will appear here.</p>'
}
async function refresh(){
  clearTimeout(poll)
  const seq=++revision
  let next,rows
  try{
    next=await api('account')
    if(seq!==revision)return
    if(account?.user&&account.user.id!==next.user?.id){
      items=[];account=null;chooseAfterLogout();accountPanel()
    }
    rows=next.user?(await api('briefs')).items:[]
    if(!Array.isArray(rows))throw Error('Invalid inbox')
  }catch(error){
    if(seq!==revision)return
    // An unreadable inbox cannot establish that there are no pending requests.
    // Drop stale controls and let the user retry reads without repeating a save.
    if(error.status===401||error.status===403)
      throw Object.assign(Error('Please sign in again.'),{status:error.status})
    items=[]
    if(next)account=next
    inboxIssue=next?.user?'briefs':'account'
    accountPanel()
    display()
    throw new InboxUnavailable()
  }
  if(seq!==revision)return
  inboxIssue=''
  account=next;items=rows;accountPanel()
  const confirming=returning&&next.user&&!next.active&&next.billing!=='off'&&['none','pending','processing','incomplete'].includes(next.status)
  const generating=items.some(m=>['queued','running'].includes(m.status)||m.status==='waiting'&&next.active)
  if(confirming?checks<12:generating)poll=setTimeout(function tick(){
    if(busy||document.querySelector('.pt-dialog[open],.rc-dialog[open]')){poll=setTimeout(tick,2000);return}
    if(confirming)checks++
    run(async()=>{await refresh();display()})
  },confirming?(checks<5?3500:10000):pollDelay(items,20000))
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
  if(kind==='checkout')checkoutLanguage(true)
  location.assign(url.href)
}
async function run(operation){
  if(busy)return
  busy=true;status('')
  const controls=[...document.querySelectorAll('button')]
  controls.forEach(e=>e.disabled=true)
  try{await operation()}catch(e){
    if(e instanceof InboxUnavailable){
      go('#account')
      $('[data-inbox-retry]').focus({preventScroll:true})
      return
    }
    status(e.name==='NotAllowedError'?'Passkey verification was cancelled or timed out.':e.message)
    if(!account&&!$('#account').children.length)$('#account').innerHTML='<button data-act="refresh">Retry account check</button>'
    if(e.status===401||e.message.includes('sign in again')){
      items=[];account=null;inboxIssue='';chooseAfterLogout();accountPanel()
    }
  }finally{busy=false;controls.forEach(e=>e.disabled=false);if(routePending)route()}
}
// A lost response is not a safe reason to resubmit a billable request.
// Read the inbox once. Never infer an order from the question or URL.
async function saveRequest(target){
  const owner=account?.user?.id
  if(!owner||pending()||inboxIssue)return
  const saved=draft,terms=quote
  target.querySelector('input').checked=false
  let receipt,uncertain=false
  try{
    receipt=await api('briefs',{...saved,consent:true})
  }catch(error){
    if(error.status&&error.status<500&&error.status!==409)throw error
    uncertain=true
  }
  if(draft===saved){
    draft=quote=null
    if(shortlist)choose('research')
    display()
  }
  try{await refresh()}catch(error){
    if(error instanceof InboxUnavailable||error.status===401||error.status===403)throw error
    go('#status')
    throw Error('Could not check your saved requests. Refresh your account before trying again.')
  }
  display()
  if(owner!==account?.user?.id){
    go('#account');throw Error('Account changed. Sign in to the original account to check saved requests.')
  }
  if(uncertain||!confirmedSave(items,receipt?.id,saved,terms)){
    status('Save could not be confirmed. Review your saved requests before trying again. Nothing was resubmitted.')
    go('#status')
  }else go('#reports')
}
form.oninput=()=>{draft=quote=null;display()}
document.addEventListener('submit',e=>{
  e.preventDefault()
  const target=e.target,values=new FormData(target)
  run(async()=>{
    if(target===form){
      if(source==='shortlist'&&!shortlist)throw Error('Choose three companies again.')
      const input={...Object.fromEntries(values),source:fromGuide?'guide-'+fromGuide:source,days:Number(values.get('days')),volume:Number(values.get('volume')),
        locale:'en',campaign:referral?'invited':'organic',referral,selection:shortlist?.selection}
      draft=input;quote=null;display()
      let result
      try{result=await api('briefs/preview',input)}
      catch(error){
        if(draft!==input)return
        const reason=error.status===422?'We could not verify three sources. Check the task and any cohort restrictions.':
          error.status===429?'Preview requests are limited. Try again in one minute.':
          error.status===403?'Open the request form at global-startup.org and check your session.':
          'The preview is unavailable. Please check your connection before trying again.'
        $('#preview').innerHTML='<h2>Preview paused</h2><p>'+reason+'</p><p>Your question is still in this tab. Nothing was saved or charged.</p><button type="button" data-act="edit">Review your question</button>'
        go('#preview')
        return
      }
      if(draft!==input)return
      if(!consistentOffer(result,input.volume))throw Error('The quote does not match the requested volume. Check the daily volume and preview again before saving.')
      if(!supported(result?.examples))throw Error('We could not verify three independent sources. Please try a narrower task.')
      if(shortlist&&!sameSelection(shortlist,result))throw Error('The evidence does not match your list. Please choose the companies again.')
      quote=result;display();if(innerWidth<761)go('#preview')
    }else if(target.id==='register')await passkey(false,values.get('username').trim())
    else if(target.id==='save'&&draft&&quote&&target.querySelector('input').checked){
      await saveRequest(target)
    }else if(!inboxIssue&&target.id==='checkout'&&target.querySelector('input').checked){
      target.querySelector('input').checked=false
      await stripe('checkout',{plan:target.dataset.plan,consent:true})
    }
  })
})
document.addEventListener('click',e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  if(btn.dataset.topic&&!busy)return choose(btn.dataset.topic)
  if(btn.id==='account-link'||btn.dataset.act==='sign')return go('#account')
  if(btn.dataset.act==='edit')return $('#question').focus()
  if(btn.dataset.act==='memo'&&quote){
    const name=quote.plan==='studio'?'Studio':'Team'
    const memo=[
      `[AI Vendor Evaluation & 14-Day Pilot Approval Request — Global Startup]`,
      `1. Workflow Decision: ${draft?.question||$('#question').value.trim()}`,
      `2. Three Primary-Sourced Candidates:`,
      ...quote.examples.map((m,i)=>`   ${i+1}) ${m.name} — ${m.source}`),
      `3. Budget & Terms: Global Startup ${name} · US$${money(quote.usd)}/month (${quote.quota} daily AI attempts, month-to-month via Stripe, no annual lock-in, cancel anytime in Billing Portal).`,
      `4. Deliverables & Payback: Cloud Workers AI 30-day decision brief + 2-week blind pilot CSV scorecard + on-demand 3-vendor source rechecks. Pays back in <2 hours of saved screening time.`,
      `5. Free Preview URL: https://global-startup.org/venturescope/buyer`
    ].join('\n')
    navigator.clipboard?.writeText(memo).then(()=>{btn.textContent='Approval memo copied!';status('Budget approval memo copied to clipboard.')}).catch(()=>status('Clipboard unavailable; copy the shortlist directly.'))
    return
  }
  if(btn.dataset.act==='inbox')return go('#reports')
  if(btn.hasAttribute('data-inbox-retry'))return run(async()=>{
    await refresh()
    display()
    const destination=!account?.user?'#account':quote&&!items.length?'#preview':'#reports'
    go(destination)
    const heading=$(destination+' h2')
    heading.tabIndex=-1
    heading.focus({preventScroll:true})
  })
  if(btn.id==='refresh'||btn.dataset.act==='refresh')return run(async()=>{await refresh();display()})
  if(btn.dataset.act==='login')return run(()=>passkey(true))
  if(btn.dataset.act==='logout')return run(async()=>{
    await api('auth/logout',{});items=[];account=null;inboxIssue='';accountPanel();chooseAfterLogout();await refresh()
  })
  if(btn.dataset.act==='portal')return run(()=>stripe('portal',{}))
  if(btn.dataset.remove&&confirm('Delete this brief? This cannot be undone. This does not cancel a subscription.'))return run(async()=>{
    await api('briefs',{id:btn.dataset.remove},'DELETE');await refresh();display()
  })
  if(btn.dataset.recheck)return run(async()=>{
    const item=items.find(i=>i.id===btn.dataset.recheck)
    const {openCheck}=await import('./recheck.js')
    if(item&&items.includes(item))openCheck(btn,item,true,api,selected=>{
      if(!items.includes(item)||busy)return
      window.history.replaceState(null,'','#selected')
      route(selected)
      $('#question').focus()
    })
  })
  if(btn.dataset.review)return run(async()=>{
    const item=items.find(i=>i.id===btn.dataset.review)
    const {showReview}=await import('./pilot.js')
    if(item&&items.includes(item))await showReview(btn,item,true,api)
  })
  if(btn.dataset.trial||btn.dataset.trialCohort)return run(async()=>{
    const item=items.find(i=>i.id===(btn.dataset.trialCohort||btn.dataset.trial))
    const {downloadTrial}=await import('./trial.js')
    if(!item||!items.includes(item)||!downloadTrial(item,true,!!btn.dataset.trialCohort))throw Error('The worksheet is unavailable. Please refresh your inbox.')
  })
  if(btn.dataset.download){
    const item=items.find(i=>i.id===btn.dataset.download)
    if(!item?.report)return
    const trial=item.report.trial
    const text=[item.question,...proofText(item.report,true),...Object.values(item.report.strategy),...(trial?['Trial worksheet',trial.decision,trial.experiment,trial.metric]:[]),...item.report.matches.map(m=>[m.name,m.summary,m.reason,m.checked,m.source,m.documentation].filter(Boolean).join('\n'))].join('\n\n')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='Global-Startup-brief.txt';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  }
})
function chooseAfterLogout(){
  draft=quote=referral=null
  form.reset()
  choose(source==='shortlist'?'research':source,['#account','#return','#cancel'].includes(location.hash))
}
window.addEventListener('hashchange',()=>route())
route()
run(async()=>{
  await refresh();display()
  if(returning||location.hash==='#cancel'||location.hash==='#account')go('#account')
})
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
