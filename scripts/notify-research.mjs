// Submit only canonical, changed research pages. No visitor, admin or billing paths.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const origin='https://global-startup.org'
const folder=origin+'/venturescope/research/'
const file='.local/reach/'
const paths=['','trial-to-paid/','first-users/']
const key=fs.readFileSync(file+'ownership','utf8')
assert(/^[a-f0-9]{48}$/.test(key))
const keyLocation=folder+key+'.txt'
const get=async url=>{
 const response=await fetch(url,{headers:{'X-GS-Verification':'public-check'},redirect:'manual',signal:AbortSignal.timeout(15000)})
 if(response.status!==200)throw Error('Verification failed HTTP '+response.status)
 return response.text()
}
if((await get(keyLocation)).trim()!==key)throw Error('Verification file mismatch')
const sitemap=await get(origin+'/venturescope/sitemap.xml')
const urlList=paths.map(p=>folder+p)
for(const url of urlList){
 const html=await get(url)
 assert(html.includes('rel="canonical" href="'+url+'"')&&sitemap.includes('<loc>'+url+'</loc>'))
}
console.log('Verified 3 public URLs and scope')
if(process.argv[2]==='--submit'){
 fs.writeFileSync(file+'indexnow-sent.lock',new Date().toISOString(),{flag:'wx'})
 const res=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify({host:'global-startup.org',key,keyLocation,urlList}),signal:AbortSignal.timeout(18000),redirect:'error'})
 const proof={at:new Date().toISOString(),urlList,status:res.status,received:[200,202].includes(res.status),indexed:null}
 fs.writeFileSync('planning/reach/indexnow.json',JSON.stringify(proof,null,2))
 console.log(proof)
 if(!proof.received)process.exitCode=1
}
