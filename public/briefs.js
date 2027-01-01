import {proofText} from './brief-provenance.js'
import {takeSelection,sameSelection,supported,confirmedSave,validTerms,activePlan,consistentOffer,waitText,pollDelay} from './handoff.js'
import {briefExample,trialValue} from './brief-example.js'
import {launchPreview,launchPlan,launchText} from './launch-brief.js'
const themes={
  'support-tickets':['YC 客服工单','YC 2024 年有哪些 AI 工具能帮客服团队处理客户支持工单，先分类再转交人工复核？'],
  'user-simulation':['Speedrun 用户模拟','a16z Speedrun 有哪些 AI 工具能在产品上线前模拟用户对新版界面的反应？'],
  'knowledge-retrieval':['Speedrun 内部检索','a16z Speedrun 有哪些 AI 工具能从公司内部文档中查找答案，并标注对应出处？'],
  invoice:['YC 发票处理','我们要为应付账款团队选择 YC 2025 年的发票处理工具，怎样核对每一笔入账是否经过审批？'],
  'industrial-quotes':['Speedrun 工业报价','a16z Speedrun 近三年有哪些 AI 公司能帮助工业品销售团队根据客户询价生成报价单？'],
  refunds:['电商退款','我们做 Shopify 电商客服，如何比较售后退货与退款自动化产品，验证多次退款能否累计触发审批？'],
  contracts:['合同审查','企业法务要采购 AI 合同审查工具，如何比较按内部标准审阅合同、发现遗漏条款并生成修订建议的能力？'],
  coding:['代码审查','我们的开发团队想用 AI 自动审查代码，如何比较代码审查工具在合并请求中检查团队规范、减少误报的能力？'],
  research:['创投数据库','我们的投研团队需要筛选初创企业数据库，如何抽查公司覆盖率并核实每笔融资轮次的原始来源？'],
  market:['竞品监控','我们的产品团队需要竞品监控工具，如何区分表面相似的产品与目标买家真正对比的竞争对手？']
}
const states={
  waiting:['等待订阅','订阅确认后自动开始。已经付款请等待核对，勿重复付款。'],
  queued:['排队中','已加入云端队列。即使关闭此页，也会继续处理。'],
  running:['研究中','正在比对公司资料，完成后可在这里查收。'],
  delivered:['已交付',''],
  failed:['生成失败','已停止自动重试。请先刷新账户并核对订阅与额度。如已扣款，请联系支持核查，无需再次订阅。'],
  expired:['已过期','已超出保留期限。']
}
const pending=item=>['waiting','queued','running'].includes(item.status)
const tier=value=>value==='studio'?'Studio':'Team'
const localDate=seconds=>new Date(seconds*1000).toLocaleDateString('zh-CN')
const select=(name,label,choices,value)=>`<label>${label}<select name="${name}" required>${
  Object.entries(choices).map(([k,v])=>`<option value="${k}" ${String(value)===k?'selected':''}>${v}</option>`).join('')
}</select></label>`

// Quotes live in this tab only, including the passkey round-trip. Saved reports always come from the authenticated API.
export function briefDesk({render,api,member,icon,esc,link,toast,parts,exportFile}){
  let draft,quote,timer,shortlist,handoff,checking
  function clear(){draft=quote=shortlist=handoff=null}
  function fromAdvisor(question,volume=1){
    clear()
    draft={source:'direct',question,role:'founder',buyer:'exploring',days:90,volume}
  }
  function loginState(){
    return quote?'quote':draft?.question?.trim()?'draft':''
  }
  function resetAccount(localGuestLogin){
    // A same-tab, intentional guest sign-in alone can carry an unsaved request.
    // A session refresh, remote sign-in, logout or owner change discards it.
    if(localGuestLogin&&member.key()&&location.hash==='#plans/briefs')return loginState()
    checking=null
    clear()
  }
  function leave(route,task){
    clearTimeout(timer)
    if(route!=='gtm'&&route!=='briefs'&&!(route==='plans'&&task==='briefs'))clear()
  }
  function page(task,param){
    // Public examples and a daily volume only. Never auto-save or auto-checkout.
    const hint=/^v([1-9]\d{0,2})$/.exec(param||'')
    const volume=hint&&Number(hint[1])<=240?Number(hint[1]):null
    if(volume && (Object.hasOwn(themes,task)||task==='direct') && (draft?.source!==task||handoff!==param)){
      clear()
      handoff=param
      draft={source:task,question:themes[task]?.[1]||'',role:'product',buyer:'exploring',days:90,volume}
    }
    const launch=/^launch-(coding|refunds|contracts)$/.exec(task||'')?.[1]
    if(launch&&draft?.source!==task){
      clear()
      draft={source:task,question:themes[launch][1],role:'other',buyer:'exploring',days:30,volume:1}
    }
    if(shortlist&&Object.hasOwn(themes,task))clear()
    if(task==='selected'&&!shortlist){
      clear()
      shortlist=takeSelection(false)
      if(!shortlist)return `<section class="wrap page bf"><h1>请重新确认名单</h1>
        <p>名单已读取或过期。请回到核对页重新选择，系统不会自动换成其他公司。</p>
        <a class="external" href="/venturescope/match?lang=zh">重新选择 →</a> · <a href="#briefs">普通简报</a></section>`
      draft={source:'shortlist',selection:shortlist.selection,question:shortlist.question,role:'product',buyer:'exploring',days:90,volume:5}
    }
    if(!draft||Object.hasOwn(themes,task)&&draft.source!==task){
      const source=Object.hasOwn(themes,task)?task:'direct'
      quote=null
      draft={source,question:themes[source]?.[1]||'',role:'product',buyer:'exploring',days:90,volume:5}
    }
    return `<section class="wrap page bf">
      <div class="product-name">${icon('file-text',16)} Global Startup AI</div>
      <div class="bf-row"><h1>决策简报</h1><a class="external" href="/venturescope/research/">浏览行业研究 ${icon('arrow-up-right',14)}</a></div>
      <p class="subtitle">免费比较 3 家候选公司的业务和来源。确认值得研究后，再决定是否订阅完整简报。<a class="external" href="/venturescope/research/launch/">查看 30 天竞品决策书样例 →</a></p>
      ${member.key()&&member.account?.billing!=='off'?`<section class="bf-inbox">
        <div class="bf-row"><h2>我的简报</h2><button type="button" data-brief-refresh>${icon('refresh-cw',15)} 刷新</button></div>
        <p class="bf-note">${esc(member.account.user.username)} · 提交后保留 30 天，同一账户可跨设备查收。</p>
        <div id="brief-items">正在加载…</div><p class="bf-error" role="alert" id="brief-fetch-error"></p>
      </section>`:''}
      <div class="bf-grid">
        <form id="brief-form" class="bf-card" autocomplete="off">
          ${shortlist?`<div data-selected><h2>只研究这三家公司</h2><p>${shortlist.names.map(esc).join(' · ')}</p>
            <p class="bf-note">请补充具体场景和验收要求。证据不足时停止报价。<a class="external" href="/venturescope/match?lang=zh">重新选择</a></p></div>`:''}
          <h2><label for="brief-question">你要做什么决策？</label></h2>
          <textarea name="question" id="brief-question" required minlength="10" maxlength="600" aria-describedby="brief-help brief-error" placeholder="例如，电商客服想比较退款工具。多次退款累计超过上限时，能否交给主管审批？">${esc(draft.question)}</textarea>
          <div class="bf-samples">${shortlist?'':`示例${Object.entries(themes).map(([k,[name]])=>`<button type="button" data-theme="${k}">${name}</button>`).join('')}`}
            <button type="button" data-brief-undo hidden>恢复原问题</button>
          </div>
          <div class="bf-fields">
            ${select('role','你的角色',{product:'企业产品与战略',founder:'创业者',investor:'投资人',other:'其他'},draft.role)}
            ${select('buyer','采购参与程度',{exploring:'先了解一下',sponsor:'向决策人推荐',owner:'负责预算和决策'},draft.buyer)}
            ${select('days','计划决策时间',{30:'30 天内',90:'90 天内',180:'半年内'},draft.days)}
            <label>每天深度分析次数<input type="number" name="volume" min="1" max="240" required value="${esc(draft.volume)}"></label>
          </div>
          <p class="bf-note" id="brief-help">问题限 10–600 字，请勿填写敏感资料。预览不保存问题，不扣款。报价按每日分析次数推荐。</p>
          <button type="submit" class="primary">免费预览与报价 ${icon('arrow-right',16)}</button>
          <p role="alert" class="bf-error" id="brief-error"></p>
        </form>
        <section class="bf-card" id="brief-quote" aria-label="简报预览和报价" tabindex="-1" aria-live="polite"></section>
      </div>
      <p class="bf-note bf-links"><a href="/venturescope/pilot">免费复核两周试用结果</a><a href="${member.key()?'#plans':'#plans/briefs'}">账户与订阅</a><a href="#about">数据来源与隐私</a></p>
    </section>`
  }
  function evidence(matches){
    return matches.map(m=>`<div class="bf-company"><div class="bf-row"><strong>${esc(m.name)}</strong>${link(m.source,m.documentation?'机构批次':'查看来源')}</div>
      <p>${esc(m.summary)}</p>${m.documentation?link(m.documentation,'产品依据'):''}${m.reason?`<p>${esc(m.reason)}</p>`:''}
      ${m.checked?`<p class="bf-note">资料核对日期 ${esc(m.checked)}</p>`:''}</div>`).join('')
  }
  function preview(outstanding,insufficient){
    if(insufficient&&shortlist)return `<h2>请重新核对所选公司</h2>
      <p>所选公司的证据不足，或目录版本已变。请检查任务和批次是否适用于全部三家。没有换入其他公司，也没有保存或扣款。</p>
      <a class="external" href="/venturescope/match?lang=zh">重新选择 →</a>`
    const edit=`<button type="button" class="bf-edit" data-brief-edit>${icon('arrow-left',15)} 修改问题</button>`
    if(insufficient)return `<div class="product-name">${icon('target',16)} 免费预览</div>
      <h2>可核对的候选不足 3 家</h2>
      <p>目前的资料不足以生成简报。这次没有保存需求，也没有扣款。</p>
      <div class="bf-steps">
        <h3>可以这样补充问题</h3>
        <p>写清谁来用、要完成哪一步、怎样算成功。若指定了某一批次，可考虑改用全年范围。</p>
        <p class="bf-example">例如，电商客服需要处理多笔退款。哪些工具能在累计金额超限时让主管审批？</p>
      </div>
      ${edit}`
    if(!quote)return `<div class="product-name">${icon('sparkles',16)} 简报内容</div>
      <h2>哪些产品在解决同一个问题？</h2>
      <p>先看匹配到的公司、业务和公开来源。如果相关公司不足三家，换个问法再试。</p>
      <div class="bf-steps">
        <h3>${icon('target')} 判断切入点</h3><p>区分直接替代品与相邻工具，找到值得尝试的差异。</p>
        <h3>${icon('workflow')} 设计 AI 工作流</h3><p>决定哪些步骤交给 AI，哪些节点需要人来判断。</p>
        <h3>${icon('flask-conical')} 安排两周实验</h3><p>选定要验证的假设、衡量结果的指标和调整方向的条件。</p>
      </div>
      ${!member.key()?'<a class="external" href="#plans/briefs">已有简报？登录查收 →</a>':''}`
    const active=member.account?.active
    const subscription=activePlan(member.account)
    return `<div class="bf-row"><h2>找到 3 家候选公司</h2>${edit}</div>
      ${quote.focus?`<h3>优先验证</h3><p>${esc(quote.focus)}</p>`:''}
      <p>${quote.discovery?'这三家分别提供买家模拟、真人访谈和行为分析的参考。先选出要验证的用户群，再用真实行为核对假设。':'打开来源，核对它们是否服务同一类客户、解决同一项任务。'}</p>
      ${subscription?`<p data-active-plan>${esc(subscription.text)}</p>`: ''}
      ${active&&member.account?.plan==='team'&&(quote.plan==='studio'||subscription?.remaining===0)?`<p class="bf-note">当前为 Team（24 次/日）。如需每天 240 次批量尽调或多部门共用额度，可在<a href="#plans">账户与订阅</a>通过 Stripe 门户升级至 Studio（US$1,490/月）。</p>`:''}
      ${evidence(quote.examples)}
      <div class="bf-row bf-price"><h3>${subscription?'按用量估算':'推荐'} ${tier(quote.plan)}</h3><span><b>US$${Number(quote.usd).toLocaleString('en-US')}</b> / 月</span></div>
      <p data-trial-limits>限一个账户，每天最多 ${esc(quote.quota)} 次深度分析尝试，含重试。每天 UTC 00:00 重置。${esc(quote.reason)}${subscription?'此处为公开月价，仅供对比。':''}</p>
      ${trialValue(quote)}
      ${launchPreview(quote.examples)}
      ${briefExample(false,quote.examples,quote.guideKey)}
      ${shortlist||quote.examples.some(c=>c.documentation)?'<p class="bf-note">交付后，简报有效期内可免费复查这三家的资料变化。支持手动复查，部分公司有软件版本动态。</p>':''}
      <a href="/venturescope/pilot" target="_blank" rel="noopener noreferrer" class="external">用试用结果核对三家表现 ↗</a>
      <p>完整简报会给出产品切入点、AI 工作流、两周实验和调整方向的条件。</p>
      <p class="bf-note"><button type="button" class="button" data-copy-memo>${icon('file-text',15)} 复制预算立项请示单（发给负责人审批）</button></p>
      <p class="bf-note">零风险交付流程：① 已免费核对 3 家真源 → ② 通行密钥创建账户并保存问题（不扣款） → ③ Stripe 开通后 5 分钟内云端自动交付报告与 CSV 验收表，随时可退订。</p>
      <p class="bf-note">${active?'保存后，系统会在订阅有效且有可用额度时自动生成。':'先保存这份需求，再确认订阅。订阅生效后自动生成。'}关闭网页也会继续。生成后通过邮件通知，登录同一账户即可领取。已扣款但未收到报告？请先查看<a class="external" href="#plans/briefs">我的简报</a>，或联系 <a class="external" href="mailto:support@global-startup.org?subject=Report%20support">客服处理交付或退款问题</a>，请勿重复付款。</p>
      <p class="bf-note">${active?'生成使用当前有效订阅的额度，无需重复购买。':'每个账户按月自动续费，可取消。保存需求不会扣款，前往 Stripe 前需另行确认订阅。'}</p>
      ${member.account?.billing==='off'?'<p>当前仅开放预览，暂不能保存需求或订阅。</p>':
        !member.key()?`<a href="#plans/briefs" class="button primary">登录或注册后保存 ${icon('arrow-right',16)}</a>`:
        outstanding?'<p>已有一份待处理的简报。完成或删除后可再次提交。</p>':
        `<form id="brief-order">
          <label><input type="checkbox" name="consent" required><span>我同意将问题、需求${shortlist||quote.examples.some(c=>c.documentation)?'、三家公司及其证据快照':''}和简报保存到此账户 30 天，可随时删除。已有有效订阅或在此期间开通任一方案后，自动生成一份简报。生成和重试合计最多占用 3 次深度分析额度。</span></label>
          <button type="submit" class="primary">${active?subscription?.remaining===0?'保存并等待额度恢复':'提交云端生成':'保存需求，查看订阅入口'} ${icon('arrow-right',16)}</button>
          <p role="alert" class="bf-error" id="brief-order-error"></p>
        </form>`}`
  }
  function guideLabels(guide){
    return guide?.key==='support-interviews'
      ?['店主与售后主管 · 付费试点','访谈提纲','两周对照步骤','下一轮的判断依据']
      :['自研与采购 · 参考验收方案','请厂商确认','对照测试','通过条件']
  }
  function report(item){
    const [guideTitle,askTitle,stepsTitle,passTitle]=guideLabels(item.report.guide)
    const r=item.report
    const interviews=r.guide?.key==='support-interviews'&&!r.trial
    return `<details data-brief-report><summary>阅读完整简报</summary>
      <p class="bf-note">${r.engine==='rules'?'规则分析':'Workers AI 分析'} · 建议与竞品关系均需验证</p>
      <div data-brief-proof><h3>资料核对记录</h3>${proofText(r).map(line=>`<p>${esc(line)}</p>`).join('')}</div>
      ${r.trial?`<h3>试用复核方案</h3><p>${esc(r.trial.decision)}</p><p>${esc(r.trial.experiment)}</p><p>${esc(r.trial.metric)}</p>
        <button class="button" type="button" data-trial-cohort>${icon('download',16)} 下载两组对照表 · CSV</button>
        <p class="bf-note">用这张表在本地记录原流程和改版的差异。下方的三家公司复核表用于比较研究方法。</p>`:''}
      ${parts.map(([key,name,symbol])=>`<h3>${icon(symbol,16)} ${name}</h3><p>${esc(r.strategy[key])}</p>`).join('')}
      ${r.guide?`<h3>${guideTitle}</h3><p>${esc(r.guide.decision)}</p>
        <h3>${askTitle}</h3>${r.guide.ask.map(q=>`<p>${esc(q)}</p>`).join('')}
        <h3>${stepsTitle}</h3>${r.guide.steps.map((q,i)=>`<p>${i+1}. ${esc(q)}</p>`).join('')}
        <h3>${passTitle}</h3><p>${esc(r.guide.pass)}</p>`:''}
      ${interviews?`<button class="button" type="button" data-trial-cohort>${icon('download',16)} 下载两组商户对照表 · CSV</button>
        <p class="bf-note">按独立商户计数，待审批、实付和退款分开记录。下方的工具复核表用于比较研究方法。</p>`:''}
      <h3>公司依据</h3>${evidence(r.matches)}
      ${launchPlan(item)}
      ${r.revision?`<p class="bf-note">所选名单版本 ${esc(r.revision)}</p>`:''}
      <button class="button" type="button" data-brief-download>${icon('download',16)} 下载文本</button>
      <button class="button" type="button" data-brief-trial>${icon('download',16)} ${interviews?'三家工具复核表':r.trial?'三家公司复核表':'两周试用复核表'} · CSV</button>
      ${item.reviewedFrom&&r.revision?'<button type="button" class="button" data-recheck>复查这三家公司</button>':''}
      ${r.matches.length===3?`<button type="button" class="button" data-review>${item.outcome?'试用复核 · 已保存反馈':'试用复核与反馈'}</button>`:''}
    </details>`
  }
  function download({question,report:r,created}){
    const [guideTitle,askTitle,stepsTitle,passTitle]=guideLabels(r.guide)
    exportFile(['Global Startup · 决策简报 · '+localDate(created),question,...proofText(r),
      ...(r.trial?['试用复核方案',r.trial.decision,r.trial.experiment,r.trial.metric]:[]),
      ...parts.map(([key,name])=>name+'\n'+r.strategy[key]),
      ...(r.guide?[guideTitle,r.guide.decision,askTitle,...r.guide.ask,stepsTitle,...r.guide.steps,passTitle,r.guide.pass]:[]),'公司依据',
      ...r.matches.map(m=>[m.name,m.summary,m.reason,m.source,m.documentation,m.checked].filter(Boolean).join('\n')),
      launchText({report:r}),'建议与竞品关系均需验证。'].filter(Boolean).join('\n\n'),'Global-Startup-Brief-'+created+'.txt')
  }
  function row(item){
    const locked=checking&&item.status==='waiting'
    const [label,info]=states[item.status]
    const wait=waitText(item)
    return `<article data-brief-status="${esc(item.status)}" data-brief-id="${esc(item.id)}">
      <div class="bf-row"><div class="bf-meta"><span>${label}</span>${localDate(item.created)}</div>
        <button type="button" data-brief-delete>${icon('trash-2',14)} 删除</button></div>
      <h3>${esc(item.question)}</h3>
      ${validTerms(item)?`<div data-brief-receipt>
        ${item.receipt.names?`<p>已保存的三家公司 · ${item.receipt.names.map(esc).join('、')}<br>目录版本 · ${esc(item.receipt.revision)}</p>`:''}
        <p>预计每天分析 ${esc(item.receipt.volume)} 次。推荐 ${tier(item.plan)}，每月 US$${Number(item.receipt.usd).toLocaleString('en-US')}，限一个账户，每天最多 ${esc(item.receipt.quota)} 次深度分析尝试，含重试。每天 UTC 00:00 重置。按月自动续费，可取消。${member.account?.status==='none'?'可删除后调整需求。':''}</p>
      </div>`:''}
      ${wait?`<p data-brief-wait role="status">${esc(wait)}</p>`:item.status==='waiting'&&!validTerms(item)?'<p>暂时无法核实这份报价，请刷新我的简报，确认前请勿付款。</p>':info?`<p>${info}</p>`:''}
      ${locked?'<p>尚未核实刚保存的需求和报价，请刷新核对。此时请勿付款。</p>':item.status==='waiting'&&validTerms(item)&&!member.account?.active?['processing','pending'].includes(member.account?.status)?'<a class="button" href="#plans/success">核对付款状态</a>':`<a class="button primary" data-brief-pay href="#plans/${item.plan==='studio'?'studio':'team'}">查看 ${tier(item.plan)} 与订阅状态 ${icon('arrow-right',15)}</a>`:''}
      ${item.status==='failed'?'<a class="external" href="mailto:support@global-startup.org">联系报告支持</a>':''}
      ${item.status==='delivered'&&item.report?report(item):''}
    </article>`
  }
  function mount(afterLogin){
    const panel=document.querySelector('.bf')
    const $=s=>panel.querySelector(s)
    const form=$('#brief-form'),offer=$('#brief-quote'),list=$('#brief-items')
    if(!form)return
    const owner=member.key()
    let items=[],loading,saving=false,version=0,insufficient=false,original=''
    const current=()=>panel.isConnected&&member.key()===owner
    const show=()=>{offer.innerHTML=preview(items.some(pending),insufficient)}
    const undo=$('[data-brief-undo]')
    function goTo(target){
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'start'})
    }
    offer.onclick=async e=>{
      if(e.target.closest('[data-brief-edit]'))return goTo(form.elements.question)
      const memoBtn=e.target.closest('[data-copy-memo]')
      if(memoBtn&&quote){
        const memo=[
          `【AI 选型与两周盲测立项请示 · Global Startup】`,
          `1. 评估问题：${draft?.question||''}`,
          `2. 已核实三家候选与一手出处：`,
          ...quote.examples.map((m,i)=>`   ${i+1}) ${m.name} — ${m.source}`),
          `3. 推荐订阅与预算：${tier(quote.plan)} 方案 US$${Number(quote.usd).toLocaleString('en-US')}/月（单账户每天 ${quote.quota} 次深度分析，按月灵活订阅、无年框捆绑，可在 Stripe 账单门户随时取消）`,
          `4. 交付物与 ROI：开通后云端自动生成 30 天竞品决策简报 + 两周 30 单脱敏盲测 CSV 验收表；按团队时薪折算，每月净省 2 小时调研排雷即当月回本。`,
          `5. 免费核验入口：https://global-startup.org/#briefs`
        ].join('\n')
        try{await navigator.clipboard.writeText(memo);memoBtn.textContent='已复制立项请示单';toast('预算立项请示单已复制，可直接发给预算负责人')}
        catch{toast('无法访问剪贴板，请手动复制页面内容')}
      }
    }
    show()

    // A save can finish while a previous GET is in flight. Always fetch again after that GET.
    function inbox(remove){
      if(!list||!current())return
      const modal=list.querySelector('.pt-dialog[open],.rc-dialog[open]')
      if(modal){clearTimeout(timer);timer=setTimeout(()=>inbox(),15000);return}
      if(loading)return loading.then(()=>inbox(remove))
      loading=sync(remove).finally(()=>{loading=null})
      return loading
    }
    function display(next){
      const hadPending=items.some(pending)
      const open=new Set([...list.querySelectorAll('details[open]')].map(d=>d.closest('article').dataset.briefId))
      items=next
      list.innerHTML=items.map(row).join('')||'<p>暂无简报。先预览下方的业务问题，确认后提交。</p>'
      for(const d of list.querySelectorAll('details'))d.open=open.has(d.closest('article').dataset.briefId)
      if(hadPending!==items.some(pending))show()
    }
    async function sync(remove){
      clearTimeout(timer)
      const refresh=$('[data-brief-refresh]')
      refresh.disabled=true
      $('#brief-fetch-error').textContent=''
      let retry=false
      try{
        if(remove){
          await api('briefs',{id:remove},'DELETE')
          if(!current())return
          display(items.filter(item=>item.id!==remove))
        }
        const data=await api('briefs')
        if(!current())return
        const verified=checking&&confirmedSave(data.items,checking.id,checking.request,checking.offer)
        if(verified||remove&&checking?.id===remove)checking=null
        if(verified||checking||!items.length||JSON.stringify(items)!==JSON.stringify(data.items))display(data.items)
        return data.items
      }catch(e){
        if(!current())return
        if(e.status===401)return member.refresh()
        if(!items.length)list.textContent=''
        $('#brief-fetch-error').textContent=!e.status||e.status>=500?
          '暂时无法核对简报进度。请稍后点「刷新」，避免重复提交。':e.message
        retry=true
      }finally{
        refresh.disabled=false
        if(current()&&(retry||items.some(pending))){
          const delay=retry?30000:items.some(i=>i.status==='waiting')?20000:8000
          timer=setTimeout(()=>inbox(),retry?document.hidden?60000:delay:pollDelay(items,document.hidden?60000:delay))
        }
      }
    }
    if(list){
      const loaded=inbox()
      if(afterLogin)loaded?.then(()=>{
        if(!current()||version||document.activeElement!==document.body)return
        const target=afterLogin==='quote'&&quote?$('#brief-order input[name=consent]')||offer:form.elements.question
        target.focus({preventScroll:true})
        target.scrollIntoView({block:'center'})
      })
      $('[data-brief-refresh]').onclick=()=>inbox()
      list.onclick=e=>{
        const article=e.target.closest('article')
        const item=items.find(i=>i.id===article?.dataset.briefId)
        if(!item)return
        const check=e.target.closest('[data-recheck]')
        if(check&&!loading)import('./recheck.js').then(({openCheck})=>{
          if(current()&&items.includes(item))openCheck(check,item,false,api,selected=>{
            if(!current()||!items.includes(item))return
            clear()
            shortlist=selected
            draft={source:'shortlist',selection:selected.selection,question:selected.question,role:'product',buyer:'exploring',days:90,volume:5}
            window.history.replaceState(null,'','#briefs/selected')
            render()
            document.getElementById('brief-question')?.focus()
          })
        }).catch(()=>toast('暂时无法打开复查，请稍后重试。'))
        const review=e.target.closest('[data-review]')
        if(review)import('./pilot.js').then(({showReview})=>{
          if(current()&&items.includes(item))return showReview(review,item,false,api)
        }).catch(()=>toast('暂时无法打开复核表。请刷新后重试。'))
        if(e.target.closest('[data-brief-download]'))download(item)
        const cohort=!!e.target.closest('[data-trial-cohort]')
        if((cohort||e.target.closest('[data-brief-trial]'))&&item.status==='delivered')import('./trial.js').then(({downloadTrial})=>{
          if(current()&&items.includes(item)&&!downloadTrial(item,false,cohort))toast('无法生成复核表，请刷新简报。')
        }).catch(()=>toast('暂时无法生成复核表，请重试。'))
        if(e.target.closest('[data-brief-delete]')&&!loading&&confirm('删除该需求与简报并停止后续交付？删除不会取消订阅或返还已使用的额度。'))inbox(item.id)
      }
    }

    function read(){
      const data=Object.fromEntries(new FormData(form))
      return {...data,volume:Number(data.volume),days:Number(data.days),source:draft.source,selection:shortlist?.selection}
    }
    form.oninput=()=>{
      draft=read()
      version++
      $('#brief-error').textContent=''
      form.elements.question.removeAttribute('aria-invalid')
      if(quote||insufficient){quote=null;insufficient=false;show()}
    }
    form.onclick=e=>{
      const key=e.target.closest('[data-theme]')?.dataset.theme
      if(key){
        const before=form.elements.question.value
        if(before.trim()&&!Object.values(themes).some(([,q])=>q===before))original=before
        form.elements.question.value=themes[key][1]
      }else if(e.target.closest('[data-brief-undo]')){
        form.elements.question.value=original
        original=''
      }else return
      undo.hidden=!original
      form.oninput()
      form.elements.question.focus()
    }
    form.onsubmit=async e=>{
      e.preventDefault()
      if(saving)return
      draft=read()
      draft.question=draft.question.trim()
      const error=$('#brief-error')
      error.textContent=''
      if([...draft.question].length<10){
        error.textContent='请用至少 10 个字符说明问题。'
        form.elements.question.setAttribute('aria-invalid','true')
        goTo(form.elements.question)
        return
      }
      const req=++version
      const button=e.submitter||$('button[type=submit]')
      button.disabled=true
      const label=button.innerHTML
      button.textContent='正在匹配公司…'
      quote=null
      insufficient=false
      offer.setAttribute('aria-busy','true')
      show()
      try{
        const result=await api('briefs/preview',draft)
        if(!current()||req!==version)return
        if(!consistentOffer(result,draft.volume)){
          show()
          error.textContent='报价与所填用量不符，已暂停保存。请核对每日分析次数，再重新预览。'
          goTo(form.elements.volume)
          return
        }
        insufficient=!supported(result?.examples)||!!shortlist&&!sameSelection(shortlist,result)
        quote=insufficient?null:result
        show()
        goTo(offer)
      }catch(err){
        if(!current()||req!==version)return
        if(err.status===422){
          insufficient=true
          show()
          goTo(offer)
          return
        }
        error.textContent=err.status===429?'预览请求较多，已保留输入。请一分钟后再试，本次没有保存或扣款。':
          err.status===403?'本页无法完成预览。请在 global-startup.org 打开简报。本次没有保存或扣款。':
          !err.status||err.status>=500?'预览暂时不可用。已保留当前输入，请检查网络后再试。':err.message
        error.scrollIntoView({block:'nearest'})
      }finally{
        offer.removeAttribute('aria-busy')
        button.disabled=false
        button.innerHTML=label
      }
    }
    offer.onsubmit=async e=>{
      e.preventDefault()
      if(saving||!quote||!owner||!current()||!e.target.elements.consent.checked)return
      saving=true
      const controls=panel.querySelectorAll('button,input,textarea,select')
      controls.forEach(el=>el.disabled=true)
      const error=$('#brief-order-error')
      error.textContent=''
      try{
        const request=draft,offer=quote
        const result=await api('briefs',{...request,consent:true})
        if(!current())return
        checking={id:result?.id,request,offer}
        const saved=await inbox()
        if(!current())return
        if(!confirmedSave(saved,result?.id,request,offer)){
          quote=null
          show()
          $('#brief-fetch-error').textContent='暂时无法核对刚才保存的需求和报价。请先刷新我的简报，确认前请勿重复提交或付款。'
          $('.bf-inbox').scrollIntoView({block:'start'})
          return
        }
        if(shortlist){
          clear()
          toast('所选公司已保存，请在「我的简报」查看进度。')
          if(location.hash==='#briefs')window.dispatchEvent(new Event('hashchange'))
          else location.hash='briefs'
          return
        }
        quote=null
        original=''
        undo.hidden=true
        draft.question=form.elements.question.value=''
        show()
        toast('已保存，请在「我的简报」查看进度。')
        if(current())$('.bf-inbox').scrollIntoView({block:'start'})
      }catch(err){
        if(!current())return
        if(err.status===422){
          quote=null
          insufficient=true
          show()
          goTo(offer)
          return
        }
        if(!err.status||err.status>=500){
          // The request may already have reached the Worker. Never auto-replay a write.
          e.target.elements.consent.checked=false
          error.textContent='保存结果尚未确认。请先在「我的简报」查看进度，避免重复提交。'
          await inbox()
          if(current())$('.bf-inbox').scrollIntoView({block:'start'})
          return
        }
        e.target.elements.consent.checked=false
        error.textContent=err.status===429?'短时间内提交次数较多。需求仍在本页，请一分钟后先刷新我的简报，确认未保存再提交。':err.status===403?'当前页面无法保存，请从官网打开简报并核对登录账户。请勿重复付款。':err.message
        if(err.status===401)await member.refresh()
        if(err.status===409)await inbox()
      }finally{
        saving=false
        controls.forEach(el=>el.disabled=false)
      }
    }
  }
  return {page,mount,resetAccount,leave,fromAdvisor,loginState}
}
