// Each trial is a separate local snapshot. It survives the 20-report rotation.
// A changed owner or a newer revision makes an old tab read-only until reopened.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const routes=['service','partner','product']
export const stages=[14,45,90]
export const decisions={continue:'继续',adjust:'调整',switch:'换路径',stop:'停止',undecided:'待决定'}
export const decisionsEn={continue:'Continue',adjust:'Adjust',switch:'Switch route',stop:'Stop',undecided:'Undecided'}
export const localDay=(date=new Date())=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
export function canReview(report){
  const f=report?.founder
  return !!(f?.version===1&&f.context?.ready===true&&typeof report.query==='string'&&typeof report.time==='string'&&
    Array.isArray(f.paths)&&routes.every(k=>f.paths.some(p=>p?.id===k&&Array.isArray(p.milestones)&&p.milestones.length===3)))
}
function valid(log){
  return log?.version===1&&uuid.test(log.id)&&Number.isSafeInteger(log.revision)&&log.revision>0&&canReview(log.report)&&
    routes.includes(log.plan?.path)&&typeof log.plan.start==='string'&&Array.isArray(log.entries)&&
    log.entries.every(e=>stages.includes(e?.stage)&&typeof e.date==='string'&&Object.hasOwn(decisions,e.decision))
}
export function trialStore(currentPrefix,storage=()=>localStorage,en=false){
  const prefix=currentPrefix()+'-'
  const safeRead=id=>{
    if(prefix!==currentPrefix()+'-'||!uuid.test(id))return null
    try{
      const obj=JSON.parse(storage().getItem(prefix+id))
      return valid(obj)&&obj.id===id?obj:null
    }catch{return null}
  }
  function ids(){
    const s=storage(),result=[]
    for(let i=0;i<s.length;i++){
      const k=s.key(i)
      if(k?.startsWith(prefix)&&uuid.test(k.slice(prefix.length)))result.push(k.slice(prefix.length))
    }
    return result
  }
  function list(){
    if(prefix!==currentPrefix()+'-')return []
    try{return ids().map(safeRead).filter(Boolean).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)))}catch{return []}
  }
  function change(log,patch){
    if(prefix!==currentPrefix()+'-')throw Error(en?'Account switched. Please reopen Research History.':'账户已切换，请重新打开研究记录。')
    if(!uuid.test(log?.id))throw Error(en?'Unable to verify validation plan ID.':'无法确认试验编号。')
    const previous=safeRead(log.id)
    if(log.revision?(previous?.revision!==log.revision):previous)throw Error(en?'This record was updated or deleted. Please reopen it from Research History.':'记录已更新或删除，请从研究记录重新打开。')
    try{
      if(!patch){storage().removeItem(prefix+log.id);return null}
      const result={...(previous||log),...patch,revision:log.revision+1,updated:new Date().toISOString()}
      if(!valid(result))throw Error()
      storage().setItem(prefix+log.id,JSON.stringify(result))
      return result
    }catch{throw Error(en?'Browser could not save changes. Check storage permissions and available space.':'浏览器无法保存更改，请检查存储权限和剩余空间。')}
  }
  return {
    list,get:safeRead,
    create:(report,plan)=>change({version:1,id:crypto.randomUUID(),revision:0,report,plan},{entries:[]}),
    append:(log,entry)=>change(log,{entries:[...log.entries,entry]}),
    rechecked:(log,check)=>change(log,{check}),
    remove:log=>change(log,null),
    clear(){
      if(prefix!==currentPrefix()+'-')throw Error(en?'Please reopen Research History.':'请重新打开研究记录。')
      const s=storage()
      for(const id of ids())s.removeItem(prefix+id)
    }
  }
}
