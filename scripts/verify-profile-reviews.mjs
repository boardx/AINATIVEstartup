// node --experimental-strip-types scripts/verify-profile-reviews.mjs [base] [--expanded]
// --offline runs the same cases against the read-only snapshot, without network or evidence files.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {ycCoverageFor} from '../src/yc-coverage.ts'
import {speedrunEvidence} from '../src/speedrun-coverage.ts'
const local='http://127.0.0.1:8794',prod='https://global-startup.org'
const args=process.argv.slice(2),expanded=args.includes('--expanded'),offline=args.includes('--offline')
const targets=args.filter(a=>!['--expanded','--offline'].includes(a))
const base=targets[0]??local
assert(targets.length<=1&&args.length===targets.length+Number(expanded)+Number(offline)&&
  [local,prod].includes(base)&&!(offline&&targets.length),'Use a supported origin or --offline, plus optional --expanded')
const file='.local/iterations/'+(base===local?'local':'prod')
const db=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
db.exec('PRAGMA query_only=ON; BEGIN')
const revision=db.prepare("SELECT version FROM directory_meta WHERE id=1 AND version=json_extract(stats,'$.revision')").get().version
const folders=expanded?[
  ['yc',['org-agenticfabriq-com','org-captain-dev','org-lexius-ai'],'YC W26',['Agentic Fabriq','Captain','Lexius']],
  ['speedrun',['org-variantnow-com','org-joinoasis-com','org-oasiz-ai'],'a16z Speedrun SR006',['Variant','Oasis','Oasiz']]
]:[
  ['yc',['org-coval-ai','org-getbluejay-ai','org-bolna-ai']],
  ['speedrun',['org-hotbox-app','org-loopsai-com','org-mirrormirrorai-com']]
]
const get=db.prepare('SELECT * FROM directory_profiles WHERE version=? AND id=?')
const evidence={checked:new Date().toISOString(),base,qaOnly:true,revision,expanded,results:[]}
let attempts=0
async function simulate(path,init,input){
  const {briefRoute}=await import('../src/briefs.ts')
  const prepare=(sql,...args)=>({bind:(...values)=>prepare(sql,...values),
    first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)})})
  return briefRoute(new Request(base+'/venturescope'+path,init),{DB:{prepare}},
    {waitUntil:()=>assert.fail('Unexpected background operation')},path,input)
}
const ask=async(input,expected)=>{
  assert(++attempts<=6,'Preview request limit exceeded')
  const path='/api/briefs/preview'
  const init={method:'POST',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(25000),headers:{
    Origin:base,'Content-Type':'application/json','X-GS-Verification':'public-check'},body:JSON.stringify(input)}
  const res=offline?await simulate(path,init,input):await fetch(base+'/venturescope'+path,init)
  assert.equal(res.status,expected)
  assert.match(res.headers.get('Cache-Control'),/no-store/)
  const data=await res.json()
  if(input.locale==='en')assert.doesNotMatch(JSON.stringify(data),/\p{Script=Han}/u)
  if(expected===422){
    assert.deepEqual(Object.keys(data),['error'])
    assert.match(data.error,input.locale==='en'?/cohort/i:/批次/)
  }
  return data
}
try{
  for(const [program,ids,scope,names] of folders){
    const yc=program==='yc',read=yc?ycCoverageFor:speedrunEvidence
    const rows=ids.map(id=>get.get(revision,id))
    if(expanded)assert.deepEqual(rows.map(r=>r.name),names)
    for(const en of [true,false]){
      const locale=en?'en':'zh'
      const question=expanded?(en?'Compare these three '+scope+' companies for an internal pilot.':
        '比较这三家 '+scope+' 公司的业务范围和试用风险。'):
        en?'Which suppliers could fit our business workflow?':'这三家公司能否满足我们的业务流程要求？'
      const input={question,source:'shortlist',role:'product',buyer:'exploring',days:90,volume:5,locale,selection:{ids,revision}}
      const profiles=rows.map(row=>read(row,JSON.parse(row.links),en))
      assert(profiles.every(p=>p&&(!scope||scope.endsWith(' '+p.batch))))
      assert.equal(new Set(profiles.map(p=>p.source)).size,3)
      const result=await ask(input,200)
      assert.deepEqual(result.selection,input.selection)
      assert.equal(result.examples.length,3)
      assert.equal(result.plan,'team')
      assert.equal(result.usd,199)
      assert.equal(result.qualified,false)
      for(const [i,row] of rows.entries()){
        const profile=profiles[i]
        const m=result.examples[i]
        assert.equal(m.name,row.name)
        assert.equal(m.source,profile.source)
        assert.equal(m.checked,profile.checked)
        assert.equal(m.summary,profile.summary)
        assert(m.reason.includes(profile.ask))
        assert.equal(m.documentation,undefined)
        if(!yc)assert.match(m.reason,en?/Operating status unknown/:/营业状态待核实/)
      }
      evidence.results.push({program,locale,profiles:result.examples.map(m=>[m.name,m.source])})
      if(expanded?en===yc:!en){
        let wrong={...input,question:question+(yc?'只看 YC W24。':'只看 Speedrun SR005。')}
        if(expanded&&yc)wrong={...input,question:question.replace('YC W26','YC W25')}
        if(expanded&&!yc){
          // Deliberately substitute the SR005 namesake for SR006 Variant.
          // A name-based lookup could return a plausible but unrelated product.
          const other=get.get(revision,'speedrun-sr:SR005:variant')
          assert.equal(other.name,rows[0].name)
          assert.notEqual(other.website,rows[0].website)
          const alternate=read(other,JSON.parse(other.links),en)
          assert.equal(alternate.batch,'SR005')
          assert.notEqual(alternate.source,profiles[0].source)
          wrong={...input,selection:{revision,ids:[other.id,...ids.slice(1)]}}
        }
        await ask(wrong,422)
        evidence.results.push({program,wrongCohort:422,...(expanded?{locale,question:wrong.question,ids:wrong.selection.ids}:{})})
      }
    }
  }
}finally{db.close()}
assert.equal(attempts,6)
assert.equal(evidence.results.length,6)
if(!offline){
  mkdirSync(file,{recursive:true})
  writeFileSync(file+(expanded?'/profiles-expanded.json':'/profiles.json'),JSON.stringify(evidence,null,2)+'\n')
}
console.log(offline?'Offline only':base,revision,expanded?'expanded':'original',
  'QA previews only. Four bilingual shortlist previews and two wrong-cohort refusals passed.')

