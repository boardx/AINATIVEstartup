// Planning tool only. No grant, billing operation, recipient, publication or storage.
// One quota period and one unit throughout. Total includes already committed units.
const FIRST=5, LIMIT=20
const valid=n=>Number.isSafeInteger(n)&&n>=0
const filled=t=>typeof t==='string'&&t.trim().length>0
const result=(status,metric,detail,action)=>({status,metric,detail,action})
const intake=s=>[
  ['产品',s.product],['使用人群',s.audience],['待定问题',s.pain],['决策岗位',s.buyer]
].filter(([,v])=>!filled(v)).map(([label])=>label)
const brief=s=>s.goal==='retain'?'续用需要看到的变化':s.goal==='sell'?'预算审批的具体阻碍':
  s.goal==='activate'?'首次使用要完成的任务':s.goal==='reach'?'首批顾客出现的场景':'未来 30 天要做的决定'

function qualify(s) {
  const missing=intake(s)
  if (missing.length) return result('todo','待补 '+missing.length+' 项',
    '申请草稿还缺'+missing.join('、')+'。材料应足以判断报告能否帮助这次决策。',
    '请申请方补充'+brief(s)+'。只收岗位和机构级汇总，不收客户名单及逐笔记录。')
  return result('info','可拟申请表','背景字段已齐。仍需机构自愿申请、同意用途。决策日与可交付日期均待申请方核对。',
    '申请表｜'+brief(s)+' ___｜现用方法 ___｜机构级证据 ___｜决策日 ___｜最晚交付日 ___。交付需留足内部复核时间。')
}

// Validate only inputs required for each calculation. All four counters must
// be present for an allocation. Zero does not mean missing.
const ledger={
  capacity:'本期总额度',reserved:'付费业务预留',perReport:'每份上限',allocated:'本期已分配数'
}
function issue(s,keys){
  const bad=keys.filter(k=>s[k]!=null&&(!valid(s[k])||(k==='perReport'&&s[k]===0)))
  if(bad.length) return result('risk','输入无效',
    bad.map(k=>ledger[k]).join('、')+'需重新核实。每份上限须大于零，资源和名额须使用非负整数。',
    '暂停新增资格。核对计量单位和小数换算，保留原确认记录，不自动修正输入。')
  if(keys.includes('allocated')&&s.allocated>LIMIT) return result('risk','超过上限',
    '累计分配 '+s.allocated+' 家，超过拟议总上限 '+(s.allocated-LIMIT)+' 家。不得直接清零后重新分配。',
    '冻结新增名额，核查重复登记和已承诺的交付。单独处理超额，禁止转为付费。')
  const missing=keys.filter(k=>s[k]==null)
  if (missing.length) return result('todo','待核 '+missing.length+' 项',
    '缺少'+missing.map(k=>ledger[k]).join('、')+'。暂不规划新增名额，已有承诺单独保留。',
    '使用同一试点期的核实总额，含已分配部分。确认没有发生的项目请填 0，无法确认则留空。')
}
const required=Object.keys(ledger)
const available=s=>BigInt(s.capacity)-BigInt(s.reserved)
const occupied=s=>BigInt(s.allocated)*BigInt(s.perReport)
const additional=s=>{
  const raw=(available(s)-occupied(s))/BigInt(s.perReport)
  return raw>0n?Math.min(LIMIT-s.allocated,Number(raw)):0
}
const firstRemaining=s=>Math.max(0,FIRST-s.allocated)

// Local replay: retries are idempotent. Another account cannot retrieve
// an existing application, even if it claims to represent the same organization.
function duplicate(s) {
  const check=issue(s,required)
  if(check)return check
  const room=Math.min(firstRemaining(s),additional(s))
  const seen=new Map()
  function submit(org,account){
    if(seen.has(org))return seen.get(org)===account?'返回原申请':'核验归属'
    if(seen.size>=room)return '待核'
    seen.set(org,account)
    return '模拟占位'
  }
  const first=submit('sample','A'),again=submit('sample','A'),alternate=submit('sample','B')
  return result('info','演练新增 '+seen.size+' 家',
    '同一机构本地演练。首次'+first+'，再次'+again+'，换账号'+alternate+'。未写入真实申请。',
    '验收时重放同账号超时与跨账号申请。一家机构只占一席，未确权的账号不能读取原报告。')
}
function stages(s) {
  const check=issue(s,['allocated'])
  if(check)return check
  const n=s.allocated
  if(n===LIMIT)return result('info','名额已满',
    '20 家上限已达到。取消、失败或未领取的席位都需核账，不能因跨日自动补发。',
    '停止新增申请，先核实现有参与方能否领取，再汇总仍需补救的交付。')
  if(n<FIRST)return result('info','首批余 '+(FIRST-n)+' 席',
    '已分配 '+n+' 家。首批按 5 家封顶，另 15 家暂不开放。此处只核对人数，尚未计算资源。',
    '为首批保留验收记录。未通过逐份领取、扣费和隐私检查前，不启动第二批。')
  return result('todo','后续余 '+(LIMIT-n)+' 席',
    '首批分配已满，后续 15 席中已分配 '+(n-FIRST)+' 席。分配数本身无法证明首批验收通过。',
    '核对首批 5 家的独立验收记录和试点授权有效期。缺少任一项，暂停新增。')
}
function reserve(s) {
  const check=issue(s,['capacity','reserved'])
  if(check)return check
  const balance=available(s)
  if(balance<=0n)return result('risk',balance===0n?'无机动额度':'预留缺 '+(-balance),
    '本期核实总额 '+s.capacity+'，付费业务需预留 '+s.reserved+'，没有可用于试点的剩余资源。',
    '停止新增。先保障付费交付并复核资源重置时间，禁止自动切换到收费服务。')
  return result('info','试点池 '+balance,
    '从总额 '+s.capacity+' 中扣除付费业务预留 '+s.reserved+' 后，可供全部试点使用的上限为 '+balance+' 个单位。',
    '注明额度来源和重置日。模型、检索、交付分别测算，按最少份数规划。Team 每日 24 次为单账号分析尝试上限，含重试，不保证 24 份交付。')
}
function units(s) {
  const check=issue(s,['capacity','reserved','perReport'])
  if(check)return check
  const balance=available(s)
  if(balance<0n)return reserve(s)
  const cost=BigInt(s.perReport),fit=balance/cost
  const remaining=valid(s.allocated)?fit-BigInt(s.allocated):null
  const note=remaining===null?'已分配量待核。':remaining<0n?'现有承诺超出容量。':'已包含 '+s.allocated+' 份，资源还可支持 '+remaining+' 份。'
  return result(fit&&(remaining===null||remaining>=0n)?'info':'risk','容量 '+fit+' 份',
    '试点池 '+balance+' ÷ 每份 '+cost+'，共 '+fit+' 份，余 '+(balance%cost)+' 个单位。'+note,
    fit?'确认上限覆盖生成、重试和领取。按完整份数向下取整，容量不能替代试点授权。':'连一份完整交付都无法覆盖。仅保留免费预览，等待额度核实或重置。')
}
function obligations(s) {
  const check=issue(s,required)
  if(check)return check
  const left=available(s)-occupied(s)
  const math='总额 '+s.capacity+' − 预留 '+s.reserved+' − 已发 '+s.allocated+' × 每份 '+s.perReport+' = '+left+' 个单位。'
  return left<0n?result('risk','履约缺 '+(-left),
    math+'现有承诺已超出本期额度。',
    '立即暂停扩量。先核对已承诺交付、剩余用量和异常重试，再决定是否延期。禁止先放号后补费。'):
    result('info','未承诺 '+left,
      math+'余额只供新增申请测算。',
      '对照试点期总量核账。如果填的是扣减后的余额，先换算回总量，避免将旧任务重复扣减。')
}
function stageGap(s) {
  const check=issue(s,required)
  if(check)return check
  if(s.allocated===LIMIT)return stages(s)
  const n=s.allocated<FIRST?FIRST:LIMIT, need=n-s.allocated
  const left=available(s)-occupied(s)
  if(left<0n)return obligations(s)
  const total=BigInt(need)*BigInt(s.perReport)
  const gap=total-left
  const math='补至 '+n+' 家需 '+need+' 份 × '+s.perReport+' = '+total+' 个单位。'
  return gap>0n?result('todo','补齐差 '+gap,
    math+'还差 '+total+' − 余额 '+left+' = '+gap+' 个单位。目前能再覆盖 '+additional(s)+' 份。',
    '按可交付的完整份数缩小规模，不低估重试或压缩报告质量。额度更新后再测。'):
    result('info','补齐余 '+(-gap),math+'余额 '+left+' 个单位可覆盖该阶段，补齐后余 '+(-gap)+' 个单位。',
    '仍需核对授权、逐份验收和其他资源。单项额度足够时也不直接扩量。')
}
function acceptance(s) {
  const check=issue(s,['allocated'])
  if(check)return check
  const n=s.allocated
  if(n===0)return result('todo','先做隔离验收',
    '尚未分配名额。需用合成申请分别覆盖首次领取、过期、重复提交及错误账户，不能触发真实支付。',
    '验收要求为正确账号能取回，其他账号被拒绝，无绑卡、扣款或自动续订。任一失败就不开放申请。')
  const first=Math.min(n,FIRST)
  return result('todo','首批待核 '+first+' 份',
    '请为已分配的首批 '+first+' 份核对凭证。'+(n>FIRST?'再单列后续 '+(n-FIRST)+' 份。':'')+
    (valid(s.delivered)?'全局交付数无法证明这些试点均可领取。':'未提供试点逐份验收证据。'),
    '逐份凭证｜生成时间 ___｜本人可领且他人被拒 ___｜实际取回时间或未知 ___｜零账单且无订阅 ___。失败优先修原报告。')
}
function feedback(s) {
  const check=issue(s,['allocated'])
  if(check)return check
  const follow=s.goal==='retain'?'上次比较后，哪条证据已经改变？':
    s.goal==='sell'?'预算负责人还缺哪项依据？':
    s.goal==='reach'?'接下来会优先服务哪一类客户？':'哪一步最妨碍你完成首次任务？'
  const timing=s.allocated===0?'尚无已分配名额，先预览问题。':
    '已分配 '+s.allocated+' 席，只在参与者主动取回后提供反馈入口。'
  return result('info',s.allocated?'领取后自愿答':'仅反馈草案',
    timing+'反馈、购买意向和真实成交分别记录，跳过不影响领取。',
    follow+'两周后自愿记录同类任务的原表格耗时 ___ 分钟、报告含复核耗时 ___ 分钟、决策变化 ___。仅在用户主动选择后展示订阅说明。')
}
function decision(s) {
  const check=issue(s,required)
  if(check)return check
  if(available(s)<occupied(s))return obligations(s)
  if(s.allocated===LIMIT)return stages(s)
  const remaining=additional(s)
  if(!remaining)return result('risk','新增容量为 0',
    '保留已承诺的资源后，不足以覆盖下一份完整诊断。现有免费预览与试点资格分开。',
    '停止新增，仅保留现有免费预览。等新额度得到确认后，按相同周期重新计算。')
  if(s.allocated>=FIRST)return result('todo','扩批待审批',
    '核对 20 家总上限和剩余资源后，后续理论上最多再覆盖 '+remaining+' 家。无法证明首批已验收。',
    '当前不开放后续名额。核清首批全部可领取、零扣款、无重大异常、有独立授权后，再排下一批。')
  const plan=Math.min(firstRemaining(s),remaining)
  return result('todo','首批拟增 '+plan+' 家',
    '首批余 '+firstRemaining(s)+' 席。按本项余额 '+(available(s)-occupied(s))+' ÷ 单份 '+s.perReport+'，取整后最多增 '+plan+' 家（已限首批）。',
    '分别复算模型、检索和交付，取三者最小值。缺任一额度、去重验收或试点授权均不发放。')
}

export const steps=[
  {id:51,title:'核对诊断申请的决策背景',gap:'没有区分材料完整和机构自愿申请',apply:qualify},
  {id:52,title:'演练同一机构重复申请',gap:'最后一个名额被占用后重试可能变成新申请或误拒',apply:duplicate},
  {id:53,title:'分开首批与后续名额',gap:'总人数未满时可能跳过首批五家的验收',apply:stages},
  {id:54,title:'先留足付费交付额度',gap:'试点规划可能挤占付费客户资源',apply:reserve},
  {id:55,title:'折算完整报告容量',gap:'未将重试上限和零散余量折算为可完整交付的份数',apply:units},
  {id:56,title:'核算已分配的履约缺口',gap:'已分配未交付的名额可能被重复使用',apply:obligations},
  {id:57,title:'算清补齐本批的缺口',gap:'不清楚要覆盖完整批次还差多少资源',apply:stageGap},
  {id:58,title:'核对每份报告的领取状态',gap:'全局交付数量容易被误当成免费试点的验收凭证',apply:acceptance},
  {id:59,title:'设计领取后的自愿复核',gap:'同一套反馈问题无法检验不同阶段的决策价值',apply:feedback},
  {id:60,title:'汇总可提审的新增名额',gap:'理论容量和实际可发名额缺少统一边界',apply:decision}
]
const sample={capacity:120,reserved:60,perReport:10,allocated:0}
export const probes=[
  {id:51,a:{goal:'reach'},b:{product:'纸桥',audience:'分析团队',pain:'核对清单',buyer:'团队主管',goal:'sell'}},
  {id:52,a:{...sample,allocated:4},b:{...sample,allocated:5}},
  {id:53,a:{allocated:2},b:{allocated:20}},
  {id:54,a:sample,b:{capacity:50,reserved:60}},
  {id:55,a:{...sample,capacity:127},b:{...sample,perReport:0}},
  {id:56,a:{...sample,allocated:3},b:{...sample,allocated:7}},
  {id:57,a:{...sample,allocated:2},b:{...sample,allocated:5}},
  {id:58,a:{allocated:0},b:{allocated:8,delivered:8}},
  {id:59,a:{allocated:0,goal:'retain'},b:{allocated:2,goal:'sell'}},
  {id:60,a:sample,b:{...sample,allocated:5}}
]
