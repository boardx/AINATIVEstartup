import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {briefRoute,pump,research} from '../src/briefs.ts'
import {cases} from '../src/acquisition.ts'

const question='YC 2025年为财务团队做发票处理，谁值得对比？'
const base='https://www.ycombinator.com/companies/'
const session=(db)=>{
  const DB={prepare(sql,...args){
    const s=db.prepare(sql)
    return {bind:(...values)=>DB.prepare(sql,...values),first:async()=>s.get(...args),
      all:async()=>({results:s.all(...args)}),run:async()=>({meta:s.run(...args)})}
  }}
  return DB
}
function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const f of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+f,'utf8'))
  db.exec("INSERT INTO directory_meta VALUES(1,'active','{}')")
  let n=0
  function add(name,patch={}){
    n++
    const row={version:'active',id:'yc-'+n,name,website:'https://firm'+n+'.example',ai:1,slug:null,
      summary:'财务 · 发票处理',aiBasis:'YC · tag:AI',status:'Active',checked:'2026-12-25',
      links:[{kind:'yc',year:2025,batch:'S25',source:base+name}],...patch}
    db.prepare(`INSERT INTO directory_profiles
      (version,id,name,slug,website,summary,ai,aiBasis,status,checked,links,kinds,priority,stamp,tags,search)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,1,0,1,'[]','')`).run(row.version,row.id,row.name,row.slug,row.website,
        row.summary,row.ai,row.aiBasis,row.status,row.checked,JSON.stringify(row.links))
  }
  const DB=session(db)
  async function preview(q=question){
    const url='https://global-startup.org',path='/api/briefs/preview'
    const req=new Request(url+path,{headers:{Origin:url},method:'POST'})
    const pending=[]
    const res=await briefRoute(req,{DB},{waitUntil:p=>pending.push(p)},path,{role:'product',buyer:'owner',question:q,days:30,volume:5})
    await Promise.all(pending)
    return {status:res.status,data:await res.json()}
  }
  return {DB,add,preview,db}
}
test('YC previews require three distinct active AI companies, direct official sources and one matching task and cohort',async t=>{
  const {add,preview,db}=fixture(t)
  add('Alpha')
  add('Beta',{aiBasis:'YC · product-keyword'})
  for(const [n,patch] of [
    {slug:'old-company'},{summary:'技术财务管理'},{summary:'没有发票处理'},{summary:'发票处理已停止服务'},
    {status:'Inactive'},{status:null},{status:'Acquired'},{version:'hidden'},{ai:0},{aiBasis:'YC · tag:fintech'},
    {aiBasis:'cohort'},{aiBasis:'历史档案'},{website:'http://insecure.example'},
    {website:'https://firm1.example'},{name:'Alpha'},
    {links:[{kind:'yc',year:2025,batch:'S25',source:base+'Alpha/'}]},
    {links:[{kind:'yc',year:2025,batch:'S25',source:base+'x/jobs'}]},
    {links:[{kind:'yc',year:2025,batch:'S25',source:'https://www.ycombinator.com.fake.example/companies/x'}]},
    {links:[{kind:'yc',year:2024,batch:'W24',source:base+'y'},{kind:'portfolio',year:2025,batch:'S25',source:base+'z'}]},
    {links:[{kind:'yc',year:2025,batch:'S24',source:base+'x'}]}
  ].entries())add('Bad'+n,patch)
  assert.equal((await preview()).status,422)
  assert.equal(db.prepare('SELECT coalesce(sum(previews),0) n FROM acquisition_daily').get().n,0)
  add('Gamma',{links:[{kind:'yc',year:2025,batch:'W25',source:base+'Gamma'}]})
  const result=await preview()
  assert.equal(result.status,200)
  assert.deepEqual(result.data.examples.map(c=>c.name).sort(),['Alpha','Beta','Gamma'])
  for(const e of result.data.examples){
    assert.equal(e.source,base+e.name)
    assert.match(e.reason,/YC [SW]25/)
  }
  for(const q of ['YC S25 的发票处理工具怎么选','YC 2025 年发票处理和对账','YC 2025 财务领域有哪些公司',
    'YC 2025 年有哪些做代码审查的','YC 2024 年发票处理工具','YC 2026 年合同审查','YC 欧洲发票处理公司有哪些',
    'YC 2025 年除去 S25 的发票处理公司','YC 2025 年发票处理公司估值']){
    assert.equal((await preview(q)).status,422,q)
  }
  assert.equal(db.prepare('SELECT count(*) n FROM agent_briefs').get().n,0)
  assert.equal(db.prepare('SELECT count(*) n FROM billing_orders').get().n,0)
})
test('A simulated paid job can reorder only the three cited preview companies',async t=>{
  const {db,DB,add,preview}=fixture(t)
  for(const name of ['Alpha','Beta','Gamma','Delta'])add(name)
  const {data}=await preview()
  const config={mode:'test',account:'acct_fixture',team:'price_team',studio:'price_studio',
    webhook:['whsec','localfixture'].join('_'),portal:'bpc_fixture',
    links:{team:{id:'plink_team',url:'https://buy.stripe.com/team'},
      studio:{id:'plink_studio',url:'https://buy.stripe.com/studio'},portal:'https://billing.stripe.com/p/login/test'}}
  db.exec(`INSERT INTO accounts (id,username) VALUES ('buyer','buyer');
    INSERT INTO billing_customers(scope,account_id,customer) VALUES ('acct_fixture/test','buyer','cus_fixture');
    INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,session,subscription,status,paid_until)
      VALUES('order','acct_fixture/test','buyer','team','price_team','http://localhost','fixture','cs_fixture','sub_fixture','active',unixepoch()+3600);`)
  db.prepare(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,source,qualified,plan,usd,status)
    VALUES('brief','acct_fixture/test','buyer','order',?,'product','owner',30,5,'direct',1,'team',199,'queued')`).run(question)
  const AI={run:async()=>({response:{position:'先让财务人员核对公司发票申请',workflow:'以人工复核为准再确认异常申请',
    experiment:'用两周时间对照 100 条申请并记录审批耗时',pivot:'如果耗时未减少百分之二十，优先缩小到单一场景',priority:[3,2,1,4]}})}
  const outcome=await pump({DB,AI,STRIPE_WEBHOOK_CONFIG:JSON.stringify(config)})
  assert.equal(outcome.delivered,1)
  const report=JSON.parse(db.prepare('SELECT report FROM agent_briefs').get().report)
  assert.deepEqual(report.matches,data.examples.reverse())
})
test('Optional published snapshot checks active cohorts and preserves existing Chinese and English examples',
  {skip:!existsSync('exports/venturescope.sqlite')||!existsSync('exports/directory.sqlite')},async t=>{
  const db=new DatabaseSync('exports/venturescope.sqlite',{readOnly:true})
  t.after(()=>db.close())
  db.exec("ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS dir")
  const DB=session(db)
  const data=await research(DB,question)
  assert.equal(data.matches.length,3)
  assert.ok(data.matches.some(m=>m.company.name==='Cifrato'))
  for(const m of data.matches){
    assert.equal(m.kind,'adjacent')
    assert.equal(m.company.cohorts[0].year,2025)
    assert.ok(m.company.source.startsWith(base))
  }
  for(const query of ['YC 2025 年代码审查','YC 2025 年财务研究','YC F25合同审查']){
    assert.ok((await research(DB,query)).matches.length<3)
  }
  for(const item of Object.values(cases))assert.ok((await research(DB,item.question)).matches.length>=3)
  for(const q of ['Automate Shopify refunds','AI code reviews and pull requests','contract review for legal teams','investment screening for venture capital','competitive research']){
    assert.equal((await research(DB,q,true)).matches.length,3,q)
  }
})
