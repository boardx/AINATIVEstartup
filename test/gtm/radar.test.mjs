import test from 'node:test'
import assert from 'node:assert/strict'
import {radar,radarView,comparePinned} from '../../public/gtm/radar.js'
import {matches,publicProfile,confirmCloud,cloudAgent,profileView} from '../../public/gtm/workspace.js'
import {example} from '../../public/gtm/engine.js'

const now=1800000000,previousChecked=now-86400
const src={feed:'yc',checked:now,previousChecked,status:'current',total:1,shown:1,truncated:false,compared:10}
const m={s:{...example,keywords:'采购、客户运营'},watch:[{id:'s1',name:'虚构团队'}]}
const url='https://www.ycombinator.com/companies/s1'
const change={feed:'yc',checked:now,previousChecked,name:'虚构团队',id:'s1',field:'工作场景',category:'业务',source:url,previousSource:url,before:'检索',after:'采购',provenance:'目录记录'}
const digest={status:'ready',sources:[src],changes:[change]}
test('priorities are opt-in and stable across reloads, case review clears the priority',()=>{
 const scan=radar(m,digest,now)
 assert.equal(scan.rows.length,1)
 assert.equal(scan.top,null)
 const on={...m,autoReview:true}
 assert.equal(radar(on,digest,now).top?.name,'虚构团队')
 const priority=scan.rows[0].key
 assert.equal(radar({...m,priority},digest,now).top.id,'s1')
 assert.equal(radar({...on,priority,closed:[priority]},digest,now).top,null)
 assert.equal(radar(on,digest,now+90000).top,null)
 assert.equal(radar(on,{...digest,demo:true},now).rows.length,0)
})
test('future, stale, partial and different-source records are not reported as new decisions',()=>{
 for(const status of ['baseline','stale','pending','failed']){
  assert.equal(radar(m,{...digest,sources:[{...src,status}]},now).rows.length,0)
 }
 for(const patch of [{source:'javascript:void 0'},{previousSource:'data:text/html,a'},{previousChecked:now},{checked:now+1},{feed:'other'},{before:change.after}]){
  assert.equal(radar(m,{...digest,changes:[{...change,...patch}]},now).rows.length,0)
 }
 assert.equal(radar(m,{...digest,changes:[change,change]},now).rows.length,1)
})
test('evidence must identify the same company from an unambiguous newer observation',()=>{
 const p={name:'One',source:'https://example.org/',summary:'原摘要',observed:'2026-12-19'}
 const c={...p,checked:'2026-12-21',summary:'新摘要'}
 const changed=rows=>comparePinned([p],rows,'2026-12-30')[0].changed
 assert(changed([c]))
 for (const rows of [[],[c,c],[{...c,source:'https://different.example/'}],[{...c,checked:'2027-01-01'}],[{...c,checked:p.observed}],[{...c,inactiveListing:true}]])assert(!changed(rows))
})
test('profile projection carries only public fields and no KPIs, experiment data or private evidence',()=>{
 const original={...example,competitors:[{name:'private'}],logs:'secret',apiKey:'none',permissions:true}
 const p=publicProfile(original)
 assert.deepEqual(Object.keys(p).sort(),['alternative','audience','buyer','goal','keywords','pain','product','region','sector','stage'])
 assert(matches(original,p))
 assert(!matches({...original,goal:'activate'},p))
 assert(!JSON.stringify(p).includes('private'))
 const scope={account:'a',profile:{profile:p},agent:{enabled:false,history:[]}}
 assert.equal(confirmCloud('enable',{...m,demo:true},scope,{watch:[]}),null)
 assert.equal(confirmCloud('publish',{...m,demo:true},scope,{watch:[]}),null)
})
test('remote and public data are escaped, scope mismatches hide unrelated account research',()=>{
 const x=radar(m,{...digest,changes:[{...change,after:'<img onerror=1>'}]},now)
 const html=radarView(m,x,{filter:'all',limit:6,pinned:[],agent:''})
 assert(!html.includes('<img'));assert(html.includes('&lt;img'))
 const scope={api:()=>{},account:'a',agent:{enabled:true,history:[{action:'not-mine'}]},profile:{profile:{...publicProfile(m.s),product:'unrelated'}}}
 assert(!cloudAgent(m,scope,x).includes('not-mine'))
 assert(!profileView({...m,history:[]},scope,x).includes('not-mine'))
})


test('private card snapshot must match the current account and the same saved profile version',async()=>{
 const {verifiedConfig}=await import('../../public/gtm/workspace.js')
 const profile={actor:'a',revision:'current',profile:publicProfile(m.s)}
 const old={actor:'a',enabled:true,profileRevision:'previous'}
 const current={...old,profileRevision:'current'}
 assert.equal(verifiedConfig('a',profile,old),null)
 assert.equal(verifiedConfig('b',profile,current),null)
 assert.equal(verifiedConfig('a',{...profile,profile:null},current),null)
 assert.equal(verifiedConfig('a',profile,current),current)
})
