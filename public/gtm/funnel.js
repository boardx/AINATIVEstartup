// One cohort of completed trials, counted by organization. Page and sales
// aggregates have no common identity, so never join them to this cohort.
const count = n => Number.isSafeInteger(n) && n >= 0
const row = (status, detail, action, metric) => ({status, detail, action, metric})
const fmt = n => Number(n.toFixed(1)).toString()
function pct(n, d) {
  const p = n / d * 100
  if (n > 0 && p < .05) return '低于 0.1%'
  if (n < d && p >= 99.95) return '高于 99.9%'
  return fmt(p) + '%'
}
function points(n) {
  if (n === 0) return '持平'
  const dir = n > 0 ? '上升' : '下降'
  const value = Math.abs(n) * 100
  return dir + (value < .05 ? '不足 0.1' : ' '+fmt(value)) + ' 个百分点'
}
const labels = {trials:'已结束试用', activated:'完成首次任务', paid:'实付'}
function issue(s, period = '本期') {
  const fields = Object.keys(labels)
  const malformed = fields.filter(k => s?.[k] != null && !count(s[k]))
  if (malformed.length) return row('risk',
    period + malformed.map(k => labels[k]).join('、') + '存在无效数量，暂不计算漏斗。',
    '请改用非负整数。未核实的数字留空，不以负数记退款。', '检查数量')
  const {trials:t, activated:a, paid:p} = s ?? {}
  if ((count(t) && count(a) && a > t) || (count(a) && count(p) && p > a) || (count(t) && count(p) && p > t))
    return row('risk', period + '数量顺序冲突。实付应包含在完成首次任务的机构中，完成者应属于这批试用。',
      '核对机构去重和试用结束日期。未经激活就付款的订单要另列，不能硬并入。', '批次冲突')
  const missing = fields.filter(k => s?.[k] == null)
  if (missing.length) return row('todo',
    period + '还缺' + missing.map(k => labels[k]).join('、') + '机构数。空白代表未知。',
    '用同一批已结束试用的机构补齐三个阶段。尚未结束的试用留到下一批。','待补 ' + missing.length + ' 项')
  if (!t) return row('todo', period + '没有已结束的试用机构，转化率的分母为零。',
    '等待首批试用结束，记录每家是否完成同一项关键任务及是否实付。', '暂无分母')
  return null
}

function current(s, fn) {
  return issue(s) ?? fn(s.trials, s.activated, s.paid)
}
function compare(s, fn) {
  const err = issue(s)
  if (err) return err
  if (![7,14,30].includes(s.windowDays)||(s.previous?.windowDays!=null&&s.previous.windowDays!==s.windowDays)) return row('todo','需确定两期各自的观察时长，防止把一周和一个月直接比较。',
    '选择 7、14 或 30 天，再录入紧邻上一个等长周期的数字。','待定周期')
  if (!s.previous) return row('todo','本期可以作为基线，尚无上一完整周期可供比较。',
    '留存本期三项机构数，下一个等长周期结束后依同一标准复查。','缺上期')
  return issue(s.previous, '上期') ?? fn(s.previous, s.windowDays === 7 ? '周环比' : s.windowDays + ' 天环比')
}
const stage = (t, a, p) => {
  if (t === p) return 'full'
  if (t - a === a - p) return 'tie'
  return t - a > a - p ? 'activation' : 'purchase'
}
// Equal allocation, two-sided test of independent proportions. Planning
// estimate only. Do not infer experimental power from the observed outcome.
function sampleSize(t,p,target) {
  if (!count(target)||target<=p||target>=t||!p) return '缺少适用的基线或目标增幅，先约定最小有意义的提升和样本量。'
  const x=p/t,y=target/t,m=(x+y)/2
  const n=Math.ceil(((1.96*Math.sqrt(2*m*(1-m))+.842*Math.sqrt(x*(1-x)+y*(1-y)))/(y-x))**2)
  if (!count(n)||Math.min(x,1-y)*n<10) return '常规近似不稳，先单独核定样本量。'
  return '假设从 '+p+'/'+t+' 升到 '+target+'/'+t+'，双侧 5%、检出力 80% 时每组约需 '+n+' 家。'
}

export const steps = [
  {
    id:61, title:'核对试用批次口径', gap:'试用未结束或缺了关键人数，也可能被误读为零成交。',
    apply(s={}) {
      return current(s,(t,a,p)=>row('ok',
        '已结束试用 '+t+' 家，首次任务完成 '+a+' 家，实付 '+p+' 家。数量顺序一致，整批实付比例为 '+pct(p,t)+'。',
        '仅核对了数量。回到原表，逐机构核对批次编号、试用结束日、首次任务定义和付款截止日。',p+' / '+t+' 家实付'))
    }
  },
  {
    id:62,title:'定位首次任务流失',gap:'缺少从试用到首次任务的独立分母，容易过早优化结账。',
    apply(s={}) {
      return current(s,(t,a)=>row(a===t?'ok':'info',
        t+' 家试用中有 '+a+' 家完成首次任务，按差额有 '+(t-a)+' 家没有完成。具体退出步骤未知。',
        a===t?'本批已全部完成首次任务。保持引导不变，检查首次结果能否支持采购。':
          '从已有记录分列准备输入、执行、看到结果三步的机构数。无记录则留空，另用空白账户复现首次失败步骤。',pct(a,t)+' 激活'))
    }
  },
  {
    id:63,title:'区分激活后的购买',gap:'整批付费率无法反映已体验到价值的机构能否继续采购。',
    apply(s={}) {
      return current(s,(_,a,p)=> !a
        ? row('todo','首次任务完成数为 0，尚无可用于判断体验后购买的样本。','先验证是否能得到一次可用成果，再讨论采购环节。','暂无完成者')
        : row(a===p?'ok':'info',
          a+' 家完成者中有 '+p+' 家实付，'+(a-p)+' 家完成任务后没有付款。该比例仅使用完成者作分母。',
          a===p?'保留现有购买路径。下一步核对同一订单能否完成交付。':
            '按自愿反馈标注主要障碍和付款人角色。分列缺样例、审批受阻、价格或其他，未确认的保留未知，合计应为 '+(a-p)+' 家。',pct(p,a)+' 完成后实付'))
    }
  },
  {
    id:64,title:'按流失家数排先后',gap:'只看阶段比例会忽略两段分母不同，难决定先改哪一处。',
    apply(s={}) {
      return current(s,(t,a,p)=>{
        const k=stage(t,a,p)
        const [metric,action]={
          activation:['先看首次任务','先消除第一次使用时的输入负担。保持后面的价格和购买说明不变。'],
          purchase:['先看购买路径','先给完成者一份可以转交预算负责人的结果摘要，保持首次体验不变。'],
          tie:['两段同量','两段流失家数相同。从成本较低的一处开始，每次只调整一个环节。'],
          full:['本批无流失','把优先级移至交付和复用，观察客户下一次是否仍来完成同类任务。']
        }[k]
        const big=Math.max(t-a,a-p),small=Math.min(t-a,a-p)
        const threshold=small>0&&small!==big?'假设每单贡献和改动成本相同，若较小组每家挽回概率超过较大组的 '+big+'/'+small+' 倍（约 '+Number((big/small).toFixed(2))+' 倍），优先级反转。':''
        return row('info','首次任务前流失 '+(t-a)+' 家，完成后未付 '+(a-p)+' 家。按家数初排，实际挽回概率和成本未知。',action+threshold,metric)
      })
    }
  },
  {
    id:65,title:'拆开访问与销售记录',gap:'请求、咨询、报价可能来自不同对象，容易误算同一批客户的转化率。',
    apply(s={}) {
      const {visits:v,qualified:q,quotes:h}=s
      const show=n=>count(n)?String(n):'未知'
      const detail='访问请求 '+show(v)+'，合格咨询 '+show(q)+'，有效报价 '+show(h)+'。三项独立汇总，无法据此认定渠道贡献。'+
        ([7,14,30].includes(s.windowDays)?'拟查 '+s.windowDays+' 天。':'')+'逐项补来源表、起止日和去重口径。'
      if (![v,q,h].every(count)) return row('todo',detail,'核对访问日志、咨询记录和报价单。只用获准的机构编号做本地核对，缺失项留空。','记录不全')
      if (h>q || (!v && q)) return row('info',detail,'检查转介绍、跨期报价或不同来源的影响，保留各项原始口径。','核对来源')
      if (q && !h) return row('todo',detail,'优先复核合格需求能否进入报价，抽查范围、交付条件和主动确认入口。','待核报价')
      if (v && !q) return row('todo',detail,'用访客视角检查入口是否清楚写出适用对象和一次可验证的结果。','待核咨询')
      return row('info',detail,h?'按获准的同一机构记录核对后续结果，无法对应时保留未知。':'先确认页面可访问及计数是否工作，未记录请求时不能推断需求大小。',h?'独立汇总':'待核触达')
    }
  },
  {
    id:66,title:'识别小样本的不确定性',gap:'只给出单点比例，少数付款会被误当成稳定购买规律。',
    apply(s={}) {
      return current(s,(n,_,p)=>{
        // Wilson score bounds. Only an illustrative precision check under i.i.d. sampling.
        const z=1.96, k=z*z, r=p/n, denominator=n+k
        const mid=(p+k/2)/denominator
        const half=z*Math.sqrt(n*r*(1-r)+k/4)/denominator
        const low=p===0?0:Math.max(0,mid-half)
        const high=p===n?1:Math.min(1,mid+half)
        const edge=p===n||!p
        return row(edge?'risk':'info',
          '假设机构独立且来源相近，实付 '+p+'/'+n+' 的 Wilson 95% 参考区间约为 '+pct(low,1)+' 至 '+pct(high,1)+'。样本偏差仍可能存在。',
          '复算时取 n='+n+'，r='+p+'/'+n+'，z=1.96。区间为 (nr+z²/2 ± z√(nr(1−r)+z²/4))/(n+z²)。另取同口径批次复验。',edge?'边界比例需复验':'仍需复验')
      })
    }
  },
  {
    id:67,title:'对照两期付款变化',gap:'付款总量增长时，试用基数同步变大可能掩盖效率下降。',
    apply(s={}) {
      return compare(s,(prev,label)=>{
        const d=s.paid-prev.paid, delta=s.paid/s.trials-prev.paid/prev.trials
        const opposite=delta*d<0
        return row(opposite?'risk':'info',label+'，上期实付 '+prev.paid+'/'+prev.trials+'（'+pct(prev.paid,prev.trials)+'），本期 '+s.paid+'/'+s.trials+'（'+pct(s.paid,s.trials)+'），'+points(delta)+'。',
          opposite?'实付家数与比例方向相反。先检查试用规模和来源构成，再判断是否需要调整产品。':
            '先确认两批对首次任务和实付采用相同定义，再拆开看哪一步变化最大。',d===0?'实付家数持平':'实付 '+(d>0?'+':'')+d+' 家')
      })
    }
  },
  {
    id:68,title:'拆解两期变化来源',gap:'总转化变化无法判断激活与采购两段是相互加强还是相互抵消。',
    apply(s={}) {
      return compare(s,prev=>{
        if (!s.activated||!prev.activated) return row('todo','至少一期没有完成首次任务的机构，缺少完成后购买率的分母。',
          '只比较两期首次任务完成率，等两期都有完成者再做分解。','缺阶段分母')
        const a=s.activated/s.trials, b=s.paid/s.activated
        const x=prev.activated/prev.trials, y=prev.paid/prev.activated
        // Exact midpoint decomposition of a*b - x*y.
        const first=(a-x)*(b+y)/2, second=(b-y)*(a+x)/2
        const tied=Math.abs(Math.abs(first)-Math.abs(second))<1e-12
        const metric=first*second<0?'两段相互抵消':tied?'影响等量':Math.abs(first)>Math.abs(second)?'激活变化较大':'购买变化较大'
        const fractions=r=>r.activated+'/'+r.trials+'、'+r.paid+'/'+r.activated
        return row('info','激活项对应总比例'+points(first)+'，购买项对应'+points(second)+'。这是算术拆分，无法推断因果。',
          '激活率、完成后购买率依次为上期 '+fractions(prev)+'，本期 '+fractions(s)+'。各项用本期率减上期率，再乘另一项两期均值。复核下降环节与客群变化。',metric)
      })
    }
  },
  {
    id:69,title:'倒推目标需要的规模',gap:'缺少规模约束，团队会把超过试用总数的付款目标交给结账页解决。',
    apply(s={}) {
      if (!count(s.target)||!s.target) return row('todo','缺少正整数形式的目标付费机构数，无法核算下一批的规模约束。',
        '写下一个周期要服务的付费机构数，再用本期作为参照。','待设目标')
      return current(s,(t,a,p)=>{
        const n=s.target, basis='按填写的 '+n+' 家目标，'
        const scale=p?'保持本批实付比 '+p+'/'+t+' 时，估算试用规模为 '+((BigInt(n)*BigInt(t)+BigInt(p)-1n)/BigInt(p))+' 家。':'实付为零，无法按现有比例外推规模。'
        if (n<=p) return row('ok',basis+'本期实付 '+p+' 家，已达到数量目标。','核查交付与重复使用，确认本次结果可以复现后再扩大规模。','数量已达标')
        if (n>t) return row('risk',basis+'即使 '+t+' 家试用全部转付费，也比目标少 '+(n-t)+' 家。',scale+'先验证招募能力。','基数不足')
        if (n>a) return row('todo',basis+'若下一批仍有 '+t+' 家试用，即便所有完成者都购买，首次任务完成数仍需至少增加 '+(n-a)+' 家。',
          scale+'若不扩量，下批首次任务完成率至少需 '+pct(n,t)+'。','需更多完成者')
        return row('info',basis+'本期实付相差 '+(n-p)+' 家。假设下批仍有 '+a+' 家完成者，需有 '+pct(n,a)+' 的完成者付款。',
          scale+'将所需比例与本期完成后付款比例 '+pct(p,a)+' 对照。','差 '+(n-p)+' 家')
      })
    }
  },
  {
    id:70,title:'排定下一次单项实验',gap:'缺少具体对照、判断指标和停止条件，团队难以按期复查。',
    apply(s={}) {
      return current(s,(t,a,p)=>{
        const days=[7,14,30].includes(s.windowDays)?s.windowDays:7
        const k=stage(t,a,p)
        const post=k==='purchase'||(k==='tie'&&s.goal==='sell')
        if (k==='full') return row('info','本批全数实付，继续以实付比例评估改动会遇到上限。',
          '下个 '+days+' 天周期对照原版与新增“再次使用”入口的版本。主看同批复用，交付故障时暂停。','复用实验')
        const change=post?'在结果页增加一页采购摘要':'将空白输入改成可编辑样例'
        const guard=post?'交付异常':'首次完成率下降'
        return row('info','建议用 '+days+' 天入组，随机等分，对照组不变。试用全结束后再比。'+sampleSize(t,p,s.target),
          '实验组只做一处调整，'+change+'。以两组各自全部结束试用的实付比例为主指标。'+guard+'时暂停，证据不足则保留原版。',post?'采购摘要实验':'首用样例实验')
      })
    }
  }
]

const main={trials:100,activated:70,paid:7}
const slow={...main,activated:15}
export const probes = [
  {id:61,a:{trials:10,activated:11,paid:4},b:main},
  {id:62,a:{...main,activated:100},b:slow},
  {id:63,a:{...main,activated:0,paid:0},b:main},
  {id:64,a:slow,b:main},
  {id:65,a:{visits:30,qualified:2,quotes:0},b:{visits:30,qualified:0,quotes:2}},
  {id:66,a:{trials:1,activated:1,paid:1},b:{trials:1000,activated:500,paid:100}},
  {id:67,a:{...main,windowDays:7,previous:null},b:{...main,windowDays:7,previous:{trials:30,activated:12,paid:5}}},
  {id:68,a:{...main,windowDays:14,previous:slow},b:{...main,windowDays:14,previous:{...main,paid:4}}},
  {id:69,a:{...main,target:120},b:{...main,target:14}},
  {id:70,a:{...slow,windowDays:14},b:{...main,windowDays:14,target:10}}
]
