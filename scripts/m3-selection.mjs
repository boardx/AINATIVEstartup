// Optional localhost-only checks shared by the two shortlist languages.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const names=['CodeAnt AI','CodeRabbit','Greptile']
const ids=['codeant-ai','coderabbit','greptile']

export async function pickCompanies(page,origin,api,locale){
  assert.equal(process.env.M3_MODE,'offline')
  const entry='/venturescope/match?lang='+locale
  let previews=0
  const count=r=>{if(r.url()===api+'briefs/preview')previews++}
  page.on('request',count)
  const response=await page.goto(origin+entry)
  assert.equal(response.status(),200)
  await page.click('#code-example')
  const [matched]=await Promise.all([
    page.waitForResponse(r=>r.url()===api+'match'&&r.request().method()==='POST'),page.click('#run')
  ])
  assert.equal(matched.status(),200)
  assert.match(matched.headers()['cache-control'],/no-store/)
  const {revision,rows}=await matched.json()
  assert(revision)
  assert.deepEqual(rows.map(r=>r.status),['matched','matched','matched'])
  assert.deepEqual(rows.map(r=>r.candidates[0].id),ids)
  assert.deepEqual(rows.map(r=>r.candidates[0].name),names)
  for(const [i,id] of ids.entries()){
    const row=page.locator('#rows details[data-line="'+(i+1)+'"]')
    await row.locator('summary').click()
    const pick=row.locator('article button[data-pick="'+id+'"]')
    await pick.click()
    assert.equal(await pick.getAttribute('aria-pressed'),'true')
  }
  await page.waitForSelector('#shortlist-consent')
  assert(!await page.isChecked('#shortlist-consent'))
  assert(await page.isDisabled('#shortlist-brief'))
  await page.check('#shortlist-consent')
  const destination=origin+(locale==='en'?'/venturescope/buyer#selected':'/#briefs/selected')
  await Promise.all([page.waitForURL(destination),page.click('#shortlist-brief')])
  const text=await page.innerText('[data-selected]')
  assert(names.every(name=>text.includes(name)))
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('gs.shortlist.once')),null)
  assert.equal(previews,0,'Transfer must not trigger a quote without a manual preview')
  page.off('request',count)
  return {entry,selection:{revision,ids}}
}

export function checkSnapshot(row,selection,examples){
  assert.equal(row.source,'shortlist')
  const snapshot=JSON.parse(row.selection_snapshot)
  assert.deepEqual(snapshot.selection,selection)
  const matches=snapshot.data.matches
  assert.deepEqual(matches.map(m=>m.company.slug),ids)
  assert.deepEqual(matches.map(m=>m.company.name),names)
  assert.deepEqual(matches.map(({company:{name,summary,source,checked},reason})=>({name,summary,source,checked,reason})),examples)
}

export async function checkWorksheet(page,locale,item){
  const [download]=await Promise.all([page.waitForEvent('download'),
    page.click(locale==='en'?'[data-trial]':'[data-brief-trial]')])
  assert(download.suggestedFilename().endsWith('-'+locale+'.csv'))
  const csv=readFileSync(await download.path(),'utf8')
  const lines=csv.trim().split(/\r?\n/)
  assert(lines[0].endsWith(names.map(n=>'"'+n+'"').join(',')))
  assert(lines.some(l=>l.endsWith(item.report.matches.map(m=>'"'+m.source+'"').join(','))))
  assert(csv.includes(item.report.revision)&&csv.includes(item.report.strategy.experiment))
  const phases=locale==='en'?['Week 1','Week 2','Day 14']:['第 1 周','第 2 周','第 14 天']
  for(const label of phases){
    const rows=lines.filter(l=>l.startsWith('"'+label+'",'))
    assert(rows.length&&rows.every(l=>l.endsWith(',"","","",""')),'Observations must begin empty')
  }
  assert(!csv.includes(item.question)&&!csv.includes(item.id))
  const feedback=await review(page,locale,item,csv)
  const recheck=await compareAgain(page,locale,item)
  return {language:locale,rows:lines.length-1,companies:names.length,emptyObservations:true,feedback,recheck}
}

// The exported worksheet is filled and imported entirely within this isolated
// fixture. Never exercise customer feedback against a public Worker.
async function review(page,locale,item,csv){
  const url=new URL(page.url())
  assert.equal(process.env.M3_MODE,'offline')
  assert(['127.0.0.1','localhost'].includes(url.hostname))
  const endpoint=url.origin+'/venturescope/api/briefs/outcome'
  const reads=url.origin+'/venturescope/api/briefs'
  const events=[]
  const log=req=>{if(req.method()!=='GET')events.push(req)}
  page.on('request',log)
  const en=locale==='en'
  await page.setViewportSize({width:en?390:1060,height:880})
  await page.click('[data-review]')
  const panel=page.locator('.pt-dialog[open]')
  await panel.waitFor()
  assert.equal(await panel.locator('[data-example]').count(),0)
  const input=panel.locator('input[type=file]')
  const sendCSV=data=>input.setInputFiles({name:'review.csv',mimeType:'text/csv',buffer:Buffer.from(data)})
  await sendCSV(csv.replace(names[0],'Another Company'))
  await panel.locator('[data-note][role=alert]').waitFor()
  assert.equal(await panel.locator('[name=w0v0total]').inputValue(),'')
  const accepted={total:[20,20,20,20],passed:[18,20,17,18],critical:[0,0,0,1],minutes:[100,60,60,70]}
  const labels=en?['Cases tested','Cases passed','Critical errors','Total review time (minutes)']:
    ['实际样本数','通过数','严重错误数','复核总时长（分钟）']
  let count=0
  const completed=csv.split('\r\n').map(line=>{
    const idx=labels.findIndex(label=>line.includes('","'+label+'",'))
    if(idx===-1)return line
    count++
    return line.replace(/,"","","",""$/,Object.values(accepted)[idx].map(v=>',"'+v+'"').join(''))
  }).join('\r\n')
  assert.equal(count,8)
  await sendCSV(completed)
  await panel.locator('[name=w0v0total][value="20"]').waitFor()
  for(const [name,value] of [['minCases','20'],['passRate','90'],['saving','25']])
    await panel.locator('[name='+name+']').fill(value)
  await panel.locator('[name=comparable]').check()
  await panel.locator('[data-pilot-form] [type=submit]').click()
  const result=await panel.locator('[data-pilot-state]').evaluateAll(rows=>rows.map(r=>r.dataset.pilotState))
  assert.deepEqual(result,['advance','retest','stop'])
  assert(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'Review dialog overflows')
  const form=panel.locator('[data-outcome-form]')
  const select=(key,value)=>form.locator('[name='+key+']').selectOption(value)
  await select('decision','narrow');await select('reason','risk');await select('choice','0')
  await select('issue','capability');await select('subject','2')
  assert(!await form.locator('[name=consent]').isChecked())
  assert.equal(events.length,0)
  await form.locator('[name=consent]').check()
  const click=async selector=>{
    const [r]=await Promise.all([page.waitForResponse(r=>r.url()===endpoint),form.locator(selector).click()])
    assert.equal(r.status(),200);assert.match(r.headers()['cache-control'],/no-store/)
    return r.json()
  }
  const {outcome}=await click('[type=submit]')
  const value={decision:'narrow',reason:'risk',choice:0,issue:'capability',subject:2}
  assert.deepEqual(events[0].postDataJSON(),{id:item.id,previous:null,consent:true,value})
  assert.deepEqual(outcome,{...value,updated:outcome.updated})
  const read=async()=>((await (await page.request.get(reads)).json()).items[0])
  assert.deepEqual((await read()).outcome,outcome)
  await form.locator('[data-erase]').waitFor()
  await panel.locator('[data-close]').click()
  await page.locator('.pt-dialog').waitFor({state:'detached'})
  await page.click('[data-review]')
  await form.waitFor()
  assert.equal(await panel.locator('[name=w0v0total]').inputValue(),'')
  assert.equal(await form.locator('[name=choice]').inputValue(),'0')
  assert.equal(await form.locator('[name=subject]').inputValue(),'2')
  assert(!await form.locator('[name=consent]').isChecked())
  page.once('dialog',d=>d.accept())
  await click('[data-erase]')
  const after=await read()
  assert.deepEqual(after.report,item.report)
  assert.equal(after.outcome,null)
  assert.equal(after.expires,item.expires)
  assert.deepEqual(events.map(r=>[r.url(),r.method()]),[[endpoint,'POST'],[endpoint,'DELETE']])
  await panel.locator('[data-close]').click()
  page.off('request',log)
  return {rejectedOtherList:true,states:result,explicitConsent:true,rawDataSent:false,removed:true,reportUnchanged:true}
}

async function compareAgain(page,locale,item){
  const url=new URL(page.url())
  assert.equal(process.env.M3_MODE,'offline')
  assert(['127.0.0.1','localhost'].includes(url.hostname))
  const reads=url.origin+'/venturescope/api/briefs',endpoint=reads+'/recheck'
  const events=[],log=r=>{if(r.method()!=='GET')events.push(r)}
  page.on('request',log)
  await page.click('[data-recheck]')
  const panel=page.locator('.rc-dialog[open]')
  await panel.waitFor()
  assert.equal(await panel.locator('[data-calendar]').count(),2)
  const [event]=await Promise.all([page.waitForEvent('download'),panel.locator('[data-calendar="7"]').click()])
  const calendar=readFileSync(await event.path(),'utf8')
  assert(calendar.includes('BEGIN:VEVENT')&&![...names,item.question,item.id].some(s=>calendar.includes(s)))
  assert.equal(events.length,0)
  const click=async selector=>{
    const [r]=await Promise.all([page.waitForResponse(r=>r.url()===endpoint),panel.locator(selector).click()])
    assert.equal(r.status(),200)
    assert.match(r.headers()['cache-control'],/no-store/)
    return r.json()
  }
  const result=await click('[data-run]')
  assert.deepEqual(events[0].postDataJSON(),{id:item.id,consent:true})
  assert.equal(result.state,'same')
  assert.deepEqual(result.rows.map(r=>r.after.name),names)
  assert.deepEqual(result.selection.ids,ids)
  await panel.locator('[data-reuse]').waitFor()
  assert(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'Recheck dialog overflows')
  page.once('dialog',d=>d.accept())
  await click('[data-clear]')
  const after=(await (await page.request.get(reads)).json()).items[0]
  assert.equal(after.lastCheck,null)
  assert.deepEqual(after.report,item.report)
  assert.equal(after.expires,item.expires)
  await click('[data-run]')
  page.once('dialog',d=>d.accept())
  await panel.locator('[data-reuse]').click()
  const q=locale==='en'?'#question':'#brief-question'
  await page.waitForFunction(selector=>document.activeElement===document.querySelector(selector),q)
  assert.equal(await page.inputValue(q),item.question)
  const content=await page.locator('[data-selected]').innerText()
  assert(names.every(n=>content.includes(n)))
  assert(!page.url().includes(item.id)&&!page.url().includes(encodeURIComponent(item.question)))
  assert.deepEqual(events.map(r=>[r.url(),r.method()]),[[endpoint,'POST'],[endpoint,'DELETE'],[endpoint,'POST']])
  page.off('request',log)
  return {explicitConsent:true,unchanged:true,historyRemoved:true,privateCalendar:true,draftReused:true,automaticSubmissions:0}
}
