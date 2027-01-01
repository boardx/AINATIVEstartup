import assert from 'node:assert/strict'
import test from 'node:test'
import {trialCSV} from '../public/trial.js'
import {readTrial} from '../public/trial-import.js'
import {caseEvidence,caseEvidenceChecked,decisionFor} from '../src/acquisition.ts'

const blank={total:null,passed:null,critical:null,minutes:null}
const emptyWeek={control:blank,vendors:[blank,blank,blank]}
const measures=['total','passed','critical','minutes']
const names=caseEvidence.coding.map(c=>c.name)

function fixture(english,options={}){
  const matches=caseEvidence.coding.map((c,i)=>({...c,checked:caseEvidenceChecked,reason:'Check the source, then repeat.',
    documentation:i===1?'https://docs.example.org/products':undefined}))
  const strategy={position:'Study "exceptions", then decide.',workflow:'Run the same cases.',
    experiment:'Use a two-week review.',pivot:'Stop on a missed warning.'}
  const guide=english?{ask:['Which cases?','Which configuration?'],steps:['Compare the records.'],pass:'No misses.'}:decisionFor(names)
  const item={status:'delivered',report:{time:'2026-12-26T04:17:09Z',matches,strategy,guide,revision:'gs-01518312eb8334',...options}}
  const csv=trialCSV(item,english)
  assert(csv.startsWith('\ufeff')&&csv.endsWith('\r\n'))
  // The exporter quotes every cell and emits no embedded newlines.
  const rows=csv.slice(1,-2).split('\r\n').map(line=>{
    const values=[...line.matchAll(/"((?:""|[^"])*)"(?:,|$)/g)].map(m=>m[1].replaceAll('""','"'))
    assert.equal(values.length,7)
    return values
  })
  const week=n=>rows.filter(r=>r[0]===(english?'Week '+n:'第 '+n+' 周'))
  return {csv,rows,week}
}
function encode(rows,sep='\r\n'){
  // Like Excel, quote only cells that need it. No BOM or final newline.
  const cell=value=>/[",\r\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value
  return rows.map(row=>row.map(cell).join(',')).join(sep)
}
function rejects(input,code='FORMAT',expected=null){
  const csv=typeof input==='string'?input:encode(input)
  assert.throws(()=>readTrial(csv,expected),e=>e instanceof Error&&e.code===code&&e.message===code)
}

for(const english of [false,true]){
  const locale=english?'English':'Chinese'
  test(locale+' exports with guides, optional products, revisions and older formats preserve blanks and order',()=>{
    const minimal=caseEvidence.coding.map(({name,source})=>({name,source}))
    for(const options of [{},{matches:minimal,guide:undefined,time:undefined,revision:undefined},
      {guide:{ask:['One question'],steps:[]},revision:'-legacy'}]){
      const {csv,rows}=fixture(english,options)
      const expected={english,names,weeks:[emptyWeek,emptyWeek]}
      assert.deepEqual(readTrial(csv,names),expected)
      for(const newline of ['\n','\r\n','\r'])assert.deepEqual(readTrial(encode(rows,newline)),expected)
    }
  })

  test(locale+' measurements preserve zeros, blanks, fractional minutes and every vendor and week independently',()=>{
    const {rows,week}=fixture(english)
    const observations=[
      [[12,4,0,1000000],[9,4,0,1000000],[1,2,0,1000000],[90.25,0,1,100000000]],
      [[40,8,3,null],[11,6,2,null],[2,0,2,null],[12.5,1.25,null,null]]
    ]
    for(const [w,values] of observations.entries()){
      const section=week(w+1)
      for(const [metric,cols] of values.entries()){
        cols.forEach((value,i)=>{section[metric][i+3]=value===null?' \t ':String(value)})
      }
      section[4][4]='Check "Line A", again\r\nWeek 2,Cases tested,forged row,5,6,7,8'
      section[5][5]='Local note\n另一行，含逗号, and "quotes"'
    }
    rows.at(-1)[6]='Keep private,\nreview in 14 days'
    const result=readTrial(encode(rows),names)
    assert.deepEqual(result,{english,names,weeks:observations.map(data=>{
      const record=col=>Object.fromEntries(measures.map((key,i)=>[key,data[i][col]]))
      return {control:record(0),vendors:[record(1),record(2),record(3)]}
    })})
    assert.doesNotMatch(JSON.stringify(result),/private|Local note|forged row|https:/)
  })

  test(locale+' rejects changed labels, mixed languages, omitted or duplicated rows, extra columns and shifted control data',()=>{
    const mutate=fn=>{
      const {rows,week}=fixture(english)
      fn(rows,week)
      rejects(rows)
    }
    mutate(rows=>{rows[0][3]=english?'对照组（现有流程）':'Control (current process)'})
    mutate((rows,w)=>{w(1)[0][0]=english?'第 1 周':'Week 1'})
    mutate((rows,w)=>{w(1)[1][1]=w(1)[2][1]})
    mutate((rows,w)=>{w(2)[0][2]='Different counting rule'})
    mutate((rows,w)=>{const i=rows.indexOf(w(1)[0]);rows.splice(i,1)})
    mutate((rows,w)=>{rows.push(w(2)[4])})
    mutate((rows,w)=>{const i=rows.indexOf(w(2)[0]);rows.splice(i,2,w(2)[1],w(2)[0])})
    mutate(rows=>{rows.splice(0,1)})
    mutate(rows=>{rows.pop()})
    mutate(rows=>{rows.forEach(r=>r.push(''))})
    mutate(rows=>{rows.at(-1).pop()})
    mutate(rows=>{rows.find(r=>r[1]===(english?'Source URL':'来源'))[3]='Control mixed with source'})
    mutate(rows=>{rows.find(r=>r[1]===(english?'Source URL':'来源'))[5]='javascript:alert(1)'})
    mutate(rows=>{rows.find(r=>r[1]===(english?'Product evidence':'产品依据'))[5]='https://host.example/?token=x'})
    mutate(rows=>{rows.find(r=>r[1]===(english?'Demo question 1':'演示时追问 1'))[1]+='0'})
  })
}

test('Names retain escaped punctuation and must match the exact supplied list in order',()=>{
  const companies=['Alpha, "Quoted" Inc.','Beta & Co','三号']
  const matches=companies.map((name,i)=>({name,source:'https://vendor.example/'+i}))
  const {csv}=fixture(false,{matches})
  assert.deepEqual(readTrial(csv,companies).names,companies)
  for(const expected of [[...companies].reverse(),['Alpha','Beta & Co','三号'],[],{},['Alpha, "Quoted" Inc.','beta & co','三号']]){
    rejects(csv,'NAMES',expected)
  }
  for(const name of ['',' Beta','Beta ','ＢＥＴＡ ＆ ＣＯ','beta&co','对照组(现有流程)','control','Control (current process)','Phase','Item','x'.repeat(241),'A\nB']){
    const {rows}=fixture(true,{matches})
    rows[0][4]=name
    rejects(rows,'NAMES')
  }
})

test('No formulas anywhere, even hidden in free-text cells or using spreadsheet compatibility forms',t=>{
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('Network forbidden')})
  for(const formula of ['=1+1',' +SUM(3,4)','\t＠lookup','\n＝1','\u200b＋A1','-A2','−3','@test','\u202e=1']){
    for(const [row,column] of [[0,4],[4,6],[-1,4],[-6,3]]){
      const {rows}=fixture(true)
      rows.at(row)[column]=formula
      rejects(rows,'FORMULA')
    }
  }
  const safe=fixture(true,{strategy:{position:'=literal',workflow:'-note',experiment:'@note',pivot:'＋note'}})
  assert.deepEqual(readTrial(safe.csv).weeks,[emptyWeek,emptyWeek])
  assert.equal(network.mock.callCount(),0)
})

test('Count bounds, decimal grammar and denominator consistency apply to both weeks and all four methods',()=>{
  for(const [metric,invalid] of [[0,['1.0','2.5','1000001','1e3','0x10','2,000','∞','９','2 days']],
    [1,['1000001','2.5']],[2,['2.0','Infinity']],[3,['NaN','Infinity','1e10','100000001','100000000.000000001','99%','1:30','9'.repeat(512)]]]){
    for(const value of invalid){
      const {rows,week}=fixture(true)
      week(2)[metric][6]=value
      rejects(rows,'NUMBER')
    }
  }
  for(const w of [1,2])for(const col of [3,4,5,6])for(const metric of [1,2]){
    const {rows,week}=fixture(true)
    week(w)[0][col]='0'
    week(w)[metric][col]='1'
    rejects(rows,'TOTAL')
  }
  const {rows,week}=fixture(false)
  week(1)[0][4]='  '
  week(1)[1][4]='3'
  week(1)[3][4]='.5'
  assert.deepEqual(readTrial(encode(rows)).weeks[0].vendors[0],{total:null,passed:3,critical:null,minutes:0.5})
})

test('Invalid CSV, malformed Unicode and oversized files fail without returning a partial result',()=>{
  const {csv,rows}=fixture(false)
  for(const text of ['','\ufeff','\ufeff'+csv,csv+'\n',csv.slice(0,-3),csv.replace('"阶段"','"阶段"x'),
    csv.replace('"阶段"','阶"段'),csv.replace('业务说明','业务\0说明'),csv.replace('业务说明','业\ufffd务说明'),
    csv.replace('业务说明','业\ud800务说明'),encode(rows)+'\r\n,,,,,,extra'])rejects(text)
  for(const value of [null,undefined,{},42,new Uint8Array(0)])assert.throws(()=>readTrial(value),{code:'FORMAT'})
  rejects('x'.repeat(1048577),'SIZE')
  rejects('汉'.repeat(350000),'SIZE')
  rejects(',,,,,,\n'.repeat(257),'SIZE')
})

import {trialDecision} from '../src/trial-decision.ts'
import {trialPrompt} from '../public/trial-prompts.js'
for(const english of [true,false])test('delivered decision worksheets round trip all five cases without changing the import format '+(english?'en':'zh'),()=>{
 for(const stage of ['teamwork','value','setup','full','tie']){
  const trial=trialDecision(trialPrompt(stage,!english),english)
  assert.equal(trial.stage,stage)
  const {rows,csv,week}=fixture(english,{trial,guide:undefined})
  assert.deepEqual(readTrial(csv,names),{english,names,weeks:[emptyWeek,emptyWeek]})
  week(1)[0][3]='8'
  const result=readTrial(encode(rows),names)
  assert.equal(result.weeks[0].control.total,8)
  assert.equal(result.weeks[1].control.total,null)
  assert(!JSON.stringify(result).includes(trial.decision))
  const index=rows.findIndex(row=>row[1]===(english?'Trial groups':'分组与对照'))
  assert(index>0)
  rejects(rows.filter((_,i)=>i!==index))
  rejects([...rows.slice(0,index),rows[index],...rows.slice(index)])
  const extra=structuredClone(rows)
  extra[index][4]='unexpected'
  rejects(extra)
 }
})
