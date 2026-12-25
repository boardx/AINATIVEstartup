import {readdirSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {domain} from '../src/store.ts'
import {load,validateUrl} from './merge.mjs'

const collect=folder=>readdirSync('data/'+folder).filter(f=>f.endsWith('.json')).sort().flatMap(f=>load(folder+'/'+f.slice(0,-5)))
const today=new Date().toISOString().slice(0,10)
function validDate(s){
  return /^\d{4}-\d\d-\d\d$/.test(s)&&s<=today&&new Date(s).toISOString().startsWith(s)
}
export function research(records,memberships){
  const profiles=new Map(records.map(c=>[domain(c.website),c]))
  const releases=records.filter(c=>c.funding).map(c=>({website:c.website,kind:'funding',value:c.funding,date:c.announced,detail:c.round,source:c.fundingUrl,checked:c.checked||'2026-12-24'}))
  const entries=new Map()
  const news=new Map()
  for (const e of ['events','updates-us','updates-eu','updates-global'].filter(n=>existsSync('data/'+n+'.json')).flatMap(load))
    news.set(domain(e.website)+' '+e.date,e)
  for(const f of [...releases,...collect('facts')]){
    const {kind,value,source,website}=f
    const host=domain(website)
    const c=profiles.get(host)
    assert(c,'Unlinked fact '+website)
    const checked=f.checked||'2026-12-25'
    const date=f.date||''
    assert(validDate(checked)&&((kind==='team'&&!date)||(validDate(date)&&date<=checked)),website+' '+date)
    validateUrl(source)
    if(kind==='event'){
      const key=host+' '+date
      if(!news.has(key))news.set(key,{website,date,text:value,url:source})
      else if(news.get(key).text!==value)console.warn('Check existing event',key)
      continue
    }
    assert(['team','funding','valuation'].includes(kind))
    assert(kind==='team'?typeof value==='string'&&value.trim():Number.isSafeInteger(value)&&value>0,website)
    const key=[host,kind,date,source].join('|')
    const prev=entries.get(key)
    if(prev){
      assert(kind==='team'||prev.value===value,'Conflicting amount '+key)
      if(kind!=='team'||prev.value.length>=value.length)continue
    }
    entries.set(key,{domain:host,kind,value,as_of:date,source,detail:f.detail||null,checked})
    if(kind==='funding'&&date>(c.announced||'')){
      Object.assign(c,{funding:value,round:f.detail||'公开融资',announced:date,fundingUrl:source,checked,origin:'curated'})
    }
  }
  const programs=new Set(memberships.map(m=>m.program))
  const leads=new Set(load('incubators').map(l=>l.id))
  const reviews=collect('reviews').map(r=>{
    assert(leads.delete(r.id),'Unknown or duplicate lead '+r.id)
    assert(r.note?.trim()&&['found','no-list','inactive','other','unresolved'].includes(r.result),r.id)
    for(const link of [r.source,r.extra].filter(Boolean)){
      const u=new URL(link)
      assert(/^https?:$/.test(u.protocol)&&!u.username&&!u.password,r.id)
    }
    const checked=r.checked||'2026-12-25'
    assert(validDate(checked))
    for(const p of r.programs||[])assert(programs.has(p),'Missing program '+p+' '+r.id)
    return {...r,programs:JSON.stringify(r.programs||[]),checked}
  })
  if(leads.size)console.warn('Reviews outstanding',leads.size)
  return {facts:[...entries.values()],events:[...news.values()],reviews}
}
