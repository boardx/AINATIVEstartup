// Founder report sections are also rendered from historical browser records.
// Treat all text, IDs, model suggestions and links as untrusted input.
const esc=value=>['string','number'].includes(typeof value)?String(value).replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c]):''
const array=value=>Array.isArray(value)?value.filter(Boolean):[]
const paths=['service','partner','product'],choices=['fit','revenue','control','reach']
function source(raw,title,en=false){
  const label=esc(title)||(en?'View source':'查看原文')
  if(typeof raw==='string'&&/^https:\/\/[^/?#\\@\s]+(?:[/?#]|$)/i.test(raw)&&!/[\\\s<>"\x00-\x1f]/.test(raw)){
    try{
      const url=new URL(raw)
      if(url.protocol==='https:'&&url.hostname&&!url.username&&!url.password)
        return `<a href="${esc(url.href)}" rel="noopener noreferrer" target="_blank">${label}<span aria-hidden="true">↗</span></a>`
    }catch{}
  }
  return `<span>${label} · ${en?'URL unverified':'链接待核实'}</span>`
}
function heading(number,title){
  return `<h2><span class="fr-index" aria-hidden="true">${number}</span>${title}</h2>`
}
const stage=new Map([['idea','构思中'],['pilot','试点中'],['selling','销售中'],['scale','扩张中']])
const stageEn=new Map([['idea','Idea stage'],['pilot','In pilot'],['selling','Selling'],['scale','Scaling']])
function contextBlock(f,ready,options,en=false){
  const c=f.context
  const signals=array(c.signals).filter(s=>s.quote&&s.label)
  const questions=array(c.questions)
  const stageMap=en?stageEn:stage
  return `<div class="fr-intro${f.discovery?' fr-audience':''}">
    <div class="fr-lead">
      <div class="fr-eyebrow">${ready?(en?'Given Current Constraints · Initial Assessment':'按当前条件 · 初步判断'):(en?'Clarify What to Validate First':'先明确要验证的事')}</div>
      <h2 tabindex="-1">${esc(f.headline)||(ready?(en?'Priority Validation Path':'优先验证路径'):(en?'Additional Details Needed':'还需要补充一些条件'))}</h2>
      ${f.conclusion?`<p>${esc(f.conclusion)}</p>`:''}
      ${ready?`<p class="fr-lead-why">${esc(options[0].why)}</p>`:''}
    </div>
    <dl class="fr-brief">
      ${f.discovery&&f.discovery.scenario!=='support-interviews'?`<div><dt>${en?'Product Hypothesis':'产品假设'}</dt><dd>${en?'First-user selection & validation':'首批用户筛选与验证'}</dd></div>`:c.task?`<div><dt>${en?'Workflow Task':'用户任务'}</dt><dd>${esc(c.task)}</dd></div>`:''}
      ${c.buyer?`<div><dt>${c.buyerKnown?(en?'Target Buyer':'目标客户'):(en?'Assumed Buyer':'客户假设')}</dt><dd>${esc(c.buyer)}</dd></div>`:''}
      ${stageMap.has(c.stage)?`<div><dt>${en?'Current Stage':'当前阶段'}</dt><dd>${stageMap.get(c.stage)}</dd></div>`:''}
    </dl>
    ${f.unknown?`<p class="fr-unknown"><b>${en?'To Verify':'待核实'}</b>${esc(f.unknown)}</p>`:''}
  </div>
  ${signals.length?`<div class="fr-signals"><b>${en?'Your Constraints':'你的条件'}</b>${signals.map(s=>`<span>${esc(s.label)} · “${esc(s.quote)}”</span>`).join('')}</div>`:''}
  ${questions.length?`<div class="fr-questions"><h3>${ready?(en?'Questions Still to Confirm':'还需要确认'):(en?'Add When Refining Your Prompt':'调整问题时，请补充')}</h3>
    <ol>${questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ol></div>`:''}`
}
function discoveryBlock(d,en=false){
  if(!d)return ''
  const choices=en
    ?[['observed','Consented behavioral data'],['synthetic','AI synthetic personas'],['starting','Starting with no data']]
    :[['observed','已获授权的行为数据'],['synthetic','AI 模拟画像'],['starting','暂时没有数据']]
  return `<section class="fr-discovery">
    <div class="fr-basis">
      <h3 id="basis-title">${en?'Where do your user personas come from?':'你的画像从哪里来？'}</h3>
      <div role="group" aria-labelledby="basis-title">${choices.map(([key,label])=>`<button type="button" data-basis="${key}" aria-pressed="${d.basis===key}">${label}</button>`).join('')}</div>
      <small>${en?'Click to refresh recommendations for free':'选择后免费更新建议'}</small>
    </div>
    <div class="fr-action">
      <h3>${en?'First Step':'第一步怎么做'}</h3><p>${esc(d.experiment)}</p>
      <h3>${en?'Concrete Example':'举个例子'}</h3><p>${esc(d.example)}</p>
      <h3>${en?'Gate to Continue':'继续投入的条件'}</h3><p>${esc(d.gate)}</p>
    </div>
    ${array(d.checks).length?`<h3>${en?'Which Adjacent Tools Can You Learn From?':'可以从哪些产品学习？'}</h3>
    <div class="fr-peeks">${array(d.checks).slice(0,3).map(c=>`<article>${source(c.source,c.name,en)}<p>${esc(c.summary)}</p><p>${esc(c.angle)}</p></article>`).join('')}</div>`:''}
  </section>`
}
function refineBlock(report,ready,en=false){
  if(report.subject||typeof report.query!=='string')return ''
  return `<details class="fr-correct" ${ready?'':'open'}><summary>${ready?(en?'Misaligned scope? Edit your prompt here':'理解有偏差？在这里修改问题'):(en?'Add context while keeping your draft':'继续补充，保留原问题')}</summary>
    <form id="refine-idea">
      <label for="revised-idea">${en?'Add or edit a sentence clarifying who needs what deliverable under which constraint.':'修改或补充一句，说明谁在什么情况下需要什么结果。'}</label>
      <textarea id="revised-idea" rows="3" required maxlength="650">${esc(report.query)}</textarea>
      <button type="submit" class="button">${en?'Re-analyze for free':'免费重新分析'}</button>
      <small>${en?'Runs deterministic rule analysis without using deep-analysis quota. Your previous report stays in local history.':'使用规则分析，不消耗深度分析额度。原报告保留在研究记录里。'}</small>
    </form></details>`
}
function roadmap(p,byId,trends,ai,selected,en=false){
  const next=byId.get(p.moveTo)
  const index=trends.findIndex(t=>t.id===p.trendId)
  return `<article class="fr-map" id="founder-map-${p.id}" data-founder-roadmap="${p.id}"${selected?'':' hidden'}>
    <div class="fr-map-title">
      <h3 tabindex="-1">${esc(p.title)}<span>${en?'90-Day Roadmap':'90 天路线图'}</span></h3>
      ${index>=0?`<button type="button" data-founder-scenario="${index}">${en?'View linked scenario ↓':'看关联情景 ↓'}</button>
        <span class="fr-print">${en?'Linked scenario':'关联情景'} · ${esc(trends[index].title)}</span>`:''}
    </div>
    <p class="fr-why">${esc(p.why)}</p>
    <p class="fr-trade"><b>${en?'Key Trade-off':'主要约束'}</b>${esc(p.tradeoff)}</p>
    <ol class="fr-phases">
      ${array(p.milestones).map(m=>`<li><b>${esc(m.period)}</b><p>${esc(m.action)}</p>
        <div><strong>${en?'Gate to continue':'继续条件'}</strong>${esc(m.gate)}</div></li>`).join('')}
    </ol>
    <div class="fr-stop"><div><b>${en?'When to Pivot or Stop':'何时转向'}</b>${esc(p.stop)}</div>
     ${next&&next!==p?`<button type="button" data-founder-jump="${next.id}">${en?'Switch to '+esc(next.title)+' →':'转看'+esc(next.title)+' →'}</button>
       <span class="fr-print">${en?'Fallback route':'备选路径'} · ${esc(next.title)}</span>`:''}</div>
    ${ai&&p.aiNote?`<div class="fr-model"><b>${en?'Model Stress-Test Note · Unverified':'模型补充建议 · 待验证'}</b><p>${esc(p.aiNote)}</p></div>`:''}
    <button type="button" class="button fr-try" data-start-review="${p.id}">${en?'Validate this route →':'验证这条路径 →'}</button>
  </article>`
}
function pathBlock(f,byId,options,trends,en=false){
  const initial=options[0].order
  return `<section class="fr-block">
    ${heading('01',en?'Choose the Route to Validate First':'选择优先验证的路径')}
    <div class="fr-options" role="group" aria-label="${en?'Switch decision priority':'切换决策偏好'}">
      ${options.map((o,i)=>`<button type="button" data-founder-choice="${o.key}" data-order="${o.order.join(' ')}" aria-pressed="${i===0}">${esc(o.label)}</button>`).join('')}
    </div>
    <div class="fr-rationale" aria-live="polite" aria-atomic="true">
      ${options.map((o,i)=>`<div data-founder-reason="${o.key}"${i?' hidden':''}>
        <div class="fr-rank"><b>${esc(o.label)}</b>${o.order.map(id=>esc(byId.get(id).title)).join(' → ')}</div>
        <p><b>${en?'Test first: '+esc(byId.get(o.order[0]).title):'优先尝试'+esc(byId.get(o.order[0]).title)}</b>${esc(o.why)}</p>
        <p><b>${en?'Prerequisite':'成立条件'}</b>${esc(o.condition)}</p>
      </div>`).join('')}
    </div>
    <div class="fr-cards" role="group" aria-label="${en?'Select a route to inspect its roadmap':'选择路径查看路线图'}">
      ${initial.map((id,i)=>{
        const p=byId.get(id)
        return `<button type="button" data-founder-path="${id}" aria-controls="founder-map-${id}" aria-pressed="${i===0}">
          <span class="fr-card-top"><span class="fr-number">0${i+1}</span><span>${esc(p.title)}</span></span>
          <span class="fr-offer">${esc(p.offer)}</span>
          <span class="fr-open" aria-hidden="true">${en?'View roadmap ↓':'查看路线图 ↓'}</span><span class="fr-on" aria-hidden="true">${en?'✓ Viewing':'✓ 正在查看'}</span>
        </button>`
      }).join('')}
    </div>
    <p class="fr-muted">${en?'Switch priorities above to reorder routes, or select any card to inspect its 90-day execution plan.':'切换偏好可调整排序，选择任一路径查看执行计划。'}</p>
    <div class="fr-plans">${initial.map((id,i)=>roadmap(byId.get(id),byId,trends,f.aiUsed===true,i===0,en)).join('')}</div>
  </section>`
}
const inputsZh=[['price','每件收费'],['tools','每件模型与工具费'],['minutes','每件复核分钟数'],['hourly','每小时人工成本']]
const inputsEn=[['price','Price per unit'],['tools','Model & tool cost / unit'],['minutes','Review minutes / unit'],['hourly','Hourly labor cost']]
function trialBlock(f,en=false){
  const d=f.design||{},e=f.economics||{},fields=en?inputsEn:inputsZh,tbd=en?'TBD':'待确认'
  const steps=en
    ?[['Input',d.input],['AI Action',d.ai],['Human Review & Sign-off',d.approval],['Feedback & Regression',d.feedback]]
    :[['输入',d.input],['AI 处理',d.ai],['复核与批准',d.approval],['反馈与改进',d.feedback]]
  const units=en
    ?[['Unit',e.unit],['Formula',e.formula],['Primary Metric',e.metric],['Guardrail Metric',e.counter]]
    :[['计量单位',e.unit],['计算方式',e.formula],['跟踪指标',e.metric],['反向检查',e.counter]]
  return `<section class="fr-block">
    ${heading('02',en?'Design Delivery & Acceptance Workflow':'设计交付与验收流程')}
    <ol class="fr-process">
      ${steps.map(([title,value])=>`<li><b>${title}</b><p>${esc(value)||tbd}</p></li>`).join('')}
    </ol>
    <div class="fr-cost">
      <div><h3>${en?'How much unit contribution remains per deliverable?':'每交付一件，能留下多少？'}</h3>
        <dl class="fr-units">${units.map(([title,v])=>`<div><dt>${title}</dt><dd>${esc(v)||tbd}</dd></div>`).join('')}</dl>
      </div>
      <div class="fr-calc" role="group" aria-labelledby="founder-calc-title">
        <div class="fr-calc-title"><h3 id="founder-calc-title">${en?'Unit Contribution Calculator':'每件贡献试算'}</h3><button type="button" data-founder-clear>${en?'Clear':'清空'}</button></div>
        <p class="fr-muted" id="founder-calc-hint">${en?'Optional. Enter amounts in one currency; calculated locally in this tab.':'选填，金额请使用同一币种。仅在此页面计算。'}</p>
        <div class="fr-values">${fields.map(([id,label])=>`<label>${label}
          <input id="founder-${id}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-describedby="founder-calc-hint founder-contribution">
        </label>`).join('')}</div>
        <output id="founder-contribution" aria-live="polite">${en?'Enter all four values to calculate':'填齐四项后显示结果'}</output>
        <p class="fr-muted">${en?'Unit contribution = Price − Model & tool cost − Human review labor (pre-tax, before fixed overhead & CAC).':'每件贡献 = 收费 − 模型与工具费 − 复核人工成本。按税前计算，未扣除固定成本和获客费用。'}</p>
      </div>
    </div>
  </section>`
}
const count=(n,en=false)=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString(en?'en-US':'zh-CN'):(en?'Unverified':'待核实')
function marketBlock(m,en=false){
  if(!m)return ''
  const signals=array(m.signals)
  const cards=en
    ?[['Curated sector profiles',m.pool],['Full task matches',m.comparable],m.partial!=null?['Partial task matches',m.partial]:['With disclosed funding',m.comparable?m.knownFunding:undefined]]
    :[['同领域精研档案',m.pool],['全部任务匹配',m.comparable],m.partial!=null?['部分任务匹配',m.partial]:['其中有融资披露',m.comparable?m.knownFunding:undefined]]
  return `<section class="fr-block fr-market">
    ${heading('03',en?'Comparable Market Sample':'当前市场样本')}
    <div class="fr-meta">${[esc(m.scope),m.checked&&(en?'Checked ':'资料日期 ')+esc(m.checked),m.revision&&(en?'Revision ':'版本 ')+esc(m.revision)].filter(Boolean).join(' · ')}</div>
    <div class="fr-counts">${cards.map(([title,n])=>`<div><span>${title}</span><strong>${count(n,en)}</strong></div>`).join('')}</div>
    <p>${esc(m.summary)}</p>
    ${m.limitation?`<p class="fr-muted">${esc(m.limitation)}</p>`:''}
    ${signals.map(s=>`<article class="fr-observation">
      <div><h3>${esc(s.title)}</h3><p>${esc(s.detail)}</p></div>
      <div class="fr-cite">${esc(s.date)||(en?'Date unverified':'日期待核实')}${source(s.url,en?'Verify source':'核对来源',en)}</div></article>`).join('')}
  </section>`
}
function trendBlock(trends,en=false){
  if(!trends.length)return ''
  return `<section class="fr-block fr-trends">
    ${heading('04',en?'Technical Shifts That Could Change Your Bet':'哪些变化可能影响判断')}
    <p class="fr-muted">${en?'Only dated primary disclosures count as observations. Future scenarios and responses remain hypotheses to test.':'只把发布方的公开记录作为观察依据。未来情景和应对方式都需要验证。'}</p>
    ${trends.map((t,i)=>`<article class="fr-scenario" data-founder-trend="${i}">
      <div class="fr-scenario-title"><h3 tabindex="-1">${esc(t.title)}</h3>
        <button type="button" data-founder-back hidden>${en?'Back to roadmap ↑':'返回路线图 ↑'}</button>
      </div>
      <div class="fr-trend-grid">
        <div class="fr-fact"><b>${en?'Published Observation':'已公开的观察'}</b><p>${esc(t.observation)}</p>
          <div class="fr-cite">${source(t.url,t.publisher,en)}${esc(t.date)||(en?'Date unverified':'日期待核实')}</div>
        </div>
        <div class="fr-future"><b>${en?'Future Scenario · Hypothesis':'未来情景 · 假设'}</b><p>${esc(t.scenario)}</p>
          <p><b>${en?'Immediate Test':'可以先做'}</b>${esc(t.implication)}</p>
          <p><b>${en?'Verification & Counterevidence':'验证与反证'}</b>${esc(t.watch)}</p>
        </div>
      </div>
    </article>`).join('')}
  </section>`
}

function alternatives(report,en=false){
  const rows=array(report.alternatives).slice(0,5)
  if(!rows.length)return ''
  return `<section class="fr-alternatives">
    <h2>${en?'What Else Might Buyers Use for This Task?':'客户还可能用什么完成这件事？'}</h2>
    <p class="fr-muted">${en?'Separately checked workflow substitutes excluded from the startup counts above. Compare on identical tasks; substitutability requires live testing.':'以下是额外核对的替代工具，未计入上面的统计。按相同任务比较，不代表已经实测或确认可替代。'}</p>
    ${rows.map(x=>`<article><div><b>${esc(x.name)}</b><p>${esc(x.job)}</p>
      <p>${en?'Same-task test':'同题验证'} · ${esc(x.comparison)}</p></div><div class="fr-cite">${esc(x.checked)}${source(x.url,en?'Verify source':'核对原文',en)}</div></article>`).join('')}
  </section>`
}

export function founderView(report,english){
  const f=report?.founder
  if(f?.version!==1||!f.context)return ''
  const en=Boolean(english??(report?.locale==='en'))
  const byId=new Map(array(f.paths).filter(p=>paths.includes(p.id)).map(p=>[p.id,p]))
  const options=array(f.choices).filter(o=>choices.includes(o.key)&&Array.isArray(o.order)&&
    o.order.length===byId.size&&new Set(o.order).size===byId.size&&o.order.every(id=>byId.has(id)))
  const ready=f.context.ready===true&&byId.size===paths.length&&options.length>0
  const trends=array(f.trends)
  return `<section class="founder-report" data-lang="${en?'en':'zh'}" aria-label="${en?'Startup Strategy Research':'创业路径研究'}">
    ${contextBlock(f,ready,options,en)}
    ${ready?discoveryBlock(f.discovery,en):''}
    ${ready&&typeof f.discovery?.previewQuestion==='string'?`<aside class="fr-offer-next">
      <div><h3>${en?'Test All Three Methods in One Two-Week Experiment':'把这三种方法放进同一个两周实验'}</h3>
      <p>${en?'Verify three sourced companies for free first. After signing in and subscribing, receive a decision brief with interview prompts, control steps and stop gates.':'先免费核对三家公司和来源。保存需求并开通订阅后，领取包含访谈问题、对照步骤和继续条件的决策简报。'}</p></div>
      <div><button type="button" data-brief-advisor>${en?'Preview free with this prompt →':'带着原问题免费预览 →'}</button><small>${en?'Team US$199/mo · Auto-renews, cancel anytime':'Team 每月 US$199 · 自动续费，可取消'}</small></div>
    </aside>`:''}
    ${refineBlock(report,ready,en)}
    ${ready?pathBlock(f,byId,options,trends,en)+trialBlock(f,en)+marketBlock(f.market,en)+alternatives(report,en)+trendBlock(trends,en):''}
  </section>`
}

function bindTrial(view,en=false){
  const inputs=en?inputsEn:inputsZh
  const fields=inputs.map(([id])=>view.querySelector('#founder-'+id))
  const result=view.querySelector('#founder-contribution')
  const format=new Intl.NumberFormat(en?'en-US':'zh-CN',{minimumFractionDigits:2,maximumFractionDigits:6})
  const display=n=>n!==0&&Math.abs(n)<0.000001
    ?(en?(n<0?'Negative, |value| < 0.000001':'Positive, |value| < 0.000001'):(n<0?'负值，绝对值 < 0.000001':'正值，绝对值 < 0.000001'))
    :format.format(n)
  function calculate(){
    const data=fields.map(el=>el.value.trim())
    const issues=[]
    data.forEach((value,i)=>{
      const invalid=!!value&&!/^(?:\d{1,10}(?:\.\d{1,6})?|\.\d{1,6})$/.test(value)
      fields[i].setAttribute('aria-invalid',String(invalid))
      if(invalid)issues.push(inputs[i][1])
    })
    result.removeAttribute('data-loss')
    if(issues.length){
      result.textContent=en
        ?`${issues.join(', ')}: enter non-negative numbers (up to 10 integer digits and 6 decimal places).`
        :issues.join('、')+'请填非负数，整数最多 10 位，小数最多 6 位。'
      return
    }
    if(data.includes('')){result.textContent=en?'Enter all four values to calculate':'填齐四项后显示结果';return}
    const [price,tools,minutes,hourly]=data.map(Number)
    const review=minutes*hourly/60
    const net=price-tools-review
    const adjusted=Math.abs(net)<Number.EPSILON*Math.max(price,tools,review)*2?0:net
    result.toggleAttribute('data-loss',adjusted<0)
    result.textContent=en
      ?`Unit contribution ${display(adjusted)} · Human review cost ${display(review)}`
      :'每件贡献 '+display(adjusted)+' · 其中复核人工成本 '+display(review)
  }
  for(const field of fields)field.addEventListener('input',calculate)
  view.querySelector('[data-founder-clear]').onclick=()=>{
    for(const field of fields)field.value=''
    calculate()
    fields[0].focus()
  }
}
export function bindFounder(root,english){
  const view=root?.matches?.('.founder-report')?root:root?.querySelector('.founder-report')
  if(!view||view.dataset.bound||!view.querySelector('.fr-cards'))return
  view.dataset.bound='true'
  const en=Boolean(english??(view.dataset.lang==='en'))
  const all=selector=>[...view.querySelectorAll(selector)]
  const cards=new Map(all('[data-founder-path]').map(el=>[el.dataset.founderPath,el]))
  const plans=new Map(all('[data-founder-roadmap]').map(el=>[el.dataset.founderRoadmap,el]))
  const options=all('[data-founder-choice]')
  const focus=el=>{el.focus({preventScroll:true});el.scrollIntoView({block:'start'})}
  function select(id){
    for(const [key,card] of cards){
      card.setAttribute('aria-pressed',String(key===id))
      plans.get(key).hidden=key!==id
    }
  }
  for(const button of options)button.onclick=()=>{
    const order=button.dataset.order.split(' ')
    for(const option of options)option.setAttribute('aria-pressed',String(option===button))
    for(const why of all('[data-founder-reason]'))why.hidden=why.dataset.founderReason!==button.dataset.founderChoice
    order.forEach((id,i)=>{
      const card=cards.get(id)
      card.querySelector('.fr-number').textContent='0'+(i+1)
      card.parentElement.append(card)
      const plan=plans.get(id)
      plan.parentElement.append(plan)
    })
    select(order[0])
  }
  for(const [id,card] of cards)card.onclick=event=>{
    select(id)
    const title=plans.get(id).querySelector('h3')
    if(event.detail&&title.getBoundingClientRect().top>window.innerHeight-120)title.scrollIntoView({block:'center'})
  }
  for(const button of all('[data-founder-jump]'))button.onclick=()=>{
    const id=button.dataset.founderJump
    select(id)
    focus(plans.get(id).querySelector('h3'))
  }
  for(const button of all('[data-founder-scenario]'))button.onclick=()=>{
    const target=all('[data-founder-trend]')[Number(button.dataset.founderScenario)]
    if(!target)return
    for(const back of all('[data-founder-back]'))back.hidden=true
    const back=target.querySelector('[data-founder-back]')
    back.hidden=false
    back.onclick=()=>{
      const id=button.closest('[data-founder-roadmap]').dataset.founderRoadmap
      select(id)
      focus(button)
      back.hidden=true
    }
    focus(target.querySelector('h3'))
  }
  for(const group of all('.fr-options,.fr-cards'))group.onkeydown=event=>{
    const buttons=[...group.children],index=buttons.indexOf(event.target)
    if(index<0||event.altKey||event.ctrlKey||event.metaKey)return
    const keys={ArrowRight:(index+1)%buttons.length,ArrowLeft:(index+buttons.length-1)%buttons.length,Home:0,End:buttons.length-1}
    if(!Object.hasOwn(keys,event.key))return
    event.preventDefault()
    const next=buttons[keys[event.key]]
    next.focus()
    next.click()
  }
  bindTrial(view,en)
}
