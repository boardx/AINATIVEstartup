// These are local copy drafts. No data leaves the page, and draft status
// never constitutes publication approval. No metrics or company lists are
// interpolated into public copy. Examples use expressly fictional cohorts.
const goals = {
  reach: {cta:'查看适用场景',check:'读完样例后，能否判断这个问题与自己有关',event:'主动咨询',focus:'先判断是否值得试'},
  activate: {cta:'试做第一项任务',check:'能否独立做完一项真实任务',event:'首次完成',focus:'先做出一份能用的结果'},
  sell: {cta:'核对交付范围与报价',check:'能否说明买到的成果以及购买边界',event:'主动询价',focus:'先看清购买后得到什么'},
  retain: {cta:'复查上一次的结果',check:'下一次遇到同类任务时，是否仍值得回来',event:'再次使用',focus:'找出这次需要重新判断的地方'}
}
const channels = {owned:'自有页面', community:'公开社群', partner:'合作活动'}
const met = (s,{metric,detail,action,status='info'}) => {
  const held = s.permission==='denied'
  return {
    status:held?'risk':status,
    detail:(held?'当前渠道被禁止，仅供内部修改。':'草稿，未发布。')+detail,
    action,
    metric:held?'禁止发布':metric
  }
}
const choose = (o,k,def) => typeof k==='string' && Object.hasOwn(o,k) ? o[k] : o[def]
const fields={product:'产品名',audience:'目标客户',pain:'决策难题',buyer:'预算负责人',alternative:'现有做法',proof:'核验办法'}
function clean(value) {
  if (typeof value!=='string') return ''
  const text=value.trim().replace(/\s+/g,' ').replace(/[。！？,，；;:：.!?]+$/u,'')
  // Reject whole fields rather than silently truncating a qualifier or contact.
  if (Array.from(text).length>60 || /[<>@]|https?:|www\.|(?:\d[-.()\s]*){8}|(?:验证码|手机号|私钥|密钥|密码|(?:api[_-]?key|token|password)\s*[=:]|bearer\s+\S+|\bsk-[a-z0-9_-]{12,})/i.test(text.normalize('NFKC'))) return ''
  return text
}
function context(s) {
  const g=choose(goals,s.goal,'reach')
  const data={g,channel:choose(channels,s.channel,'owned')}
  for (const key of Object.keys(fields)) data[key]=clean(s[key])
  return data
}
function draft(s, required, make) {
  const data=context(s)
  const missing=required.filter(key=>!data[key]).map(key=>fields[key])
  if (missing.length) return met(s,{
    metric:'待补 '+missing.length+' 项',status:'todo',detail:'为避免写错定位，还需核对'+missing.join('、')+'。',
    action:'请填写可公开的'+missing.join('、')+'，每项不超过 60 字。移除网址、凭据和个人联系方式后重新生成。'
  })
  return met(s,make(data))
}
// Only echo a public-looking URL from a narrow allowlist for the CTA.
// Never include query strings, account fragments or credentials.
function landing(v) {
  if (typeof v!=='string'||v.length>190||!/^https:\/\//i.test(v)||/[\s@?%\\<>]/.test(v)) return ''
  try {
    const u=new URL(v)
    if (u.protocol!=='https:'||u.username||u.password||u.port||u.search||
        !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname)||/\.(?:internal|local|localhost|lan|private)$/.test(u.hostname)||
        u.pathname.split('/').length>10 || !u.pathname.split('/').every(p=>/^[a-zA-Z0-9_-]{0,25}$/.test(p)) ||
        /(?:secret|session|token|login|admin|verify|auth|payment|reset)/i.test(u.pathname)||
        (u.hash&&!/^#(?:briefs\/trial\/value|trial\/value|plans)$/.test(u.hash))) return ''
    return u.href
  }catch{return ''}
}
function confirmed(s){
  const day=x=> /^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x
  return s.permission==='allowed' && day(s.today) && day(s.expires) && s.expires>s.today
}
const period = s=>[7,14,30].includes(s.windowDays)?s.windowDays:null
const publicPage = s=>confirmed(s)&&['owned','partner','community'].includes(s.channel)?landing(s.url):''

export const steps = [
  {
    id:71,title:'写出首屏承诺',gap:'产品名和宽泛口号挤占首屏，读者不知道适不适合自己。',
    apply(s={}) {
      return draft(s,['product','audience','pain'],({product,audience,pain,g})=>({
        metric:'首屏三行',detail:'交付一个能复做的任务对照表。核对页面确有对应入口后再使用。',
        action:product+'  |  给'+audience+'\n面对“'+pain+'”，'+g.focus+'。\n'+g.cta+' · 任务对照表（原做法 / 新结果 / 差异）'+(publicPage(s)?' '+publicPage(s):'')
      }))
    }
  },
  {
    id:72,title:'为不同渠道改写开场',gap:'同一广告复制到所有栏目，读者缺少与场景相关的进入理由。',
    apply(s={}) {
      return draft(s,['product','audience','pain'],({product,audience,pain,channel,g})=>{
        const example='“'+pain+'”'
        const lines={
          owned:'给'+audience+'的练习。面对'+example+'，用原方法和'+product+'各做一次同样的任务。'+g.check+'？记录两次决定有何不同。',
          community:'来自'+product+'的模板草稿。给'+audience+'分享一个检查方法。遇到'+example+'，把上次实际交付的内容和下一步决定写在一起。若两者没有联系，请圈出一处证据缺口。',
          partner:'本次练习面向'+audience+'。从'+example+'出发，选一个不含客户信息的例子，用'+product+'与原方法各试一次。结束时请记录一个仍未解决的问题。'
        }
        return {metric:channel,detail:'只提供'+channel+'的开场稿。公开使用前核对栏目规定、活动事实和身份披露。',action:choose(lines,s.channel,'owned')}
      })
    }
  },
  {
    id:73,title:'生成匿名案例提纲',gap:'案例往往把客户汇总数字直接当营销证据，还可能泄露经营信息。',
    apply(s={}) {
      return draft(s,['audience'],({audience})=>{
        // Display aggregate context internally, without pasting it into copy.
        const {trials:t,activated:a,paid:p}=s
        const valid=[t,a,p].every(n=>Number.isSafeInteger(n)&&n>=0)&&t>=a&&a>=p&&t>0
        const early=valid?t-a>a-p:s.goal==='activate'
        const story=valid&&p===t?'全程走通后，再用一项不同任务检查能否复用。':early?
          '按先后记录任务输入、执行和看到结果这三步。在哪一步无法继续？先用空白账户复现，再决定是否修改。':
          '完成任务后，把结果交给预算负责人。能否说清它改变了哪个决定？先核对证据和审批要求。'
        const basis=valid?'内部录入的试用、完成、实付为 '+t+' / '+a+' / '+p+' 家。'+(period(s)?'所选周期 '+period(s)+' 天。':'')+'起止日及来源待核。':'缺少有效同批记录，仅按目标选题。'
        return {metric:'匿名练习',detail:basis+'对外稿不带人数。',action:'给'+audience+'的情境练习\n'+story+'这项练习不代表客户实绩。'}
      })
    }
  },
  {
    id:74,title:'只保留一个行动入口',gap:'按钮指向不清晰，原始链接可能夹带账号参数，渠道权限也可能过期。',
    apply(s={}) {
      const {g,channel}=context(s)
      const href=publicPage(s)
      if (!href) return met(s,{
        metric:'无链接草稿',status:'todo',
        detail:!confirmed(s)?'渠道状态或有效期未核实，隐藏链接。':'请先核对渠道、公开落地页路径和不带参数的 HTTPS 网址。',
        action:'按钮文案草稿  '+g.cta+'\n核准栏目和有效期后，用未登录窗口复查目标页并补上公开入口。'
      })
      return met(s,{metric:'单一入口',detail:'请复查'+channel+'是否允许外链，以及目标页能否完成该动作。登记有效期不会授予发送权。',
        action:g.cta+'\n'+href})
    }
  },
  {
    id:75,title:'回应现有工具已经够用',gap:'替代品介绍容易停留在功能对比，缺少可由客户复做的选择标准。',
    apply(s={}) {
      return draft(s,['product','alternative','pain'],({product,alternative,pain})=>({
        metric:'迁移答疑',detail:'留下继续使用原方法的条件，让客户用手头的一项任务自行判断切换价值。',
        action:'已经在用“'+alternative+'”，还要换吗？\n把“'+pain+'”交给原方法和'+product+'各做一次。记录完成时间、返工次数、能否独立使用。若新方法需协助、返工更多或没有更快，先保留现有流程。'
      }))
    }
  },
  {
    id:76,title:'给产品主张配核验说明',gap:'来源缺失的营销结论可能被当成已验证结果复制到公开页面。',
    apply(s={}) {
      return draft(s,['product','pain'],({product,pain,proof})=>{
        if (/(?:实付|成交|付款|支付|订单|发票|客户名单)/u.test(proof))return {
          metric:'改用自查记录',status:'todo',
          detail:'所填方法依赖交易或客户数据，尚无法核实访问权限。自查结果只用于判断易用性。',
          action:'复核“'+pain+'”时，用同一份脱敏输入分别试做，记下首次任务能否完成、返工次数与所用时间。不能以此推断客户付款。'
        }
        const risky=proof&&/(?:\d|%|％|第一|领先|唯一|翻倍|保证|必然|全球|全部成功|最强|最好)/u.test(proof)
        if (!proof||risky) return {
          metric:risky?'需佐证':'缺核验方法',status:risky?'risk':'todo',
          detail:risky?'核验说明含数字或绝对表述，未附可核来源。草稿已省去该表述。':'暂时没有可供读者复做的核验方法，先保留成开放问题。',
          action:'待验证的问题\n在“'+pain+'”这个场景里，'+product+'能改变哪个决定？需要同口径的原始样例和明确的判断标准。'
        }
        return {metric:'复核说明',detail:'将方法列为待复核步骤，外用前须检查来源、日期及可公开范围。',
          action:'如何复核'+product+'对“'+pain+'”的帮助？\n建议尝试“'+proof+'”。保留输入与原方案，并记下结果无法解释的部分。'}
      })
    }
  },
  {
    id:77,title:'撰写购买前常见问题',gap:'购买方不知道要看哪些交付条件，容易把试用结果当正式承诺。',
    apply(s={}) {
      return draft(s,['product','buyer'],({product,buyer})=>{
        const focus=choose({
          sell:'交付清单、计费周期和取消条件',
          activate:'首次成果样例、必需输入和完成标准',
          retain:'上期复用记录、变化清单和续费条件',
          reach:'适用对象、示例任务和不适用的情况'
        },s.goal,'reach')
        const scope=product==='Global Startup'?
          'Team 每月 199 美元，单账户每天最多 24 次深度分析尝试，重试计次，UTC 零点重置。不适合每天超过 24 次的任务。':
          '请补齐单价、用量上限及不适用场景。缺一项先不承诺。'
        return {metric:'采购答疑',detail:'聚焦'+buyer+'审批前需要的三项信息。请先核对'+focus+'。',
          action:'向'+buyer+'说明是否值得选用'+product+'，需要准备什么？\n'+focus+'。'+scope}
      })
    }
  },
  {
    id:78,title:'把下一步写成页内提示',gap:'页面笼统地提示开始，用户无法判断需要准备什么或怎样继续。',
    apply(s={}) {
      return draft(s,['product','pain'],({product,pain})=>{
        const copy=choose({
          activate:'先用一个不含客户资料的小例子练习。完成后，请写下一件你现在就能决定的事。',
          sell:'把需要交付给同事的成果列出来，逐项核对展示的范围。信息不足时先保留问题。',
          reach:'对照你当前的职责，先写一项自己要交付的结果。没有相近示例时，可用一个不含客户资料的任务试做。',
          retain:'先找回上一次的判断，只写下之后发生的变化。检查原先的行动是否仍然合适。'
        },s.goal,'reach')
        return {metric:'操作提示',detail:'放在'+product+'相应的任务页。'+(clean(s.audience)?'适用对象为'+clean(s.audience)+'。':'')+'上线前检查每一步是否可用。',
          action:'正在处理“'+pain+'”？\n'+copy}
      })
    }
  },
  {
    id:79,title:'只改标题的两份对照稿',gap:'标题、受众和按钮同时变化，团队很难解释用户行为的差异。',
    apply(s={}) {
      return draft(s,['product','audience','pain'],({product,audience,pain,g})=>({
        metric:'标题对照',detail:'建议观察 '+(period(s)??7)+' 天，固定正文与按钮。比较每组独立机构的'+g.event+'率。先约定最小提升与样本量，缺分母或样本不足不判胜。',
        action:'A  '+audience+'如何面对“'+pain+'”？\nB  '+audience+'面对“'+pain+'”时的一项练习\n共用按钮  '+product+' · '+g.cta
      }))
    }
  },
  {
    id:80,title:'生成下一期内容提纲',gap:'上次活动结束后没有延续题材，下一篇只能重复宣传同一功能。',
    apply(s={}) {
      return draft(s,['audience','pain'],({audience,pain,channel})=>{
        const number=n=>Number.isSafeInteger(n)&&n>=0
        const {quotes:q,qualified:h,paid:p,repeats:r}=s
        let focus='入口',topic='什么人适合先试一次',exercise='给一个合适和一个不合适的场景'
        if (number(r)&&r>0) { focus='复用';topic='若同一个问题再次发生，哪些证据需要更新';exercise='对照两次任务的输入与决定'}
        else if (number(p)&&p>0) {focus='首次交付';topic='拿到结果后，怎样检查它能否被采用';exercise='拆解一个虚构成果的验收条件'}
        else if (number(q)&&q>0) {focus='采购';topic='如何读懂交付清单';exercise='用一个虚构任务讲清包含项和待确认项'}
        else if (number(h)&&h>0) {focus='需求';topic='如何把宽泛需求写成可评估的任务';exercise='对照模糊问题与可验证问题'}
        return {metric:focus+'选题',detail:channel+'的后续选题。'+(focus==='复用'?'先核对同一机构是否重复同类任务，无法确认就改写首次成果验收。':'未确认再次使用，先不写复用案例。'),
          action:'下一篇  '+topic+'？\n面向'+audience+'，围绕“'+pain+'”，'+exercise+'。结尾写出一种建议失效的情况。'}
      })
    }
  }
]

const base={product:'星页写作',audience:'准备上线的产品团队',pain:'文案没有依据',goal:'activate',channel:'owned'}
const allowed={permission:'allowed',expires:'2027-03-15',today:'2027-03-01',url:'https://example.org/start'}
export const probes = [
  {id:71,a:{...base,pain:''},b:base},
  {id:72,a:{...base,channel:'community'},b:{...base,channel:'partner'}},
  {id:73,a:{...base,trials:83,activated:10,paid:4},b:{...base,trials:83,activated:72,paid:4}},
  {id:74,a:{...base,...allowed,expires:'2027-02-15'},b:{...base,...allowed}},
  {id:75,a:base,b:{...base,alternative:'旧模板'}},
  {id:76,a:{...base,proof:'保证提升99%'},b:{...base,proof:'用相同任务核对两份结果'}},
  {id:77,a:{...base,buyer:'市场总监'},b:{...base,buyer:'采购主管',goal:'sell'}},
  {id:78,a:base,b:{...base,goal:'retain'}},
  {id:79,a:base,b:{...base,goal:'sell'}},
  {id:80,a:{...base,qualified:2},b:{...base,repeats:2}}
]
