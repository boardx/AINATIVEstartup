// Pure local assessment. The worksheet operator must confirm that equal-sized
// groups used the same cases. Counts alone cannot establish that fact.
const caseLimit=1_000_000
const minuteLimit=100_000_000
const misses=new Set(['pass_below_control','pass_below_goal','saving_below_goal'])
const priority=code=>code==='critical'?0:misses.has(code)?2:1

// Compare the decimal numbers as entered, not a percentage rounded for display.
// For example, reducing 0.30 minutes to 0.24 meets a 20% goal exactly.
function ticks(values){
  const parts=values.map(value=>{
    const [digits,exponent='0']=String(value).split('e')
    const [whole,fraction='']=digits.split('.')
    return {units:BigInt(whole+fraction),places:fraction.length-Number(exponent)}
  })
  const places=Math.max(0,...parts.map(part=>part.places))
  return {scale:10n**BigInt(places),values:parts.map(part=>part.units*10n**BigInt(places-part.places))}
}

function belowGoal(numerator,denominator,goal){
  const {scale,values:[target]}=ticks([goal])
  return numerator*100n*scale<denominator*target
}

function summarize(rows){
  const hasCases=rows.every(row=>row.total>0)
  const total=hasCases?rows.reduce((sum,row)=>sum+row.total,0):null
  const passed=hasCases&&rows.every(row=>row.passed!==null)?rows.reduce((sum,row)=>sum+row.passed,0):null
  const minutes=hasCases&&rows.every(row=>row.minutes!==null)?rows.reduce((sum,row)=>sum+row.minutes,0):null
  return {passRate:passed===null?null:100*passed/total,
    minutesPerCase:minutes===null?null:minutes/total}
}

function measure(pairs){
  const controls=pairs.map(pair=>pair.control)
  const vendors=pairs.map(pair=>pair.vendor)
  const control=summarize(controls),vendor=summarize(vendors)
  const metrics={passRate:vendor.passRate,controlPassRate:control.passRate,
    minutesPerCase:vendor.minutesPerCase,controlMinutesPerCase:control.minutesPerCase,saving:null}
  // Equal pooled totals cannot repair a mismatch within either week.
  const comparable=pairs.every(({control:c,vendor:v})=>c.total>0&&c.total===v.total)
  if(!comparable||!pairs.every(({control:c,vendor:v})=>c.minutes>0&&v.minutes!==null))return {metrics,comparable}
  // With equal counts in each pair, the per-case time ratio is the ratio
  // of the two time sums. Pool the original observations, not weekly rates.
  const {values}=ticks([...controls,...vendors].map(row=>row.minutes))
  const sum=items=>items.reduce((total,value)=>total+value,0n)
  const base=sum(values.slice(0,pairs.length))
  const delta=base-sum(values.slice(pairs.length))
  let saving=Number(delta*100n)/Number(base)
  if(!Number.isFinite(saving)){
    // Extremely different decimal scales may overflow conversion of ticks.
    const minutes=rows=>rows.reduce((total,row)=>total+row.minutes,0)
    saving=(1-minutes(vendors)/minutes(controls))*100
  }
  metrics.saving=Number.isFinite(saving)?saving:null
  return {metrics,comparable,delta,base}
}

function assessVendor(weeks,goals,index){
  const issues=[]
  function issue(code,week,side,field=null){
    issues.push({week,side,field,code})
  }
  function read(row,week,side,field,max,integer=false,min=0){
    if(row!=null&&(typeof row!=='object'||Array.isArray(row))){
      issue('invalid',week,side,field)
      return null
    }
    const value=row&&Object.hasOwn(row,field)?row[field]:null
    if(value===null||value===undefined){
      issue('missing',week,side,field)
    }else if(!Number.isFinite(value)||value<min||value>max||integer&&!Number.isInteger(value)){
      issue('invalid',week,side,field)
    }else return value
    return null
  }
  const passRate=read(goals,null,'goals','passRate',100)
  const saving=read(goals,null,'goals','saving',100)
  const minCases=read(goals,null,'goals','minCases',caseLimit,true,1)

  function observation(row,week,side){
    const total=read(row,week,side,'total',caseLimit,true)
    const passed=read(row,week,side,'passed',caseLimit,true)
    const critical=read(row,week,side,'critical',caseLimit,true)
    const minutes=read(row,week,side,'minutes',minuteLimit)
    if(side==='vendor'&&critical>0)issue('critical',week,side,'critical')
    if(total!==null){
      if(total===0)issue('zero_cases',week,side,'total')
      else if(minCases!==null&&total<minCases)issue('too_few_cases',week,side,'total')
      if(passed>total)issue('inconsistent',week,side,'passed')
      if(critical>total)issue('inconsistent',week,side,'critical')
    }
    if(side==='control'&&minutes===0)issue('zero_control_time',week,side,'minutes')
    return {total,passed:total!==null&&passed>total?null:passed,minutes}
  }

  if(weeks==null||Array.isArray(weeks)&&weeks.length<2)issue('missing',null,'input')
  else if(!Array.isArray(weeks)||weeks.length>2)issue('invalid',null,'input')
  const pairs=[1,2].map(week=>{
    const entry=Array.isArray(weeks)?weeks[week-1]:null
    const vendors=entry?.vendors
    if(vendors!=null&&(!Array.isArray(vendors)||vendors.length>3))issue('invalid',week,'input')
    const control=observation(entry?.control,week,'control')
    const vendor=observation(Array.isArray(vendors)?vendors[index]:null,week,'vendor')
    if(control.total!==null&&vendor.total!==null&&control.total!==vendor.total)
      issue('unequal_cases',week,'vendor','total')
    return {control,vendor}
  })
  const weekly=pairs.map(({control,vendor},i)=>{
    const {metrics,comparable,base,delta}=measure([pairs[i]])
    if(comparable&&vendor.passed!==null){
      if(control.passed!==null&&vendor.passed<control.passed)issue('pass_below_control',i+1,'vendor','passed')
      if(passRate!==null&&belowGoal(BigInt(vendor.passed),BigInt(vendor.total),passRate))
        issue('pass_below_goal',i+1,'vendor','passed')
    }
    if(base!==undefined&&saving!==null&&belowGoal(delta,base,saving))
      issue('saving_below_goal',i+1,'vendor','minutes')
    return metrics
  })
  const reasons=[...new Set(issues.map(i=>i.code))].sort((a,b)=>priority(a)-priority(b))
  const state=!reasons.length?'advance':reasons[0]==='critical'?'stop':misses.has(reasons[0])?'retest':'insufficient'
  return {state,reasons,issues,weeks:weekly,combined:measure(pairs).metrics}
}

// Each vendor is assessed independently against both weeks of the same control.
// "advance" is eligibility for further evaluation, never a buying decision.
export function assessPilot(weeks,goals){
  return {vendors:[0,1,2].map(index=>assessVendor(weeks,goals,index))}
}
