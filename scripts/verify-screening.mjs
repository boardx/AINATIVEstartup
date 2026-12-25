import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const base='https://global-startup.org/venturescope/'
async function get(path){
  const response=await fetch(base+path,{redirect:'error',signal:AbortSignal.timeout(25000),cache:'no-store'})
  assert.equal(response.status,200,path)
  return response
}
const assets={}
for(const name of ['buyer','buyer.js','buyer.css']){
  const response=await get(name)
  const file=name==='buyer'?'buyer.html':name
  const contents=await response.text()
  const digest=data=>createHash('sha256').update(data).digest('hex')
  assert.equal(digest(contents),digest(readFileSync('public/'+file)),file+' must match uploaded asset')
  assets[file]=digest(contents)
}
const account=await (await get('api/account')).json()
assert.equal(account.billing,'live')
assert(!account.user)
const feed=await (await get('api/research-sources?at='+Math.floor(Date.now()/60000))).json()
const expected=['ask_hn','contracts_finder','find_a_tender']
for(const item of feed.items){
  assert.deepEqual(Object.keys(item).sort(),['deadline','published','source','topic','url'])
  assert(expected.includes(item.source))
  assert(!item.deadline||item.deadline>Date.now()/1000)
}
const ready=expected.every(key=>feed.checks.some(c=>c.source===key&&c.failures===0&&c.success>Date.now()/1000-7*3600))
const summary={checked:new Date().toISOString(),assets,billing:account.billing,checks:feed.checks,signals:feed.items.length,ready}
console.log(summary)
mkdirSync('.local',{recursive:true})
writeFileSync('.local/verification-screening.json',JSON.stringify(summary,null,2)+'\n')
if(!ready)process.exitCode=1
