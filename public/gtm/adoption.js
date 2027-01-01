// All outputs are proposed work samples for internal use. No identity, purchase
// intent, review approval, or evidence of customer satisfaction is inferred.
const t = x => typeof x==='string'?x.trim().replace(/\s+/gu,' '):''
const valid = n => Number.isSafeInteger(n) && n>=0
const see = n => valid(n)?n+' 家':'待核'
const product = s => t(s.product)||'［产品］'
const work = s => t(s.pain)||'［卡住的工作］'
const actor = s => t(s.audience)||'［经办岗位］'
const owner = s => t(s.buyer)||'［接收岗位］'
const check = s => t(s.proof)||'［待核验收依据］'
const out = (status,metric,detail,action)=>({status,metric,detail,action})
function workSample(s) {
  const query=t(s.pain)
  if (/交接|转交|交给|汇报|审批|主管|负责人|handoff|approv/i.test(query))
    return ['成果交接','上次工作完成时','一份能转交的决策单','接收人须脱离演示独立写出一项待决定事项、下一步和责任岗位']
  if (/试用|激活|注册|开户|上手|初次|首次|trial|signup|onboard/i.test(query))
    return ['首次使用','第一次打开产品时','一份真实任务的试做结果','让新用户在不查操作指南的情况下完成同类第二题']
  if (/选型|选择|比较|评估|竞品|替代|市场|compare|evaluat/i.test(query))
    return ['方案取舍','下次方案评审前','一张同口径对照表','请评审人指出一个会改变推荐结果的条件']
  if (/复用|复购|续约|留存|更新|再次|repeat|renew/i.test(query))
    return ['再次决策','出现新证据时','一份前后变化清单','换一组输入，核对上次结论是否仍成立']
  if (/核对|核验|核销|发票|工单|错误|审计|差异|review/i.test(query))
    return ['例外处理','日常核对遇到差异时','一条附有原始依据的例外记录','交给第二人按原始样本复查差异和处置方式']
  return ['待验证任务','下次遇到同类问题时','一张任务结果单','让下一位经办人按结果单继续工作']
}

const entrances={
  owned:['独立浏览','隐藏销售解说，从官网公开入口开始','未找到入口、误选任务、缺样本而退出'],
  partner:['活动后自用','撤掉主持人的投屏和示范，让成员从空白页重新开始','请求示范、未能独立返回、找不到上次结果'],
  community:['碎片时间','从手机短暂打开后关闭页面，再回到桌面独立完成','内容丢失、必须重新开始、重复填写同一字段']
}
function channel(s){
  return Object.hasOwn(entrances,s.channel)?entrances[s.channel]:['入口待选','确认用户实际从哪里开始','入口名称、进入场景、第一步']
}
function remote(s){
  return /远程|分布式|异地|跨时区|异步|混合办公|remote|distributed|async/i.test([s.audience,s.pain].map(t).join(' '))
}
function proof(s) {
  const p=t(s.proof)
  if(!p) return ['todo','缺验收依据','给出一份拿到结果后能直接打开的原始材料。']
  if(workSample(s)[0]==='成果交接' && !/接收|交接|接手|独立判|独立写|handoff/i.test(p))
    return ['todo','缺交接证据','首次任务数和实付数无法验证交接。']
  if(!/\d|来源|链接|原始|记录|清单|时长|日志|计时|报表|凭证|复核|样本|原文|发票|截图|文件|文档|证据|案例|数据|表格|log\b|source|file\b|record|sample/i.test(p))
    return ['todo','待具体化','补一份能复查的材料、观察办法或数字口径。']
  return ['info','已有线索','请第二人照材料独立复演，写下结果和不一致之处。']
}
function decision(s){
  switch(workSample(s)[0]){
    case '成果交接':return '采用独立交接，还是保留现场讲解'
    case '首次使用':return '开放空白操作，还是保留带样本引导'
    case '方案取舍':return '进入小范围验证，还是保留现行方案'
    case '再次决策':return '沿用上次决定，还是根据变化重评'
    case '例外处理':return '按标准流程处理，还是交给第二人复核'
    default:return '启动小规模验证，还是先补任务证据'
  }
}
function reviewMode(s){
  if(!t(s.buyer)||!t(s.audience))return '待指定'
  return t(s.buyer).normalize('NFKC').toLowerCase()===t(s.audience).normalize('NFKC').toLowerCase()?'同岗位':'跨岗位'
}
export const steps=[
  {id:31,title:'把痛点改写成工作任务',gap:'用户只有宽泛痛点，团队无法决定应该做哪一种体验原型。',
   apply(s={}) {
     const [kind,trigger,artifact,accept]=workSample(s)
     return out(!t(s.audience)||kind==='待验证任务'?'todo':'info',kind,
       '根据“'+work(s)+'”拟定的任务。先和实际工作核对，再决定是否保留这个场景。',
       trigger+'，由'+actor(s)+'用'+product(s)+'产出'+artifact+'。完成后，'+accept+'。')
   }},
  {id:32,title:'复现进入产品的第一刻',gap:'同一个引导流程掩盖了从合作活动回到个人操作时的断点。',
   apply(s={}) {
     const [name,first,risks]=channel(s)
     return out(name==='入口待选'?'todo':'info',name,
       '观察'+actor(s)+'能否独立开始。给出任务“'+work(s)+'”。如有提示，另记为引导后完成。',
       first+'。发生才勾选 · '+risks+'。首停［页面 / 秒数］，未停留填无。')
   }},
  {id:33,title:'选择最小可试原型',gap:'无样本、全员卡住与有人完成的团队都被要求制作完整演示。',
   apply(s={}) {
     const a=s.activated,n=s.trials,item=workSample(s)[2]
     if((a!=null&&!valid(a))||(n!=null&&!valid(n))||(valid(a)&&valid(n)&&a>n))
       return out('risk','批次待核','完成量和试用量无法描述同一批工作。','先核对机构、起止日及首次任务定义，再决定是否增加引导步骤。')
     if(!valid(a)||!valid(n)||n===0)return out('todo','纸面原型',
       '当前没有可用的首次使用基线。先测试用户是否认得一个有用的结果，再开发完整路径。',
       '画出'+item+'，请'+actor(s)+'圈出能直接用于下一项工作的字段。只保留被实际采用的字段。')
     if(a===0)return out('risk','带样本原型',
       '这批 '+n+' 家都未完成首次任务。先检查是否拿得到合适输入，再判断需要哪些解释。',
       '提供一份可替换的虚构样本，一次只改一个字段。观察能否得到'+item+'，记录首个必须求助的位置。')
     return out('info','空白复做',
       '已有 '+a+' 家完成首次任务。汇总数字无法识别其中多少依赖引导，下一轮要单独检查。',
       '参考'+item+'，换输入从空白复做。逐份填［样本编号 / 引导来源及次数］。分开登记独立完成、求助后完成和未完成，三组总数须等于复做样本数。')
   }},
  {id:34,title:'写出成果验收条件',gap:'结果只有一句主张，接收人无法判断能否继续采用。',
   apply(s={}) {
     const [state,label,advice]=proof(s)
     const [kind,,,test]=workSample(s)
     return out(state,label,'用户提供 · '+check(s)+'。仅检查描述是否有可核线索，具体事实仍需复查。',
       advice+'验收动作 · '+test+'。'+(kind==='成果交接'?'独立通过率按通过机构数除以参与交接测试的去重机构数。分母为零时留空。':'若无法复现，注明缺失输入，退回原任务。'))
   }},
  {id:35,title:'对比真实工作负担',gap:'只量新工具单次生成时间，漏掉返工和交接的总成本。',
   apply(s={}) {
     const old=t(s.alternative),next=t(s.product)
     if(!old||!next||old.toLowerCase()===next.toLowerCase())return out('todo','缺少对照',
       '需要两种确实不同的工作方式和同一份交付标准，才能比较操作负担。',
       '填写当前做法与拟测产品。用同一份脱敏输入完成“'+work(s)+'”，先写下原有流程的准备和返工步骤。')
     return out('info','两次交叉复做',
       '两人按相反顺序各跑两种做法。固定输入长度、字段数和异常数，从打开输入计到接收方确认。记录样本号和返工原因。',
       [old,next].map(x=>x+' · 准备［ ］分 / 制作［ ］分 / 返工［ ］分 / 交接［ ］分').join('\n')+'\n四段相加，仅在成果同样可用时比较总时长。')
   }},
  {id:36,title:'安排独立交接测试',gap:'现场讲解会掩盖使用者和接收人对成果的不同理解。',
   apply(s={}) {
     const type=reviewMode(s)
     if(type==='待指定')return out('todo',type,'经办者或接收者尚未明确。只有一方的工作记录无法判断交接是否完成。',
       '为'+workSample(s)[2]+'指定交出和接收岗位，只需要角色名称。确认由谁决定继续、补证或撤回。')
     const exercise=remote(s)?'只共享脱敏副本。独立作答后对照，附接收与决定时间。':
       '收起演示屏，交出脱敏副本。给接收人两分钟独立作答，讲解人不提示。'
     return out('info',type+(remote(s)?'异步':'现场'),
       type==='同岗位'?'岗位名称一致，选择另一位同岗经办人复核，若只有一人则换一天复做并注明自评。':
       actor(s)+'负责生成，'+owner(s)+'独立判断。两方先各自记录下一步，再核对理解是否一致。',
       exercise+'分别选继续、补证或撤回。冲突时只改歧义字段，建议最多重测两轮。仍冲突则暂停采用，记明原因。')
   }},
  {id:37,title:'生成一页内部交接单',gap:'试用结果停留在经办人页面，预算负责人无法直接接手。',
   apply(s={}) {
     const fields=[['产品',s.product],['经办岗位',s.audience],['接收岗位',s.buyer],['任务',s.pain],['依据',s.proof]]
     const handoff=workSample(s)[0]==='成果交接'
     const missing=fields.filter(([,v])=>!t(v)).map(([label])=>label)
     if(handoff&&t(s.proof)&&proof(s)[0]==='todo')missing.push('独立判断记录')
     const basis=handoff?'接收人独立判断记录［编号 / 时间］'+(proof(s)[0]==='todo'?'':' · '+check(s)):check(s)
     return out(missing.length?'todo':'info',missing.length?'待补 '+missing.length+' 项':'待内部评审',
       missing.length?'缺少'+missing.join('、')+'。先补齐方括号内的材料，保留未核状态。':
       '仅供内部使用。手填依据仍须复核，接收人确认决定前不应记录为通过或成交。',
       product(s)+' · '+actor(s)+' 交给 '+owner(s)+'\n待决定 · '+decision(s)+'\n交付物 · '+workSample(s)[2]+'\n验收依据 · '+basis+'\n决定［继续 / 补证 / 撤回］ 责任岗位［ ］ 复核日［ ］')
   }},
  {id:38,title:'主持内部共创评审',gap:'共创会议没有明确分工和结束条件，容易退回泛泛讨论。',
   apply(s={}) {
     const [state]=proof(s)
     const agenda=state==='todo'?'逐项注明缺失的原始材料和取证岗位':'由另一人照现有依据复演，标出第一处不一致'
     return out('info',remote(s)?'异步共创':'25 分钟共创',
       '评审主题 · '+work(s)+'。只改一处。结束前填［日期-版本号 / 取证岗位 / 下次复做日期］。由发现问题的岗位先取证。',
       (remote(s)?'第一轮分别批注。第二轮'+agenda+'。第三轮汇总冲突，保留一份可撤销的修改。':
       '前 5 分钟静默试做，接着 10 分钟'+agenda+'。用 7 分钟改一处原型，最后 3 分钟定责任人。')+
       '由'+actor(s)+'提交复演记录，'+owner(s)+'记录决定。')
   }},
  {id:39,title:'设计下一次重开任务',gap:'重复打开同一个页面也容易被当作用户已经形成使用习惯。',
   apply(s={}) {
     const n=s.repeats, previous=s.previous?.repeats
     const countKnown=valid(n)
     const cue=!countKnown?'先明确一次新任务的判定条件':n===0?'把上次可用的产物保留为下次模板':'让经办人只更新这次发生变化的输入'
     const observe=!countKnown?'定义复用':n===0?'从头复做':valid(previous)&&previous>0?'查连续使用':'核实第二次'
     return out(countKnown&&n>0?'info':'todo',observe,
       '重复使用机构 · 本期 '+see(n)+'，上期 '+see(previous)+'。两期总量无法确认同一机构留存或续费。',
       cue+'。'+workSample(s)[1]+'，记录新证据和变化。仅重开页面不计入新任务。有授权时在原系统按机构去重对齐，只填［两期重合 / 本期新增］汇总。')
   }},
  {id:40,title:'安排交付后的例外处理',gap:'交付状态缺失和到期未复购的团队混在一起，无法分派下一步工作。',
   apply(s={}) {
     const {paid,delivered,renewed,eligible}=s
     const invalid=[paid,delivered,renewed,eligible].some(x=>x!=null&&!valid(x))
     if(invalid||(valid(delivered)&&valid(paid)&&delivered>paid)||(valid(renewed)&&valid(eligible)&&renewed>eligible))
       return out('risk','范围冲突','交付机构需属于实付批次，复购机构需属于可续批次。当前记录存在范围冲突。','先由数据负责人分开核对各自批次，排除测试、赠送及跨期订单，再安排后续任务。')
     if(!valid(paid)||!valid(delivered))return out('todo','交付待核','实付 '+see(paid)+'，已交付 '+see(delivered)+'。交付进度未知。','让交付岗位核对原订单是否可在同一账户取回。补齐实付与交付数据后再排复用测试。')
     if(delivered<paid)return out('risk','优先履约','本批实付 '+paid+' 家，已交付 '+delivered+' 家。同批实付与交付相差 '+(paid-delivered)+' 家。建议当日按原订单逐一核查，优先遵守已承诺的更短时限。','处理中查进度。已完成却打不开时，核对原账户并修复原领取入口。状态不明时暂停重试，留待核查。记录［核查时间 / 结论 / 复验结果］，避免重复发送。')
     if(valid(eligible)&&valid(renewed)&&renewed<eligible)return out('info','回查用途',
       '可续批次中有 '+(eligible-renewed)+' 家尚无复购记录，仅凭缺口无法判断原因。','从已获准的使用记录检查本周是否有新任务。把暂无新需求、成果无法重用、证据不足分开，留待内部复核。')
     return out('info',paid?'核验取回':'演练交付',paid?'同批实付与交付数量一致，用户是否实际领取及采用还要单独核实。':'本批没有实付机构。可用虚构样本练习完成后的接手流程。',
       paid?'在已授权的取回记录里核查是否能由原账户继续工作。另记新任务的结果变化，不能从交付推断使用。':
       '准备一份虚构成果，让不同岗位演练同账户查看和下一步交接，演练数据与业务记录分开。')
   }}
]

const team={audience:'远程设计团队',buyer:'设计总监',product:'虚构设计台',pain:'报告没交给主管'}
export const probes=[
  {id:31,a:team,b:{...team,pain:'不确定选择哪个市场'}},
  {id:32,a:{channel:'partner'},b:{channel:'community'}},
  {id:33,a:{trials:12,activated:0},b:{trials:12,activated:7}},
  {id:34,a:{proof:'非常便捷'},b:{proof:'原始日志复核'}},
  {id:35,a:{...team},b:{...team,alternative:'共享文档'}},
  {id:36,a:{audience:'主管',buyer:'主管'},b:team},
  {id:37,a:{...team,proof:'统计首次任务与实付数量'},b:{...team,proof:'接收人复核记录'}},
  {id:38,a:{...team,proof:'接收人独立判断的原始报表'},b:{audience:'现场工程师',buyer:'主管'}},
  {id:39,a:{repeats:0},b:{repeats:2,previous:{repeats:1}}},
  {id:40,a:{paid:5,delivered:3},b:{paid:5,delivered:5,eligible:4,renewed:1}}
]
