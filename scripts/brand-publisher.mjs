// Dedicated project identity only. Never use browser cookies, inboxes or an operator account.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {title,content} from './brand-case.mjs'
const dir='.local/reach/'
const author={short_name:'Global Startup AI',author_name:'Global Startup AI',author_url:'https://global-startup.org/'}
const file=dir+'telegraph.token'
const stamp=()=>new Date().toISOString()
const evidence=(key,row)=>fs.writeFileSync('planning/reach/'+key+'.json',JSON.stringify({at:stamp(),...row},null,2))
async function call(action,body){
 const res=await fetch('https://api.telegra.ph/'+action,{method:'POST',body:new URLSearchParams(body),redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)})
 if(!res.ok)throw Error('HTTP '+res.status)
 const data=await res.json()
 if(data.ok!==true)throw Error(/^([A-Z_0-9]{3,55})$/.test(data.error)?data.error:'API rejected')
 return data.result
}
async function main(){
 assert(fs.statSync(dir).isDirectory()&&!(fs.statSync(dir).mode&0o077))
 if(process.argv[2]==='register'&&!fs.existsSync(file)){
   fs.writeFileSync(dir+'new-account.lock',stamp(),{flag:'wx',mode:0o600})
   const made=await call('createAccount',author)
   if(typeof made.access_token!=='string'||made.access_token.length<16)throw Error('No account credential returned')
   fs.writeFileSync(file,made.access_token,{flag:'wx',mode:0o600})
 }
 const access_token=fs.readFileSync(file,'utf8')
 const info=await call('getAccountInfo',{access_token,fields:JSON.stringify([...Object.keys(author),'page_count'])})
 for(const [k,v] of Object.entries(author))if(info[k]!==v)throw Error('Account mismatch')
 evidence('brand',{...author,page_count:info.page_count,verified:true})
 console.log('Verified brand publisher',author.author_name,info.page_count)
 if(!['publish','read'].includes(process.argv[2]))return
 if(process.argv[2]==='publish'){
   const test=JSON.parse(fs.readFileSync('planning/reach/live.json','utf8'))
   assert(test.results.length===2&&test.results.every(row=>row.checkedPreviewForm&&row.changesSent===0&&!row.errors.length))
   assert(info.page_count===0)
   assert(Buffer.byteLength(JSON.stringify(content))<64000)
   fs.writeFileSync(dir+'publication.lock',stamp(),{mode:0o600,flag:'wx'})
   const page=await call('createPage',{access_token,title,author_name:author.author_name,author_url:author.author_url,content:JSON.stringify(content)})
   evidence('published',{url:page.url,title:page.title})
 }
 const list=await call('getPageList',{access_token,limit:'1'})
 assert(list.total_count===1&&list.pages[0].title===title)
 const entry=list.pages[0]
 const u=new URL(entry.url)
 assert(u.origin==='https://telegra.ph'&&decodeURIComponent(u.pathname)==='/'+decodeURIComponent(entry.path))
 const publicPage=await call('getPage',{path:entry.path,return_content:'true'})
 const rendered=JSON.stringify(publicPage.content)
 assert(publicPage.title===title&&publicPage.author_name===author.author_name)
 assert(rendered.includes('trial-to-paid/')&&rendered.includes('团队 A')&&rendered.includes('Team B'))
 const page=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(18000)})
 const html=await page.text()
 assert(page.status===200&&html.includes('global-startup.org/venturescope/research/trial-to-paid/')&&html.includes('Global Startup AI'))
 evidence('public-read',{url:u.href,author:publicPage.author_name,title,total:list.total_count,status:page.status,publicRead:true})
 console.log('Published and independently readable',u.href)
}
main().catch(e=>{console.error('Publisher status:',/^[A-Z_0-9]{3,55}$|^HTTP [0-9]{3}$|^Account mismatch$/.test(e.message)?e.message:(e.cause?.code??e.code??e.name));process.exitCode=1})
