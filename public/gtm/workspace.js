import {esc as h,reference} from './radar.js'

const asDay=n=>Number.isSafeInteger(n)&&n>0&&n<253402300800?new Date(n*1000).toISOString().slice(0,10):'日期待核'
export function verifiedConfig(actor,profile,config){
 if(!actor||config?.actor!==actor||profile?.actor!==actor||typeof config.enabled!=='boolean')return null
 if(config.enabled&&(!profile.profile||!profile.revision||config.profileRevision!==profile.revision))return null
 return config
}
const fields={product:'产品',audience:'用户',pain:'要解决的任务',buyer:'预算人岗位',alternative:'当前替代方案',goal:'本期目标',sector:'行业',region:'目标市场',stage:'业务阶段',keywords:'情报关键词'}
const goals={sell:'试用转付款',reach:'找到首批客户',activate:'完成首次任务',retain:'复用与续费'}
export const publicProfile=s=>Object.fromEntries(Object.keys(fields).map(k=>[k,typeof s[k]==='string'?s[k].trim():'']))
export const matches=(s,remote)=>!!remote&&JSON.stringify(publicProfile(s))===JSON.stringify(publicProfile(remote))
const b=(op,title,cls='quiet')=>`<button type="button" data-do="${op}" class="${cls}">${title}</button>`
export function profileList(p){
 return `<dl class="profile-list">${Object.entries(fields).map(([key,label])=>`<dt>${label}</dt><dd>${h((key==='goal'?goals[p[key]]:p[key])||'待补充')}</dd>`).join('')}</dl>`
}
export function cloudAgent(m,c,r){
 if(!c.account||!c.profile?.profile||m.demo||!matches(m.s,c.profile.profile))
    return `<aside><h3>每日研究 Agent</h3><p>${c.agent?.enabled?'账户中有另一份画像正在监测，本项目未接入。':'保存企业画像后，可单独授权云端每天核对关键词与关注公司。'}</p>${c.agent?.enabled?b('disable','停止并删除记录'):b('tab-6','管理企业画像')}</aside>`
 if(!c.agent)return `<aside><h3>每日研究 Agent</h3><p>${c.busy?'读取中…':'未能核对自动研究状态。'}</p>${b('sync','重新读取')}</aside>`
 const a=c.agent,w=a.watch||[],changed=w.slice().sort().join('|')!==r.watch.map(x=>x.id).sort().join('|')
 return `<aside><div class="row split"><h3>每日研究 Agent</h3><small class="${a.enabled?'ok':'info'}">${a.enabled?'云端已授权':'未启用'}</small></div>
 <p>${a.enabled?'每天按 UTC 核对来源并复查上次建议，保留最近 7 张研究卡。':'只在授权后生成内部研究卡，关闭浏览器后仍能运行。不发消息、不改报价。'}</p>
 ${a.enabled?`<p>云端关注 ${w.length} 家 · ${h(m.s.keywords||'无关键词')}</p>${changed?'<p class="todo">本机关注与云端不同，更新授权后生效。</p>':''}
 <div class="row">${changed?b('enable','更新监测范围'):''}${b('disable','停止并删除记录')}</div>`:b('enable','设定每日研究','primary')}
 ${a.enabled&&!a.history?.length?'<p>等待首次任务完成。尚无执行凭据。</p>':''}
 ${(a.history||[]).map((x,i)=>`<details ${i?'':'open'}><summary>${h(x.day)} · ${h(({change:'核查变化',watch:'持续观察',unknown:'缺少证据'})[x.state]||'待核')}</summary>
  ${x.checked?`<small>来源核对日（UTC） · ${x.previousChecked?asDay(x.previousChecked)+' → ':''}${asDay(x.checked)}</small><br>`:''}
  ${x.name?`<strong>${h(x.name)} · ${h(x.field)}</strong>`:''}
  ${x.before&&x.after?`<p>${h(x.before)} → ${h(x.after)}</p>`:''}
  <p>${h(x.action)}</p><small>复核　${h(x.review)}</small><div>${reference(x.previousSource,'上期来源')}${reference(x.source,'本期来源')}</div></details>`).join('')}</aside>`
}
export function profileView(m,c,r){
 const p=c.profile,exists=!!p?.profile,same=!m.demo&&matches(m.s,p?.profile)
 const msg=!c.api?'离线预览没有连接账户服务。':!c.account?'登录后可选择跨设备复用企业画像。':c.busy?'正在读取账户状态…':!p?'画像暂时不可用，未改动本机记录。':exists?'已保存 · '+String(p.updated).slice(0,10)+' UTC':'此账户尚未保存企业画像。'
 return `<div class="layout"><div><section>
 <div class="row split"><h2>${m.demo?'示例企业画像':'企业画像'}</h2>${b('edit','编辑画像')}</div>
 <p>用同一份业务背景创建诊断、设计实验和选择情报。开始下期时只需更新本期数据。</p>
 ${profileList(m.s)}
 <div class="row">${m.demo?b('new','创建我的画像','primary'):b('tab-0','查看本周行动','primary')}${b('save',m.saved?'删除本机记录':'保存到本机')}</div>
 <p>${m.saved?'已在此浏览器保存。':'未在本机保存，刷新将丢失未保存的改动。'} 经营数字、实验记录、私人备注和复盘仅保留在当前设备。</p>
 </section>
 <section><h3>每周复盘</h3>${m.history.map(e=>`<article><small>${h(e.date)} · 已完成 ${h(e.done)} 项</small><p>${h(e.title)}</p><b>${h(e.log||'无记录')}</b></article>`).join('')||'<p>开始下期后，可在这里查看之前的判断及结果。</p>'}${b('next','归档并开始下期')}</section></div>
 <div><aside><div class="row split"><h3>账户中的画像</h3>${c.account?b('sync','刷新'):''}</div><p>${h(msg)}</p>
 ${exists?`<p>${h(p.profile.product)} · ${h(same?'与本机一致':'与本机不同')}</p>
 ${same?'':`<details><summary>先核对账户内容</summary>${profileList(p.profile)}</details>${b('restore','载入账户画像')}`}`:''}
 <div class="row actions">${!c.account&&c.api?b('sign','登录账户'):''}
 ${p&&!m.demo&&!same?b('publish',exists?'用本机画像更新账户':'保存到此账户','primary'):''}
 ${exists?b('erase','删除账户画像'):''}</div><p>每次上传前单独确认。保存画像不会自动启用每日研究。</p></aside>
 ${cloudAgent(m,c,r)}</div></div>`
}
export function confirmCloud(op,m,c,r){
 const has=!!c.profile?.profile
 const revoke='将停用此画像的云端自动研究，并删除相关研究卡。此浏览器的经营数字不变。'
 if(op==='publish'&&c.profile&&!m.demo)return {title:has?'确认替换账户画像':'确认保存到账户',body:`<p>只同步以下公开描述。请勿填写联系方式、凭据或未公开的客户信息。</p>${profileList(m.s)}${has?`<p class="risk">${revoke}</p>`:''}
 <p>经营数字、实验记录和报价草稿不会上传。</p>`,submit:'确认保存画像'}
 if(op==='erase'&&has)return {title:'删除账户画像',body:`<p>删除「${h(c.profile.profile.product)}」的云端画像。${revoke}</p>`,submit:'删除云端画像'}
 if(op==='disable'&&c.agent?.enabled)return {title:'停止自动研究',body:'<p>删除此账户的监测范围和历史研究卡。保留企业画像。</p>',submit:'确认停止并删除'}
 if(op==='enable'&&c.agent&&has&&!m.demo&&matches(m.s,c.profile.profile))return {title:'确认每日研究范围',body:`<p>每天在 Cloudflare 对比已核对的公开来源，按当前画像整理内部研究卡并复查上期建议。最多保留最近 7 张，随时可停止。</p>
 <div class="paper">关键词　${h(m.s.keywords||'未设置')}\n关注公司　${h(r.watch.map(w=>w.name).join('、')||'未设置')}</div>
 <p>只上传上述关注公司的公开目录编号。关键词最多匹配 12 个，单独的 AI、B2B 和 SaaS 不参与匹配。不会上传实验数据或向外联络，不会自动购买、改价或投放。${c.agent.enabled?'更新后原研究记录将清空。':''}</p>`,submit:'授权每日研究'}
 return null
}
export function weekly(m,r,lab,preview,cloud){
 const owned=!m.demo&&matches(m.s,cloud.profile?.profile)&&cloud.agent?.enabled
 const history=owned?cloud.agent.history?.[0]:null
 const signal=r.top
 const signalStatus=signal?(preview.blocked||lab.active?'稍后核查':'优先核查'):''
 const mode=preview.lane==='hold'?'交付优先':lab.due?'本期到期':lab.active?'实验进行中':preview.blocked?'先核对输入':'可开始实验'
 const act=lab.due?'复核实验':lab.active?'查看实验':'设计实验'
 const task=lab.active?lab.due?'核对结果与停止条件':'按预设条件观察':lab.decision||preview.artifact||'完善经营数据'
 return `<div class="loopstrip">
 <button type="button" data-do="tab-4"><small>市场情报　${r.demo?'演练':owned?'已授权':'公开来源'}${signalStatus?' · '+signalStatus:''}</small><strong>${h(signal?signal.name+' · '+signal.field:history?.day?history.day+' · 云端研究卡':r.current?'本案相关 '+r.rows.filter(x=>x.rank>0).length+' 条':'等待可比资料')}</strong></button>
 <button type="button" data-do="tab-5"><small>${mode}　·　${act}</small><strong>${h(task)}</strong></button>
 <button type="button" data-do="tab-6"><small>企业画像　·　${m.demo?'虚构':matches(m.s,cloud.profile?.profile)?'已同步':m.saved?'已保存在本机':'未同步'}</small><strong>${h(m.s.audience)}</strong></button>
 </div>`
}
