// All charts use the same three calendar years and product-level evidence rule.
// The API has one company per canonical domain. Count each company once within
// a given sample and year, even if it has several eligible memberships.
const years = [2024, 2025, 2026]
const getScopes = en => [
  ['all', en ? 'All Programs' : '全部项目', () => true],
  ['yc', 'YC', m => m.program === 'Y Combinator (YC)'],
  ['a16z', 'a16z', m => m.program.startsWith('a16z ')]
]
const number = (n, en = false) => n.toLocaleString(en ? 'en-US' : 'zh-CN')
const share = (count, total) => total ? 100 * count / total : null
const percent = n => n == null ? '—' : n.toFixed(1) + '%'

function sample(companies, [key, name, match]) {
  const items = []
  for (const c of companies) {
    const entries = c.cohorts?.filter(m => m.aiBasis === 'product' && years.includes(m.year) && match(m))
    if (entries?.length) items.push({c, entries})
  }
  const annual = years.map(year => items.filter(i => i.entries.some(m => m.year === year)))
  return {key, name, items, annual}
}

function sectorRows({items, annual}, sectors) {
  return Object.entries(sectors).map(([id, label]) => {
    const members = items.filter(i => i.c.sector === id)
    const cells = annual.map(group => {
      const count = group.filter(i => i.c.sector === id).length
      return {count, rate: share(count, group.length)}
    })
    return {id, label, members, cells, rate: share(members.length, items.length)}
  }).filter(s => s.members.length).sort((a, b) => b.members.length - a.members.length)
}

function companyButton(c, {esc, icon}) {
  return `<button type="button" data-company="${esc(c.slug)}" class="ix-company">${esc(c.name)} ${icon('arrow-up-right', 14)}</button>`
}

function sampleDetails(row, context) {
  const {esc, icon, link, english, formatCompanySummary = c => c?.summary || '', formatProgram = p => p || ''} = context
  const en = Boolean(english)
  // Prefer one example from each year. Never imply all are still trading.
  const examples = []
  for (const year of [...years].reverse()) {
    const available = row.members.filter(i => i.entries.some(m => m.year === year))
    const example = available.find(i => !examples.some(e => e.c === i.c))
    if (example) examples.push({c: example.c, m: example.entries.find(m => m.year === year)})
  }
  return `<div class="ix-examples">${examples.map(({c, m}) => `<div>
    ${companyButton(c, {esc, icon})}
    <p>${esc(en ? formatCompanySummary(c, true) : c.summary)}</p>
    ${link(m.source, m.year + ' · ' + (en ? formatProgram(m.program, true) : m.program))}
  </div>`).join('')}</div>`
}

function bar(value, max) {
  const width = max ? (100 * (value || 0) / max).toFixed(2) : 0
  return `<svg class="ix-track" aria-hidden="true" viewBox="0 0 100 6" preserveAspectRatio="none"><rect width="${width}" height="6"/></svg>`
}

function radarPanel(group, context) {
  const {esc, icon, english} = context
  const en = Boolean(english)
  const {key, name, items, annual, rows} = group
  if (!rows.length) return `<div class="ix-panel ix-${key} empty">${en ? 'No product-verified cohort records in this sample yet.' : '该样本暂无有产品依据的参与记录。'}</div>`
  const max = Math.ceil(Math.max(...rows.flatMap(s => s.cells.map(c => c.rate || 0))) / 5) * 5
  const top = rows[0]
  const sampleLink = key === 'all' ? '#cohorts' : '#cohorts/' + name
  return `<div class="ix-panel ix-${key}">
    <div class="ix-summary">
      <div>${en
        ? `<strong>${number(items.length, true)}</strong> companies across ${rows.length} sectors; ${esc(top.label)} leads with ${number(top.members.length, true)} companies (${percent(top.rate)}).`
        : `<strong>${number(items.length)}</strong> 家公司覆盖 ${rows.length} 个赛道，${esc(top.label)}样本最多，共 ${number(top.members.length)} 家，占 ${percent(top.rate)}。`}</div>
      <a href="${sampleLink}">${key === 'all' ? (en ? 'Full roster (incl. unverified)' : '完整名单（含待核实）') : (en ? `Browse ${name} roster` : '查看 ' + name + ' 名单')} ${icon('arrow-right', 15)}</a>
    </div>
    <div class="ix-chart">
      <div class="ix-grid ix-header"><div>${en ? 'Sector<small>3-yr deduplicated</small>' : '赛道<small>三年去重</small>'}</div>
      ${annual.map((g, i) => `<div>${years[i]}<small>${number(g.length, en)}${en ? ' cos.' : ' 家'}</small></div>`).join('')}</div>
      ${rows.map(s => `<details><summary class="ix-grid">
        <span class="ix-sector">${icon('chevron-right', 15)}<span>${esc(s.label)}<small>${number(s.members.length, en)}${en ? ' cos.' : ' 家'}</small></span></span>
        ${s.cells.map(({count, rate}, i) => `<span class="ix-cell"><span class="ix-yr">${en ? years[i] : years[i] + ' 年'}</span><span>${number(count, en)}<small>${en ? ' cos.' : ' 家'}</small></span><span>${percent(rate)}</span>${bar(rate, max)}</span>`).join('')}
      </summary>${sampleDetails(s, context)}</details>`).join('')}
    </div>
    <p class="ix-note">${en
      ? `Bar length shows share of that year’s verified sample (full bar = ${max}%). Each company counts once per calendar year; multi-year alumni appear in each participating year. Expand any sector to inspect sample companies and sources.`
      : `条形长度表示赛道占当年样本的比例，满格为 ${max}%。同一家公司在同一年只计一次，跨年参与会分别计入对应年份。每行可展开查看公司和项目来源。`}</p>
  </div>`
}

function radar(groups, context) {
  const en = Boolean(context.english)
  return `<p class="subtitle">${en
    ? 'Compare 2024–2026 cohort participation by sector across companies with product-level AI evidence. Sample share does not represent total market share.'
    : '比较 2024–2026 年各赛道的项目参与情况。仅统计有 AI 产品依据的公司，样本占比不能代表市场份额。'}</p>
    <div class="ix-radar">
      <fieldset class="ix-tabs"><legend class="ix-yr">${en ? 'Select program sample' : '选择项目样本'}</legend>
        ${groups.map(({key, name, items}, i) => `<label><input type="radio" name="ix-scope" value="${key}" ${i ? '' : 'checked'}><span>${name} <b>${number(items.length, en)}</b></span></label>`).join('')}
      </fieldset>
      ${groups.map(g => radarPanel(g, context)).join('')}
    </div>`
}

function cohortBrief([, yc, a16z], {esc, icon, english}) {
  const en = Boolean(english)
  if (!yc.items.length || !a16z.items.length) return ''
  const groups = [yc, a16z]
  const selected = groups.map(g => g.rows[0])
  const signals = [...new Map(groups.flatMap(g=>g.rows.slice(0,3)).map(s => [s.id, s])).values()]
  const rows = signals.map(({id, label}) => {
    const cells = groups.map(g => {
      const count = g.rows.find(s => s.id === id)?.members.length || 0
      return {count, rate: share(count, g.items.length)}
    })
    return {label, cells}
  })
  const max = Math.ceil(Math.max(...rows.flatMap(r => r.cells.map(c => c.rate))) / 5) * 5
  if (en) {
    return `<article class="ix-brief">
      <div class="ix-kicker">Program Comparison</div>
      <h2>Which AI sectors lead across YC and a16z cohort samples?</h2>
      <p>Among 2024–2026 cohort companies with product-level AI evidence, YC’s largest sector is <strong>${esc(selected[0].label)}</strong> while a16z’s largest sector is <strong>${esc(selected[1].label)}</strong>. When scouting competitors, start with the program carrying deeper density in your sector and verify whether those startups serve the exact same buyer.</p>
      <div class="ix-compare"><div class="ix-grid"><b>Sector</b>${groups.map(g => `<b>${g.name} · ${number(g.items.length, true)} cos.</b>`).join('')}</div>
        ${rows.map(({label, cells}) => `<div class="ix-grid"><b>${esc(label)}</b>${cells.map(({count, rate}) => `<div><span>${count} cos.</span> ${percent(rate)}${bar(rate, max)}</div>`).join('')}</div>`).join('')}
      </div>
      <p class="ix-note">Shows the union of top three sectors from each group (full bar = ${max}% of sample). The a16z cohort group covers Speedrun and TxO programs only. Public roster availability shapes sample composition and does not imply firm-wide investment mandates.</p>
      <div class="ix-table-wrap"><table><thead><tr><th>Annual Sample</th>${years.map(y=>`<th>${y}</th>`).join('')}</tr></thead><tbody>
        ${groups.map(g=>`<tr><td>${g.name}</td>${g.annual.map(items=>`<td>${number(items.length, true)} cos.</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <p class="ix-note">Companies enrolled in multiple programs in the same year count once. Years follow cohort batch or verified participation dates; partial-year coverage does not indicate program expansion or contraction.</p>
      <div class="ix-links">${groups.map(g => `<a href="#cohorts/${g.name}">${g.name} sample ${icon('arrow-right', 14)}</a>`).join('')}<a href="#radar">All sectors ${icon('arrow-right', 14)}</a></div>
    </article>`
  }
  return `<article class="ix-brief">
    <div class="ix-kicker">项目对比</div>
    <h2>YC 和 a16z 的样本里，哪些赛道的公司最多？</h2>
    <p>在 2024–2026 年有产品依据的公司中，YC 样本的第一大赛道是「${esc(selected[0].label)}」，a16z 样本的第一大赛道是「${esc(selected[1].label)}」。寻找竞品时，可以先从同赛道样本较多的项目入手，再核对这些公司是否服务同一类客户。</p>
    <div class="ix-compare"><div class="ix-grid"><b>赛道</b>${groups.map(g => `<b>${g.name} · ${number(g.items.length)} 家</b>`).join('')}</div>
      ${rows.map(({label, cells}) => `<div class="ix-grid"><b>${esc(label)}</b>${cells.map(({count, rate}) => `<div><span>${count} 家</span> ${percent(rate)}${bar(rate, max)}</div>`).join('')}</div>`).join('')}
    </div>
    <p class="ix-note">列出各组前三大赛道，合并重复项。满格为样本的 ${max}%。a16z 仅含 speedrun 和 TxO 项目。公开名单和项目方向影响样本构成，不能据此推断投资偏好。</p>
    <div class="ix-table-wrap"><table><thead><tr><th>年度样本</th>${years.map(y=>`<th>${y} 年</th>`).join('')}</tr></thead><tbody>
      ${groups.map(g=>`<tr><td>${g.name}</td>${g.annual.map(items=>`<td>${number(items.length)} 家</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <p class="ix-note">同年参加多个项目只计一次。记录年份以项目批次或可核实的参与年份为准。部分年份收录较少，无法由此确定项目规模增减。</p>
    <div class="ix-links">${groups.map(g => `<a href="#cohorts/${g.name}">${g.name} 样本 ${icon('arrow-right', 14)}</a>`).join('')}<a href="#radar">全部赛道 ${icon('arrow-right', 14)}</a></div>
  </article>`
}

function rivalryBrief({companies, esc, icon, link, english, formatCompanySummary = c => c?.summary || ''}) {
  const en = Boolean(english)
  const names = ['legora', 'harvey', 'legalon', 'luminance']
  const targets = names.map(slug => companies.find(c => c.slug === slug))
  if (targets.some(c => !c)) return ''
  if (en) {
    return `<article class="ix-brief">
      <div class="ix-kicker">Competitive Landscape</div>
      <h2>Contract review software: which peers belong on your shortlist?</h2>
      <p>If buyers want automated redlining against internal playbook standards, benchmark <strong>LegalOn</strong> and <strong>Luminance</strong> first. If buyers need multi-lawyer knowledge sharing and collaborative matter workspaces, evaluate <strong>Legora</strong> and <strong>Harvey</strong>.</p>
      <div class="ix-evidence">${targets.map(c => `<div>
        ${companyButton(c, {esc, icon})}<p>${esc(formatCompanySummary(c, true))}</p>${link(c.source, 'Primary source')}
      </div>`).join('')}</div>
      <div class="ix-links"><a href="#venturescope/legora/harvey,legalon,luminance">Compare side by side in VentureScope ${icon('arrow-right', 14)}</a></div>
      <p class="ix-take"><strong>Validation tip</strong>Have legal counsel test candidate tools on the exact same redacted contract packet, logging missed high-risk clauses and lawyer review minutes before deciding which metric drives procurement.</p>
    </article>`
  }
  return `<article class="ix-brief">
    <div class="ix-kicker">竞品研究</div>
    <h2>合同审查产品，该和谁对比？</h2>
    <p>如果客户希望根据内部标准修改合同，可以先对比 LegalOn 和 Luminance。若客户希望多名律师共享知识、协作处理案件，可以再看 Legora 和 Harvey。</p>
    <div class="ix-evidence">${targets.map(c => `<div>
      ${companyButton(c, {esc, icon})}<p>${esc(c.summary)}</p>${link(c.source, '业务来源')}
    </div>`).join('')}</div>
    <div class="ix-links"><a href="#venturescope/legora/harvey,legalon,luminance">在 VentureScope 并排对比 ${icon('arrow-right', 14)}</a></div>
    <p class="ix-take"><strong>验证建议</strong>请法务团队用同一组脱敏合同测试候选工具，记录高风险条款漏报数和人工复核时间。再确认哪项指标最影响采购决定。</p>
  </article>`
}

function fundingBrief({companies, link, esc, icon, english}) {
  const en = Boolean(english)
  const c = companies.find(c => c.slug === 'org-corgi-insure')
  const dates = ['2026-05-07', '2026-05-28']
  const rounds = dates.map(date => {
    const claim = kind => c?.facts?.find(f => f.date === date && f.kind === kind)
    return {date, funding: claim('funding'), valuation: claim('valuation')}
  })
  if (!rounds.every(r => r.funding && r.valuation)) return ''
  const amountZh = value => (value / 1e8).toLocaleString('zh-CN', {maximumFractionDigits: 4}) + ' 亿'
  const amountEn = value => value >= 1e9
    ? '$' + (value / 1e9).toLocaleString('en-US', {maximumFractionDigits: 2}) + 'B'
    : '$' + (value / 1e6).toLocaleString('en-US', {maximumFractionDigits: 2}) + 'M'
  if (en) {
    return `<article class="ix-brief">
      <div class="ix-kicker">Funding Analysis</div>
      <h2>Corgi’s two May disclosures: separating round size from valuation</h2>
      <p>In May 2026, Corgi Insurance disclosed two financing rounds three weeks apart. When comparing consecutive announcements, verify the new capital raised in each round separately from the point-in-time post-money valuation.</p>
      <div class="ix-table-wrap"><table><thead><tr><th>Announced</th><th>Single Round</th><th>Disclosed Valuation</th><th>Primary Source</th></tr></thead><tbody>
        ${rounds.map(({date, funding, valuation}, i) => `<tr><td>${date}</td><td>${amountEn(funding.value)}</td><td>${amountEn(valuation.value)}</td><td>${link(funding.source, i ? 'Series B1' : 'Series B')}${funding.source === valuation.source ? '' : link(valuation.source, 'Valuation')}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="ix-note">Amounts in USD. Historical valuations reflect the announcement date only and do not establish revenue, profitability or current valuation.</p>
      ${companyButton(c, {esc, icon})}
    </article>`
  }
  return `<article class="ix-brief">
    <div class="ix-kicker">融资解读</div>
    <h2>Corgi 的两轮公告，如何读懂融资额与估值？</h2>
    <p>2026 年 5 月，Corgi Insurance 相隔三周披露了两笔融资。比较这两份公告时，先核对每一轮筹得的金额，再看当时的估值。</p>
    <div class="ix-table-wrap"><table><thead><tr><th>公告日期</th><th>单轮融资</th><th>当时估值</th><th>原文</th></tr></thead><tbody>
      ${rounds.map(({date, funding, valuation}, i) => `<tr><td>${date}</td><td>${amountZh(funding.value)}</td><td>${amountZh(valuation.value)}</td><td>${link(funding.source, i ? 'B1 轮' : 'B 轮')}${funding.source === valuation.source ? '' : link(valuation.source, '估值')}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="ix-note">金额单位为美元。历史估值只对应公告时点，无法由此判断收入、利润或当前估值。</p>
    ${companyButton(c, {esc, icon})}
  </article>`
}

export function intelligencePage(route, context) {
  const {companies, sectors, icon, esc, health, english} = context
  const en = Boolean(english)
  const groups = getScopes(en).map(scope => sample(companies, scope))
  for (const group of groups) group.rows = sectorRows(group, sectors)
  const isRadar = route === 'radar'
  return `<section class="wrap page intelligence ${isRadar ? 'ix-market' : 'ix-insights'}">
    <div class="ix-heading"><div><div class="ix-label">${isRadar ? 'Startup Radar' : 'Startup Insights'}</div>
    <h1>${isRadar ? (en ? 'Sector Trends' : '市场趋势') : (en ? 'Research Briefs' : '研究报告')}</h1></div>
    ${isRadar
      ? `<a href="#insights" class="button">${icon('book-open', 16)} ${en ? 'Research Briefs' : '研究报告'}</a>`
      : `<button type="button" class="button" data-act="print">${icon('download', 16)} ${en ? 'Print / PDF' : '打印 / PDF'}</button>`}</div>
    ${isRadar ? radar(groups, context) : `<p class="subtitle">${en
      ? 'This issue examines YC vs. a16z sector density, how to shortlist contract review tools, and how to read Corgi’s back-to-back funding announcements.'
      : '本期聚焦 YC 与 a16z 的赛道分布、合同审查产品的选择，以及 Corgi 的两次融资公告。'}</p>
      ${cohortBrief(groups, context)}${rivalryBrief(context)}${fundingBrief(context)}`}
    <div class="ix-footer"><span>Global Startup${health?.checked ? (en ? ' · Data checked ' : ' · 最近资料核对 ') + esc(health.checked) : ''}</span><a href="#about">${en ? 'Sources & methodology' : '数据与方法'} ${icon('arrow-right', 14)}</a></div>
  </section>`
}
