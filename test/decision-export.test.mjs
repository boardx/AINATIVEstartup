import test from 'node:test'
import assert from 'node:assert/strict'
import {decisionText,decisionCalendar} from '../public/decision-export.js'
import {assess} from '../public/decision-engine.js'
import {interviewGuide} from '../public/decision-interview.js'

const report={
  time:'2026-12-15T15:01:17.000Z',query:'秘密问题 A07，怎样给私密客户提供服务？',
  matches:[{
    company:{name:'私密公司乙',summary:'分析样本资料',source:'https://evidence.example/product'},
    reason:'任务相近'
  }],
  founder:{
    version:1,context:{ready:true,task:'工单分派',buyer:'私密客户',buyerKnown:true,stage:'pilot',signals:[],questions:[]},
    paths:[{id:'service',title:'按批交付',offer:'提供授权样本的分派结果',stop:'授权中止时停止',trendId:'one',milestones:[]}],
    trends:[{id:'one',title:'试点变化',date:'2026-10-06',observation:'样本来源变动',url:'https://evidence.example/change'}],
    market:{revision:'private-version',summary:'限定行业统计',limitation:'样本有限',signals:[
      {title:'证据甲',date:'2026-10-07',detail:'样例资料变动',url:'https://evidence.example/item'}
    ]},
    design:{input:'脱敏样本',ai:'辅助分派',approval:'客服确认',feedback:'更新分派规则'},
    economics:{unit:'每件工单',formula:'实收减去履约成本',metric:'复核耗时',counter:'误派次数'}
  }
}
function fixture(){
  return {
    id:'00000000-abcd-4123-8abd-18bc20e23456',
    plan:{assumption:'分派建议能够缩短人工复核时间',metric:'单笔复核分钟数',direction:'down',
      baseline:'18.50',target:'12.25',min:'32',guard:'发生任何越权操作即暂停',path:'service',start:'2026-12-19'},
    entries:[
      {stage:45,date:'2027-02-01',n:'41',value:'12',safety:'failed',evidence:'争议单据 B45 发生越权，请复核',decision:'continue'},
      {stage:14,date:'2027-01-01',n:'21',value:'16.20',safety:'unknown',evidence:'自报样本 A14 待核实',decision:'undecided'},
      {stage:45,date:'2027-02-02',n:'39',value:'10',safety:'clear',evidence:'重新抽查 C45 已留存记录',decision:'adjust'}
    ]
  }
}

test('memo preserves initial criteria, each self-report and each separate rule judgement, without editing its inputs',t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>assert.fail('network'))
  const log=fixture(),saved=structuredClone({report,log})
  const memo=decisionText(report,log)
  assert.equal(memo,decisionText(report,log))
  assert.deepEqual({report,log},saved)
  assert.equal(fetch.mock.callCount(),0)
  for(const value of [
    report.query,report.time,report.founder.market.revision,log.plan.assumption,log.plan.metric,
    '越低越好','18.50','12.25','最小样本量　32',log.plan.guard,'按批交付','授权中止时停止',
    '2027-03-18','未经独立核验','用户决定　继续','用户决定　尚未决定','用户决定　调整',
    '自报风险　触及红线','自报风险　尚未核实','自报风险　未触及红线','私密公司乙',
    'https://evidence.example/item','https://evidence.example/change','https://evidence.example/product',
    '下一步安排','负责人','待补证据'
  ])assert.ok(memo.includes(value),value)
  assert.ok(memo.indexOf('A14')<memo.indexOf('B45')&&memo.indexOf('B45')<memo.indexOf('C45'))
  for(const e of log.entries){
    const advice=assess(log.plan,e)
    const section=memo.split('\n\n').find(s=>s.includes(e.evidence))
    for(const value of [e.n,e.value,e.date,advice.title,advice.reason,advice.next,...advice.errors]) {
      if(value)assert.ok(section.includes(value),value)
    }
  }
  const guide=interviewGuide(report,log.plan.path)
  for(const value of [guide.who,...guide.questions,guide.proof,guide.avoid])assert.ok(memo.includes(value),value)
  assert.doesNotMatch(memo,/undefined|\[object Object\]|NaN/)
})

test('empty logs stay unassessed and references cannot inject extra memo lines',()=>{
  const log=fixture(), copy=structuredClone(report)
  log.entries=[]
  Object.assign(log.plan,{direction:'up',baseline:'0',target:'12',assumption:'试验\r\n用户决定　停止'})
  copy.founder.market.signals[0].url='javascript:alert(1)'
  copy.matches[0].company.source='https://secret@example.org/no'
  const memo=decisionText(copy,log)
  assert.match(memo,/基线　0\n/)
  assert.match(memo,/越高越好/)
  assert.match(memo,/尚无验证记录/)
  assert.doesNotMatch(memo,/规则建议|javascript:|secret@example|\n用户决定/)
  assert.equal(decisionText(report,null),'')
})

test('a decision to stop survives an apparent pass and does not invent a fourth review',()=>{
  const log=fixture()
  const e={stage:90,date:'2027-03-18',n:'40',value:'12.25',safety:'clear',evidence:'原记录已归档',decision:'stop'}
  log.entries.push(e)
  const out=decisionText(report,log)
  assert.ok(out.includes('第 90 天复盘'))
  assert.ok(out.includes('用户决定　停止'))
  assert.ok(out.includes(assess(log.plan,e).next))
  assert.doesNotMatch(out,/尚无记录的首个节点/)
})

const uids=ics=>ics.match(/^UID:.*$/gm)
test('calendar is standalone UTF-8 with three one-day events, no private fields or invitations',t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>assert.fail('network'))
  const log=fixture()
  const ics=decisionCalendar(report,log)
  assert.equal(fetch.mock.callCount(),0)
  assert.equal(Buffer.from(ics,'utf8').toString('utf8'),ics)
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:'))
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
  assert.doesNotMatch(ics.replaceAll('\r\n',''),/[\r\n]/)
  for(const row of ics.split('\r\n'))assert.ok(Buffer.byteLength(row,'utf8')<=75,row)
  assert.doesNotMatch(ics,/ATTENDEE|ORGANIZER|METHOD|VALARM|LOCATION|mailto:|A14|B45|C45|秘密|私密|private-version|evidence\.example|18\.50|12\.25|复核分钟|授权样本|越权|分派建议/i)
  assert.ok(!ics.includes(log.id))
  const events=ics.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g)
  assert.equal(events.length,3)
  assert.equal(new Set(uids(ics)).size,3)
  const dates=[['20270101','20270102'],['20270201','20270202'],['20270318','20270319']]
  for(const [i,e] of events.entries()){
    assert.match(e,/^DTSTAMP:\d{8}T\d{6}Z$/m)
    assert.ok(e.includes('DTSTART;VALUE=DATE:'+dates[i][0]+'\r\nDTEND;VALUE=DATE:'+dates[i][1]))
    assert.ok(e.includes('第 '+[14,45,90][i]+' 天'))
    assert.match(e,/^CLASS:PRIVATE$/m)
    assert.match(e,/^URL:https:\/\/global-startup\.org\/#history$/m)
    assert.match(e,/^DESCRIPTION:.+$/m)
  }
})

test('leap days, inclusive start and stable opaque identifiers do not depend on original report or edited entries',()=>{
  const log=fixture()
  log.plan.start='2028-02-16'
  const ics=decisionCalendar(report,log)
  assert.match(ics,/DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301/)
  assert.match(ics,/DTSTART;VALUE=DATE:20280331\r\nDTEND;VALUE=DATE:20280401/)
  assert.match(ics,/DTSTART;VALUE=DATE:20280515\r\nDTEND;VALUE=DATE:20280516/)
  assert.match(decisionCalendar(null,{id:log.id,plan:{start:'2027-03-01'}}),
    /DTSTART;VALUE=DATE:20270314\r\nDTEND;VALUE=DATE:20270315/)
  const minimal={id:log.id,plan:{start:log.plan.start}}
  const again=decisionCalendar(new Proxy({},{get(){assert.fail('read report')}}),minimal)
  const stripTime=s=>s.replace(/^DTSTAMP:.*$/gm,'')
  assert.equal(stripTime(again),stripTime(ics))
  minimal.id='00000000-abcd-4123-8abd-18bc20e23457'
  assert.notDeepEqual(uids(ics),uids(decisionCalendar(null,minimal)))
})

test('bad dates cannot shift reminders or inject ICS properties',()=>{
  for(const start of ['','2027-02-29','2026-04-31','9999-10-03','2026-12-18T00:00:00Z','2026-12-18\r\nATTENDEE:leak',null]){
    assert.equal(decisionCalendar(report,{plan:{start}}),'')
  }
  const log=fixture()
  log.id='sensitive-id\r\nATTENDEE:leak'
  const ics=decisionCalendar(report,log)
  assert.doesNotMatch(ics,/sensitive|ATTENDEE|leak/)
  assert.equal(new Set(uids(ics)).size,3)
})
