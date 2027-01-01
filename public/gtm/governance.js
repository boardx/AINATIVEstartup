// Local readiness checks only. No network, account access, approvals or publication.
const card = (status, metric, detail, action) => ({ status, metric, detail, action })
const clean = x => typeof x === 'string' ? x.trim() : ''
const list = xs => Array.isArray(xs) ? xs : []
const count = n => Number.isSafeInteger(n) && n >= 0
const channel = s => s.channel === 'owned' ? '自有页面' :
  s.channel === 'community' ? '公开社群' : s.channel === 'partner' ? '合作机构' : null
const day = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean(value))) return null
  const ms = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms / 86400000 : null
}
const date = d => new Date(d * 86400000).toISOString().slice(0, 10)

// These are warnings, not exhaustive content detection. Never echo the offending text.
function sensitive(value) {
  const t = clean(value).normalize('NFKC')
  if (/(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:^|\D)(?:\+?\d[ .()-]*){10,16}(?:$|\D)|(?:微信号|电话|手机|联系人)\s*[:：])/i.test(t)) return true
  return /(?:bearer\s+\S+|(?:token|password|api[_-]?key|密钥|验证码|密码)\s*[=:：]\s*\S+|\bsk-[a-z\d_-]{12,})/i.test(t)
}
function flagged(s) {
  const sets = [
    ['品牌资料', [s.product]], ['目标人群', [s.audience, s.buyer]],
    ['研究内容', [s.pain, s.proof, s.alternative]], ['组织名单', list(s.partners)],
    ['竞品备注', list(s.competitors).flatMap(c => [c?.name, c?.source, c?.summary, c?.signal])],
    ['链接', [s.rulesUrl, s.url]]
  ]
  return sets.filter(([, fields]) => fields.some(sensitive)).map(([label]) => label)
}
function identity(s) {
  const name = clean(s.product)
  if (!name) return card('todo', '缺品牌名',
    '复核者无法判断将以谁的身份展示产品。品牌资料与账户恢复方式应由不同字段管理。',
    '填产品的公开名称，再确定公司持有的品牌身份。请勿填入私人登录名或凭据。')
  if (sensitive(name) || /(^@|https?:|[\r\n])/i.test(name)) return card('risk', '需替换身份',
    '品牌栏含账号标记、联系方式、链接或多行内容。交接单中已省略原值。',
    '只填公开产品名。由企业管理员在自己的账户系统登记账号归属及恢复负责人。')
  const owner = s.channel === 'partner' ? '双方品牌负责人各自核实署名' :
    s.channel === 'community' ? '社群负责人核对品牌账号及身份披露' : '官网维护人核实品牌与域名归属'
  return card('info', '归属待核', '已有产品名称。仅凭名称无法验证商标、账号或品牌代表权。',
    owner + '。内部交接单记录企业所有者、恢复岗位、可操作范围及停用入口，凭据单独保管。')
}
function authority(s) {
  const lane = channel(s)
  if (s.permission === 'denied') return card('risk', '停止外发',
    '渠道明确拒绝或已撤回许可。内容质量及其他渠道的许可都不能覆盖这项限制。',
    '冻结该渠道全部待发任务，保留拒绝范围供后续核对，不改用其他身份再次联系。')
  if (s.permission !== 'allowed' || !lane) return card('todo', '仅内部准备',
    '缺少明确的渠道或商业内容许可。公开可见的讨论、名录和合作入口均不能证明可以推广。',
    (s.channel==='community'?'从栏目置顶规则查产品自荐条款':s.channel==='partner'?'从机构官网合作征集页查申请范围':'从自有页面的内容审批记录查操作范围')+
      '。记录允许的内容、频次和审核岗位，外发保持关闭。')
  const boundary = s.channel === 'owned' ? '仅准备自有页面内容，不延伸至邮件或跨站推广' :
    s.channel === 'partner' ? '区分机构活动提案、联合署名和成员联系，逐项核实范围' :
    '只核对指定栏目，另查自动化、频次、外链及 AI 标注要求'
  return card('info', '许可自报', lane + '已填允许。平台许可与品牌方给 Agent 的操作授权仍需分别核实。',
    boundary + '。这份记录不执行发布。')
}
function web(value) {
  const text = clean(value)
  if (!text) return {issue:'missing'}
  if (!/^https:\/\//i.test(text) || /[\s\\]/.test(text)) return {issue:'format'}
  try {
    const u = new URL(text)
    if (!u.hostname.includes('.') || /(?:^|\.)(?:local|localhost|internal|\d+)$/i.test(u.hostname)) return {issue:'format'}
    if (u.username || u.password || u.search || sensitive(decodeURIComponent(text))) return {issue:'private'}
    return {host:u.hostname, fragment:u.hash}
  } catch { return {issue:'format'} }
}
function rules(s) {
  const ref = web(s.rulesUrl)
  if (ref.issue === 'missing') return card('todo','缺规则来源',
    '商业推广许可需要可复查的栏目规则。只记住平台名称，无法复核当时适用的条款。',
    '补上官方规则页的公开 HTTPS 地址和具体章节，在内部审批记录中标明核对日期。')
  if (ref.issue) return card('risk','更换规则链接',
    '规则链接包含参数或敏感信息，或格式不适合公开复核。未读取网页内容。',
    '使用不带会话或个人参数的公开 HTTPS 版本，保留必要的章节定位。')
  if (['community','partner'].includes(s.channel) && ref.host === web(s.url).host) return card('todo','核对规则归属',
    '外部渠道规则与产品落地页使用同一主机名，可能引用了自家条款，尚不能说明外部许可。',
    '核实规则确由目标机构或栏目发布。记录适用位置及有效版本，再交给审核人。')
  const source=ref.host.length<=52?ref.host:'见规则链接'
  const stamp=day(s.today)===null?'日期待填':s.today
  const fields=s.channel==='partner'?'提案、品牌露出和成员隐私':'品牌账号、商业内容和自动化发布'
  return card('info','待查原文','用户填报的规则域名 '+source+'，计划基准日 '+stamp+'。未联网核对原文或版本。',
    '规则摘录单｜适用栏目 ___｜条款编号 ___｜核对时间及时区 ___。逐项注明'+fields+'是否允许，缺依据只留草稿。')
}
function expiry(s) {
  const a = day(s.today), b = day(s.expires)
  if (a === null || b === null) {
    const bad = (a === null && !!clean(s.today)) || (b === null && !!clean(s.expires))
    const missing=[a===null?'基准日':'',b===null?'到期日':''].filter(Boolean).join('及')
    return card(bad?'risk':'todo',bad?'日期无效':'缺少日期',
      missing+'未填或无效。当前可排入外发日程的天数为 0，内部拟稿可继续。',
      '从授权原文核对'+missing+'与时区。到期日不纳入排期，补齐后再核对计划。')
  }
  if (b <= a) return card('risk',b===a?'今日到期':'已过期',
    '当前已到复核日或更晚。未记录具体时分和时区，不能推断今天仍有剩余授权。',
    '立即停止依赖旧许可的计划，逐项确认过期待办。新的许可应单独留档。')
  const days = b-a
  const window = [7,14,30].includes(s.windowDays) ? s.windowDays : null
  const clipped = window && days < window
  const length = window ? Math.min(days,window) : days
  return card(clipped?'todo':'info',days+' 天至到期',
    '按日期保守计算，到期日不纳入计划。' + (clipped ? '本次 '+window+' 天计划有 '+(window-days)+' 天超出期限。' :
     window ? '当前 '+window+' 天计划在日期范围内。' : '未指定试验长度，当前只核对到期日。'),
    '最后一个可供审查的日期为 '+date(a+length-1)+'。'+(clipped?'移出超期内容，不默认续期。':'发布前仍需查验实际授权和时区。'))
}
function privacy(s) {
  const found=flagged(s)
  return found.length ? card('risk',found.length+' 类待清理',
    '发现可能的联系方式或敏感标记，已省略匹配原文。请检查'+found.join('、')+'。',
    '删去联系人、凭据及交易细节，换成岗位或匿名汇总。检查历史导出，若真实凭据已暴露，转交管理员处理。') :
    card('info','仍需复核','本地检查未命中常见联系方式或凭据格式。无法识别所有个人信息或判断是否取得数据使用许可。',
      '分享前再次删去客户身份、未公开合同及原始聊天，仅保留完成这次决策所需的摘要。')
}
function destination(s) {
  const u=web(s.url)
  if (u.issue==='missing') return card('todo','缺少目标页',
    '缺少访客最终要打开的公开入口，暂时无法复核行动按钮的去向。',
    '选一个无需额外身份就能了解服务的公开页面，补入其稳定 HTTPS 地址。')
  if (u.issue || (u.fragment && /[?=&@]/.test(u.fragment))) return card('risk','链接需清理',
    '落地地址可能含个人参数、登录信息、私有入口或错误格式。原地址未写入这张清单。',
    '换成无参数的公开 HTTPS 页面。不要共享登录回执、客户领取地址、私有文档或支付会话。')
  const check = s.goal==='sell' ? '不发生扣款，核对价格、续费及取消说明' :
    s.goal==='retain' ? '检查公开介绍与客户专属领取路径是否分开' :
    '核对行动按钮能到达承诺的免费体验，确认没有自动提交'
  return card('info','待匿名复验','入口格式通过本地检查，尚未实际打开。'+(u.fragment?'链接含页面定位，需检查刷新后是否仍能定位。':'还需核实跳转后最终页面。'),
    '用未登录窗口打开目标页，'+check+'。只记录结果和核对时间。')
}
function handoff(s) {
  const n=list(s.partners).filter(v=>clean(v)).length
  if (s.channel!=='partner') return card('info','最少共享',
    n?'当前方案不依赖合作机构，表内仍有组织记录。对外分享时应排除整份名单。':'当前方案不需共享合作机构资料。现有客户信息也不属于公开内容。',
    '对外版本只保留问题、公开证据与正式入口，企业内部保留名单及关系说明。')
  if (!n) return card('todo','待定合作方',
    '当前选了机构合作，但没有具体组织。无法确认谁可以接收哪一份提案。',
    '先填一个公开机构名称，列出合作方的职责及允许接收的材料，不填写个人联系方式。')
  return card('info','分开审阅',
    '名单有 '+n+' 条非空记录。名单用于内部筛选，不能证明对方同意接收提案或共享成员资料。',
    n>1?'逐家拆成独立提案，不包含其他合作方、成员名单与申请结果。参与者经公开入口自愿申请。':'提案只列活动主题和参与方式。成员自愿申请，个人结果仅由本人领取。')
}
function disclosure(s) {
  const nums=[s.trials,s.activated,s.paid]
  if (!nums.every(count)) return card('todo','样本待补',
    '未提供完整的同批试用、首次成果与付费机构数。缺失值无法用于检查小组披露风险。',
    '跨机构分享时只列研究方法，暂不展示数量、比例或可反推单个客户的分组。')
  const [total,acts,pay]=nums
  if (pay>acts || acts>total) return card('risk','批次有冲突',
    '首次成果或付费数量超过上一阶段。同批对外说明可能误导接收方。',
    '先核对同一批次和截止日期。对账完成前，不输出分组数、比例或客户案例。')
  if (!total) return card('info','无样本','该批没有试用机构，不能从全零记录推断细分人群的表现。',
    '仅说明本期尚无可披露样本，不提供转化比例。')
  const tiny=[['未完成首次任务',total-acts],['完成未付费',acts-pay],['已付费',pay]]
    .filter(([,n])=>n>0 && n<5).map(([label])=>label)
  return tiny.length?card('risk','建议隐去细分',
    '建议内部复核以下不足 5 家的非空组，'+tiny.join('、')+'。对外材料中其余合计可能暴露这些组。',
    '跨组织材料暂不展示细分、占比或可做差的数字。可合并更长周期后再审，内部分析保留原数。'):
    card('info','未触发小组提示','本批非空分组均达到 5 家的建议复核线。通过此项仍无法确认单个客户不可识别。',
      '复查地域、行业及时间等组合条件，单独核实公开使用许可与可披露范围。')
}
function revoke(s) {
  const stopped=s.permission==='denied'||expiry(s).status==='risk'
  const scope=s.channel==='partner'?'冻结联合提案和标识使用，核对双方已存材料':
    s.channel==='community'?'移出待发队列，核对已有帖子的下架或更正方式':'停用相应页面实验，恢复原入口并检查缓存'
  return card(stopped?'risk':'info',stopped?'立即核查撤回':'预演撤回',
    stopped?'存在拒绝、日期异常或许可失效，需立即核实待处理动作。工作台没有执行任何线上变更。':
    '范围改变时按渠道撤回，并把已承诺的客户服务与新增推广分开。这里提供演练步骤。',
    '撤回预案｜'+scope+'。记录处理时间、剩余例外与责任岗位，已承诺的服务另行履行。此处不执行撤回。')
}
function review(s) {
  const checks=[['品牌归属',identity(s)],['渠道范围',authority(s)],['规则来源',rules(s)],['期限',expiry(s)],
    ['敏感内容',privacy(s)],['目标页',destination(s)],['合作对象',handoff(s)]]
  const blocks=checks.filter(([,v])=>v.status==='risk')
  const open=checks.filter(([,v])=>v.status==='todo')
  if (blocks.length || open.length) {
    const queue=[...blocks,...open].map(([name])=>name)
    return card(blocks.length?'risk':'todo',queue.length+' 项待处理',
      '七项材料中有 '+(7-queue.length)+' 项未触发本地拦截。依次核对'+queue.join('、')+'。仍只留草稿。',
      '先处理'+queue[0]+'。变更账号、目标栏目或材料版本后，须按新范围重新核对。')
  }
  return card('info','仅可送内审',
    '七项材料未触发本地拦截。品牌、渠道与隐私审批仍待取证，未自动放行。',
    '内部审核单｜'+channel(s)+'｜基准日 '+s.today+'｜到期日 '+s.expires+'｜品牌账号和稿件版本 ___｜栏目条款及核验时间 ___｜共享范围 ___。工作台不执行外发。')
}

export const steps=[
  {id:41,title:'核对品牌账号归属',gap:'缺少区分品牌资料、个人登录与恢复岗位的交接要求',apply:identity},
  {id:42,title:'拆分渠道许可与操作授权',gap:'填写允许后容易误认已获自动发布或联系成员的权限',apply:authority},
  {id:43,title:'核对栏目规则出处',gap:'规则链接可能缺失、带私有参数或误引自家页面',apply:rules},
  {id:44,title:'按实际期限裁剪日程',gap:'试验跨过许可到期日时没有可复核的截止日期',apply:expiry},
  {id:45,title:'标出待清理的输入',gap:'分享材料前无法定位联系方式和凭据可能混入的字段',apply:privacy},
  {id:46,title:'检查访客入口与隐私',gap:'公开入口可能带入登录态、追踪参数或错误的客户专用页',apply:destination},
  {id:47,title:'隔离合作方可见材料',gap:'多个机构共用一份提案可能暴露其他候选与成员资料',apply:handoff},
  {id:48,title:'预防小样本反推身份',gap:'只隐藏单个分组仍可能通过差值推断小组数量',apply:disclosure},
  {id:49,title:'拟定渠道撤回步骤',gap:'拒绝或到期后缺少按渠道区分的撤回和交付保留方案',apply:revoke},
  {id:50,title:'生成企业内部审核单',gap:'负责人不知道先消除哪项风险以及应把哪项交给谁核对',apply:review}
]

const dates={today:'2027-02-25',expires:'2027-03-06',windowDays:14}
const known={...dates,windowDays:7,product:'演示产品',permission:'allowed',channel:'community',rulesUrl:'https://rules.example.org/public',url:'https://product.example.org/start'}
export const probes=[
  {id:41,a:{product:'@personal'},b:{product:'演示产品',channel:'partner'}},
  {id:42,a:{channel:'community',permission:'denied'},b:{channel:'community',permission:'allowed'}},
  {id:43,a:{...known,rulesUrl:known.url},b:known},
  {id:44,a:dates,b:{...dates,expires:dates.today}},
  {id:45,a:{partners:['演示小组'],buyer:'采购岗'},b:{partners:['演示小组'],buyer:'联系人：示例'}},
  {id:46,a:{url:'https://product.example.org/?session=example'},b:{url:known.url,goal:'sell'}},
  {id:47,a:{channel:'partner',partners:[]},b:{channel:'partner',partners:['甲组','乙组']}},
  {id:48,a:{trials:30,activated:29,paid:10},b:{trials:30,activated:20,paid:10}},
  {id:49,a:{...known,permission:'denied'},b:{...known,channel:'owned'}},
  {id:50,a:{...known,permission:'denied',rulesUrl:''},b:known}
]
