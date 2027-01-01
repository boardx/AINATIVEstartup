// USD scenarios only. No purchase, billing, lead scoring or change to entitlements.
// This is the published Team monthly fee in whole dollars. See src/plans.ts.
const fee = 199
const card = (status,metric,detail,action) => ({status,metric,detail,action})
const amount = value => Number.isSafeInteger(value) && value >= 0
const dollars = n => n.toLocaleString('en-US',{maximumFractionDigits:2})+' 美元'
const sign = n => n > 0 ? '+' : ''
const text = (value, limit=36) => typeof value === 'string'
  ? Array.from(value.replace(/https?:\/\/\S+/giu, '〔链接略〕').replace(/[\u0000-\u001f\u007f<>]/gu,' ').replace(/\s+/gu,' ').trim()).slice(0,limit).join('')
  : ''
const labor = s => amount(s.hours) && amount(s.hourlyRate) && Number.isSafeInteger(s.hours*s.hourlyRate) ? s.hours*s.hourlyRate : null
const surplus = s => amount(s.price) && amount(s.variableCost) ? s.price-s.variableCost : null
const noLabor = () => card('todo','工时价值待核','缺少可用于估算的每月节省工时或每小时价值。暂不建议为节时购买订阅。',
  '比较两次同类型任务的净耗时，扣除核对来源和返工时间，按月汇总。请按非负整数填写工时和美元时薪。')
const noSale = () => card('todo','每单贡献待核','请填写你自己产品的每单价格和可变成本，金额使用同一种美元口径。','成本可包含履约、推理和支付处理等随订单变化的费用。未知值先留空。')
const timing = '同题计时两次，含准备、核验、返工和重试。旧做法 __ / __ 分钟，新做法 __ / __ 分钟。'
const limit = '免登录预览仅核对 3 家候选及来源。Team 单账户每日最多 24 次深度分析尝试，含重试。'
function clock(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return null
  const ms=Date.parse(value+'T00:00:00Z')
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===value ? ms : null
}
const preconditions = s => [
  [text(s.pain),'具体决策'],[text(s.audience),'目标客群'],[text(s.alternative),'现行做法'],[text(s.proof),'验收证据']
].filter(([value])=>!value).map(([,label])=>label)
export const steps = [
  {
    id:91, title:'核算自己产品的单笔贡献', gap:'容易把本企业的订单价格和研究工具月费混在同一栏',
    apply(s={}) {
      const gain=surplus(s)
      if (gain===null) return noSale()
      return card(gain<=0?'risk':'info',dollars(gain)+'/单',
        '按输入假设，'+(text(s.product)||'你的产品')+'每笔 '+dollars(s.price)+'，扣 '+dollars(s.variableCost)+' 可变成本。请用本企业合同价和履约记录复核。',
        gain<=0?'先降低单笔履约成本。当前每新增一单都无法提供正贡献，暂停用销量论证新采购。':
          '把每笔 '+dollars(gain)+' 作为测算基数。另列 Global Startup Team 每月 '+dollars(fee)+'，切勿把月费重复扣进每单成本。')
    }
  },
  {
    id:92, title:'计算月度节时回报', gap:'节省工时没有对应的月度价值或与订阅费可比的回报',
    apply(s={}) {
      const value=labor(s)
      if (value===null) return noLabor()
      const net=value-fee
      const percent=(net/fee*100).toLocaleString('en-US',{maximumFractionDigits:1})
      return card(net>0?'info':'risk',sign(net)+dollars(net)+'/月',
        '待实测假设 · 每月省 '+s.hours+' 小时，每小时 '+dollars(s.hourlyRate)+'，时间价值 '+dollars(value)+'。仅扣 Team 月费后的回报率约 '+percent+'%。',
        timing+'\n以财务认可的时薪重算工时估值。'+(net<=0?'暂不购买。':'仍需验证实际经济收益。'))
    }
  },
  {
    id:93, title:'找到节时保本点', gap:'仅有费用总数，试用时不知道应该计时验证多少分钟',
    apply(s={}) {
      if (!amount(s.hourlyRate)) return noLabor()
      if (!s.hourlyRate) return card('risk','无法靠节时覆盖','每小时的价值填为零，增加节省时长也无法抵扣 Team 月费。','先确定有没有可验证的业务收益，缺证据时暂不购买。')
      const mins=Math.ceil(fee*60/s.hourlyRate)
      const gap=amount(s.hours)?Math.max(0,mins-s.hours*60):null
      const at = n => Math.ceil(fee*60*5/n/s.hourlyRate)
      return card(gap?'todo':'info',mins+' 分钟/月',
        '按时薪 '+dollars(s.hourlyRate)+' 估算，Team 月费需净省 '+mins+' 分钟。时薪低 20% 需 '+at(4)+' 分钟，高 20% 需 '+at(6)+' 分钟。',
        (gap===null?'待填每月节省时长。':gap?'按输入每月 '+(s.hours*60)+' 分钟估计还差 '+gap+' 分钟。':'当前估计达到保本线。')+'取两次实测净省分钟的较低值乘月任务数，复核门槛。')
    }
  },
  {
    id:94, title:'换算需要新增的订单', gap:'把既有成交或订单总额误算为新工具带来的增长',
    apply(s={}) {
      const gain=surplus(s)
      if (gain===null) return noSale()
      if (gain<=0) return card('risk','无保本单量','每单贡献未超过零，无法从新增订单中抵扣每月 '+dollars(fee)+'。','暂停以新增订单为由购买，先复核交付范围和每笔实际成本。')
      const count=Math.ceil(fee/gain)
      return card('info','至少 '+count+' 单/月','纯保本参照 · Team 月费相当于 '+count+' 单的贡献门槛，扣除可变成本后合计贡献 '+dollars(count*gain)+'。',
        '没有获客效果或因果证据。不把已有实付、销售目标或假设成交填入工具的预期收益。')
    }
  },
  {
    id:95, title:'压力测试节时落差', gap:'只给最乐观预测，忽略工具学习和新流程带来的回报折损',
    apply(s={}) {
      const value=labor(s)
      if (value===null) return noLabor()
      const scenarios=[50,75,100].map(p=>p+'% 时 '+dollars(value*(p/100)-fee))
      return card(value<=fee*2?'risk':'info',value<=fee*2?'减半后无盈余':'减半后仍有盈余',
        '以每月 '+dollars(value)+' 节时假设测算，扣除 Team 月费后的余额\n'+scenarios.join('，')+'。',
        value<=fee*2?'若只兑现一半就没有盈余，先比较两次真实工作的时间记录，避免按乐观预测购买。':
          '用两次实测的较低节时重算月度价值，并扣除额外迁移成本。结果仍为正再讨论付费。')
    }
  },
  {
    id:96, title:'给切换成本划上限', gap:'培训、返工和接入成本没有进入购买前的预算约束',
    apply(s={}) {
      const value=labor(s)
      if (value===null) return noLabor()
      const room=value-fee
      if (room<=0) return card('risk','无额外余量','首月时间价值 '+dollars(value)+'，仅订阅就需 '+dollars(fee)+'。没有余量吸收迁移成本。',
        '首月迁移工时上限为 0 分钟。先采用现有工具或免费预览，不预支未来增长。')
      const mins=Math.floor(room/s.hourlyRate*60)
      return card('info',dollars(room)+' 余量',
        '若要求首月回本，额外接入成本最多 '+dollars(room)+'。仅用人力切换时，相当于最多 '+mins+' 分钟。',
        '工时上限 =（首月余量减外购费）÷ 实际时薪，最低为零。复核工时只算一次。用完上限即无盈余。')
    }
  },
  {
    id:97, title:'选择最低承诺的验证方式', gap:'尚未明确客户需要的交付，容易过早推进订阅',
    apply(s={}) {
      const missing=preconditions(s)
      if (missing.length) return card('todo','先用免费预览','还缺'+missing.join('、')+'。现在建议先免费核对 3 家候选及来源。',
        '预览时检查是否涉及同一个采购任务。先补“'+missing[0]+'”，无法改变决策就暂不订阅。')
      return card('info','先核对交付范围',
        '免费预览可以核对候选及来源。若只需这一步，可以继续免费使用。订阅简报另含两周实验、调整条件与复核表。',
        '与“'+text(s.alternative,24)+'”对照。填入可复查来源 __ 项 / 所引来源 __ 项。核实完整简报的实验能否改变下一步。实付只查自己的账务记录。')
    }
  },
  {
    id:98, title:'排定采购复核日', gap:'使用结束后缺少具体的复核时间与决定标准',
    apply(s={}) {
      const today=clock(s.today)
      const days=[7,14,30].includes(s.windowDays)?s.windowDays:null
      if (today===null || !days) return card('todo','待定复核日','请选择有效的开始日期和 7、14 或 30 天的内部评估窗口。','首次比较前记录当前耗时和产物质量。评估窗口不代表免费使用期限。')
      const date=n=>new Date(today+n*86400000).toISOString().slice(0,10)
      const end=date(days)
      return card('info',end+' 复核',
        s.today+' 记录原耗时，'+date(Math.floor(days/2))+' 同题复测，'+end+' 比较净省分钟与来源可复核率。',
        '可复核率 = 有原文支持的引用数 ÷ 总引用数。没有引用时留空。内部评估日不会自动提醒、购买或取消续费。')
    }
  },
  {
    id:99, title:'起草可交接的采购摘要', gap:'评估结论无法带回预算讨论，单账户限制和替代方案常被遗漏',
    apply(s={}) {
      const value=labor(s)
      const problem=text(s.pain)
      const brief=problem?'待解决事项 · '+problem:'待解决事项尚未描述'
      return card(problem && value!==null?'info':'todo','采购草稿',
        brief+'。现行方案 · '+(text(s.alternative)||'待补')+'。月度节时估值 · '+(value===null?'待核':dollars(value))+'。',
        '备选 Global Startup Team，每月 199 美元，单账户每日最多 24 次深度分析尝试，含重试，按月自动续费，可取消。\n待核 · 净省 __ 分钟/月  实际时薪 __ 美元  已确认取消条款 □')
    }
  },
  {
    id:100, title:'说明现在是否值得买', gap:'忽略不购买理由，直接把模型评分当作客户付费意愿',
    apply(s={}) {
      const value=labor(s)
      const missing=preconditions(s)
      const reason=value===null?'节时收益缺少可靠估值':
        value<=fee?'月度节时价值尚未超过 199 美元月费':
        missing.length?'仍缺'+missing.join('、'):
        value<=fee*2?'仅兑现一半节时价值时，月费会吃掉全部盈余':''
      const gap=value!==null && value<fee ? '，还差 '+dollars(fee-value) : ''
      if (reason) return card(value===null||missing.length?'todo':'risk','暂不购买',
        '仅按 Team 测算。'+reason+gap+'。客户真实付费意愿未知。',
        limit+'\n先做两次同题比较。预览频率以实际页面限制为准。')
      return card('info','可进入付费评估',
        '若预估节时只兑现一半，扣除 Team 月费后每月仍有 '+dollars(value/2-fee)+'的时间价值。尚无实测收益或真实购买意愿证明。',
        limit+'\n与现行做法对照两次，只有质量不降、扣切换成本后仍有收益且每月复用时，才考虑手动订阅。一次性需求继续免费预览。')
    }
  }
]

const full={hours:10,hourlyRate:50,pain:'核对首批候选',audience:'独立产品团队',alternative:'每周人工检索',proof:'决策前后耗时对照'}
export const probes=[
  {id:91,a:{price:70,variableCost:80},b:{price:300,variableCost:180}},
  {id:92,a:{hours:2,hourlyRate:70},b:full},
  {id:93,a:{hourlyRate:0},b:{hourlyRate:75,hours:2}},
  {id:94,a:{price:200,variableCost:200},b:{price:200,variableCost:150,paid:9}},
  {id:95,a:{hours:5,hourlyRate:50},b:full},
  {id:96,a:{hours:2,hourlyRate:40},b:full},
  {id:97,a:{pain:'比较方案'},b:full},
  {id:98,a:{today:'2026-02-29',windowDays:7},b:{today:'2026-12-30',windowDays:14,goal:'retain'}},
  {id:99,a:{pain:'比较新旧版本'},b:full},
  {id:100,a:{...full,hours:6},b:full}
]
