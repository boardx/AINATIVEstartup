// This view never saves a draft, creates a quote or initiates a payment.
const utcDay=86400
// A generic, one-off local download. No account, company or question tokens.
export function reviewDates(delivered,expires,now){
  if(![delivered,expires,now].every(n=>Number.isSafeInteger(n)&&n>0&&n<4102444800)||
    delivered>now||expires-delivered>30*utcDay)return []
  const base=Math.floor(delivered/utcDay)*utcDay
  return [7,14].map(n=>({n,start:base+n*utcDay})).filter(r=>r.start>now&&r.start+utcDay<=expires)
}
export function calendarText(start,en,created){
  const stamp=ts=>new Date(ts*1000).toISOString().replace(/[-:]/g,'').replace('.000','')
  const date=ts=>stamp(ts).slice(0,8)
  const title=en?'Review your Global Startup shortlist':'复查 Global Startup 候选名单'
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Global Startup//Review//EN','BEGIN:VEVENT',
    'UID:'+crypto.randomUUID()+'@global-startup.org','DTSTAMP:'+stamp(created),'SUMMARY:'+title,
    'DTSTART;VALUE=DATE:'+date(start),'DTEND;VALUE=DATE:'+date(start+utcDay),
    'URL:https://global-startup.org/'+(en?'venturescope/buyer':'#briefs'),
    'END:VEVENT','END:VCALENDAR',''].join('\r\n')
}
const html=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const day=ts=>new Date(ts*1000).toISOString().slice(0,10)
function link(url,title){
  try{
    const u=new URL(url)
    if(u.protocol==='https:'&&!(u.username||u.password))return `<a href="${html(u.href)}" target="_blank" rel="noopener noreferrer">${html(title)} ↗</a>`
  }catch{}
  return '—'
}
export function openCheck(button,item,en,api,reuse){
  if(!button.isConnected||!item.reviewedFrom||!item.report?.revision||document.querySelector('.rc-dialog[open]'))return
  const t=(zh,english)=>en?english:zh
  const d=document.createElement('dialog')
  d.className='rc-dialog'
  d.setAttribute('aria-labelledby','rc-title')
  d.innerHTML=`<header><div><small>Global Startup · ${day(item.reviewedFrom)} UTC</small>
    <h2 id="rc-title">${t('复查这三家公司','Recheck these three')}</h2></div>
    <button type="button" data-close>${t('关闭','Close')}</button></header>
    <p>${item.report.matches.map(m=>html(m.name)).join(' · ')}</p>
    <p>${t('用当前目录核对交付时的证据。仅部分公司有软件更新记录，未实时查询所有官网。不会改写原简报、消耗分析额度或扣款。',
    'Compare the delivered evidence with our current directory. Software updates cover select companies. This is not a live web search. No change to your report, AI allowance or bill.')}</p>
    <p>${t('同意后，每份简报每天按 UTC 保留最近一次复查时间与结果类别。记录随简报到期或删除，也可提前清除。',
    'With consent we keep the latest check time and result category per brief per UTC day. Clear them here or they expire with your brief.')}</p>
    <div class="rc-bar"><button type="button" class="rc-yes" data-run>${t('同意并复查','Agree and recheck')}</button>
    <button type="button" data-clear>${t('清除复查记录','Clear check history')}</button></div>
    <p class="rc-last"></p><p role="status" tabindex="-1"></p><div data-findings></div>`
  const days=reviewDates(item.reviewedFrom,item.expires,Math.floor(Date.now()/1000))
  if(days.length){
    const box=document.createElement('section')
    box.innerHTML='<strong>'+t('安排下一次复查','Plan another check')+'</strong><p>'+
      t('下载全天日历文件，自行导入。文件不含问题、公司或账户资料。','Download an all-day event to import yourself. No question, company or account data included.')+'</p>'
    const bar=document.createElement('div')
    bar.className='rc-bar'
    for(const {n,start} of days){
      const b=document.createElement('button')
      b.type='button'
      b.dataset.calendar=String(n)
      b.textContent=(en?'Day '+n:'第 '+n+' 天')+' · '+day(start)+' · .ics'
      b.onclick=()=>{
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob([calendarText(start,en,Math.floor(Date.now()/1000))],{type:'text/calendar;charset=utf-8'}))
        a.download='Global-Startup-review-'+day(start)+'.ics'
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),2000)
      }
      bar.append(b)
    }
    box.append(bar)
    d.append(box)
  }
  button.after(d)
  const get=s=>d.querySelector(s),note=get('[role=status]'),body=get('[data-findings]')
  const clear=get('[data-clear]'),check=get('[data-run]')
  let current,busy=false
  const update=()=>{
    clear.hidden=!item.lastCheck
    get('.rc-last').textContent=item.lastCheck?t('上次复查 ','Last check ')+day(item.lastCheck)+' UTC':''
  }
  update()
  const fields={summary:t('业务描述','Summary'),source:t('资料来源','Source'),documentation:t('产品文档','Documentation'),reason:t('验证建议','Suggested test')}
  function show(result){
    const {state,rows,selection}=result
    if(state==='unavailable'||state==='replaced'){
      note.textContent=state==='replaced'?t('公司名称或域名有变化，请重新核实身份。未替换公司。','A name or domain changed. Confirm identities again. No substitutions were made.'):
        t('现有资料不足以支持原问题，请重新核对名单。','Current evidence cannot support the original question. Check your list again.')
      body.innerHTML='<a href="/venturescope/match?lang='+(en?'en':'zh')+'">'+t('核对名单','Check a list')+'</a>'
      return
    }
    if(!['same','changed'].includes(state)||rows?.length!==3||selection?.ids?.length!==3||
      result.revision!==selection.revision||item.report.revision!==result.original||
      !rows.every((r,i)=>r.after?.name===item.report.matches[i].name))throw Error()
    const content=rows.map(({after,changes,releases,tracking},i)=>{
      const before=item.report.matches[i]
      const format=(v,k)=>k==='source'||k==='documentation'?link(v,fields[k]):html(v||'—')
      return `<section><h3>${html(after.name)}</h3>
        <p>${t('资料日期','Evidence dates')} · ${html(before.checked)} → ${html(after.checked)} · ${link(after.source,fields.source)}</p>
        ${changes.map(k=>`<div class="rc-diff"><strong>${html(fields[k])}</strong>
          <p>${t('原记录','Before')} · ${format(before[k],k)}</p><p>${t('现记录','Now')} · ${format(after[k],k)}</p></div>`).join('')||
          `<p>${t('业务、来源和验证建议未发现变化。','No changes found in the summary, sources or proposed test.')}</p>`}
        <p>${tracking?releases.length?t('软件动态 · 交付次日起，最多 3 条','Software updates · Up to three since the day after delivery'):
          t('未收录交付次日以后的软件更新。','No later updates on file.'):t('暂未跟踪软件版本。','Software versions not tracked.')}</p>
        ${releases.map(v=>`<p>${html(v.date)} · ${link(v.url,v.type+' '+v.version)}</p>`).join('')}</section>`
    }).join('')
    note.textContent=state==='changed'?t('发现资料变化或软件动态','Evidence changes or software updates found'):
      t('当前收录范围内未发现实质变化','No substantive changes found in our coverage')
    body.innerHTML=`<small>${html(result.original)} → ${html(result.revision)}</small>${content}
      <p>${t('软件发布不能证明融资或经营状态有变化。复用名单只会打开草稿，需重新预览并确认。','Releases do not establish funding or business status. Reuse opens a draft for a new preview and confirmation.')}</p>
      <button type="button" class="rc-yes" data-reuse>${t('用这三家公司重新提问','Reuse these three')}</button>`
    current={names:rows.map(r=>r.after.name),selection,question:item.question}
  }
  async function submit(erase){
    if(busy||!button.isConnected||!d.open)return
    if(erase&&!confirm(t('清除这份简报的全部复查记录？原简报将保留。','Clear this brief’s entire check history? Your report will remain.')))return
    busy=check.disabled=clear.disabled=true
    current=null
    body.replaceChildren()
    note.textContent=t('处理中…','Working…')
    try{
      const result=await api('briefs/recheck',erase?{id:item.id}:{id:item.id,consent:true},erase?'DELETE':'POST')
      if(!button.isConnected||!d.open)return
      if(erase){
        item.lastCheck=null
        note.textContent=t('已清除复查记录。','Check history cleared.')
      }else{
        item.lastCheck=result.checked
        show(result)
      }
      update()
    }catch{note.textContent=t('暂时无法确认结果，请刷新收件箱。','Could not confirm. Please refresh the inbox.')}
    finally{
      busy=check.disabled=clear.disabled=false
      if(d.open)note.focus()
    }
  }
  d.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
  d.addEventListener('close',()=>{d.remove();if(button.isConnected)button.focus()},{once:true})
  d.addEventListener('click',e=>{
    if(busy)return
    if(e.target.closest('[data-close]'))d.close()
    if(e.target.closest('[data-clear]'))submit(true)
    if(e.target.closest('[data-run]'))submit(false)
    if(e.target.closest('[data-reuse]')&&current&&button.isConnected&&
      confirm(t('将用这三家公司和原问题替换当前草稿，采购条件需重新选择。继续吗？',
        'Replace the current draft with these companies and the original question? Purchase settings will reset.'))){
      const next=current
      d.addEventListener('close',()=>reuse(next),{once:true})
      d.close()
    }
  })
  d.showModal()
}
