// Public, attributed startup catalogues, CC BY 4.0. Cleaned and filtered here.
// Run with --fetch to refresh the local JSON snapshots. No contact data is retained.
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {isIP} from 'node:net'
const cache='.local/scale/open/'
const license='https://creativecommons.org/licenses/by/4.0/'
const today=new Date().toISOString().slice(0,10)
mkdirSync(cache,{recursive:true})
mkdirSync('data/scale',{recursive:true})
async function file(key,url){
  const path=cache+key+'.json'
  if(process.argv.includes('--fetch')){
    const res=await fetch(url,{signal:AbortSignal.timeout(120000),redirect:'error'})
    assert(res.ok, url)
    const raw=await res.text()
    const parsed=JSON.parse(raw)
    assert.equal(parsed.licenseUrl??parsed.license,license)
    writeFileSync(path,raw)
  }
  const parsed=JSON.parse(readFileSync(path,'utf8'))
  assert.equal(parsed.licenseUrl??parsed.license,license)
  return parsed
}
const india=await file('india','https://indiaaistartups.com/data/india-ai-startups.json')
const wnp=await file('wnp','https://www.worknproof.online/dataset.json')
assert.equal(wnp.source,'https://www.worknproof.online/data')
assert.equal(india.url,'https://indiaaistartups.com/data')
assert.equal(wnp.companies.length,wnp.count)
const rows=[],domains=new Set(),ids=new Set(), rejected={}
const reject=why=>{rejected[why]=(rejected[why]||0)+1}
function clean(text){
  return String(text??'').normalize('NFC').replace(/\s+/g,' ').trim()
}
const evidence=/\b(?:ai|artificial intelligence|generative ai|generative models?|llms?|language models?|agentic|machine learning|deep learning|neural networks?|computer vision|natural language processing|speech recognition|text.to.speech|speech.to.text)\b/i
const badText=/<[^>]*|&[a-z]+;|[\u0000-\u001f\u007f]|[\w.+-]+@[\w.-]+|https?:\/\/|\b(?:skip to|open menu|toggle navigation|company based out of|hiring-page careers|about us careers|log in sign up|page not found|domain for sale|domain is for sale|site cannot be reached|coming soon|under construction|you need to enable|enable javascript|hostinger|robot verification|please wait|error 40[034]|access denied|privacy policy|forgot password|sign in to continue|index of|your browser does not|click here|copyright|lorem ipsum|all rights reserved)\b/i
const hostBlacklist=/(^|\.)(linkedin|facebook|x|twitter|instagram|notion|github|google|youtube|linktr|medium|wixsite|weebly|ycombinator|crunchbase|pitchbook|producthunt|whatsapp|tiktok|appspot|github\.io|forms\.gle|blogspot|threads|carrd|bitly)\.(com|org|co|io|net|site|me|ee)$/
function consume(c,isIndia){
  if(isIndia&&c.kind!=='startup')return reject('not startup')
  const name=clean(c.name),summary=clean(isIndia?c.description:c.one_liner)
    .replace(/\s+call\s+\+?\d(?:[\s.()/+-]*\d){8,}\s*>*$/i,'').trim()
  if(/\d(?:[\s.()/+-]*\d){8,}/.test(name+' '+summary))return reject('phone-like string')
  const founded=Number.isInteger(c.founded??c.founded_year)?(c.founded??c.founded_year):null
  if(founded && (founded<1900||founded>Number(today.slice(0,4))))return reject('invalid year')
  if(!name||name.length>120||/^[=+@-]/.test(name)||summary.length<22||summary.length>700||badText.test(name+' '+summary))return reject('invalid or noisy profile')
  const found=summary.replace(/\b[\w-]+\.ai\b/gi,'').match(evidence)?.[0]
  // A generic category or .ai domain alone cannot establish a product claim.
  const ai=isIndia||!!found
  if(!ai&&!(founded>=2024&&founded<=2026))return reject('outside scope')
  let u
  try{u=new URL(c.website)}catch{return reject('invalid URL')}
  const domain=u.hostname.toLowerCase().replace(/^www\./,'').replace(/\.$/,'')
  if(!/^https?:$/.test(u.protocol)||!/^([\da-z-]+\.)+[a-z]{2,}$/.test(domain)||u.port||u.username||u.password||isIP(domain)||hostBlacklist.test(domain))return reject('invalid host')
  u.search=u.hash=''
  const source=isIndia?c.page_url:c.worknproof_url,provider=isIndia?'India AI Startups':'WorknProof'
  const key=isIndia?'indiaai':'wnp',id=key+':'+c.slug
  if(source!==(isIndia?'https://indiaaistartups.com/startups/':'https://www.worknproof.online/company/')+c.slug)return reject('unexpected source')
  const checked=clean(c.data_as_of??c.last_verified_at).slice(0,10)
  if(!/^20\d\d-\d\d-\d\d$/.test(checked)||checked>today||(!isIndia&&c.source_count<2))return reject('weak evidence')
  if(domains.has(domain)||ids.has(id))return reject('duplicate')
  domains.add(domain)
  ids.add(id)
  const tags=isIndia?c.categories.split('; ').filter(Boolean):[c.category].filter(t=>t&&!(t==='AI'&&!ai))
  const location=[c.city,isIndia?'India':c.country].map(clean).filter(t=>t&&!/^(unknown|unspecified|remote|n\/a|worldwide)$/i.test(t)).join(', ')||null
  const aiBasis=isIndia?'India AI Startups · '+c.primary_category:found?'WorknProof · product description · '+found:null
  rows.push({id,provider,name,domain,website:u.href,summary,source,year:null,ai,aiBasis,status:null,teamSize:null,location,tags,checked,founded})
}
for(const c of india.rows)consume(c,true)
for(const c of wnp.companies)consume(c,false)
assert(rows.length>500)
const report={input:{india:india.rows.length,wnp:wnp.count},rejected,total:rows.length,ai:rows.filter(r=>r.ai).length,india:rows.filter(r=>r.provider==='India AI Startups').length,recent:rows.filter(r=>r.founded>=2024).length,recentAI:rows.filter(r=>r.founded>=2024&&r.ai).length}
console.log(report)
writeFileSync(cache+'open-report.json',JSON.stringify(report,null,2)+'\n')
writeFileSync('data/scale/open.ndjson',rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
