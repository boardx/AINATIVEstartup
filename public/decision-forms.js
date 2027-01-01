// Render only. The enclosing report owns navigation, validation and persistence.
const escapeText=value=>['string','number'].includes(typeof value)?String(value).replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c]):''
function pathTitle(report,path){
  if(typeof path?.title==='string')return escapeText(path.title)
  const routes=report?.founder?.paths
  return Array.isArray(routes)?escapeText(routes.find(p=>p?.id===path)?.title):''
}
function localDay(){
  const d=new Date()
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
}
const directionsZh=[['up','越高越好'],['down','越低越好']]
const directionsEn=[['up','Higher is better'],['down','Lower is better']]
const safetyZh=[['unknown','尚未核实'],['clear','已核查，未触及底线'],['failed','已触及安全底线']]
const safetyEn=[['unknown','Not yet verified'],['clear','Checked — no guardrail breach'],['failed','Safety guardrail breached']]
const actionsZh=[['undecided','尚未决定'],['continue','继续当前路径'],['adjust','调整后再试'],['switch','切换路径'],['stop','停止试验']]
const actionsEn=[['undecided','Undecided'],['continue','Continue current route'],['adjust','Adjust & retest'],['switch','Switch route'],['stop','Stop pilot']]
function options(list,selected){
  return list.map(([value,label])=>`<option value="${value}"${selected===value?' selected':''}>${label}</option>`).join('')
}
function controls(kind,label){
  return `<div class="df-actions">
    <div id="df-${kind}-errors" data-decision-errors role="alert" aria-atomic="true" tabindex="-1"></div>
    <button type="submit">${label}</button>
  </div>`
}
const decimal='([0-9]+([.][0-9]+)?|[.][0-9]+)'
const percent='(0*([0-9]{1,2}([.][0-9]+)?|100([.]0+)?)|[.][0-9]+)'
const formatNoteZh='填非负数，不用科学计数法。百分比填 0 到 100，不带 % 号。'
const formatNoteEn='Enter non-negative decimals without scientific notation. For percentages, enter 0–100 without "%".'
function number(name,label,value,hint,{pattern=decimal,integer=false,required=true}={}){
  return `<div class="df-field">
    <label for="df-${name}">${label}</label>
    <input type="text" id="df-${name}" name="${name}" inputmode="${integer?'numeric':'decimal'}"
      pattern="\\s*${pattern}\\s*" maxlength="80" value="${escapeText(value)}" aria-describedby="${hint}"${required?' required':''}>
  </div>`
}

export function planForm(report,path,plan,today=localDay(),en=false){
  const p=plan??{},title=pathTitle(report,path??p.path),directions=en?directionsEn:directionsZh
  return `<form id="decision-plan" class="decision-form" method="dialog" novalidate autocomplete="off" spellcheck="false" aria-labelledby="df-plan-heading">
    <div class="df-heading">
      <h3 id="df-plan-heading">${en?'Define Validation Plan':'设定验证计划'}</h3>
      ${title?`<span>${title}</span>`:''}
    </div>
    <div class="df-field">
      <label for="df-assumption">${en?'Working Hypothesis':'暂定假设'}</label>
      <textarea id="df-assumption" name="assumption" rows="2" maxlength="240" required aria-describedby="df-assumption-tip">${escapeText(p.assumption)}</textarea>
      <p id="df-assumption-tip">${en?'State who benefits, which workflow step improves, and what outcome proves it (max 240 chars).':'写清为谁改善哪一步，以及什么结果能说明方案有效。最多 240 字。'}</p>
    </div>
    <div class="df-grid df-indicator">
      <div class="df-field">
        <label for="df-metric">${en?'Primary Metric & Unit':'核心指标与单位'}</label>
        <input type="text" id="df-metric" name="metric" maxlength="100" required placeholder="${en?'e.g., Human review time per case (min)':'例如，每件复核耗时（分钟）'}" value="${escapeText(p.metric)}">
      </div>
      <div class="df-field">
        <label for="df-direction">${en?'Target Direction':'改善方向'}</label>
        <select name="direction" id="df-direction" required>
          ${directions.some(([id])=>id===p.direction)?'':`<option value="" disabled selected>${en?'Select direction':'请选择方向'}</option>`}
          ${options(directions,p.direction)}
        </select>
      </div>
    </div>
    <div>
      <div class="df-grid">
        ${number('baseline',en?'Baseline Value':'基线值',p.baseline,'df-range-tip')}
        ${number('target',en?'Target Value':'目标值',p.target,'df-range-tip')}
      </div>
      <p id="df-range-tip">${en?'Use identical units for both. '+formatNoteEn:'两项使用相同单位。'+formatNoteZh}</p>
    </div>
    <div class="df-grid">
      <div>
        ${number('min',en?'Minimum Sample Size':'最低样本数',p.min,'df-min-tip',{integer:true,pattern:'0*[1-9][0-9]*'})}
        <p id="df-min-tip">${en?'Positive integer (at least 1).':'至少 1 个，填写整数。'}</p>
      </div>
      <div class="df-field">
        <label for="df-start">${en?'Day 1 Start Date':'试验首日'}</label>
        <input type="date" id="df-start" name="start" value="${escapeText(p.start)}" max="${escapeText(today)}" required aria-describedby="df-start-tip">
        <p id="df-start-tip">${en?'Choose today or an earlier start date.':'可选今天或更早的日期。'}</p>
      </div>
    </div>
    <div class="df-field">
      <label for="df-guard">${en?'Safety Guardrail':'安全底线'}</label>
      <textarea id="df-guard" name="guard" rows="2" maxlength="240" required aria-describedby="df-guard-tip">${escapeText(p.guard)}</textarea>
      <p id="df-guard-tip">${en?'State what failure immediately halts the pilot even if the primary metric passes (max 240 chars).':'明确什么情况一旦发生就必须暂停，哪怕指标已达标。最多 240 字。'}</p>
    </div>
    ${controls('plan',en?'Save Validation Plan':'保存验证计划')}
  </form>`
}

export function entryForm(report,log,stage,today,en=false){
  const p=log?.plan??{},title=pathTitle(report,p.path),directions=en?directionsEn:directionsZh
  const checkpoint=[14,45,90].includes(stage)?(en?`Day ${stage} Checkpoint`:`第 ${stage} 天复盘`):(en?'Log Checkpoint':'记录复盘')
  const direction=directions.find(([id])=>id===p.direction)?.[1]
  const isPercent=typeof p.metric==='string'&&/[%％]|百分比/.test(p.metric)
  // Even an incomplete or invalid measurement must reach the safety check.
  return `<form id="decision-entry" class="decision-form" method="dialog" novalidate autocomplete="off" spellcheck="false" aria-labelledby="df-entry-heading">
    <div class="df-heading"><h3 id="df-entry-heading">${checkpoint}</h3><span>${[title,escapeText(today)].filter(Boolean).join(' · ')}</span></div>
    <div class="df-reference">
      <strong>${escapeText(p.metric)}${direction?' · '+direction:''}</strong>
      <p>${en?`Baseline ${escapeText(p.baseline)} · Target ${escapeText(p.target)} · Min sample ${escapeText(p.min)}`:`基线 ${escapeText(p.baseline)}　目标 ${escapeText(p.target)}　最低样本 ${escapeText(p.min)} 个`}</p>
      ${p.guard?`<p id="df-active-guard"><b>${en?'Safety Guardrail':'安全底线'}</b>${escapeText(p.guard)}</p>`:''}
    </div>
    <div class="df-grid">
      <div>
        ${number('n',en?'Observed Sample Size':'本次样本数','','df-n-tip',{integer:true,required:false,pattern:'[0-9]+'})}
        <p id="df-n-tip">${en?'Enter actual sample count (0 allowed; leave blank if unknown).':'填实际样本数，可为 0。未知时留空。'}</p>
      </div>
      <div>
        ${number('value',en?'Observed Metric Value':'本次实测值','','df-value-tip',{required:false,pattern:isPercent?percent:decimal})}
        <p id="df-value-tip">${en?'Leave blank if unmeasured. '+(isPercent?'Enter 0–100 without "%".':'Enter a non-negative number without units or exponents.'):'无实测时留空。'+(isPercent?'填 0 到 100，不带 % 号。':'填非负数，不带单位或指数。')}</p>
      </div>
    </div>
    <div class="df-field">
      <label for="df-safety">${en?'Safety Guardrail Check':'安全核查结果'}</label>
      <select id="df-safety" name="safety" required aria-describedby="${p.guard?'df-active-guard ':''}df-safety-tip">${options(en?safetyEn:safetyZh,'unknown')}</select>
      <p id="df-safety-tip">${en?'If a guardrail is breached, pause the pilot first and log the incident (can be saved even with incomplete samples).':'触及底线时先暂停试验，再记录事故。即使样本不足也可以保存。'}</p>
    </div>
    <div class="df-field">
      <label for="df-evidence">${en?'Evidence Summary':'证据摘要'}</label>
      <textarea name="evidence" id="df-evidence" rows="4" maxlength="1000" aria-describedby="df-evidence-tip"></textarea>
      <p id="df-evidence-tip">${en?'Summarize sample source, control baseline and anomalies. Redacted notes only — omit customer identities or raw files (max 1,000 chars).':'记录样本来源、对照方法和异常情况。只写脱敏摘要，勿粘贴客户身份或原始材料。最多 1,000 字。'}</p>
    </div>
    <div class="df-field">
      <label for="df-decision">${en?'Checkpoint Decision':'本次决定'}</label>
      <select id="df-decision" name="decision" required>${options(en?actionsEn:actionsZh,'undecided')}</select>
    </div>
    ${controls('entry',en?'Save Checkpoint Review':'保存复盘记录')}
  </form>`
}
