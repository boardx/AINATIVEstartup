import {readFileSync as read,readdirSync as ls} from 'node:fs'
import {resolve} from 'node:path'
const data=f=>JSON.parse(read('data/'+f))
const raw=ls('data/cohorts').filter(x=>x.endsWith('.json')).sort().flatMap(x=>data('cohorts/'+x))
export const companies=Array.from(new Map([...raw,...data('verified.json')].filter(c=>!c.inactiveListing&&c.summary&&c.name&&/^https:/.test(c.proof||c.source)).map((c,i)=>[c.name.toLowerCase().trim(),{name:c.name,summary:c.summary,source:c.proof||c.source,sector:c.sector,checked:c.checked||'',slug:c.slug||'sample-'+i,backer:({yc:'YC',speedrun:'a16z speedrun',txo:'a16z TxO'})[c.program]||c.program||c.backer||''}])).values())
const pathBase=resolve('public')
export function content(req){
 const u=new URL(req,'http://127.0.0.1'),p=u.pathname.replace(/^\/venturescope\//,'/')
 const q=x=>[200,'application/json',JSON.stringify(x)]
 if(p==='/api/account')return q({billing:'on',active:false,user:null})
 if(p==='/api/companies')return q({companies})
 if(p==='/api/health')return q({companies:companies.length, reviews:0,directory:{total:companies.length}})
 if(p.startsWith('/api/'))return [403,'application/json','{}']
 const f=p==='/'?'/index.html':p
 if(!/^\/(gtm\/)?[\w-]+\.(css|js|svg|html)$/.test(f))return [404,'text/plain','missing']
 const type={js:'application/javascript',html:'text/html',svg:'image/svg+xml',css:'text/css'}[f.split('.').pop()]
 try{return [200,type+';charset=utf-8',read(pathBase+f)]}catch{return [404,'text/plain','missing']}
}
export const csp="default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; connect-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'"
