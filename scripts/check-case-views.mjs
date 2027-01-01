// Read the aggregate for the one published brand article. Never request the
// article itself, count a verification visit, or load an account credential.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=new URL('../planning/reach/',import.meta.url)
const load=name=>JSON.parse(readFileSync(new URL(name,root)))
const page=load('published.json'),known=load('public-read.json')
const article=new URL(page.url)
assert.equal(known.author,'Global Startup AI')
assert.equal(article.href,new URL(known.url).href)
assert.equal(article.origin,'https://telegra.ph')
assert(!article.search&&!article.hash&&!article.username&&!article.password)
assert(/^\/[\p{L}\p{N}-]{12,240}$/u.test(decodeURIComponent(article.pathname)))
const endpoint=new URL('https://api.telegra.ph/getViews'+article.pathname)
const resp=await fetch(endpoint,{method:'GET',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)})
assert.equal(resp.status,200)
const result=await resp.json()
assert(result.ok===true&&Number.isSafeInteger(result.result?.views)&&result.result.views>=0)
const checked=new Date().toISOString()
const receipt={source:'Telegraph getViews',published:page.at,observedUTC:checked,
  scope:'one published brand article, lifetime',pageViews:result.result.views,
  includesPossibleQA:true,uniquePeople:null,attributedReplies:null,attributedSales:null}
writeFileSync(new URL('views-'+checked.replace(/[:.]/g,'-')+'.json',root),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'})
console.log(receipt)
