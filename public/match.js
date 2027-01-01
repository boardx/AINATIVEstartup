const $=s=>document.getElementById(s)
const entries=()=> $('items').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
const localized=[...document.querySelectorAll('[data-text]')]
const zh=Object.fromEntries(localized.map(el=>[el.dataset.text,el.textContent]))
Object.assign(zh,{
  alias:'旧域别名',aliasDate:'跳转核对日',currentSite:'现官网',
  unsupportedLine:n=>'第 '+n+' 行的输入或公开记录不适合保存。请改用官网域名或移除此行后重新核对。',
  differences:'只看差异',ambiguousChange:'仍需消歧，候选资料有差异',
  recheck:'重新核对并比较',reading:'正在本机读取…',localFile:'本机文件 · 来源未经验证',filePreview:'请检查下方输入。点击重新核对时仅提交这些行。编辑名单将取消文件对照。',
  replaceList:'打开文件将替换当前输入，清除结果和手选公司。继续吗？',badFile:'无法打开。请使用本站保存的完整 JSON 文件（最多 128 KB），请勿改动内容或顺序。',
  cannotSave:'未保存。请检查名单是否仅含公司名或官网域名，或分批重试。',fixList:'请先修正格式有误的行，再核对并保存。',saved:'已请求下载名单文件。请妥善保管。',
  fileCompare:'文件与本次结果',fileWarning:'文件来源未经验证。逐行差异仅供参考，请以本次查询为准。',fileRow:'文件记录',different:'有差异',sameRevision:'版本号相同但记录冲突。已忽略文件中的旧记录，以下仅显示本次查询。',
  unchanged:'未见差异',changed:'资料有差异',newMatch:'新增匹配',resolved:'本次唯一匹配',idChange:'公开 ID 不同，请重新确认主体',
  newAmbiguity:'本次出现歧义',stillAmbiguous:'仍需消歧',differentCandidates:'候选有变化',stillMissing:'仍未命中',nowMissing:'本次未命中',statusChange:'匹配状态有变化',
  all:'全部',duplicate:'重复',invalid:'格式有误',again:'与以下行重复',invalidNote:'请只填写公司名或官网域名，每行一条。',checked:'资料日期',
  team:'团队人数',ai:'有 AI 线索',unknown:'AI 未标注',site:'官网',business:'业务',status:'状态',refs:'来源',gaps:'待补充',name:'公司',line:'行',input:'输入',
  review:'请核对官网和公开 ID，逐一选择需要对照的公司。原始匹配结果会保留。',undo:'恢复原名单',running:'核对中…',empty:'请先填入名单。',max:'每次最多核对 50 条。',long:'每行最多 160 字符。',large:'名单过长，请分批提交。',
  pick:'加入对照',remove:'移出对照',selected:'已选',full:'移出可换选',id:'公开 ID',batch:'批次',noData:'未提供',noGaps:'所列字段齐全',aiField:'AI 线索',
  pickMore:'再选一家即可并排对照。',evidence:'数字表示有记录的家数 / 所选家数。资料日期是目录核对日。记录不能证明融资到账、AI 原生、当前在售或产品可替代。',scroll:'横向滑动可查看更多公司。',
  coverage:'有记录',gapCount:n=>n?'有 '+n+' 个字段待补':'所列字段均有记录，仍需查证',aiNote:'未标注也可能使用 AI。',aiCheck:'查产品文档和实际用途。',
  conflict:'存在同名或多个候选，请对照公开 ID 和域名确认主体。',noSource:'缺少 HTTPS 来源链接。请先找到能对应公司主体的原始资料。',mixedDates:'核对日不同，请按同一时点复核。',
  noSite:'缺少 HTTPS 官网。先从来源核对主体和域名。',noBusiness:'缺少业务介绍。请在产品文档中确认用户和用途。',
  oldStatus:'请查最新公告，核实当前运营主体和服务状态。',noStatus:'缺少运营状态。查近期官网公告或产品更新，确认是否仍在运营。',
  noDate:'缺少核对日。先查原文发布日期和当前版本。',noTeam:'缺少团队人数。请对照同一时间和统计口径。',noBatch:'批次未知。如需确认入营，请查机构名录。',
  noAI:'AI 未标注。请查产品文档，不能据此排除 AI。',verifyAgain:'请打开原文核对日期和产品用途，再判断是否符合需求。',
  secNote:'申报已售额不能证明到账、单轮融资或估值。',pressNote:'报道可能合并多轮，请回查原公告。',rangeNote:'目录区间不能证明单轮金额或估值。',
  historyNote:'历史收录不能证明当前运营。',certificateNote:'认证日期不能证明成立时间或融资。',investmentNote:'投资披露不能证明批次或金额。',cohortNote:'批次用于核对入营，不能证明融资。',
  filingOnly:'仅有申报资料，请另查产品说明。',directoryNote:'请回查原文的日期和适用范围。',
  opening:'正在打开预览…',previewFailed:'未能打开预览。请检查浏览器是否允许本站使用标签页会话，或使用下方独立入口。',
  failed:'未能完成核对，名单已保留，请稍后重试。',rate:'请求过于频繁，请稍等一分钟再试。',candidates:'待确认候选',revision:'版本'
})
const en={
  alias:'Former domain alias',aliasDate:'Redirect checked',currentSite:'Current website',
  unsupportedLine:n=>'The entry or public record on row '+n+' cannot be saved. Try the company domain or remove this row and check again.',
  differences:'Differences only',ambiguousChange:'Still ambiguous. Candidate details differ.',
  openList:'Open list file',saveList:'Save list file',saveHint:'The JSON file includes every input and public match record. Manual picks stay here. Keep it private and open it on any device to recheck.',
  recheck:'Recheck and compare',reading:'Reading locally…',localFile:'Local file · Unverified',filePreview:'Review the entries below. Only these lines are sent when you recheck. Editing ends the file comparison.',
  replaceList:'Replace the current list and clear its results and manual picks?',badFile:'Cannot open this file. Use the original JSON saved here (up to 128 KB) with no edits or reordering.',
  cannotSave:'File not saved. Use only company names or domains, or try a smaller list.',fixList:'Correct invalid entries and check again before saving.',saved:'Download requested. Keep this file private.',
  fileCompare:'File vs. current results',fileWarning:'This file is unverified. These differences are for reference only. Use the current lookup to confirm.',fileRow:'File record',different:'different',sameRevision:'The file conflicts with the same revision. Its records were ignored. Only current results are shown.',
  unchanged:'No difference found',changed:'Details differ',newMatch:'New match',resolved:'Now one match',idChange:'Different public ID. Recheck identity.',
  newAmbiguity:'Now ambiguous',stillAmbiguous:'Still ambiguous',differentCandidates:'Candidate IDs differ',stillMissing:'Still unmatched',nowMissing:'Now unmatched',statusChange:'Match status differs',
  directory:'← Company directory',title:'Check a company list',lead:'Check ambiguous names and missing details, compare 2–4 companies side by side and export the evidence.',
  list:'Your list',example:'Try an example',codeExample:'Code review example',hint:'One company name or domain per line. Up to 50 entries.',clear:'Clear',
  privacy:'Only submitting sends your list to this site for a Cloudflare D1 lookup. We count daily outcomes without saving your input list. Leave out personal and confidential information.',
  run:'Check list',how:'Reading your results',matched:'One match',one:'Check the website, cohort and date against the linked sources.',
  ambiguous:'Multiple matches',many:'Compare the domains of similarly named companies before choosing one.',
  missing:'No match',none:'Try the full name or domain. The directory may not cover this company.',
  csv:'CSV preserves input order, including ambiguous entries, duplicates and unmatched rows.',
  result:'Results',download:'Export all CSV',limits:'Up to five candidates per ambiguous entry. An AI signal alone does not establish an AI-native business.',
  next:'Research a separate question',follow:'Start a free preview from a business question. This link leaves your list and selections here.',brief:'Preview a decision brief →',sources:'Data sources and licenses',
  pickHint:'Expand a row, check the website and public ID, then choose 2–4 companies. Choose 3 to preview a brief. Editing or rechecking the list clears your selection.',
  pick:'Add to comparison',remove:'Remove',selected:'Selected',full:'Remove to swap',id:'Public ID',batch:'Cohort',noData:'Unavailable',noGaps:'All listed fields present',aiField:'AI signal',
  view:'View comparison ↓',comparison:'Compare evidence',clearPicks:'Clear selection',downloadPicks:'Export selected CSV',back:'↑ Back to results',
  pickMore:'Choose one more company for a side-by-side comparison.',evidence:'Counts show records available / companies selected. “Data as of” shows directory check dates. Records cannot establish funds received, AI-native design, current availability or interchangeability.',scroll:'Scroll sideways for more companies.',
  checkFirst:'Check first',locate:'Find in table ↓',allFields:'Full comparison',gapsOnly:'Gaps and sources',
  coverage:'Recorded',gapCount:n=>n?n+(n===1?' field has gaps':' fields have gaps'):'All fields have records. Verify their accuracy.',aiNote:'AI use is still possible.',aiCheck:'Check product documentation and use cases.',
  conflict:'Multiple candidates or shared names. Confirm the entity by public ID and domain.',noSource:'No usable source link. Find a primary source identifying the company.',mixedDates:'Check dates vary. Compare the same period.',
  noSite:'No HTTPS website listed. Check the source for the company and domain.',noBusiness:'No business description. Check product documentation for users and use cases.',
  oldStatus:'Check recent announcements for the current operator and service status.',noStatus:'No operating status listed. Look for recent notices or product updates.',
  noDate:'No check date. Check the original publication date and current version.',noTeam:'Team size is missing. Use a common date and counting method.',noBatch:'No cohort listed. Check the program roster if participation matters.',
  noAI:'AI is unmarked. Check product documentation before ruling it out.',verifyAgain:'Check the source dates and intended product use against your requirements.',
  secNote:'An amount sold on Form D cannot establish proceeds received, a round or valuation.',pressNote:'Reports may combine rounds. Check the original announcement.',rangeNote:'Directory ranges cannot establish a round amount or valuation.',
  historyNote:'A historical listing cannot establish current operations.',certificateNote:'A certification date cannot establish incorporation or funding.',investmentNote:'An investment listing cannot establish a cohort or amount.',cohortNote:'A cohort records participation only. Check funding separately.',
  filingOnly:'Only a filing is linked. Check the product description separately.',directoryNote:'Check the date and scope in the original source.',
  beforePreview:'Examples illustrate the workflow. The preview is free and won’t save a brief. Sources and relevance to your question must be checked before a quote.',
  consent:'I agree that clicking below will temporarily store these three public IDs, names and the directory revision in this tab’s session on this site. The preview takes and removes them on arrival. They expire after 5 minutes. My original list stays here.',
  previewPicks:'Preview a brief with these three →',opening:'Opening preview…',previewFailed:'Could not open the preview. Check that session storage is allowed for this site or use the separate link below.',
  all:'All',duplicate:'Duplicate',invalid:'Invalid',again:'Same as row',invalidNote:'Enter just a company name or domain on each line.',checked:'Data as of',
  team:'Team size',ai:'AI signal',unknown:'AI unmarked',site:'Website',business:'Business',status:'Status',refs:'Sources',gaps:'Missing fields',name:'Company',line:'Row',input:'Input',
  review:'Check each website and public ID before choosing. The original match result stays unchanged.',undo:'Restore list',running:'Checking…',empty:'Enter a list first.',max:'Submit up to 50 entries at a time.',long:'Each entry can have up to 160 characters.',
  large:'List too long. Try smaller batches.',failed:'Check failed. Your input is still here. Try again shortly.',rate:'Too many requests. Try again in one minute.',candidates:'Candidates to review',revision:'Revision'
}
const params=new URLSearchParams(location.search)
let english=params.has('lang')?params.get('lang')==='en':!navigator.language.startsWith('zh')
let copy,prior=null,busy=false,report,filter='all',error=''
let fileModule,baseline,deltas,reading=false,fileVersion=0,saving=false,saveMessage=''
const picks=new Map()
let opening=false,previewFailed=false,consentVersion=0,gapsOnly=false
function language(){
  copy=english?en:zh
  document.documentElement.lang=english?'en':'zh-CN'
  document.title=copy.title+' · Global Startup'
  for(const el of localized)el.textContent=copy[el.dataset.text]
  $('language').textContent=english?'中文':'English'
  $('language').lang=english?'zh-CN':'en'
  $('brief').href=english?'/venturescope/buyer#research':'/#briefs'
  $('filters').setAttribute('aria-label',copy.result)
  controls()
  if(report)render()
}
$('language').onclick=()=>{english=!english;language()}
function validation(lines){
  if(lines.length>50)return 'max'
  if(lines.some(s=>s.length>160))return 'long'
  if(new TextEncoder().encode(JSON.stringify({items:lines})).length>36000)return 'large'
  return ''
}
function controls(){
  const lines=entries(),issue=validation(lines)
  $('counter').textContent=lines.length+' / 50'
  $('counter').classList.toggle('over',!!issue)
  $('items').setAttribute('aria-invalid',String(!!issue))
  $('items').readOnly=busy
  $('run').disabled=busy||reading||!!issue||!lines.length
  $('run').firstElementChild.textContent=busy?copy.running:baseline?copy.recheck:copy.run
  $('open-list').disabled=busy||reading
  $('list-note').textContent=reading?copy.reading:baseline?
    [copy.localFile,baseline.revision,baseline.checked,copy.filePreview].join(' · '):''
  $('example').disabled=$('code-example').disabled=$('reset').disabled=busy
  $('example').textContent=prior===null?copy.example:copy.undo
  $('message').textContent=copy[issue||error]||''
}
function reset(keepFile=false){
  fileVersion++
  reading=false
  if(!keepFile)baseline=null
  deltas=null
  saveMessage=''
  saving=false
  $('file-comparison').replaceChildren()
  $('save-message').replaceChildren()
  error=''
  filter='all'
  report=null
  $('rows').replaceChildren()
  picks.clear()
  selectionChanged()
  $('results').hidden=true
  $('intro').hidden=false
  controls()
}
$('items').oninput=()=>{prior=null;reset()}
$('code-example').onclick=()=>{
  if(prior===null&&$('items').value)prior=$('items').value
  $('items').value='https://codeant.ai/\nhttps://www.coderabbit.ai/\nhttps://www.greptile.com/'
  reset()
}
$('example').onclick=()=>{
  const before=prior
  prior=before===null&&$('items').value?$('items').value:null
  $('items').value=before??'Stripe\nVariant\nFurtherAI\nmissing.invalid'
  reset()
}
$('reset').onclick=()=>{prior=null;$('items').value='';reset();$('items').focus()}
$('open-list').onclick=()=>{if(!reading&&!busy)$('list-file').click()}
$('list-file').onchange=async()=>{
  const file=$('list-file').files[0]
  $('list-file').value=''
  if(!file||busy||reading)return
  const token=fileVersion
  reading=true
  error=''
  controls()
  try{
    fileModule=await import('./list-file.js')
    if(!file.name.toLowerCase().endsWith('.json')||file.size>fileModule.maxListBytes)throw Error()
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    const list=await fileModule.readList(raw)
    if(token!==fileVersion)return
    if((picks.size||entries().length&&JSON.stringify(entries())!==JSON.stringify(list.items))&&!confirm(copy.replaceList))return
    prior=null
    baseline=list
    $('items').value=list.items.join('\n')
    reset(true)
    $('items').focus()
    $('items').setSelectionRange(0,0)
    $('items').scrollTop=0
  }catch{
    if(token===fileVersion)error='badFile'
  }finally{
    if(token===fileVersion){reading=false;controls()}
  }
}
function node(tag,value,cls){
  const el=document.createElement(tag)
  if(value!=null)el.textContent=value
  if(cls)el.className=cls
  return el
}
function url(value){
  if(typeof value!=='string'||!value.startsWith('https://'))return
  try{const u=new URL(value);if(!u.username&&!u.password&&u.hostname)return u}catch{}
}
function link(target,title){
  const a=node('a',title+' ↗')
  a.href=target.href
  a.target='_blank'
  a.rel='noopener noreferrer'
  return a
}
const kinds={yc:'YC',portfolio:'a16z',speedrun:'Speedrun',txo:'TxO',sec:'SEC Form D',core:'Global Startup'}
function refs(c){
  return c.links.filter(item=>url(item?.source)).map(l=>({
    title:[Object.hasOwn(kinds,l.kind)?kinds[l.kind]:l.label||l.provider||copy.refs,l.batch||l.date||l.year].filter(Boolean).join(' · '),
    href:url(l.source),batch:l.batch,kind:l.kind,provider:l.provider
  }))
}
function cohorts(c,records=refs(c)){
  return [...new Set(records.filter(r=>r.batch).map(r=>r.title))].join(' / ')
}
// Availability means that the directory supplied a value, never that a claim was verified.
function hasOnlyFilings(records){return records.length>0&&records.every(item=>item.kind==='sec')}
function gapKeys(c,records=refs(c)){
  return [!url(c.website)&&'site',!cohorts(c,records)&&'batch',(!c.summary?.trim()||hasOnlyFilings(records))&&'business',!c.status?.trim()&&'status',
    c.teamSize==null&&'team',!c.ai&&'aiField',!records.length&&'refs',!c.checked?.trim()&&'checked'].filter(Boolean)
}
function gaps(c){return gapKeys(c).map(key=>copy[key]).join(' / ')}
function sourceNote(item){
  if(item.kind==='sec')return copy.secNote
  if(item.kind==='portfolio')return copy.investmentNote
  if(item.provider==='presspool')return copy.pressNote
  if(item.provider==='aimarketwatch')return copy.rangeNote
  if(item.provider==='hackernoon')return copy.historyNote
  if(item.provider==='韩国中小风险企业部')return copy.certificateNote
  if(item.batch)return copy.cohortNote
}
function sourceLinks(c,explain=false){
  const sources=node('div',null,'refs')
  const records=refs(c)
  if(!records.length)return copy.noData
  for(const item of records)sources.append(link(item.href,item.title))
  if(explain){
    const notes=new Set(records.map(sourceNote).filter(Boolean))
    sources.append(node('small',[...notes].join(' ')||copy.directoryNote,'source-note'))
  }
  return sources
}
function identity(c){
  return [c.name,url(c.website)?.hostname,c.id].filter(Boolean).join(' · ')
}
function candidate(c){
  const article=node('article'),head=node('div',null,'row')
  head.append(node('h3',c.name))
  const site=url(c.website)
  if(site)head.append(link(site,site.hostname))
  article.append(head)
  if(c.summary)article.append(node('p',c.summary))
  const fields=[c.ai?copy.ai:copy.unknown,c.status,c.teamSize!=null?copy.team+' '+c.teamSize:null,c.checked].filter(Boolean)
  article.append(node('p',fields.join(' · '),'small'))
  if(gaps(c))article.append(node('p',copy.gaps+' · '+gaps(c),'small'))
  if(refs(c).length)article.append(sourceLinks(c))
  const actions=node('div',null,'row pick-actions'),pick=node('button')
  pick.type='button'
  pick.dataset.pick=c.id
  pick.dataset.identity=identity(c)
  pick.onclick=()=>{
    if(picks.has(c.id))picks.delete(c.id)
    else if(picks.size<4)picks.set(c.id,c)
    selectionChanged()
  }
  actions.append(node('p',copy.id+' · '+c.id,'small'),pick)
  article.append(actions)
  return article
}
const states=['matched','ambiguous','missing','invalid','duplicate']
function note(r){
  if(r.status==='duplicate')return copy.again+' '+r.duplicateOf
  return ({missing:copy.none,invalid:copy.invalidNote,ambiguous:copy.review})[r.status]||''
}
function aliasText(a){
  return [copy.alias+' '+a.host,copy.currentSite+' '+a.website,copy.aliasDate+' '+a.checked].join(' · ')
}
function saveControls(){
  const invalid=report.rows.some(r=>r.status==='invalid')
  $('save-list').disabled=invalid||saving
  $('save-message').textContent=invalid?copy.fixList:Number.isInteger(saveMessage)?copy.unsupportedLine(saveMessage):copy[saveMessage]||''
}
$('save-list').onclick=async()=>{
  if(!report||saving||$('save-list').disabled)return
  const current=report
  saving=true
  saveMessage=''
  saveControls()
  try{
    fileModule=await import('./list-file.js')
    const raw=await fileModule.writeList(current)
    if(report!==current)return
    download(new Blob([raw],{type:'application/json'}),'Global-Startup-list-'+current.checked+'.json')
    saveMessage='saved'
  }catch(err){
    if(report===current)saveMessage=err.line||'cannotSave'
  }finally{
    if(report===current){saving=false;saveControls()}
  }
}
const difference=kind=>!['unchanged','stillMissing','stillAmbiguous'].includes(kind)
function renderFileComparison(){
  const box=$('file-comparison')
  box.replaceChildren()
  if(!baseline)return
  if(!deltas){box.textContent=copy.sameRevision;return}
  const count=deltas.filter(d=>difference(d.kind)).length
  box.append(node('strong',copy.fileCompare+' · '+count+' / '+deltas.length+' '+copy.different),
    node('p',baseline.revision+' → '+report.revision),node('p',copy.fileWarning))
}
function annotate(details,summary,i){
  const {kind,changes}=deltas[i],old=baseline.rows[i]
  details.dataset.delta=kind
  const badge=node('small',copy[kind],difference(kind)?'delta changed':'delta')
  summary.querySelector('strong').append(badge)
  // Old evidence is inert text. Only newly returned candidates can supply links or picks.
  const label=[copy.fileRow,copy[old.status]]
  if(old.alias)label.push(aliasText(old.alias))
  if(old.status==='matched'){
    const c=old.candidates[0]
    label.push(c.name,c.id,c.website,...new Set(c.links.map(l=>l.batch)))
  }else if(old.status==='ambiguous')label.push(...old.candidates.map(c=>c.id))
  else if(old.status==='duplicate')label.push('#'+old.duplicateOf)
  details.append(node('p',label.filter(Boolean).join(' · '),'small file-row'))
  if(changes){
    const c=old.candidates[0]
    const previous={name:c.name,site:c.website,team:c.teamSize,business:c.summary,status:c.status,
      checked:c.checked,aiField:c.ai?copy.ai:copy.unknown,batch:c.links.map(l=>l.batch).filter(Boolean).join(' / ')}
    const changed=changes.map(key=>key==='refs'?copy.refs:copy[key]+' ('+(previous[key]??copy.noData)+')')
    details.append(node('p',copy.changed+' · '+copy.fileRow+' · '+changed.join(' / ')))
  }
}
function render(){
  $('intro').hidden=true
  $('results').hidden=false
  const {items,rows,checked,revision}=report
  $('version').textContent=copy.checked+' '+checked+' · '+revision
  saveControls()
  renderFileComparison()
  $('filters').replaceChildren()
  const visible=(r,i,key)=>key==='differences'?difference(deltas[i].kind):key==='all'||r.status===key
  for(const key of ['all',...(deltas?['differences']:[]),...states]){
    const count=rows.filter((r,i)=>visible(r,i,key)).length
    if(!count)continue
    const button=node('button',copy[key]+' '+count)
    button.setAttribute('aria-pressed',String(key===filter))
    button.onclick=()=>{filter=key;render();$('filters').querySelector('[aria-pressed=true]').focus()}
    $('filters').append(button)
  }
  const expanded=new Set([...$('rows').querySelectorAll('details[open]')].map(el=>el.dataset.line))
  $('rows').replaceChildren()
  rows.forEach((r,i)=>{
    if(!visible(r,i,filter))return
    const details=node('details'),summary=node('summary')
    details.dataset.status=r.status
    details.dataset.line=String(i+1)
    details.open=expanded.has(String(i+1))||rows.length===1
    summary.append(node('small',String(i+1).padStart(2,'0')),node('strong',items[i]),node('span',copy[r.status],'tag '+r.status))
    details.append(summary)
    if(r.alias){
      const current=url(r.alias.website)
      summary.querySelector('strong').append(node('small',copy.alias+' → '+(current?.hostname||copy.site),'delta'))
      details.append(node('p',aliasText(r.alias),'small alias-note'))
    }
    if(deltas)annotate(details,summary,i)
    if(note(r))details.append(node('p',note(r)))
    for(const c of r.candidates)details.append(candidate(c))
    $('rows').append(details)
  })
  renderSelection()
}
function cell(value){
  const raw=String(value??'').replace(/[\u0000-\u001f]/g,' ')
  return '"'+(/^\s*[=+\-@＝＋－＠]/u.test(raw)?"'":'')+raw.replaceAll('"','""')+'"'
}
$('download').onclick=()=>{
  if(!report)return
  const {rows,items,revision}=report
  const csv=[[copy.line,copy.input,copy.result,copy.name,copy.site,copy.business,copy.status,copy.team,copy.ai,copy.checked,copy.refs,copy.gaps,copy.candidates,copy.revision]]
  rows.forEach((r,i)=>{
    const c=r.status==='matched'?r.candidates[0]:null
    const options=r.status==='ambiguous'?r.candidates.map(x=>[x.name,url(x.website)?.href,x.id].filter(Boolean).join(' · ')).join(' | '):''
    const evidence=r.candidates.map(x=>refs(x).map(s=>x.id+' '+s.title+' '+s.href.href).join(' | ')).filter(Boolean).join(' | ')
    const result=r.alias?copy[r.status]+' · '+aliasText(r.alias):copy[r.status]
    csv.push([i+1,items[i],result,c?.name,url(c?.website)?.href,c?.summary,c?.status,c?.teamSize,c?(c.ai?copy.ai:copy.unknown):'',c?.checked,evidence,c?gaps(c):note(r),options,revision])
  })
  saveCsv(csv,'Global-Startup-'+report.checked)
}
function saveCsv(csv,filename){
  download(new Blob(['\ufeff',csv.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),filename+'.csv')
}
function download(blob,filename){
  const a=node('a')
  a.href=URL.createObjectURL(blob)
  a.download=filename
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

// One field list keeps the on-page comparison and selected-only export in sync.
const fields=[
  ['site',c=>url(c.website)?.href,c=>{const site=url(c.website);return site&&link(site,site.hostname)}],
  ['id',c=>c.id],['batch',cohorts],['status',c=>c.status],['team',c=>c.teamSize],
  ['business',c=>c.summary],['aiField',c=>c.ai?copy.ai:copy.unknown],
  ['refs',c=>refs(c).map(s=>s.title+' '+s.href.href).join(' | '),c=>sourceLinks(c,true)],
  ['checked',c=>c.checked],['gaps',gaps,c=>gaps(c)||copy.noGaps]
]
$('shortlist-download').onclick=()=>{
  if(!report||picks.size<2)return
  const csv=[[copy.name,...fields.map(([key])=>copy[key]),copy.revision]]
  for(const c of picks.values())csv.push([c.name,...fields.map(([,get])=>get(c)),report.revision])
  saveCsv(csv,'Global-Startup-shortlist-'+report.checked)
}
function jump(target,heading){
  $(heading).focus({preventScroll:true})
  $(target).scrollIntoView({block:'start'})
}
function back(){jump('results','result-title')}
$('shortlist-back').onclick=back
$('shortlist-view').onclick=()=>jump('shortlist','shortlist-title')
$('shortlist-clear').onclick=()=>{picks.clear();selectionChanged();back()}
function removeButton(c){
  const button=node('button',copy.remove)
  button.type='button'
  button.dataset.remove=c.id
  button.setAttribute('aria-label',copy.remove+' · '+identity(c))
  button.onclick=()=>{
    picks.delete(c.id)
    selectionChanged()
    if(!picks.size)back()
    else $('shortlist-title').focus()
  }
  return button
}
function selectionChanged(){
  consentVersion++
  $('shortlist-consent').checked=false
  gapsOnly=false
  previewFailed=false
  renderSelection()
}
function reviewPriority(companies){
  const checks=[
    ['site','conflict',({ambiguous})=>ambiguous],
    ['refs','noSource'],['site','noSite'],
    ['status','oldStatus',({c})=>['Inactive','Acquired','Public listing recorded'].includes(c.status)],
    ['business','filingOnly',({filingOnly})=>filingOnly],
    ['business','noBusiness'],['status','noStatus'],['checked','noDate'],
    ['team','noTeam'],['batch','noBatch'],['aiField','noAI']
  ]
  for(const [field,task,test] of checks){
    const column=companies.findIndex(test||(({missing})=>missing.includes(field)))
    if(column!==-1)return {field,task,column}
  }
  return {field:'refs',task:'verifyAgain',column:0}
}
function comparisonView(onlyGaps){
  gapsOnly=onlyGaps
  $('review-all').setAttribute('aria-pressed',String(!onlyGaps))
  $('review-gaps').setAttribute('aria-pressed',String(onlyGaps))
  for(const row of $('shortlist-table').tBodies[0].rows){
    row.hidden=onlyGaps&&row.dataset.field!=='refs'&&!row.hasAttribute('data-gap')
  }
  $('shortlist-scroll').scrollTop=0
}
$('review-all').onclick=()=>comparisonView(false)
$('review-gaps').onclick=()=>comparisonView(true)
function renderReview(companies){
  const table=$('shortlist-table')
  const count=table.querySelectorAll('[data-gap]').length
  $('review-count').textContent=copy.gapCount(count)
  const days=new Set(companies.map(({c})=>c.checked?.trim()).filter(Boolean))
  if(days.size>1)$('review-count').append(' · '+copy.mixedDates)
  $('review-gaps').disabled=!count
  comparisonView(gapsOnly&&count>0)
  const {field,task,column}=reviewPriority(companies)
  const {c,ambiguous}=companies[column]
  const company=ambiguous?c.name+' · '+c.id:c.name
  $('review-task').textContent=company+' · '+(task==='oldStatus'?c.status+' · ':'')+copy[task]
  const row=table.querySelector('[data-field="'+field+'"]')
  const target=row.cells[column+1]
  $('review-locate').onclick=()=>{
    if(row.hidden)comparisonView(false)
    const scroll=$('shortlist-scroll')
    const cell=target.getBoundingClientRect(),box=scroll.getBoundingClientRect()
    scroll.scrollBy(cell.left-box.left-row.cells[0].offsetWidth-1,cell.top-box.top-table.tHead.offsetHeight-1)
    target.tabIndex=-1
    target.focus({preventScroll:true})
    scroll.scrollIntoView({block:'center'})
    if(scroll.scrollHeight===scroll.clientHeight)target.scrollIntoView({block:'center',inline:'nearest'})
  }
}
function renderSelection(){
  const count=picks.size
  for(const button of $('rows').querySelectorAll('[data-pick]')){
    const selected=picks.has(button.dataset.pick)
    button.setAttribute('aria-pressed',String(selected))
    button.disabled=!selected&&count===4
    button.textContent=selected?copy.remove:copy.pick
    button.setAttribute('aria-label',button.textContent+' · '+button.dataset.identity)
    button.closest('article').classList.toggle('selected',selected)
  }
  $('shortlist-count').textContent=copy.selected+' '+count+' / 4'+(count===4?' · '+copy.full:'')
  $('shortlist-view').disabled=!count
  $('shortlist').hidden=!count
  $('shortlist-download').hidden=count<2
  $('shortlist-scroll').hidden=count<2
  $('comparison-review').hidden=count<2
  $('review-task').replaceChildren()
  $('review-count').replaceChildren()
  $('review-locate').onclick=null
  $('shortlist-preview').hidden=count!==3
  updateConsent()
  const single=$('shortlist-single'),table=$('shortlist-table')
  single.replaceChildren()
  table.replaceChildren()
  $('shortlist-tip').replaceChildren()
  if(!count)return
  if(count===1){
    $('shortlist-tip').textContent=copy.pickMore
    const [c]=picks.values()
    single.append(node('strong',identity(c)),removeButton(c))
    return
  }
  $('shortlist-tip').append(copy.evidence,' ',node('span',copy.scroll,'scroll-tip'))
  const heading=table.createTHead().insertRow()
  heading.append(node('th',copy.name))
  const names=[...picks.values()].map(c=>c.name.toLowerCase())
  const companies=[...picks.values()].map((c,i)=>{
    const records=refs(c)
    const sameName=names.indexOf(names[i])!==names.lastIndexOf(names[i])
    const ambiguous=sameName||report.rows.some(row=>row.status==='ambiguous'&&row.candidates.includes(c))
    return {c,ambiguous,missing:gapKeys(c,records),filingOnly:hasOnlyFilings(records)}
  })
  for(const {c,ambiguous} of companies){
    const th=node('th')
    th.scope='col'
    th.append(node('strong',c.name))
    if(ambiguous)th.append(node('small',c.id))
    th.append(removeButton(c))
    heading.append(th)
  }
  const body=table.createTBody()
  for(const [key,get,display=get] of fields){
    const row=body.insertRow(),label=node('th',copy[key])
    label.scope='row'
    row.dataset.field=key
    row.append(label)
    if(key!=='gaps'&&key!=='id'){
      const available=companies.filter(({missing})=>!missing.includes(key)).length
      if(available<count)row.dataset.gap=''
      const tally=node('small',available+' / '+count,'coverage')
      tally.setAttribute('aria-label',copy.coverage+' '+tally.textContent)
      label.append(tally)
    }
    for(const {c,missing,filingOnly} of companies){
      const value=display(c),cell=row.insertCell()
      if(missing.includes(key)){
        cell.className='unavailable'
        cell.textContent=key==='aiField'?copy.unknown:copy.noData
      }else cell.append(value)
      if(key==='aiField')cell.append(node('small',c.ai?copy.aiCheck:copy.aiNote))
      if(key==='business'&&filingOnly){
        cell.textContent=copy.filingOnly
        if(c.summary?.trim())cell.append(node('small',c.summary))
      }
    }
  }
  renderReview(companies)
}
function updateConsent(){
  const button=$('shortlist-brief')
  button.disabled=opening||picks.size!==3||!$('shortlist-consent').checked
  button.textContent=opening?copy.opening:copy.previewPicks
  $('shortlist-error').textContent=previewFailed?copy.previewFailed:''
}
$('shortlist-consent').onchange=()=>{consentVersion++;previewFailed=false;updateConsent()}
$('shortlist-brief').onclick=async()=>{
  if(!report||opening||picks.size!==3||!$('shortlist-consent').checked)return
  const selected=[...picks.values()],version=consentVersion
  opening=true
  updateConsent()
  try{
    const {preview}=await import('./shortlist.js')
    // A user may have changed the list or revoked consent while the module loaded.
    if(version!==consentVersion||!$('shortlist-consent').checked)return
    await preview(selected,english,report)
    $('shortlist-consent').checked=false
  }catch{
    if(version===consentVersion&&$('shortlist-consent').checked){
      previewFailed=true
      $('shortlist-consent').checked=false
    }
  }finally{opening=false;updateConsent()}
}

$('match-form').onsubmit=async event=>{
  event.preventDefault()
  const items=entries()
  if(busy||reading||!items.length||validation(items))return
  if(baseline&&JSON.stringify(items)!==JSON.stringify(baseline.items)){reset();return}
  reset(true)
  busy=true
  controls()
  try{
    const response=await fetch('/venturescope/api/match',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',redirect:'error',credentials:'omit',body:JSON.stringify({items}),signal:AbortSignal.timeout(22000)})
    if(!response.ok){error=response.status===429?'rate':response.status===413?'large':'failed';return}
    const data=await response.json()
    if(!Array.isArray(data.rows)||items.length!==data.rows.length||!data.revision||!data.checked||
      data.rows.some(r=>!states.includes(r.status)||!Array.isArray(r.candidates)||
        (r.status==='matched'?r.candidates.length!==1:r.status==='ambiguous'?r.candidates.length<2||r.candidates.length>5:r.candidates.length!==0)||
        r.candidates.some(c=>typeof c?.name!=='string'||!c.name.trim()||typeof c.id!=='string'||!c.id.trim()||!Array.isArray(c.links))))throw Error()
    report={...data,items}
    if(baseline)deltas=fileModule.diffList(baseline,report)
    render()
    $('result-title').focus({preventScroll:true})
    if(matchMedia('(max-width:800px)').matches)$('results').scrollIntoView({block:'start'})
  }catch{reset(true);error='failed'}
  finally{busy=false;controls()}
}
language()
