// Local checks on the supplied snapshot. A link's shape, host or date cannot prove a claim.
const text = (value, n = 60) => typeof value === 'string'
  ? Array.from(value.replace(/https?:\/\/\S+/giu, '〔链接略〕').replace(/[\u0000-\u001f\u007f<>]/gu, ' ').replace(/\s+/gu, ' ').trim()).slice(0, n).join('')
  : ''
const key = value => value.normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200d\ufeff]+/gu, '')
const card = (status, metric, detail, action) => ({status, metric, detail, action})
const firstFew = list => [...new Set(list.map(r => r.name))].slice(0, 3).join('、')
const day = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return null
  const ms = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms / 86400000 : null
}
const host = url => {
  if (typeof url !== 'string' || !/^https:\/\/[^\s\\]+$/i.test(url)) return ''
  try {
    const u = new URL(url)
    const h = u.hostname.replace(/\.$/, '').replace(/^www\./, '')
    if (u.username || u.password || !h.includes('.') || /(^\.|\.\.|\.(?:local|localhost|internal|\d+)$)/i.test(h)) return ''
    return h
  } catch { return '' }
}
const flags = /(?:[0-9][0-9,.]*\s*(?:[%％万亿]|家客户|名用户)|[$¥€￥]\s*\d|(?:估值|营收|融资|收入|客户数|市占率|留存率|ARR|MRR|revenue|valuation|raised|customers?)\D{0,10}\d|\d+\s*(?:million|billion|customers?|users?|USD|MRR|ARR)\b)/i
const assertions = /(?:唯一|首家|首创|行业第一|市场领先|独家|官方合作|战略合作|已获认证|通过认证|客户包括|合作客户|客户涵盖|符合.{0,8}标准|获批|已收购|被收购|\b(?:certified|industry.first|exclusive|acquired by|customers include|partnered with)\b)/i
const contrary = /(?:不同买家|不同客户|未入围|只服务|不服务|无需采购|无预算|没有预算|自研|放弃|停用|停止运营|已停运|关停|并未|否决|已退出|无法替代|不同预算|no budget|shut down|in.house|rejected)/i
const windowDays = 90
function inputs(s) {
  // A saved plan can predate today's observation. Keep its original due date.
  const today = day(s.evidenceAsOf??s.today)
  const own = key(text(s.product))
  const all = (Array.isArray(s.competitors) ? s.competitors : []).map((row, i) => {
    const name = text(row?.name, 40)
    const seen = day(row?.observed)
    const age = seen === null || today === null ? null : today - seen
    const summary = text(row?.summary, 420)
    const signal = text(row?.signal, 210)
    const claim = [flags.test(summary+' '+signal)?'数字':'', assertions.test(summary+' '+signal)?'定性':''].filter(Boolean).join('和')
    return {name:name || '候选第' + (i+1) + '行', id:name&&row?.publicDirectory&&/^[\w:-]{1,142}$/.test(row.slug)?'directory:'+row.slug:key(name), domain:host(row?.source),
      group:text(row?.group, 32), summary, signal, age, date:seen === null ? '' : row.observed,
      self:!!own && key(name) === own, fresh:age !== null && age >= 0 && age <= windowDays,
      claim, counter:contrary.test(signal)}
  })
  const usable = all.filter(r => r.id && !r.self)
  const names = new Set(usable.map(r => r.id))
  const distinct = [...names].map(id => usable.find(r => r.id === id))
  return {all, usable, distinct, today}
}
function missing() {
  return card('todo','待选候选','尚无具名的其他公司，不能判断证据覆盖或同场竞争。','先选一家可能争取同一笔预算的公司，补上来源和核对日期。')
}
function overlaps(problem, summary) {
  const tokens = new Set()
  const cleaned = summary.normalize('NFKC').toLowerCase()
  // Split before matching so that e.g. “企业客户” cannot create a false “业客” hit.
  const segments = problem.normalize('NFKC').toLowerCase()
    .replace(/客户|用户|需要|服务|公司|帮助|产品|团队|企业|提高|平台|使用|我们|解决/gu,' ')
    .match(/[a-z][a-z0-9-]{2,}|[\p{Script=Han}]{2,}/gu) || []
  for (const word of segments) {
    if (/^[a-z]/.test(word)) {
      if (!['the','and','for','with','from','use','our','this','that'].includes(word) && cleaned.split(/[^a-z0-9-]/).includes(word)) tokens.add(word)
    } else {
      for (let i=0; i<word.length-1; i++) {
        const pair=word.slice(i,i+2)
        if (cleaned.includes(pair)) tokens.add(pair)
      }
    }
  }
  return [...tokens].slice(0, 3)
}
// Synonym clusters help triage multilingual descriptions. No inferred buyer or spend.
const tasks = [
  ['试用转付费', /转付费|试用转化|首次付费|trial.to.paid|trial conversion/i],
  ['发票核对', /发票|票据查验|invoice|billing reconciliation/i],
  ['客户研究', /用户访谈|客户调研|客户访谈|定性研究|user research|customer interviews?/i],
  ['售后支持', /客服|工单|售后答疑|customer support|helpdesk/i],
  ['客户续用', /复购|续费|留存|客户流失|renewal|churn|retention/i],
  ['寻找买家', /获客|找客户|开发客户|客户开发|prospecting|lead generation/i]
]
const weaknesses = [
  ['核实反证',r=>r.counter],['补来源',r=>!r.domain],['复核日期',r=>!r.fresh],
  ['复核事实主张',r=>r.claim],['补产品描述',r=>!r.summary],['补实际观察',r=>!r.signal]
]
export const steps = [
  {
    id:81, title:'检查来源入口', gap:'名单里有名称却找不到可回查的产品页',
    apply(s={}) {
      const {all} = inputs(s)
      if (!all.length) return missing()
      const gaps = all.filter(r => !r.domain)
      return card(gaps.length ? 'todo':'ok', (all.length-gaps.length)+'/'+all.length+' 条链接',
        gaps.length ? '待补公开 HTTPS 来源的条目包括'+firstFew(gaps)+'。暂不把这些条目写成已证实的产品事实。' : '所有条目均有格式可用的 HTTPS 链接。离线检查只验证格式，尚未确认网页内容与可访问性。',
        gaps.length ? '先找到'+gaps[0].name+'的公开说明页。避免带登录信息、签名或临时访问参数的地址。' : '原文复核 · '+all[0].domain+'\n可打开 □  对应栏目或段落____  支持摘要 □  核对日____')
    }
  },
  {
    id:82, title:'消除名单里的重复项', gap:'同一公司在两个批次出现或把自己的产品计入竞品',
    apply(s={}) {
      const {all,usable,distinct} = inputs(s)
      if (!all.length) return missing()
      const copies=usable.filter((r,i) => usable.findIndex(m=>m.id===r.id)!==i)
      const namesakes=distinct.some((r,i)=>distinct.findIndex(d=>key(d.name)===key(r.name))!==i)
      if(namesakes)return card('todo',distinct.length+' 个候选','同名公司已按各自编号保留。','请对照入选批次、官网与业务场景，同名不能证明主体一致。')
      const self=all.filter(r=>r.self).length
      const blank=all.filter(r=>!r.id).length
      const shared=distinct.find(r=>r.domain && distinct.some(v=>v.id!==r.id && v.domain===r.domain))
      return card(copies.length || self || blank || shared ? 'todo':'ok', distinct.length+' 个名称',
        '按名称初筛后有 '+distinct.length+' 个外部候选名称。另有重名 '+copies.length+' 行、自身产品 '+self+' 行、缺名称 '+blank+' 行。',
        copies.length ? '先核对'+firstFew(copies)+'的官网和产品归属。同名时保留各自来源，确认身份后再合并。' :
          self || blank ? '将本产品移到对照基线，未具名的条目先补全名称。' :
          shared ? firstFew(distinct.filter(r=>r.domain===shared.domain))+'共用来源。查验官网主体及更名记录，同一目录不能证明公司关联。' :
            '复查品牌更名与母子公司关系，避免把同一供应商当成两种独立选择。')
    }
  },
  {
    id:83, title:'安排过期资料复核', gap:'无法知道哪些事实已陈旧，错误日期也会误导时效判断',
    apply(s={}) {
      const {usable,today}=inputs(s)
      if (!usable.length) return missing()
      if (today === null) return card('todo','日期待补','没有有效的比较基准日，无法计算核对日期距今多久。','补上真实基准日和各项的核对日期，不用当前页面打开时间补齐缺值。')
      const invalid = usable.filter(r => r.age===null || r.age<0)
      const stale = usable.filter(r => r.age>windowDays).sort((a,b)=>b.age-a.age)
      const focus = invalid[0] || stale[0] || [...usable].sort((a,b)=>b.age-a.age)[0]
      const next = invalid.length ? '补正核对日期' : stale.length ? '距上次核对已 '+focus.age+' 天' :
        '建议 '+new Date((today+windowDays-focus.age)*86400000).toISOString().slice(0,10)+' 再查'
      return card(invalid.length ? 'risk':stale.length ? 'todo':'ok',
        (usable.length-invalid.length-stale.length)+'/'+usable.length+' 近期',
        '按 '+windowDays+' 天复核周期，超期 '+stale.length+' 条，缺失、无效或未来日期 '+invalid.length+' 条。核对日期与事件日期应分别保留。',
        '优先回查'+focus.name+'，'+next+'。\n变更记录 · 原句____  现句____  核对日期____  受影响决策____')
    }
  },
  {
    id:84, title:'定位共用来源', gap:'多个条目可能只引自同一网站，容易被误认成交叉验证',
    apply(s={}) {
      const {usable}=inputs(s)
      const groups=new Map()
      for (const r of usable.filter(r=>r.domain)) {
        if (!groups.has(r.domain)) groups.set(r.domain,[])
        groups.get(r.domain).push(r)
      }
      if (!groups.size) return card('todo','来源待补','没有可比较的来源主机，无法判断引用是否集中。','按公司补充可访问的原文链接，再核对作者、出处及是否转载。')
      const [domain,rows]=[...groups].sort((a,b)=>b[1].length-a[1].length)[0]
      return card(rows.length>1 ? 'todo':'info',groups.size+' 个主机',
        '按主机名合并 www 前缀后，'+domain+' 涉及 '+rows.length+' 条。不同主机也可能转载同一份材料。',
        '追溯'+firstFew(rows)+'的出处\n'+domain+' → 引用原文____ → 原作者和日期____ → 独立佐证____。转载合并记一次。')
    }
  },
  {
    id:85, title:'找出跨语言任务线索', gap:'候选看起来相似，却没有指向用户实际要完成的工作',
    apply(s={}) {
      const {distinct}=inputs(s)
      if (!distinct.length) return missing()
      const task=text(s.pain,160)
      if (!task) return card('todo','任务待补','只有公司描述，尚不知道买家希望完成的具体工作。','把目标写成一个动作和一个结果，例如“核对跨境发票，找出税额差异”。')
      const hit=distinct.map(r=>({r,tokens:overlaps(task,r.summary),
        tag:tasks.find(([,pattern])=>pattern.test(task)&&pattern.test(r.summary))?.[0]
      })).filter(h=>h.tag||h.tokens.length).sort((a,b)=>Number(!!b.tag)-Number(!!a.tag))
      if (!hit.length) return card('info','未发现同词','候选摘要与任务未匹配现有任务标签或关键词，仍可能有卖点不同的替代方案。','先查'+distinct[0].name+'支持的输入与输出，再检查人工做法能否完成同一任务。')
      return card('info',hit.length+' 个待核对象',
        hit[0].r.name+(hit[0].tag?'和任务同属“'+hit[0].tag+'”标签':'的摘要与任务共享“'+hit[0].tokens.join('、')+'”等词')+'。仅用于复核排序，尚不能确定可替代性。',
        '对照同一份输入，比较'+hit[0].r.name+'和'+(text(s.alternative,24)||'现有做法')+'的产出。让同一位预算人确认是否会二选一。')
    }
  },
  {
    id:86, title:'区分资料与个人观察', gap:'自己的推测会与目录摘要混写，读者难以分辨出处',
    apply(s={}) {
      const {usable}=inputs(s)
      if (!usable.length) return missing()
      const entry=usable.find(r=>r.signal && r.summary) || usable.find(r=>r.signal) || usable[0]
      const complete=entry.signal && entry.summary && entry.domain && entry.fresh
      return card(complete ? 'info':'todo',complete?'分栏备查':'缺核对项',
        '目录摘要 · '+entry.name+'（'+(entry.domain||'来源待补')+'，'+(entry.date||'日期待补')+'）\n'+(text(entry.summary,54)||'暂无摘要'),
        '个人观察 · '+(text(entry.signal,46)||'请写下一条可回查的变化')+'\n原文位置____  已核对 □  原句____  是否支持观察____。未核对前只作假设。')
    }
  },
  {
    id:87, title:'标出高影响事实主张', gap:'融资、客户、认证或独家优势的说法缺少证据时容易直接进入建议',
    apply(s={}) {
      const {usable}=inputs(s)
      if (!usable.length) return missing()
      const flagged=usable.filter(r=>r.claim)
      if (!flagged.length) return card('info','未命中','在 '+usable.length+' 条摘要和观察中未匹配常见金额、客户、独家或认证说法，其他说法仍需复核。','只保留能找到原文的数字，并把未披露的收入和估值留为未知。')
      return card('risk',flagged.length+' 条待查',
        '以下主张缺原文核验，暂停用作推荐依据。\n'+flagged.slice(0,3).map(r=>r.name+' · '+r.claim+'主张').join('，'),
        '数字查币种、期间和统计范围，融资额不能代替估值或收入。客户与认证查对方公告、日期和适用范围。')
    }
  },
  {
    id:88, title:'配对比较同一项任务', gap:'候选公司逐条列出，缺少和客户现有做法同台比较的材料',
    apply(s={}) {
      const {distinct}=inputs(s)
      if (!distinct.length) return missing()
      const rows=distinct.slice(0,2)
      const alt=text(s.alternative,36)
      const compare=rows.map(r=>r.name+' · '+(r.claim?'事实主张待核':text(r.summary,40)||'摘要待补')).join('\n')
      return card(rows.length===2 && alt ? 'info':'todo',rows.length+' 个候选',
        compare+'\n现行做法 · '+(alt||'尚未记录'),
        '同题测试 · '+(text(s.pain,24)||'先写一项实际任务')+'。统一输入、计时含核验。\n'+
        ['现行方案',...rows.map(r=>text(r.name,12))].map(n=>n+' ｜ ____ 分钟  返工 __ 次  错误 __ 项').join('\n'))
    }
  },
  {
    id:89, title:'把反证放在结论前', gap:'只有支持竞争假设的材料，容易忽略预算分离或产品退出',
    apply(s={}) {
      const {usable}=inputs(s)
      if (!usable.length) return missing()
      const issues=usable.filter(r=>r.counter)
      if (issues.length) return card('risk',issues.length+' 条反证线索',
        '个人观察中存在需优先复查的反例。'+issues[0].name+' · '+text(issues[0].signal,48)+'。',
        '先暂停将'+firstFew(issues)+'归为直接竞品。核对最新产品状态和实际选型记录，确认其能否争取同一笔预算。')
      const r=usable[0]
      return card('info','待证伪',r.name+'与目标用户的竞争关系仍是假设。'+(r.group ? '“'+r.group+'”只说明收录背景。':'机构归属也不能证明客户重合。'),
        '请'+(text(s.buyer,22)||'预算负责人')+'回看最近一次采购。'+r.name+'是否入围、使用同一笔预算、只能二选一？有一项不清楚就保留为待核对象。')
    }
  },
  {
    id:90, title:'生成待核决策便签', gap:'研究结束后没有按优先级整理仍缺什么证据以及下一步做什么',
    apply(s={}) {
      const {usable,distinct}=inputs(s)
      if (!usable.length) return missing()
      const seen=new Set()
      const queue=[]
      for (const r of usable) {
        const index=weaknesses.findIndex(([,test])=>test(r))
        if (index>=0) queue.push({index,name:r.name})
        else seen.add(r.id)
      }
      queue.sort((a,b)=>a.index-b.index)
      const ready=seen.size>=2 && !queue.length && !!text(s.buyer) && !!text(s.pain)
      return card(ready?'info':'todo',ready?'可做对照':'暂缓定论',
        '研究对象共 '+distinct.length+' 个，'+seen.size+' 个名称有近期链接、描述与观察且未触发预警。身份和竞争关系仍须核实。',
        queue.length ? '各候选先补一项，按风险排序\n'+queue.slice(0,3).map((r,i)=>(i+1)+'. '+text(r.name,18)+' · '+weaknesses[r.index][0]).join('\n')+'\n记录实耗分钟，再复核。' :
          ready ? '请'+text(s.buyer,18)+'按“'+text(s.pain,28)+'”对照'+firstFew(distinct)+'。保留一例两者无法互换的任务。' :
          '补齐预算负责人、具体任务和第二个独立候选，再决定哪些方案值得安排同题测试。')
    }
  }
]

const demo = {name:'北岸示例',source:'https://one.example/intro',summary:'自动核对发票',observed:'2026-12-01',signal:'待验证付款流程'}
const other = {...demo,name:'南亭示例',source:'https://two.example/'}
const withOne = patch => ({competitors:[{...demo,...patch}],today:'2026-12-30'})
export const probes = [
  {id:81,a:withOne({source:''}),b:withOne({})},
  {id:82,a:{competitors:[demo,{...demo,name:'北 岸示例'}]},b:{competitors:[demo,other]}},
  {id:83,a:withOne({observed:'2026-08-01'}),b:withOne({})},
  {id:84,a:{competitors:[demo,{...other,source:'https://www.one.example/' }]},b:{competitors:[demo,other]}},
  {id:85,a:{...withOne({}),pain:'核对发票'},b:{...withOne({}),pain:'排班与调休'}},
  {id:86,a:withOne({signal:''}),b:withOne({})},
  {id:87,a:withOne({summary:'融资 200 万美元'}),b:withOne({})},
  {id:88,a:withOne({}),b:{competitors:[demo,other],alternative:'手动核对'}},
  {id:89,a:withOne({signal:'属于不同预算'}),b:withOne({group:'公开目录'})},
  {id:90,a:withOne({source:''}),b:{competitors:[demo,other],today:'2026-12-30',buyer:'主管',pain:'核对发票'}}
]
