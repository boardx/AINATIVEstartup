import {trialCSV} from './trial.js'

const maxBytes=1024*1024
function fail(code='FORMAT'){
  throw Object.assign(new Error(code),{code})
}

// Seven columns only. Quoted newlines are data, even when the following
// characters look like another week or a new header.
function csvRows(text){
  const rows=[]
  let i=text.startsWith('\ufeff')?1:0
  while(i<text.length){
    if(rows.length>=256)fail('SIZE')
    const row=[]
    for(;;){
      if(row.length===7)fail()
      let value=''
      if(text[i]==='"'){
        i++
        for(;;){
          const end=text.indexOf('"',i)
          if(end<0)fail()
          value+=text.slice(i,end)
          i=end+1
          if(text[i]!=='"')break
          value+='"'
          i++
        }
      }else{
        const start=i
        while(i<text.length&&text[i]!==','&&text[i]!=='\r'&&text[i]!=='\n'){
          if(text[i]==='"')fail()
          i++
        }
        value=text.slice(start,i)
      }
      // Check all cells, including notes and observations we never return.
      // A literal apostrophe added by the exporter remains part of the text.
      if(/^[=+@−-]/u.test(value.normalize('NFKC').replace(/^[\s\p{Cc}\p{Cf}]+/u,'')))fail('FORMULA')
      if(/[\p{Cf}\p{Cs}\ufffd\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/u.test(value))fail()
      row.push(value)
      if(text[i]===','){i++;continue}
      if(text[i]==='\r'){i++;if(text[i]==='\n')i++}
      else if(text[i]==='\n')i++
      else if(i!==text.length)fail()
      break
    }
    if(row.length!==7)fail()
    rows.push(row)
  }
  return rows
}

function companyNames(header,expected){
  const names=header.slice(4)
  const key=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,'')
  const used=new Set(['阶段','项目','说明与建议','对照组','对照组（现有流程）','现有流程',
    'Phase','Item','Instructions and proposals','Control','Control (current process)','Current process'].map(key))
  for(const name of names){
    if(!name||name.length>240||name.trim()!==name||/[\t\r\n\u2028\u2029]/u.test(name)||used.has(key(name)))fail('NAMES')
    used.add(key(name))
  }
  if(expected!==null&&(!Array.isArray(expected)||expected.length!==3||names.some((name,i)=>name!==expected[i])))fail('NAMES')
  return names
}

// Reconstruct the optional report sections through the actual exporter.
// Compare every fixed label, instruction, column and row in order. Only the
// observation columns in the before/week/day-14 sections are user-editable.
function validate(rows,names,english){
  const t=(zh,en)=>english?en:zh
  const find=(zh,en)=>rows.find(row=>row[1]===t(zh,en))
  const note=(zh,en)=>find(zh,en)?.[2]
  const prompts=(zh,en)=>rows.filter(row=>row[1].startsWith(t(zh,en)+' ')).map(row=>row[2])
  const matches=names.map((name,i)=>({
    name,summary:find('业务说明','Product description')?.[i+4],
    source:find('来源','Source URL')?.[i+4],
    documentation:find('产品依据','Product evidence')?.[i+4],
    checked:find('资料核对日','Source checked')?.[i+4],
    reason:find('待核实问题','Points to verify')?.[i+4]
  }))
  const strategy={
    position:note('决策方向','Decision to test'),workflow:note('工作流程','Workflow'),
    experiment:note('两周试验计划','Two-week experiment'),pivot:note('停止或调整条件','When to stop or adjust')
  }
  const guide={ask:prompts('演示时追问','Demo question'),steps:prompts('对照测试','Test step'),
    pass:note('建议通过条件','Proposed acceptance criteria')}
  const time=note('简报日期（UTC）','Brief date (UTC)')
  const revision=note('名单版本','Directory revision')?.replace(/^'(?=-)/,'')
  // Rebuild the optional decision worksheet exactly as exported. The three
  // prompts are a single section. Historical worksheets can omit it.
  const trial={decision:note('优先验证','Focus'),experiment:note('分组与对照','Trial groups'),
    metric:note('复核指标','Outcome measure')}
  const promptsFound=Object.values(trial).filter(v=>v!==undefined).length
  if(promptsFound&&promptsFound!==3)fail()
  const csv=trialCSV({status:'delivered',report:{matches,strategy,guide,time,revision,trial}},english)
  if(!csv)fail()
  const template=csvRows(csv)
  if(template.length!==rows.length)fail()
  const weeks=[t('第 1 周','Week 1'),t('第 2 周','Week 2')]
  const editable=new Set([...weeks,t('开始前','Before the trial'),t('第 14 天','Day 14')])
  for(const [index,expected] of template.entries()){
    const actual=rows[index]
    const limit=editable.has(expected[0])?3:7
    for(let col=0;col<limit;col++){
      // Excel can wrap prose across lines. Labels and company identities are exact.
      const value=index&&col>=2?actual[col].replace(/[\r\n\t\u2028\u2029]+/gu,' ').trim():actual[col]
      if(value!==expected[col])fail()
    }
  }
  return weeks
}

function number(raw,minutes=false){
  const value=raw.trim()
  if(!value)return null
  const pattern=minutes?/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/:/^[0-9]+$/
  if(!pattern.test(value))fail('NUMBER')
  const n=Number(value),limit=minutes?1e8:1e6
  if(!Number.isFinite(n)||n>limit)fail('NUMBER')
  // A very long decimal can round to a boundary in JavaScript.
  if((n===limit&&/\.[0-9]*[1-9]/.test(value))||(n===0&&/[1-9]/.test(value)))fail('NUMBER')
  return n
}

const metrics=[
  ['total','实际样本数','Cases tested'],
  ['passed','通过数','Cases passed'],
  ['critical','严重错误数','Critical errors'],
  ['minutes','复核总时长（分钟）','Total review time (minutes)']
]
export function readTrial(text,expectedNames=null){
  if(typeof text!=='string')fail()
  if(text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes)fail('SIZE')
  const rows=csvRows(text)
  if(!rows.length||!['阶段','Phase'].includes(rows[0][0]))fail()
  const english=rows[0][0]==='Phase'
  const names=companyNames(rows[0],expectedNames)
  const weeks=validate(rows,names,english).map(week=>{
    const data=metrics.map(([key,zh,en])=>{
      const matches=rows.filter(row=>row[0]===week&&row[1]===(english?en:zh))
      if(matches.length!==1)fail()
      return [key,matches[0]]
    })
    const values=col=>{
      const record=Object.fromEntries(data.map(([key,row])=>[key,number(row[col],key==='minutes')]))
      const {total,passed,critical}=record
      if(total!==null&&[passed,critical].some(n=>n!==null&&n>total))fail('TOTAL')
      return record
    }
    return {control:values(3),vendors:[4,5,6].map(values)}
  })
  return {english,names,weeks}
}
