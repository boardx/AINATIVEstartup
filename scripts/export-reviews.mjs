// Export the same identity-checked supplement served by the directory.
import {DatabaseSync} from 'node:sqlite'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {productGroups,reviewFor} from '../src/reviewed-products.ts'
const db=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
const {version}=db.prepare('SELECT version FROM directory_meta WHERE id=1').get()
const rows=[['revision','id','name','task','task_en','cohort','year','status','directoryWebsite','profile','documentation','identitySource','checked','summary','summary_en','proposedTest','proposedTest_en']]
const seen=new Set()
try{
  const get=db.prepare('SELECT id,name,website,status,ai,links FROM directory_profiles WHERE version=? AND id=?')
  for(const group of productGroups)for(const product of group.companies){
    const row=get.get(version,product.id)
    const evidence=row&&reviewFor(row,JSON.parse(row.links))
    assert(evidence&&evidence.product.id===product.id&&!seen.has(product.id),'Missing or conflicting source for '+product.id)
    seen.add(product.id)
    const {id,name,profile,source,cohort,checked,summary,englishSummary,check,englishCheck}=product
    rows.push([version,id,name,group.task,group.englishTask,cohort,evidence.year,row.status??'Unknown',
      row.website,profile,source,id==='yc-30243'?'https://cifrato.ai/en/about':'',checked,summary,englishSummary,check,englishCheck])
  }
}finally{db.close()}
function cell(v){
  const value=String(v)
  assert(!/^[=+\-@\t\r\n]/.test(value.normalize('NFKC').trimStart()))
  return '"'+value.replaceAll('"','""')+'"'
}
writeFileSync('exports/reviewed-products.csv','\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n')
console.log(version,seen.size,'verified product profiles, no private data')
