import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {ycCoverageFor,ycCovered} from '../src/yc-coverage.ts'
import {selectedResearch} from '../src/selection.ts'
import {productGroups} from '../src/reviewed-products.ts'
import {domain,nameKey} from '../src/store.ts'
import {sectors} from '../src/types.ts'

const row={
  id:'org-agentmail-to',slug:'org-agentmail-to',name:'AgentMail',website:'https://agentmail.to/',
  summary:'为 AI 智能体提供独立邮箱和邮件接口，支持收件、发件及验证流程。',ai:1,status:'Active',checked:'2026-12-25'
}
const core={kind:'core',label:'精研资料',externalId:row.id,source:'https://v1network.substack.com/p/v1-all-over-the-map'}
const yc={kind:'yc',externalId:'30611',year:2025,batch:'S25',label:'YC · Summer 2025',
  source:'https://www.ycombinator.com/companies/agentmail'}
const prior=[
  'AgentMail','AgentPhone','Airweave','Alai','Asendia AI','Autosana','Bluejay','Bolna AI','Browser Use','Cactus',
  'Circleback','Conveo','Coval','Crustdata','Cua','Distro','EigenPal','Ellipsis','Fazeshift','Knowlify','LedgerUp',
  'Lingo.dev','Magic Hour','Mem0','Momentic','Openmart','Phonely','Promptless','Reducto','Sourcebot','Spur',
  'Unsiloed AI','Upsolve AI'
]
const added2026=[
  'Agentic Fabriq','Agnost AI','Arga Labs','Avoice','Belvedir','Bloomy',
  'Boat','Button Computer','COACH','Captain','Context.dev','Datoric',
  'Decawork','DeepMark','Epsilab','Financial Datasets','GatherHQ','Keyframe Labs',
  'Lantern AI','Lexius','LightSprint','Limnion','Markov','Ontora',
  'OpenVector','Ossus','Overshoot','Panta','Payna','Perfectly',
  'Replicas','Revnu','Sitefire','Sona8','Summer Engine','Superlog'
]
const added2025=[
  'Absurd','Dedalus Labs','Eloquent AI','Flick','Golpo','Helonic',
  'Human Behavior','Hyperspell','Leaping AI','Luminal','Manufact','Mastra',
  'Motives','Orange Slice','Pally','SellRaze','Sim','Slashy',
  'Tegore','The Prompting Company','Uplane','Uplift AI','YouLearn','a0.dev'
]
const names=[...prior,...added2025,...added2026]

test('Only the reviewed YC workflow is presented, with a separate proposed check in each language',()=>{
  assert(ycCovered(row))
  const zh=ycCoverageFor(row,[core,yc],false),en=ycCoverageFor(row,[yc,core],true)
  for(const f of [zh,en]){
    assert.deepEqual([f.source,f.year,f.batch,f.checked,f.sector],[yc.source,2025,'S25','2026-12-26','infra'])
    assert.match(f.ask,/^YC S25 · /)
    assert.equal(f.documentation,undefined)
  }
  assert.match(zh.summary,/API.*独立电子邮箱/)
  assert.match(en.summary,/API.*individual email inboxes/)
  assert.doesNotMatch(zh.summary+en.summary,/验证流程|verification|isolation|隔离/)
  assert.match(zh.ask,/同主题.*？$/)
  assert.match(en.ask,/same subject line.*\?$/)
})

test('Changed identity, status or product claims cannot inherit evidence through a name, slug, site or old alias',()=>{
  for(const patch of [
    {id:'org-agentphone-ai'},{name:'AgentPhone'},{name:'AgentMail LLC'},{slug:'yc-30611'},{slug:null},
    {id:'other',slug:'other',website:'https://other.example/'},
    {id:'other',slug:'other',name:'Unrelated',website:'https://www.agentmail.to/'},
    {website:null},{website:'http://agentmail.to/'},{website:'https://agentmail.to@example.org/'},
    {website:'https://agentmail.to.example.org/'},{website:'https://agentmail.to/?ref=abc'},
    {ai:0},{ai:true},{status:null},{status:'Inactive'},{status:'Unknown'},{status:'Acquired'},
    {summary:null},{summary:'企业服务 · 智能体'},{summary:'已转型。'},{checked:'2026-02-30'},{checked:'2024-12-25'}
  ]){
    const other={...row,...patch}
    assert(ycCovered(other))
    for(const en of [false,true])assert.equal(ycCoverageFor(other,[core,yc],en),undefined)
  }
  assert(!ycCovered({id:'other',slug:null,name:'Other',website:'https://other.example/'}))
})

test('One matching YC enrollment is required and split, duplicated or conflicting sources are rejected',()=>{
  for(const links of [
    [],null,[core],[yc],[core,yc,yc],[core,core,yc],[{...core,externalId:'other'},yc],
    [core,{...yc,year:2026},{...yc,batch:'S26'}],[core,yc,{...yc,source:yc.source+'2'}],
    ...[{externalId:30611},{externalId:'30610'},{source:yc.source+'?ref=abc'},{source:yc.source+'-other'},
      {source:'https://www.ycombinator.com.example.org/companies/agentmail'},
      {batch:'W25'},{label:'YC · Winter 2025'},{kind:'portfolio'},{year:2026}].map(patch=>[core,{...yc,...patch}])
  ])assert.equal(ycCoverageFor(row,links,true),undefined)
})

test('Read-only public snapshot matches all 93 distinct reviewed companies in both languages',
  {skip:!existsSync('exports/directory.sqlite')},t=>{
    const db=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
    t.after(()=>db.close())
    const all=db.prepare(`SELECT p.id,p.slug,p.name,p.website,p.summary,p.status,p.ai,p.links,p.checked
      FROM directory_profiles p JOIN directory_meta m ON p.version=m.version
      WHERE m.id=1 AND m.version=json_extract(m.stats,'$.revision')`).all()
    const reviewed=all.filter(ycCovered)
    assert.deepEqual([prior.length,added2025.length,added2026.length],[33,24,36])
    assert.deepEqual(reviewed.map(p=>p.name).sort(),[...names].sort())
    for(const key of ['id','name','website'])assert.equal(new Set(reviewed.map(p=>p[key])).size,names.length)
    assert.equal(new Set(reviewed.map(p=>nameKey(p.name))).size,names.length)
    assert.equal(new Set(reviewed.map(p=>domain(p.website))).size,names.length)
    const products=productGroups.flatMap(g=>g.companies)
    for(const name of ['Alex','Toma','Asteroid','Arini','CodeWisp','DeepReach','Hardware Intelligence','PerfectBit']){
      for(const p of all.filter(p=>p.name===name))assert.equal(ycCoverageFor(p,JSON.parse(p.links),false),undefined)
    }
    for(const en of [false,true]){
      const results=reviewed.map(p=>{
        const links=JSON.parse(p.links),entry=links.find(l=>l.kind==='yc')
        const f=ycCoverageFor(p,links,en)
        assert(f,p.name)
        assert.deepEqual([p.status,p.ai,f.source,f.year,f.batch],['Active',1,entry.source,entry.year,entry.batch])
        assert.match(f.source,/^https:\/\/www\.ycombinator\.com\/companies\/[a-z0-9-]+$/)
        assert.match(f.batch,/^[WPSF]2[456]$/)
        assert.equal(f.year,2000+Number(f.batch.slice(1)))
        if(added2025.includes(p.name))assert.equal(f.year,2025)
        if(added2026.includes(p.name))assert.equal(f.year,2026)
        assert(!products.some(q=>q.id===p.id||nameKey(q.name)===nameKey(p.name)||q.host===domain(p.website)||q.profile===f.source))
        assert.ok(sectors.includes(f.sector))
        assert.ok(f.summary.length<=160&&f.ask.length<=160)
        assert.ok(f.ask.startsWith('YC '+f.batch+' · '))
        assert.ok(!/[<>$%]|https?:|www\.|funding|guarantee|营收|融资/i.test(f.summary+f.ask))
        assert.match(f.ask,en?/\?$/:/？$/)
        if(en)assert.doesNotMatch(f.summary+f.ask,/\p{Script=Han}/u)
        else assert.match(f.summary,/\p{Script=Han}/u)
        return f
      })
      for(const key of ['source','summary','ask'])assert.equal(new Set(results.map(f=>f[key])).size,names.length)
    }
  })

test('New 2025 and 2026 profiles reject swapped source details, changed descriptions and stale identities',
  {skip:!existsSync('exports/directory.sqlite')},t=>{
    const sqlite=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
    t.after(()=>sqlite.close())
    const rows=sqlite.prepare('SELECT * FROM directory_profiles WHERE version=(SELECT version FROM directory_meta WHERE id=1)').all()
    const added=rows.filter(r=>added2025.includes(r.name)||added2026.includes(r.name))
    assert.equal(added.length,60)
    const entries=added.map(p=>JSON.parse(p.links).find(l=>l.kind==='yc'))
    assert.equal(new Set(entries.map(e=>e.externalId)).size,60)
    for(const [i,p] of added.entries()){
      const j=(i+1)%added.length,links=JSON.parse(p.links)
      for(const en of [false,true]){
        for(const field of ['name','website','summary','id','slug']){
          const wrong={...p,[field]:added[j][field]}
          assert(ycCovered(wrong))
          assert.equal(ycCoverageFor(wrong,links,en),undefined,p.name+' '+field)
        }
        for(const field of ['externalId','source']){
          const changed=links.map(l=>l.kind==='yc'?{...l,[field]:entries[j][field]}:l)
          assert.equal(ycCoverageFor(p,changed,en),undefined,p.name+' '+field)
        }
        assert.equal(ycCoverageFor({...p,status:'Unknown'},links,en),undefined)
        assert.equal(ycCoverageFor({...p,ai:0},links,en),undefined)
      }
    }
  })

test('Manual selection preserves YC identity and language with two independent pairs of controls',
  {skip:!existsSync('exports/directory.sqlite')},async t=>{
    const sqlite=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
    t.after(()=>sqlite.close())
    const db={prepare(sql){
      const statement=sqlite.prepare(sql)
      return {bind:(...args)=>({all:async()=>({results:statement.all(...args)})})}
    }}
    const {version:revision}=sqlite.prepare('SELECT version FROM directory_meta WHERE id=1').get()
    const rows=sqlite.prepare('SELECT * FROM directory_profiles WHERE version=? AND ai=1 AND (kinds & 1)=1').all(revision).filter(ycCovered)
    assert.equal(rows.length,names.length)
    const controls=[['yc-30243','yc-30685'],['codeant-ai','coderabbit']]
    for(const p of rows)for(const en of [false,true])for(const pair of controls){
      const expected=ycCoverageFor(p,JSON.parse(p.links),en)
      const ids=[pair[0],p.id,pair[1]]
      const question=en?'Which suppliers fit our workflow?':'哪些供应商符合我们的工作流程？'
      const data=await selectedResearch(db,question,en,{revision,ids})
      assert.deepEqual(data?.matches.map(m=>m.company.slug),ids)
      const {company,reason}=data.matches[1]
      assert.deepEqual([company.name,company.summary,company.source],[p.name,expected.summary,expected.source])
      assert.equal(company.documentation,undefined)
      assert.equal(company.cohorts[0].proof,null)
      assert(reason.includes(expected.ask))
      if(en)assert.doesNotMatch(JSON.stringify(data),/\p{Script=Han}/u)
    }
  })
