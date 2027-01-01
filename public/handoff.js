// One same-tab transfer. No company identifiers, names or questions in URLs.
const key='gs.shortlist.once'
function valid(data){
  const {names,ids,revision}=data||{}
  return typeof revision==='string'&&/^[-\w.:]{1,80}$/.test(revision)&&
    Array.isArray(ids)&&ids.length===3&&new Set(ids).size===3&&ids.every(id=>typeof id==='string'&&/^[-\w:]{1,80}$/.test(id))&&
    Array.isArray(names)&&names.length===3&&names.every(n=>typeof n==='string'&&n.trim()&&n.length<=240)
}
export function handoff(selected,english,revision){
  const data={revision,english,at:Date.now(),ids:selected.map(c=>c.id),names:selected.map(c=>c.name)}
  if(!valid(data))throw Error('Invalid selection')
  sessionStorage.setItem(key,JSON.stringify(data))
  try{location.assign(english?'/venturescope/buyer#selected':'/#briefs/selected')}
  catch(e){sessionStorage.removeItem(key);throw e}
}
export function takeSelection(english){
  try{
    const value=sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    const data=JSON.parse(value)
    if(!valid(data)||data.english!==english||!Number.isSafeInteger(data.at)||Date.now()-data.at>300000||data.at>Date.now())return null
    const {ids,names,revision}=data
    const coding=['coderabbit','codeant-ai','greptile'].every(id=>ids.includes(id))
    const question=english?
      (coding?'How should we compare code review tools for missed pull request rules and false positives across directories?':'Which of these companies can meet our requirements? Compare their scope and design a two-week trial with clear acceptance tests.'):
      (coding?'如何比较三款代码审查工具在合并请求中检查目录规则的能力，并验证漏报和误报？':'哪家公司更适合我们的业务需求？请比较各自的适用范围，并设计两周试用方案和验收标准。')
    return {names,selection:{revision,ids},question}
  }catch{return null}
}
export function sameSelection(saved,result){
  const {selection,names}=saved
  return result?.selection?.revision===selection.revision&&result.selection.ids?.length===3&&
    result?.examples?.length===3&&selection.ids.every((id,i)=>result.selection.ids[i]===id&&
      result.examples[i]?.name===names[i]&&result.examples[i].summary?.trim()&&/^https:\/\/[^/\s]+/.test(result.examples[i].source))
}

// This is a display guard. Authentication, price and entitlement stay server-side.
export function validTerms(item){
  const r=item?.receipt
  if(!Number.isInteger(r?.volume)||r.volume<1||r.volume>240)return false
  return r.volume<=24?item.plan==='team'&&r.usd===199&&r.quota===24
    :item.plan==='studio'&&r.usd===1490&&r.quota===240
}

// A public recommendation is based on requested volume. The signed-in plan
// independently determines which allowance the Worker will use.
export function activePlan(account,en=false){
  if(!account?.user||!account.active||account.billing==='off')return null
  const t=(zh,english)=>en?english:zh
  const {plan,quota,used,cancelAtEnd}=account
  const name=plan==='team'?'Team':plan==='studio'?'Studio':''
  if(!name||quota!==(plan==='team'?24:240)||!Number.isSafeInteger(used)||used<0){
    return {remaining:null,text:t('已有有效订阅。暂时无法核对剩余额度，请先刷新账户。','Your subscription is active. Refresh your account to verify the remaining allowance.')}
  }
  const remaining=Math.max(0,quota-used)
  const balance=t(`当前使用 ${name}，今天还可尝试 ${remaining} / ${quota} 次。重试计入额度，每天 UTC 00:00 重置。`,
    `Current plan: ${name}. ${remaining} of ${quota} attempts left today. Retries count. Resets at 00:00 UTC.`)
  const terms=t('保存不会更换套餐或产生新订阅。','Saving keeps your current plan and creates no new subscription.')
  const renewal=cancelAtEnd?t('已取消自动续费。','Automatic renewal is off.'):''
  const blocked=remaining===0?t('今日额度已用完。可先保存排队，额度恢复且订阅有效时再处理。','No attempts remain. Save to queue this brief for processing when quota resets if your subscription is still active.'):''
  return {remaining,text:[balance,renewal,blocked,terms].filter(Boolean).join(en?' ':'')}
}

export function consistentOffer(offer,volume){
  return validTerms({plan:offer?.plan,receipt:{volume,usd:offer?.usd,quota:offer?.quota}})
}

function waitMillis(item,now){
  const wait=item?.wait
  if(item?.status!=='queued'||!['retry','allowance'].includes(wait?.kind)||!Number.isSafeInteger(wait.until))return 0
  const span=wait.until*1000-now
  return span>0&&span<=86400000?span:0
}
export function waitText(item,en=false,now=Date.now()){
  if(!waitMillis(item,now))return ''
  const {kind,until}=item.wait
  const stamp=new Date(until*1000).toISOString().slice(0,19).replace('T',' ')+' UTC'
  if(Number.isSafeInteger(item.expires)&&item.expires<=until){
    return en?'This request expires before the next attempt. Check its status with support before submitting again.':
      '这份需求会在下次尝试前到期。请先联系支持核对状态，避免重复提交。'
  }
  if(kind==='allowance')return en?
    `Daily allowance used. Earliest next attempt: ${stamp}, subject to an active subscription. Your request is saved. No need to resubmit or pay again.`:
    `今日额度已用完。最早从 ${stamp} 起，订阅仍有效时可继续处理。需求已保存，无需重复提交或付款。`
  return en?`Generation paused. The next automatic retry is scheduled no earlier than ${stamp}. You can close this page. No need to resubmit.`:
    `本次生成暂未成功，系统最早从 ${stamp} 起自动重试。可以关闭页面，无需重新提交。`
}

// Retain the usual poll interval for active work. A deferred job cannot
// progress until its next eligible time, so avoid polling during that wait.
export function pollDelay(items,base,now=Date.now()){
  const active=items.filter(i=>['waiting','queued','running'].includes(i.status))
  if(!active.length)return base
  return Math.max(base,Math.min(...active.map(i=>waitMillis(i,now))))
}

// Only the signed-in account's list may confirm a save. Two requests can
// have identical text, so a matching question alone is never enough.
export function confirmedSave(items,id,request,offer){
  if(!Array.isArray(items)||!id||typeof id!=='string'||!request||!offer)return false
  const rows=items.filter(i=>i?.id===id)
  if(rows.length!==1)return false
  const [item]=rows
  if(item.plan!==offer.plan||item.locale!==(request.locale||'zh')||item.question!==request.question.trim())return false
  if(item.status!=='waiting')return ['queued','running','delivered'].includes(item.status)
  if(!validTerms(item))return false
  const r=item.receipt
  return r.volume===request.volume&&r.quota===offer.quota&&r.usd===offer.usd&&
    (!request.selection||(r.revision===request.selection.revision&&r.names?.length===3&&
      r.names.every((n,i)=>n===offer.examples[i]?.name)))
}

// A partial or malformed response should never lead to a paid offer.
export function supported(examples){
  if(!Array.isArray(examples)||examples.length!==3)return false
  const names=new Set(),sources=new Set()
  for(const m of examples){
    if(typeof m?.name!=='string'||!m.name.trim()||typeof m.summary!=='string'||!m.summary.trim()||
      typeof m.source!=='string'||!m.source.startsWith('https://'))return false
    try{
      const url=new URL(m.source)
      if(!url.hostname||url.username||url.password)return false
      sources.add(url.origin+url.pathname.replace(/\/$/,''))
      if(m.documentation!==undefined){
        const doc=new URL(m.documentation)
        if(doc.protocol!=='https:'||doc.username||doc.password||!doc.hostname)return false
      }
    }catch{return false}
    names.add(m.name.trim().normalize('NFKC').toLowerCase())
  }
  return names.size===3&&sources.size===3
}

// Same-tab preference only. No identity, order, link or entitlement data.
const englishReturn='gs.return.en'
export function checkoutLanguage(english){
  try{
    if(english)sessionStorage.setItem(englishReturn,String(Date.now()))
    else sessionStorage.removeItem(englishReturn)
  }catch{/* The shared return page also offers a manual language switch. */}
}
export function returnToBuyer(){
  if(!['#plans/success','#plans/cancel'].includes(location.hash))return false
  try{
    const at=Number(sessionStorage.getItem(englishReturn))
    sessionStorage.removeItem(englishReturn)
    const age=Date.now()-at
    if(!Number.isSafeInteger(at)||at<=0||age<0||age>7200000)return false
    location.replace(location.hash==='#plans/success'?'/venturescope/buyer#return':'/venturescope/buyer#cancel')
    return true
  }catch{return false}
}
