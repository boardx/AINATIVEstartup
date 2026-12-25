const themes={
  refunds:['电商退款','我们做 Shopify 电商客服，如何比较售后退货与退款自动化产品，验证多次退款能否累计触发审批？'],
  contracts:['合同审查','企业法务要采购 AI 合同审查工具，如何比较按内部标准审阅合同、发现遗漏条款并生成修订建议的能力？'],
  coding:['代码审查','我们的开发团队想用 AI 自动审查代码，如何比较代码审查工具在合并请求中检查团队规范、减少误报的能力？']
}
const states={
  waiting:['等待订阅','订阅确认后自动开始。已经付款请等待核对，勿重复付款。'],
  queued:['排队中','已加入云端队列。即使关闭此页，也会继续处理。'],
  running:['研究中','正在比对公司资料，完成后可在这里查收。'],
  delivered:['已交付',''],
  failed:['生成失败','未能完成简报。请检查账户与剩余额度，稍后重新提交。'],
  expired:['已过期','已超出保留期限。']
}
const pending=item=>['waiting','queued','running'].includes(item.status)
const tier=value=>value==='studio'?'Studio':'Team'
const localDate=seconds=>new Date(seconds*1000).toLocaleDateString('zh-CN')
const select=(name,label,choices,value)=>`<label>${label}<select name="${name}" required>${
  Object.entries(choices).map(([k,v])=>`<option value="${k}" ${String(value)===k?'selected':''}>${v}</option>`).join('')
}</select></label>`

// Quotes live in this tab only, including the passkey round-trip. Saved reports always come from the authenticated API.
export function briefDesk({api,member,icon,esc,link,toast,parts,exportFile}){
  let draft,quote,timer
  function clear(){draft=quote=null}
  function resetAccount(){
    if(!member.key()||location.hash!=='#plans/briefs')clear()
  }
  function leave(route,task){
    clearTimeout(timer)
    if(route!=='briefs'&&!(route==='plans'&&task==='briefs'))clear()
  }
  function page(task){
    if(!draft||Object.hasOwn(themes,task)&&draft.source!==task){
      const source=Object.hasOwn(themes,task)?task:'direct'
      quote=null
      draft={source,question:themes[source]?.[1]||'',role:'product',buyer:'exploring',days:90,volume:5}
    }
    return `<section class="wrap page bf">
      <div class="product-name">${icon('file-text',16)} Global Startup AI</div>
      <div class="bf-row"><h1>决策简报</h1><a class="external" href="/venturescope/research/">浏览行业研究 ${icon('arrow-up-right',14)}</a></div>
      <p class="subtitle">把一个业务问题变成可验证的方案。先免费核对竞品，再决定是否订阅并生成完整简报。</p>
      ${member.key()&&member.account?.billing!=='off'?`<section class="bf-inbox">
        <div class="bf-row"><h2>我的简报</h2><button type="button" data-brief-refresh>${icon('refresh-cw',15)} 刷新</button></div>
        <p class="bf-note">${esc(member.account.user.username)} · 提交后保留 30 天，同一账户可跨设备查收。</p>
        <div id="brief-items">正在加载…</div><p class="bf-error" role="alert" id="brief-fetch-error"></p>
      </section>`:''}
      <div class="bf-grid">
        <form id="brief-form" class="bf-card" autocomplete="off">
          <h2><label for="brief-question">你要做什么决策？</label></h2>
          <textarea name="question" id="brief-question" required minlength="10" maxlength="600" aria-describedby="brief-help" placeholder="写下目标用户、具体任务和想比较的指标，例如如何减少代码审查中的误报。">${esc(draft.question)}</textarea>
          <div class="bf-samples">试试${Object.entries(themes).map(([k,[name]])=>`<button type="button" data-theme="${k}">${name}</button>`).join('')}</div>
          <div class="bf-fields">
            ${select('role','你的角色',{product:'企业产品与战略',founder:'创业者',investor:'投资人',other:'其他'},draft.role)}
            ${select('buyer','采购参与程度',{exploring:'先了解一下',sponsor:'向决策人推荐',owner:'负责预算和决策'},draft.buyer)}
            ${select('days','计划决策时间',{30:'30 天内',90:'90 天内',180:'半年内'},draft.days)}
            <label>每天深度分析次数<input type="number" name="volume" min="1" max="240" required value="${esc(draft.volume)}"></label>
          </div>
          <p class="bf-note" id="brief-help">问题限 10–600 个字符，请勿填写敏感资料。预览不保存问题，不扣款。</p>
          <button type="submit" class="primary">免费预览与报价 ${icon('arrow-right',16)}</button>
          <p role="alert" class="bf-error" id="brief-error"></p>
        </form>
        <section class="bf-card" id="brief-quote" tabindex="-1" aria-live="polite"></section>
      </div>
      <p class="bf-note bf-links"><a href="#plans">账户与订阅</a><a href="#about">数据来源与隐私</a></p>
    </section>`
  }
  function evidence(matches){
    return matches.map(m=>`<div class="bf-company"><div class="bf-row"><strong>${esc(m.name)}</strong>${link(m.source,'查看来源')}</div>
      <p>${esc(m.summary)}</p>${m.reason?`<p>${esc(m.reason)}</p>`:''}
      ${m.checked?`<p class="bf-note">资料核对日期 ${esc(m.checked)}</p>`:''}</div>`).join('')
  }
  function preview(outstanding){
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
    return `<div class="bf-row bf-price"><h2>推荐 ${tier(quote.plan)}</h2><span><b>US$${Number(quote.usd).toLocaleString('en-US')}</b> / 月</span></div>
      <p>每天 ${esc(quote.quota)} 次深度分析。${esc(quote.reason)}</p>
      <div class="product-name bf-proof">${icon('target',16)} 竞品候选 · 请核对相关性</div>
      ${evidence(quote.examples)}
      <p class="bf-note">${active?'可直接使用现有订阅的额度，无需重复购买。':'每个账户按月自动续费，可取消。保存需求不会扣款，前往 Stripe 前需另行确认订阅。'}</p>
      ${member.account?.billing==='off'?'<p>当前仅开放预览，暂不能保存需求或订阅。</p>':
        !member.key()?`<a href="#plans/briefs" class="button primary">登录或注册后保存 ${icon('arrow-right',16)}</a>`:
        outstanding?'<p>已有一份待处理的简报。完成或删除后可再次提交。</p>':
        `<form id="brief-order">
          <label><input type="checkbox" name="consent" required><span>我同意将问题、需求和简报保存到此账户 30 天，可随时删除。已有有效订阅或在此期间开通任一方案后，自动生成一份简报。生成和重试合计最多占用 3 次深度分析额度。</span></label>
          <button type="submit" class="primary">${active?'提交云端生成':'保存需求，查看订阅入口'} ${icon('arrow-right',16)}</button>
          <p role="alert" class="bf-error" id="brief-order-error"></p>
        </form>`}`
  }
  function report(item){
    const r=item.report
    return `<details data-brief-report><summary>阅读完整简报</summary>
      <p class="bf-note">${r.engine==='rules'?'规则分析':'Workers AI 分析'} · 建议与竞品关系均需验证</p>
      ${parts.map(([key,name,symbol])=>`<h3>${icon(symbol,16)} ${name}</h3><p>${esc(r.strategy[key])}</p>`).join('')}
      ${r.guide?`<h3>自研与采购 · 参考验收方案</h3><p>${esc(r.guide.decision)}</p>
        <h3>请厂商确认</h3>${r.guide.ask.map(q=>`<p>${esc(q)}</p>`).join('')}
        <h3>对照测试</h3>${r.guide.steps.map((q,i)=>`<p>${i+1}. ${esc(q)}</p>`).join('')}
        <h3>通过条件</h3><p>${esc(r.guide.pass)}</p>`:''}
      <h3>公司依据</h3>${evidence(r.matches)}
      <button class="button" type="button" data-brief-download>${icon('download',16)} 下载文本</button>
    </details>`
  }
  function download({question,report:r,created}){
    exportFile(['Global Startup · 决策简报 · '+localDate(created),question,
      ...parts.map(([key,name])=>name+'\n'+r.strategy[key]),
      ...(r.guide?['自研与采购 · 参考验收方案',r.guide.decision,'请厂商确认',...r.guide.ask,'对照测试',...r.guide.steps,'通过条件',r.guide.pass]:[]),'公司依据',
      ...r.matches.map(m=>[m.name,m.summary,m.reason,m.source,m.checked].filter(Boolean).join('\n')),
      '建议与竞品关系均需验证。'].join('\n\n'),'Global-Startup-Brief-'+created+'.txt')
  }
  function row(item){
    const [label,info]=states[item.status]
    return `<article data-brief-status="${esc(item.status)}" data-brief-id="${esc(item.id)}">
      <div class="bf-row"><div class="bf-meta"><span>${label}</span>${localDate(item.created)}</div>
        <button type="button" data-brief-delete>${icon('trash-2',14)} 删除</button></div>
      <h3>${esc(item.question)}</h3>
      ${info?`<p>${info}</p>`:''}
      ${item.status==='waiting'&&!member.account?.active?`<a class="button primary" data-brief-pay href="#plans/${item.plan==='studio'?'studio':'team'}">查看 ${tier(item.plan)} 与订阅状态 ${icon('arrow-right',15)}</a>`:''}
      ${item.status==='delivered'&&item.report?report(item):''}
    </article>`
  }
  function mount(){
    const panel=document.querySelector('.bf')
    const $=s=>panel.querySelector(s)
    const form=$('#brief-form'),offer=$('#brief-quote'),list=$('#brief-items')
    const owner=member.key()
    let items=[],loading,saving=false,version=0
    const current=()=>panel.isConnected&&member.key()===owner
    const show=()=>{offer.innerHTML=preview(items.some(pending))}
    show()

    // A save can finish while a previous GET is in flight. Always fetch again after that GET.
    function inbox(remove){
      if(!list||!current())return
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
        if(!items.length||JSON.stringify(items)!==JSON.stringify(data.items))display(data.items)
      }catch(e){
        if(!current())return
        if(e.status===401)return member.refresh()
        if(!items.length)list.textContent=''
        $('#brief-fetch-error').textContent=e.message
        retry=true
      }finally{
        refresh.disabled=false
        if(current()&&(retry||items.some(pending))){
          const delay=retry?30000:items.some(i=>i.status==='waiting')?20000:8000
          timer=setTimeout(()=>inbox(),document.hidden?60000:delay)
        }
      }
    }
    if(list){
      inbox()
      $('[data-brief-refresh]').onclick=()=>inbox()
      list.onclick=e=>{
        const article=e.target.closest('article')
        const item=items.find(i=>i.id===article?.dataset.briefId)
        if(!item)return
        if(e.target.closest('[data-brief-download]'))download(item)
        if(e.target.closest('[data-brief-delete]')&&!loading&&confirm('删除该需求与简报并停止后续交付？删除不会取消订阅或返还已使用的额度。'))inbox(item.id)
      }
    }

    function read(){
      const data=Object.fromEntries(new FormData(form))
      return {...data,volume:Number(data.volume),days:Number(data.days),source:draft.source}
    }
    form.oninput=()=>{
      draft=read()
      version++
      $('#brief-error').textContent=''
      if(quote){quote=null;show()}
    }
    form.onclick=e=>{
      const key=e.target.closest('[data-theme]')?.dataset.theme
      if(!key)return
      form.elements.question.value=themes[key][1]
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
      if(draft.question.length<10){error.textContent='请用至少 10 个字符说明问题。';return}
      const req=++version
      const button=e.submitter||$('button[type=submit]')
      button.disabled=true
      const label=button.innerHTML
      button.textContent='正在匹配公司…'
      quote=null
      show()
      try{
        const result=await api('briefs/preview',draft)
        if(!current()||req!==version)return
        quote=result
        show()
        offer.focus({preventScroll:true})
        offer.scrollIntoView({block:'nearest'})
      }catch(err){error.textContent=err.message}
      finally{button.disabled=false;button.innerHTML=label}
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
        await api('briefs',{...draft,consent:true})
        if(!current())return
        quote=null
        draft.question=form.elements.question.value=''
        show()
        toast('已保存，请在「我的简报」查看进度。')
        await inbox()
        if(current())$('.bf-inbox').scrollIntoView({block:'start'})
      }catch(err){
        if(!current())return
        error.textContent=err.message
        if(err.status===401)await member.refresh()
        if(err.status===409)await inbox()
      }finally{
        saving=false
        controls.forEach(el=>el.disabled=false)
      }
    }
  }
  return {page,mount,resetAccount,leave}
}
