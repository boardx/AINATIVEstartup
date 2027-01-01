// Candidate organisations are user input, never an address book or proof of a partnership.
const text = value => typeof value === 'string' ? value.normalize('NFKC').replace(/\s+/gu,' ').trim() : ''
const key = value => text(value).toLowerCase()
const count = n => Number.isSafeInteger(n) && n >= 0
const result = (status, metric, detail, action) => ({status, metric, detail, action})

function roster(s) {
  const unique = new Map(), ambiguous = new Set()
  let rejected = 0, duplicates = 0
  for (const raw of Array.isArray(s.partners) ? s.partners : []) {
    const name = text(raw)
    if (!name) continue
    // Skip links and obvious contact details rather than echoing them into a project document.
    if (name.length > 80 || /[@<>]|:\/\/|www\.|(?:\d[\s().-]*){8}/i.test(name)) {
      rejected++
      continue
    }
    if (unique.has(key(name))) { duplicates++; ambiguous.add(unique.get(key(name))) }
    else unique.set(key(name),name)
  }
  return { names:[...unique.values()], ambiguous:[...ambiguous], rejected, duplicates }
}
const list = names => names.join('、')
const lead = s => roster(s).names[0]
const org = s => lead(s) || '［候选组织］'
const topic = s => text(s.pain) || '［成员想解决的一件事］'
const group = s => text(s.audience) || '［目标成员］'
const product = s => text(s.product) || '［产品］'
const modes = {
  reach:['公开课','谁希望继续讨论同一问题','自愿提出具体问题的机构数','用一个成员常见任务说明适用范围'],
  activate:['实操课','哪些人能独立完成首次任务','独立完成指定任务的机构数','让成员从样本开始独立完成一次任务'],
  sell:['选型评审','哪些机构需要采购评估','主动要求核对购买条件的机构数','让成员用同一标准比较两份交付样本'],
  retain:['回访共创','上次的结果是否进入后续工作','确实再次使用成果的机构数','让成员拿上次的成果处理一个新问题']
}
const mode = s => Object.hasOwn(modes,s.goal) ? modes[s.goal] : modes.reach
const ready = s => Boolean(lead(s) && text(s.audience) && text(s.pain))
function dateAt(start, delta){
  if (!/^\d{4}-\d\d-\d\d$/.test(start)) return ''
  const d = new Date(start+'T00:00:00Z')
  if (!Number.isFinite(+d) || d.toISOString().slice(0,10)!==start) return ''
  d.setUTCDate(d.getUTCDate()+delta)
  return d.toISOString().slice(0,10)
}
function overlap(s) {
  const index = new Map(roster(s).names.map(n => [key(n),new Map()]))
  for(const c of Array.isArray(s.competitors) ? s.competitors : []) {
    const matches = index.get(key(c?.group))
    const name = text(c?.name)
    if (!matches || !name || matches.has(key(name))) continue
    try {
      const url = new URL(c.source)
      if(url.protocol==='https:' && !url.username && !url.password) matches.set(key(name),name)
    } catch { /* A label without a reference is insufficient for a research hand-off. */ }
  }
  return [...index.entries()].filter(([,matches])=>matches.size).map(([name,matches])=>({
    name:roster(s).names.find(n=>key(n)===name),examples:[...matches.values()]
  })).sort((a,b)=>b.examples.length-a.examples.length)
}
export const steps = [
  {id:21, title:'清理候选组织清单', gap:'同一机构重复列入，名单夹带联系方式，无法安全地交给同事研究。',
   apply(s={}) {
     const {names,rejected,duplicates,ambiguous}=roster(s)
     return result(rejected?'risk':names.length&&!duplicates?'ok':'todo',names.length+' 家候选',
       '暂合并 '+duplicates+' 条重复，跳过 '+rejected+' 条疑似联系方式、链接或过长记录。仅统一全半角、空格和英文大小写。',
       duplicates?'重名待核 · '+list(ambiguous.slice(0,5))+'。为不同分会补城市或批次，确认后再列入研究清单。':
       names.length?'研究清单 · '+list(names.slice(0,5))+(names.length>5?' 等。':'。')+'同名分会请在名称后注明城市。':
       '每行写一家孵化器或社群的正式名称，暂不填写联系人、电话或网址。')
   }},
  {id:22, title:'划定首批研究范围', gap:'不同规模的清单都直接铺开研究，缺少可在本周交付的范围。',
   apply(s={}) {
     const {names}=roster(s)
     const n=Math.min(names.length,5)
     return result(n>=3?'ok':'todo','首批 '+n+' 家',
       n<3?'建议从三个不同入口研究同一客群。还可补 '+(3-n)+' 家，不必等名单齐备才开始。':
       '暂按输入顺序分批，首批 '+n+' 家，后续 '+(names.length-n)+' 家。公开活跃度待核。',
       !n?'从“'+group(s)+'”出发，分别查找一个创业营、一个同行社区和一个行业协会，先留公开名称。':
       '本周核查 '+list(names.slice(0,n))+'。'+(names.length>5?'下一批从 '+names[5]+' 开始。':'')+'逐家记最近活动［日期 / 公开链接］，将近期有同类活动的组织调到前面。')
   }},
  {id:23, title:'生成机构研究检索式', gap:'给出组织名称后还需临时编写搜索词，容易漏查项目日期和合作入口。',
   apply(s={}) {
     const names=roster(s).names.slice(0,5),first=names[0],target=group(s)
     const seed=(first||target).replace(/[“”"]/g,'')
     return result(first?'info':'todo',first?'核验组织':'发现组织',
       first?'每行独立检索，优先看组织官网。核查“'+target+'”是否符合条件，逐家留存［项目批次 / 日期 / 公开来源］。':
       '先根据目标成员查找候选组织，未运行搜索。得到正式名称后再缩小检索范围。',
       first?names.map(n=>'"'+n.replace(/[“”"]/g,'')+'" 招募对象 OR '+mode(s)[0]+' OR 合作申请').join('\n'):
       ['"'+seed+'" 孵化器 入营条件','"'+seed+'" 创业社群 近期活动'].join('\n'))
   }},
  {id:24, title:'用竞品样本核对机构', gap:'机构名和已有竞品记录分散，无法定位可先查证的同组公司。',
   apply(s={}) {
     const groups=overlap(s)
     if (!groups.length) return result('todo','待核标签',
       '现有竞品没有同时具备同名组别和 HTTPS 来源的记录，暂不可核验关联。',
       '改查“'+org(s)+' 成员名单 项目批次”。只登记官网明确列出的公司和批次，查不到就标未知，跳过比较。')
     const top=groups[0]
     return result('info',groups.length+' 组可复核',
       '按可回查的去重样本数排列。仅匹配输入的完整组别名称，链接内容、成员关系和合作意向均未验证。',
       '先核 '+top.name+' 的 '+top.examples.length+' 个样本，例如 '+list(top.examples.slice(0,3))+'。交叉检查组织官网的成员名单与批次。')
   }},
  {id:25, title:'设计候选合作对照', gap:'一个组织的响应容易被当作所有同类组织的需求，缺少可比条件。',
   apply(s={}) {
     const names=roster(s).names
     return result(names.length>=2?'info':'todo',names.length>=2?'双组验证':'待补对照',
       '同一形式、同一观察期，记录“'+mode(s)[2]+'”。单场或单家只作定性复盘，不判优劣。',
       names.length>=2?'甲组 '+names[0]+'，乙组 '+names[1]+'。各填［达标机构 / 实际参与机构］，跨组重复另列。积累多场并核实各自分母后再看占比。':
       '以'+org(s)+'为起点，另选一家服务阶段相近、成员来源不同的组织，记录两组入选条件。')
   }},
  {id:26, title:'起草联合活动提案', gap:'没有能让合作负责人快速判断价值和范围的内部材料。',
   apply(s={}) {
     const [format,question,kpi]=mode(s)
     return result(ready(s)&&text(s.product)?'info':'todo','内部提案',
       '内部痛点 · '+topic(s)+'。拟合作方 '+org(s)+'。双方尚未确认，不承诺免费服务。',
       '议题草案 · '+format+'，'+mode(s)[3]+'。\n对象 · '+group(s)+'\n演示 · 用'+product(s)+'和虚构数据。\n验证 · '+question+'？记录'+kpi+'。')
   }},
  {id:27, title:'拆分双方交付责任', gap:'项目负责人不知道该由谁提供样本、验收产物和保管反馈。',
   apply(s={}) {
     const reviewer=text(s.buyer)
     return result(lead(s)&&reviewer?'info':'todo',reviewer?'分工草案':'验收人待定',
       '与'+org(s)+'分工待确认。三方确认前只做内部彩排，不排正式活动，不索取成员明细。',
       '组织方 · 核实'+group(s)+'参与条件［状态 / 日期］\n产品方 · 提供'+product(s)+'脱敏样例［状态 / 日期］\n'+(reviewer||'［待指定的验收人］')+'拟确认交付标准，仅接收机构级汇总［状态 / 日期］')
   }},
  {id:28, title:'编排合作活动议程', gap:'活动只讲产品，结束时没有可核验的参与者成果。',
   apply(s={}) {
     const [format,,kpi,exercise]=mode(s)
     return result(ready(s)?'info':'todo','30 分钟',
       org(s)+' · '+format+'内部彩排。以“'+topic(s)+'”为题，结束前收集自愿反馈。',
       '前 5 分钟讲清任务与样例边界。\n接着 15 分钟，'+exercise+'。\n用 7 分钟交换成果并找一个不足。最后 3 分钟说明自愿反馈方式。会后核对'+kpi+'。')
   }},
  {id:29, title:'倒排准备和复盘日期', gap:'准备、彩排与复盘混在同一天，错过试验观察窗口。',
   apply(s={}) {
     const days=[7,14,30].includes(s.windowDays)?s.windowDays:null
     const start=dateAt(s.today,0)
     if(!days||!start)return result('todo','日期待补','缺少有效起始日或周期。活动前需为组织核验与内部彩排留出时间。',
       '先核对日历起点，再从 7、14、30 天中选择一个周期。暂不承诺活动日期。')
     const eventDay=Math.max(4,Math.floor(days/2))
     return result('info',days+' 天计划',org(s)+' · 内部草案。首尾均计入，彩排后留两个完整自然日。分工未确认则顺延，未创建邀请。',
       start+' 核对机构\n'+dateAt(start,eventDay-3)+' 内部彩排\n'+dateAt(start,eventDay)+' 拟办'+mode(s)[0]+'\n'+dateAt(start,days-1)+' 复核结果')
   }},
  {id:30, title:'区分活动与全站表现', gap:'把全站询价当成合作方带来的结果，导致扩大未验证活动。',
   apply(s={}) {
     const qualified=count(s.qualified)?s.qualified:null, quotes=count(s.quotes)?s.quotes:null
     const known=qualified!==null&&quotes!==null
     return result(known?'info':'todo','归因待核',
       '全站合格咨询 '+(qualified??'未知')+'，有效报价 '+(quotes??'未知')+'。单靠这两项无法确定'+org(s)+'的贡献。',
       !known?'补齐同周期的全站记录，再单列活动实际参与机构和自愿注明来源的咨询。空白继续保留未知。':
       qualified===0&&quotes===0?'先查实际参加的机构数。确认有人参加后复查活动任务与成员痛点是否一致，暂缓增加同类活动。':
       '复盘单 · 自愿注明的来源活动［ ］、首次接触日［ ］、主动说明来自本活动的机构［待核］、跨活动重复［待核］。未说明留空，不能按全站占比分摊。')
   }}
]
const demo=['晨光创业营','远山社群','北岸工坊']
export const probes=[
  {id:21,a:{partners:['晨光创业营','晨光创业营','https://example.org']},b:{partners:demo}},
  {id:22,a:{partners:demo.slice(0,1)},b:{partners:[...demo,'甲营','乙营','丙营']}},
  {id:23,a:{audience:'工业团队'},b:{audience:'工业团队',partners:demo}},
  {id:24,a:{partners:demo},b:{partners:demo,competitors:[{name:'纸桥',group:demo[0],source:'https://example.org/sample'}]}},
  {id:25,a:{partners:demo.slice(0,1)},b:{partners:demo,goal:'sell'}},
  {id:26,a:{goal:'reach'},b:{partners:demo,product:'纸桥',audience:'工业团队',pain:'核对工单',goal:'activate'}},
  {id:27,a:{partners:demo},b:{partners:demo,buyer:'交付主管'}},
  {id:28,a:{partners:demo,goal:'activate'},b:{partners:demo,goal:'retain'}},
  {id:29,a:{today:'2028-02-26',windowDays:7},b:{today:'2027-12-30',windowDays:14}},
  {id:30,a:{qualified:0,quotes:0},b:{qualified:2,quotes:1,partners:demo}}
]
