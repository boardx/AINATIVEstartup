// Explicit same-tab handoff. The payment URL receives neither the question nor a key to it.
const slot='gs-founder-resume-v1'
const ttl=2*60*60*1000
const valid=t=>t?.v===1&&typeof t.owner==='string'&&typeof t.query==='string'&&t.query.trim().length>=2&&
  t.query.length<=650&&Number.isSafeInteger(t.created)&&(!t.focus||typeof t.focus==='string'&&/^[\w-]{1,160}$/.test(t.focus))
export function availableCalls(a){
  if(!a?.active||!Number.isSafeInteger(a.quota)||!Number.isSafeInteger(a.used)||a.quota<1||a.used<0)return null
  return Math.max(0,a.quota-a.used)
}
export function founderResume(storage=()=>sessionStorage,clock=()=>Date.now()){
  let timer
  function clear(){
    clearTimeout(timer)
    try{storage().removeItem(slot)}catch{}
  }
  function load(){
    try{
      const raw=storage().getItem(slot)
      if(!raw)return null
      const t=JSON.parse(raw),age=clock()-t.created
      if(!valid(t)||age<0||age>=ttl){clear();return null}
      return t
    }catch{clear();return null}
  }
  function set(t){
    if(!valid(t))return false
    try{
      storage().setItem(slot,JSON.stringify(t))
      clearTimeout(timer)
      timer=setTimeout(()=>{load()},Math.max(10,t.created+ttl-clock()+10))
      timer.unref?.()
      return true
    }catch{return false}
  }
  function save({query,focus},owner){
    clear()
    return set({v:1,query,focus,owner,created:clock()})
  }
  // Never transfer a guest draft because a different tab logged in.
  function sync(owner,localLogin=false){
    const t=load()
    if(!t)return
    if(t.owner===owner){set(t);return}
    if(!t.owner&&owner&&localLogin&&set({...t,owner}))return
    clear()
  }
  function peek(owner){
    const t=load()
    return t?.owner===owner?t:null
  }
  function take(owner){
    const t=peek(owner)
    clear()
    return t
  }
  return {peek,take,save,sync,clear}
}

export function upgradeBlock(r,a,en=false){
  if(!r?.founder?.context?.ready||r.engine!=='rules')return ''
  const left=availableCalls(a),authorized=a?.active||a?.billing==='off'
  if(en){
    return `<aside class="fu-notice" aria-label="Run deep AI analysis on this report">
      <div><b>Which evidence could change your route choice?</b>
      <p>Deep AI Analysis combines your constraints and live profiles to re-rank peers and stress-test each route with observable counterevidence. ${authorized?
        (left===0?'Today’s model quota is used up (resets at 00:00 UTC).':(left===null?'':`${left} deep runs remaining today. `)+'You can edit your prompt before running the model.'):
        'Holds your prompt and focus in this browser tab only (up to 2 hours). Nothing runs automatically until you confirm after subscribing.'}</p></div>
      ${left===0?'<a class="button" href="#plans">Check quota</a>':`<button class="button" type="button" data-founder-upgrade>${authorized?'Prepare deep analysis':'Hold prompt & view plans'} →</button>`}</aside>`
  }
  return `<aside class="fu-notice" aria-label="继续分析这份报告">
    <div><b>哪些证据会改变你的选择？</b>
    <p>深度分析结合输入和当前资料，复核候选顺序，并尝试提出每条路径的反证。${authorized?
      (left===0?'今日额度已用完，UTC 00:00 恢复。':(left===null?'':'今日剩余 '+left+' 次。')+'可先编辑问题，提交后才调用模型。'):
      '点击后仅在本标签页暂存原问题与检索对象，最长两小时。登录订阅后由你确认提交。'}</p></div>
    ${left===0?'<a class="button" href="#plans">查看额度</a>':`<button class="button" type="button" data-founder-upgrade>${authorized?'准备深度分析':'保留问题，查看订阅'} →</button>`}</aside>`
}
export function resumeBlock(a,en=false){
  const left=availableCalls(a)
  if(en){
    return `<div class="fu-notice"><div><b>Your startup prompt is held in this tab</b>
      <p>Stored temporarily in this tab only (up to 2 hours). ${a?.active?left===0?'Today’s deep quota is used up; you can still run free rule analysis.':'Return to review or edit before using a deep-analysis credit.':'Once your subscription is active you can run deep analysis; checkout never auto-submits your prompt.'}</p></div>
      <div class="fu-actions"><button type="button" data-founder-discard>Discard</button>
        <button type="button" class="button" data-founder-resume>${a?.active&&left!==0?'Continue to deep analysis':'Return to free editor'} →</button></div></div>`
  }
  return `<div class="fu-notice"><div><b>已为你保留创业问题</b>
      <p>仅在本标签页暂存，最长两小时。${a?.active?left===0?'今天的额度已用完，可继续免费分析。':'可返回编辑，确认后才使用深度分析额度。':'订阅生效后可以继续深度分析，付款不会自动提交问题。'}</p></div>
      <div class="fu-actions"><button type="button" data-founder-discard>清除</button>
        <button type="button" class="button" data-founder-resume>${a?.active&&left!==0?'继续深度分析':'返回免费编辑'} →</button></div></div>`
}
