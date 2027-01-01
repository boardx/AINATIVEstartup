// node --experimental-strip-types scripts/export-profile-reviews.mjs
// Public, offline, single institutional sources only. Vendor documentation
// and multi-company purchasing tasks belong in reviewed-products.csv.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {ycCoverageFor,ycCovered} from '../src/yc-coverage.ts'
import {speedrunEvidence} from '../src/speedrun-coverage.ts'
import {productGroups} from '../src/reviewed-products.ts'
import {selectedResearch} from '../src/selection.ts'
import {domain,nameKey} from '../src/store.ts'

const columns=['revision','id','name','year','batch','website','status','source','checked',
  'summary','summary_en','proposedTest','proposedTest_en','sourceScope']
const products=productGroups.flatMap(group=>group.companies)
const seen={id:new Set(),name:new Set(),host:new Set(),source:new Set()}
const records=[],counts={yc:0,speedrun:0}
const db=new DatabaseSync(new URL('../exports/directory.sqlite',import.meta.url),{readOnly:true})
try{
  db.exec('PRAGMA query_only=ON; BEGIN')
  const {version:revision,stats}=db.prepare('SELECT version,stats FROM directory_meta WHERE id=1').get()
  const manifest=JSON.parse(stats)
  assert.equal(revision,manifest.revision)
  const rows=db.prepare('SELECT id,slug,name,website,status,ai,summary,checked,links FROM directory_profiles WHERE version=? ORDER BY id').all(revision)
  assert.equal(rows.length,manifest.total)
  for(const row of rows){
    const {id,name,website,status}=row,links=JSON.parse(row.links)
    const yc=ycCovered(row),sr=speedrunEvidence(row,links,false)
    if(!yc&&sr===undefined)continue
    assert(!(yc&&sr!==undefined),'Conflicting institutions for '+id)
    const zh=yc?ycCoverageFor(row,links,false):sr
    const en=(yc?ycCoverageFor:speedrunEvidence)(row,links,true)
    assert(zh&&en&&!zh.documentation&&!en.documentation,'Missing or conflicting single-source evidence for '+id)
    const {source,checked,year,batch,sector}=zh
    assert.deepEqual([en.source,en.checked,en.year,en.batch,en.sector],[source,checked,year,batch,sector],id)
    assert.match(source,yc?/^https:\/\/www\.ycombinator\.com\/companies\/[a-z0-9_-]+$/i:
      /^https:\/\/speedrun\.a16z\.com\/companies\/[a-z0-9-]+$/i)
    assert.equal(new URL(website).protocol,'https:')
    // Product notes use a single institutional profile. In the merged
    // Rivet record the operating status is a separate YC observation.
    const paired=id==='yc-28087'
    let sourceScope='机构单源，未实测'
    if(paired){
      const w23=links.find(l=>l.kind==='yc'),sr002=links.find(l=>l.kind==='speedrun')
      assert(!yc&&name==='Rivet'&&website==='https://rivet.dev/'&&batch==='SR002')
      assert.equal(source,'https://speedrun.a16z.com/companies/rivet')
      assert.equal(sr002.identitySource,'https://rivet.dev/startups/')
      assert.deepEqual([w23.externalId,w23.batch,w23.year,w23.source],
        ['28087','W23',2023,'https://www.ycombinator.com/companies/rivet'])
      sourceScope='业务仅据 Speedrun SR002，未实测。状态仅据 YC W23 '+w23.source
    }
    assert(yc||paired?status==='Active':[null,'Unknown'].includes(status))
    assert.match(zh.summary,/\p{Script=Han}/u)
    assert.doesNotMatch(en.summary+en.ask,/\p{Script=Han}/u)
    assert.match(zh.ask,/？$/)
    assert.match(en.ask,/\?$/)
    const host=domain(website),key=nameKey(name)
    assert(!products.some(p=>p.id===id||nameKey(p.name)===key||p.host===host||p.profile===source||p.source===source),
      'Vendor documentation overlaps single-source profile '+id)
    // Independent Speedrun profiles with the same name. Audit further collisions
    // separately instead of folding firms into an unrelated namesake.
    const verifiedNamesake=name==='Variant'&&(
      (id==='org-variantnow-com'&&host==='variantnow.com'&&batch==='SR006'&&source.endsWith('/variant-now'))||
      (id==='speedrun-sr:SR005:variant'&&host==='tryvariant.ai'&&batch==='SR005'&&source.endsWith('/variant')))
    if(key===nameKey('Variant'))assert(verifiedNamesake,'Unknown namesake '+id)
    for(const [field,value] of Object.entries({id,name:verifiedNamesake?key+'@'+host:key,host,source})){
      assert(value&&!seen[field].has(value),'Duplicate or missing '+field+' for '+id)
      seen[field].add(value)
    }
    counts[yc?'yc':'speedrun']++
    records.push({revision,id,name,year,batch,website,status:status??'Unknown',source,checked,summary:zh.summary,
      summary_en:en.summary,proposedTest:zh.ask,proposedTest_en:en.ask,sourceScope})
  }
  assert(counts.yc&&counts.speedrun&&records.length>=3,'Incomplete institutional profile export')
  // Exercise the actual manual selector without writing a request or invoking
  // any service. Overlap the final window when the count is not divisible by 3.
  const reader={prepare(sql){
    const statement=db.prepare(sql)
    return {bind:(...args)=>({all:async()=>({results:statement.all(...args)})})}
  }}
  for(let i=0;i<records.length;i+=3){
    const start=Math.min(i,records.length-3),group=records.slice(start,start+3),ids=group.map(r=>r.id)
    for(const en of [false,true]){
      const result=await selectedResearch(reader,en?'Which suppliers fit our workflow?':'哪些供应商符合我们的工作流程？',en,{revision,ids})
      assert.deepEqual(result?.matches.map(m=>m.company.slug),ids)
      for(const [j,r] of group.entries()){
        const {company:c,reason}=result.matches[j]
        assert.deepEqual([c.name,c.website,c.source,c.checked,c.summary],[r.name,r.website,r.source,r.checked,en?r.summary_en:r.summary])
        assert.equal(c.documentation,undefined)
        assert.equal(c.cohorts.length,1)
        const [entry]=c.cohorts
        assert.deepEqual([entry.year,entry.batch,entry.source,entry.proof],[r.year,r.batch,r.source,null])
        assert(reason.includes(en?r.proposedTest_en:r.proposedTest))
      }
    }
  }
}finally{db.close()}

function cell(value){
  assert(typeof value==='string'||Number.isSafeInteger(value))
  const text=String(value)
  assert(text.trim()&&!/[\p{Cc}\p{Cf}]/u.test(text)&&!/^[-+=@]/u.test(text.normalize('NFKC').trimStart()),
    'Empty field, hidden control or spreadsheet formula refused')
  return '"'+text.replaceAll('"','""')+'"'
}
const csv=[columns,...records.map(record=>columns.map(key=>record[key]))].map(row=>row.map(cell).join(',')).join('\r\n')
writeFileSync(new URL('../exports/reviewed-profiles.csv',import.meta.url),'\ufeff'+csv+'\r\n')
console.log(records[0].revision,records.length,'single-source profiles, no product tests',counts)
