// Read the published document without any session, token or personal profile.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const {url}=JSON.parse(fs.readFileSync('planning/reach/published.json'))
const u=new URL(url)
assert(u.origin==='https://telegra.ph'&&!u.search&&!u.username&&!u.password)
const article=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(16000)})
assert.equal(article.status,200)
const html=await article.text()
const tool='https://global-startup.org/venturescope/research/trial-to-paid/'
const links=Array.from(html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"/gi),m=>m[1])
assert(html.includes('Global Startup AI'))
assert(links.includes(tool)&&links.includes(tool+'#zh'))
const landing=await fetch(tool,{headers:{'X-GS-Verification':'public-check'},redirect:'error',signal:AbortSignal.timeout(16000)})
assert.equal(landing.status,200)
const body=await landing.text()
assert(body.includes('trial-check.js')&&body.includes('trial-to-paid'))
const proof={checked:new Date().toISOString(),url,external:article.status,landing:landing.status,links:links.filter(l=>l.startsWith(tool)),qa:true}
fs.writeFileSync('planning/reach/path.json',JSON.stringify(proof,null,2))
console.log(proof)
