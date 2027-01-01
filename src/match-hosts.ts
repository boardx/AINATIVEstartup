// A shared profile, form or app listing doesn't establish ownership of its host.
// Keep ordinary company paths (e.g. /en) and the platform's own bare home page.
const shared=new Set([
  'tally.so','typeform.com','airtable.com','calendly.com','notion.so','notion.site',
  'github.com','gitlab.com','medium.com','substack.com','blogspot.com','linktr.ee',
  'youtube.com','facebook.com','instagram.com','linkedin.com','twitter.com','x.com'
])
const hostedOnly=new Set([
  'lnkd.in','bit.ly','t.co','youtu.be','forms.gle','forms.office.com','docs.google.com',
  'drive.google.com','sites.google.com','apps.apple.com','itunes.apple.com','play.google.com'
])
export function companyWebsite(value:string):boolean{
  try{
    const u=new URL(value)
    if(u.protocol!=='https:'||u.username||u.password||u.port)return false
    const domain=u.hostname.replace(/^www\./,'')
    if(hostedOnly.has(domain))return false
    if(/^https:\/\/[^/?#\\]+\/?$/i.test(value))return true
    // Check complete DNS labels so e.g. notgithub.com isn't mistaken for github.com.
    const labels=domain.split('.')
    return !labels.some((_,i)=>shared.has(labels.slice(i).join('.')))
  }catch{return false}
}

// Each rule is an observed HTTPS redirect plus a specific public directory identity.
// Never infer aliases from names, tags, unverified redirects or user-supplied URLs.
// Keep the two archive validation fixtures in public/list-file.js in sync.
export const hostAliases=[
  {host:'toma.so',target:'toma.com',id:'org-toma-com',name:'Toma',externalId:'29377',
    batch:'W24',source:'https://www.ycombinator.com/companies/toma',checked:'2026-12-26'},
  {host:'realroots.com',target:'therealroots.com',id:'org-therealroots-com',name:'RealRoots',externalId:'30805',
    batch:'S25',source:'https://www.ycombinator.com/companies/realroots',checked:'2026-12-26'}
] as const
type Alias=typeof hostAliases[number]
type Candidate={id:string,name:string,website:string|null,links:string}
export function verifiedAlias(rule:Alias,company:Candidate){
  const {host,target,id,name,externalId,source,batch,checked}=rule
  const website=company.website
  if(company.id!==id||company.name!==name||!website)return
  if(website!=='https://www.'+target+'/'&&website!=='https://'+target+'/')return
  let links:unknown
  try{links=JSON.parse(company.links)}catch{return}
  if(!Array.isArray(links)||!links.some(l=>l?.kind==='yc'&&l.externalId===externalId&&l.source===source&&l.batch===batch))return
  return {host,website,id,source,checked}
}
