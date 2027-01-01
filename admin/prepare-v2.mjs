import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const dir='.local/gs-admin-v2/',base='../agent-nerve-center/integrations/admin-foundation/v2/'
const hash=b=>createHash('sha256').update(b).digest('hex')
const manifest=readFileSync('admin/foundation-v2.sha256','utf8')
const files=['dashboard.mjs','contract.mjs','views.mjs','client.mjs','style.mjs','operations.schema.json']
const update=process.argv.includes('--copy')
if(update)assert.equal(manifest,readFileSync(base+'SHA256SUMS','utf8'),'Central digest changed. Re-review shared package.')
const lines=manifest.trim().split('\n')
assert.equal(lines.length,files.length)
const reviewed=files.map((name,i)=>{
 const content=readFileSync((update?base:dir)+name)
 assert.equal(hash(content)+'  '+name,lines[i])
 return {name,content}
})
if(update){
 mkdirSync(dir,{recursive:true})
 for(const {name,content} of reviewed)writeFileSync(dir+name,content)
}
console.log('Global Startup · 6/6 pinned Admin Foundation files',hash(manifest))

