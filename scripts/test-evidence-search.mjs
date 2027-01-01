import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
const db=new DatabaseSync('exports/global-startup-evidence.sqlite',{readOnly:true})
const {revision,records,fields}=JSON.parse(readFileSync('public/depth/index.json'))
const actual=JSON.parse(readFileSync('exports/evidence-coverage.json'))
assert.equal(revision,actual.revision)
assert.equal(records.length,actual.with_additions)
const unique=new Set(records.map(r=>r[0]))
assert.equal(unique.size,records.length)
const evidence=new Set(db.prepare('select * from evidence').all().map(r=>JSON.stringify([r.company_id,r.field,r.value])))
for(const [i,name,site,ai,k,entries] of records){
 assert.ok(typeof name==='string'&&typeof k==='number'&&[0,1].includes(ai))
 for(const [f,v] of entries)assert.ok(evidence.delete(JSON.stringify([i,fields[f],v])))
}
assert.equal(evidence.size,0)
for(const word of ['用户研究','语音交互','项目页团队','报道领投方','编程与代码审查','客服与工单','销售团队 客户关系管理']){
 const matches=records.filter(r=>word.split(' ').every(w=>r.at(-1).some(([n,v])=>(fields[n]+' '+v).includes(w))))
 assert(matches.length>0)
 console.log(word,matches.length)
}
db.close()
