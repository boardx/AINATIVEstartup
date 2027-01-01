import test from 'node:test'
import assert from 'node:assert/strict'
import {directoryIndex,findDirectory,directoryDetail,directoryPanel} from '../public/gtm/directory.js'
import {comparePinned} from '../public/gtm/radar.js'
import {evaluate,example} from '../public/gtm/engine.js'

const now=Math.floor(Date.now()/1000),url='https://www.ycombinator.com/companies/sim-co'
const row=['a','Sim','https://sim.example',1,1,['产品标签 · Market Research','YC 批次 · Summer 2025'],false]
const speed=['b','SIM','',1,2,['Speedrun 赛道 · Healthcare','Speedrun 批次 · SR003'],false]
const index=rows=>directoryIndex({revision:'v',rows},2026)
const scan=index([row,row,speed])
const entry=scan.records[0]
const yc={feed:'yc',checked:now-3600,status:'current',card:{url,ai:true,id:'a',name:'Sim',site:'https://sim.example',pending:false,key:'181',fields:[
 ['业务','产品标签','Market Research','目录记录'],['现状','YC 批次','Summer 2025','目录记录'],['收入','项目页披露（待核）','$10M ARR','公司自报线索']
]}}
const item=(sources,opt={})=>directoryDetail(entry,{revision:'v',id:'a',sources,...opt},'v',now)
test('explicit directory search identifies different companies, exact name rank, local bilingual discovery',()=>{
 assert.equal(scan.records.length,2)
 assert.deepEqual(findDirectory(scan,'sim').map(x=>x.id).sort(),['a','b'])
 assert.equal(findDirectory(scan,'市场调研')[0].name,'Sim')
 assert.equal(findDirectory(scan,'sim.example')[0].name,'Sim')
 assert.equal(findDirectory(scan,'HEALTHCARE')[0].id,'b')
 assert.equal(findDirectory(scan,'').length,0)
})
test('pending, inactive, conflicting, non AI, future and speculative records do not surface',()=>{
 for(const r of [{0:'new-other'},{3:0},{4:16},{5:['YC 批次 · Fall 2028']},{6:true},{5:[...row[5],'YC 状态 · 非活跃']}])
   assert.equal(index([Object.assign([...row],r)]).records.length,0)
 assert.equal(index([row,Object.assign([...row],{1:'Other'})]).records.length,0)
})
test('one current primary source required for ID, name, revision and date; secondary is not a substitute',()=>{
 for(const change of [{id:'b'},{name:'Another'},{pending:true},{ai:false},{url:'https://bad.example/sim'},{fields:[]},{fields:[['现状','YC 状态','非活跃','目录记录']]}])
   assert.equal(item([{...yc,card:{...yc.card,...change}}]),null)
 for(const x of [{status:'stale'},{status:'failed'},{checked:now+1},{checked:now-25*3600}])assert.equal(item([{...yc,...x}]),null)
 assert.equal(item([yc],{id:'b'}),null)
 assert.equal(item([yc],{revision:'z'}),null)
 assert.equal(item([{...yc,card:{...yc.card,fields:[]}},{...yc,feed:'profile',checked:now}]),null)
})
test('baseline remains tied to one date and source while ambiguous financial fields and mismatched secondary evidence stay out',()=>{
 const portfolio={feed:'portfolio',card:{...yc.card,url:'https://a16z.com/portfolio/'},status:'failed',checked:now}
 const r=item([yc,portfolio,{...yc,feed:'profile',card:{...yc.card,key:'182'}},{...yc,feed:'funding',card:{...yc.card,site:'https://other.example'}}])
 assert.equal(r.sources.length,1)
 assert.equal(r.candidate.source,url)
 assert.equal(r.candidate.observed,new Date(yc.checked*1000).toISOString().slice(0,10))
 assert.equal(r.candidate.group,'YC Summer 2025')
 assert.ok(r.missing.includes('收入'))
 assert.doesNotMatch(JSON.stringify(r),/10M ARR/)
 const html=directoryPanel({results:[entry],loaded:new Map([['a',r]]),limit:8,index:scan},[],[])
 assert.match(html,/待补证/)
 assert.match(html,/加入对比/)
})
test('same name different directory IDs remain distinct and structured rows do not compare to free-text baselines',()=>{
 const a=item([yc]).candidate
 const b={...a,slug:'b',source:'https://speedrun.a16z.com/companies/sim'}
 const e=evaluate({...example,competitors:[a,b]})[81]
 assert.match(e.detail,/同名公司/)
 const [p]=comparePinned([a],[{name:a.name,slug:'a',source:a.source,checked:'2027-01-01',summary:'Different format'}],'2027-01-01')
 assert.equal(p.changed,false)
})

test('evidence suggests distinct conditional experiments and the results message stays inline',async ()=>{
 const {nextTest}=await import('../public/gtm/directory.js')
 const cases=['Market Research','Developer Tools、Search','Sales']
 const words=cases.map(value=>nextTest([{fields:[['业务','产品标签',value]]}]).experiment)
 assert.match(words[0],/访谈/)
 assert.match(words[1],/出处/)
 assert.match(words[2],/预算/)
 assert.equal(new Set(words).size,3)
 const html=directoryPanel({results:[entry],loaded:new Map([['a',item([yc])]]),limit:8,index:scan},[],[])
 assert.match(html,/aria-live="polite"/)
 assert.doesNotMatch(html,/role="status"/)
})
