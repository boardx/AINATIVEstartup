import assert from 'node:assert/strict'
import test from 'node:test'
import {caseEvidence,caseEvidenceChecked,decisionFor} from '../src/acquisition.ts'
import {reviewed} from '../src/buyer.ts'
import {downloadTrial,trialCSV} from '../public/trial.js'

function fixture(english=false){
  const matches=caseEvidence.coding.slice().reverse().map(row=>({
    ...row,checked:caseEvidenceChecked,summary:english?reviewed[row.name][0]:row.summary,
    reason:english?reviewed[row.name][1]:'核实例外文件的处理。'
  }))
  const strategy=english?{
    position:'Check file exclusions before expanding.',workflow:'Review comments, then confirm exceptions.',
    experiment:'Test 20 changes in two weeks.',pivot:'Stop after 1 critical failure.'
  }:{
    position:'先核对文件豁免。',workflow:'核对评论后复核例外。',experiment:'两周内测试 20 次提交。',pivot:'若有 1 次严重错误则停止。'
  }
  return {id:'PRIVATE-ID',status:'delivered',question:'PRIVATE-REQUEST',account:'PRIVATE-ACCOUNT',
    created:123456789,report:{time:'2026-12-26T22:00:00.000Z',matches,strategy,revision:'gs-01518312eb8334',
      guide:decisionFor(matches.map(m=>m.name)),internal:'PRIVATE-LOG'}}
}

// All fields are quoted, with embedded quotes doubled and no embedded lines.
function rows(csv){
  assert.ok(csv.startsWith('\ufeff')&&csv.endsWith('\r\n'))
  const lines=csv.slice(1,-2).split('\r\n')
  const result=lines.map(line=>{
    const cells=[...line.matchAll(/"((?:""|[^"])*)"(?:,|$)/g)]
    assert.equal(cells.map(m=>m[0]).join(''),line)
    return cells.map(m=>m[1].replaceAll('""','"'))
  })
  assert.ok(result.every(row=>row.length===result[0].length))
  return result
}

test('Both languages preserve supplier order and evidence but never fill in control, observations or acceptance results',()=>{
  for(const en of [true,false]){
    const item=fixture(en)
    const input=structuredClone(item)
    const csv=trialCSV(item,en)
    assert.deepEqual(item,input)
    assert.doesNotMatch(csv,/PRIVATE-|123456789/)
    if(en)assert.doesNotMatch(csv,/\p{Script=Han}/u)
    const table=rows(csv)
    const {matches,guide,strategy,revision}=item.report
    assert.deepEqual(table[0].slice(4),matches.map(m=>m.name))
    assert.match(table[0][3],en?/Control/:/对照组/)
    const byName=label=>table.find(row=>row[1]===label)
    for(const [key,label] of [['source',en?'Source URL':'来源'],['checked',en?'Source checked':'资料核对日'],
      ['reason',en?'Points to verify':'待核实问题'],['summary',en?'Product description':'业务说明']]){
      assert.deepEqual(byName(label).slice(4),matches.map(m=>m[key]))
    }
    assert.ok(table.slice(1).every(row=>row[3]===''))
    for(const detail of [revision,...Object.values(strategy),...en?[]:[guide.pass,...guide.steps,...guide.ask]]){
      assert.ok(table.some(row=>row[2]===detail),detail)
    }
    const observed=table.filter(row=>/^(?:Week [12]|Day 14|Before the trial|第 (?:1|2) 周|第 14 天|开始前)$/.test(row[0]))
    assert.equal(observed.length,17)
    assert.ok(observed.every(row=>row.slice(3).every(s=>s==='')))
    for(const key of en?['Acceptance criteria','Acceptance result','Decision and next step']:['验收条件','验收结果','决定与下一步']){
      assert.ok(byName(key))
    }
  }
})

test('CSV quotes separators and neutralizes spreadsheet formulas, including compatibility forms and hidden prefixes',()=>{
  const item=fixture(true)
  const {matches,strategy}=item.report
  matches[0].name='\t=1+4'
  matches[1].name='\u200b＋1'
  matches[2].name='A, "Quoted"\r\nName'
  matches[0].reason='\u202e@SUM(1,2)'
  matches[1].summary='\u0000\ufeff-2'
  strategy.experiment='\n＝SUM(2,3)'
  strategy.pivot='\u3000＠test'
  const csv=trialCSV(item,true)
  const table=rows(csv)
  assert.deepEqual(table[0].slice(4),["'=1+4","'＋1",'A, "Quoted" Name'])
  for(const value of ["'@SUM(1,2)","'-2","'＝SUM(2,3)","'＠test"])assert.ok(table.flat().includes(value))
  assert.doesNotMatch(csv.slice(1).replaceAll('\r\n',''),/[\p{Cc}\p{Cf}]/u)
})

test('Incomplete or undelivered briefs never produce a file, and private or unsafe source links fail closed',()=>{
  const item=fixture()
  for(const status of ['waiting','queued','running','failed','expired',null]){
    assert.equal(trialCSV({...item,status}), '')
    assert.equal(downloadTrial({...item,status}),false)
  }
  for(const report of [null,{}, {...item.report,matches:[]},{...item.report,strategy:{}}]){
    assert.equal(trialCSV({...item,report}),'')
  }
  for(const source of ['javascript:void(0)','http://vendor.test','https://user:pwd@vendor.test/a',
    'https://vendor.test/?access_token=secret','https://vendor.test/?email=user','https://vendor.test/\r\nformula']){
    item.report.matches[1].source=source
    assert.equal(trialCSV(item),'')
  }
})

test('An older report without a guide or directory revision can download locally and release the temporary URL',async t=>{
  const item=fixture(true)
  delete item.report.guide
  delete item.report.revision
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected network access')})
  const clicks=[],revoked=[]
  const previous=globalThis.document
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous})
  globalThis.document={createElement(tag){
    assert.equal(tag,'a')
    return {click(){clicks.push({name:this.download,href:this.href})}}
  }}
  let bytes
  t.mock.method(URL,'createObjectURL',blob=>{
    assert.equal(blob.type,'text/csv;charset=utf-8')
    bytes=blob.arrayBuffer()
    return 'blob:local'
  })
  t.mock.method(URL,'revokeObjectURL',url=>revoked.push(url))
  t.mock.method(globalThis,'setTimeout',fn=>fn())
  assert.equal(downloadTrial(item,true),true)
  assert.deepEqual(clicks,[{name:'Global-Startup-Trial-2026-12-26-en.csv',href:'blob:local'}])
  assert.deepEqual(revoked,['blob:local'])
  assert.equal(Buffer.from(await bytes).toString(),trialCSV(item,true))
  assert.match(trialCSV(item,true),/Acceptance criteria/)
  assert.doesNotMatch(trialCSV(item,true),/Directory revision|undefined|null/)
  assert.equal(network.mock.callCount(),0)
})
