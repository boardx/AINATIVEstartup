import {test} from 'node:test'
import assert from 'node:assert/strict'
import {steps,probes} from '../../public/gtm/copy.js'

function pair(id){
  const f=steps.find(step=>step.id===id).apply
  const p=probes.find(item=>item.id===id)
  return [f(p.a),f(p.b),changes=>f({...p.b,...changes})]
}
test('71 首屏只有确定定位才呈现受众、任务和一个按钮',()=>{
  const [a,b,edit]=pair(71)
  assert.equal(a.status,'todo')
  assert.match(a.detail,/决策难题/)
  assert.equal(b.action.split('\n').length,3)
  assert.match(b.action,/星页写作.*产品团队\n.*文案没有依据.*\n试做第一项任务/)
  assert.match(b.action,/任务对照表（原做法 \/ 新结果 \/ 差异）/)
  assert.equal(edit({audience:'private@example.invalid'}).status,'todo')
  assert.equal(edit({audience:'示例＠example.invalid'}).status,'todo')
  assert.equal(edit({product:'API_KEY: fixture'}).status,'todo')
  assert.equal(edit({product:'某'.repeat(61)}).status,'todo')
})
test('72 社群、活动和自有页有三个不同开场，受限时只允许内部修改',()=>{
  const [a,b,edit]=pair(72)
  assert.match(a.action,/来自星页写作的模板草稿.*实际交付/)
  assert.match(b.action,/本次练习.*不含客户信息/)
  assert.match(edit({channel:'owned'}).action,/同样的任务.*记录两次决定/)
  assert.equal(edit({permission:'denied'}).metric,'禁止发布')
})
test('73 按录入批次决定练习主题，区分内部汇总与公开文稿',()=>{
  const [a,b,edit]=pair(73)
  for(const output of [a,b]){
    assert.match(output.detail,/内部录入.+83.+来源待核/)
    assert.match(output.action,/情境练习.*\n.*不代表客户实绩/)
    assert.doesNotMatch(output.action,/83|72|40 家/)
  }
  assert.match(a.action,/输入、执行和看到结果/)
  assert.match(b.action,/交给预算负责人/)
  assert.match(edit({trials:null}).detail,/缺少有效同批记录/)
  assert.match(edit({windowDays:14}).detail,/14 天/)
})
test('74 仅未过期且已登记允许的公开入口可写入草稿，不附带参数或账号链接',()=>{
  const [a,b,edit]=pair(74)
  assert.doesNotMatch(a.action,/https:/)
  assert.equal(b.action,'试做第一项任务\nhttps://example.org/start')
  assert.equal(edit({permission:'denied'}).status,'risk')
  assert.equal(edit({expires:'2027-03-01'}).metric,'无链接草稿')
  assert.equal(edit({expires:'2027-02-31'}).metric,'无链接草稿')
  assert.equal(edit({url:'https://example.org/#briefs/trial/value'}).metric,'单一入口')
  for (const url of ['https://example.org/?note=private','https://example.org/#private','https://example.org/session',
    'https://host.local','http://example.org','https://example.org/'+ 'a'.repeat(90)+'.',
    'https://a:b@example.org','https://example.org/%70rivate','https://127.0.0.1/']){
    assert.doesNotMatch(edit({url}).action,/https?:|private/)
  }
})
test('75 给出可重复比较的替代方案，允许客户保留原流程',()=>{
  const [a,b]=pair(75)
  assert.equal(a.status,'todo')
  assert.match(a.detail,/现有做法/)
  assert.match(b.action,/旧模板(.|\n)+原方法和星页写作各做一次.+保留现有流程/)
  assert.match(b.action,/完成时间、返工次数、能否独立使用/)
})
test('76 省去未经证实的效果承诺，方法只以复核建议出现',()=>{
  const [a,b,edit]=pair(76)
  assert.equal(a.status,'risk')
  assert.doesNotMatch(a.action,/99|保证/)
  assert.match(b.action,/建议尝试“用相同任务核对两份结果”/)
  assert.match(edit({proof:'核对实付机构数量'}).action,/首次任务.*不能以此推断/)
  assert.equal(edit({proof:''}).metric,'缺核验方法')
})
test('77 按买方职责与目标选择核对内容，未代填价格或采购条款',()=>{
  const [a,b,edit]=pair(77)
  assert.match(a.action,/市场总监(.|\n)+首次成果样例/)
  assert.match(b.action,/采购主管(.|\n)+计费周期和取消条件/)
  assert.doesNotMatch(edit({price:123}).action,/123|免费/)
  assert.match(edit({product:'Global Startup'}).action,/199 美元.*24 次.*重试计次.*UTC 零点重置/)
  assert.doesNotMatch(edit({product:'Global Startup 客户'}).action,/199 美元|24 次/)
})
test('78 首次操作与重复使用分别提供适合当前任务的站内提示',()=>{
  const [a,b,edit]=pair(78)
  assert.match(a.action,/不含客户资料的小例子/)
  assert.match(b.action,/上一次的判断/)
  assert.match(edit({goal:'sell'}).action,/交付给同事/)
  assert.match(edit({goal:'reach'}).action,/没有相近示例/)
})
test('79 同一产品两版标题的按钮与落地路径不同时变化',()=>{
  const [a,b]=pair(79)
  assert.match(a.action,/^A .+如何.+？\nB .+练习\n共用按钮 .+试做第一项任务$/)
  assert.match(b.detail,/主动询价/)
  assert.match(b.detail,/观察 7 天.*缺分母或样本不足不判胜/)
  assert.match(b.action,/核对交付范围与报价/)
  assert.equal(a.action.split('\n')[0],b.action.split('\n')[0])
})
test('80 从咨询、报价到复用选择下一期主题，公开提纲不披露历史数量',()=>{
  const [a,b,edit]=pair(80)
  assert.equal(a.metric,'需求选题')
  assert.equal(b.metric,'复用选题')
  assert.match(b.detail,/同一机构是否重复同类任务.*无法确认/)
  assert.match(edit({repeats:0,quotes:57}).action,/如何读懂交付清单/)
  assert.doesNotMatch(edit({repeats:0,quotes:57}).action,/57/)
  assert.equal(edit({repeats:0,paid:1}).metric,'首次交付选题')
})
