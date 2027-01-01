import {pickLocale,type Locale} from './locale.ts'

// Optional feedback on one delivered brief. Keep customer observations on
// the device. Save category codes and 0-based positions in the pinned report.
type Fields=Record<string,unknown>
const fields=['decision','reason','choice','issue','subject']
function keys(value:unknown,names:string[]):value is Fields{
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===names.length&&names.every(k=>Object.hasOwn(value,k))
}
const inSet=(value:unknown,choices:string[])=>typeof value==='string'&&choices.includes(value)
const index=(value:unknown)=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<3

function values(body:Fields){
  const {decision,reason,choice,issue,subject}=body
  if(decision===null&&issue===null)return
  if(decision===null?reason!==null:
    !inSet(decision,['advance','narrow','stop','undecided'])||
    !inSet(reason,['quality','time','cost','risk','fit','evidence','other']))return
  if(decision==='advance'||decision==='narrow'?!index(choice):choice!==null)return
  if(issue===null?subject!==null:!inSet(issue,['identity','source','status','capability','other'])||!index(subject))return
  return {decision,reason,choice,issue,subject}
}
function previous(v:unknown){
  if(!keys(v,[...fields,'updated'])||typeof v.updated!=='number'||!Number.isSafeInteger(v.updated)||v.updated<=0)return
  const valid=values(v)
  if(valid)return {...valid,updated:v.updated}
}
export function readOutcome(raw:string|null){
  if(raw)try{return previous(JSON.parse(raw))??null}catch{}
  return null
}
export async function updateOutcome(db:D1Database,scope:string,account:string,body:Fields,remove:boolean,locale:Locale='zh'){
  const fail=(status:number)=>({status,body:{error:status===409?pickLocale(locale,'简报或反馈已变化，请刷新后核对。','The brief or feedback changed. Refresh and review.'):pickLocale(locale,'请核对选项与保存授权。','Please check your selections and storage consent.')}})
  if(!keys(body,remove?['id','previous']:['id','previous','value','consent'])||
    typeof body.id!=='string'||!/^[-a-zA-Z0-9_]{1,64}$/.test(body.id))return fail(400)
  const prior=previous(body.previous)
  if(!prior&&(body.previous!==null||remove))return fail(400)
  const value=keys(body.value,fields)?values(body.value):undefined
  if(!remove&&(!value||body.consent!==true))return fail(400)
  // An entire previous record is the comparison token. This also detects
  // different edits made in the same second. No update renews the expiry.
  const next=remove?null:{...value,updated:Math.floor(Date.now()/1000)}
  const result=await db.prepare(`UPDATE agent_briefs SET outcome=?
    WHERE id=? AND scope=? AND account_id=? AND status='delivered'
      AND expires>unixepoch() AND delivered IS NOT NULL
      AND CASE WHEN json_valid(report) THEN json_array_length(report,'$.matches') END=3
      AND outcome IS ?`)
    .bind(next?JSON.stringify(next):null,body.id,scope,account,prior?JSON.stringify(prior):null).run()
  if(!result.meta.changes)return fail(409)
  return {status:200,body:{outcome:next}}
}
