import type { Signal } from './demand.ts'

// Public indexes only. Never follow a link in an untrusted response or save the body.
export async function sourceJSON(url:URL,timeout:12000|25000=12000){
  const response=await fetch(url,{redirect:'error',headers:{'User-Agent':'GlobalStartupResearch/1.0 (https://global-startup.org/)',Accept:'application/json'},signal:AbortSignal.timeout(timeout)})
  if(!response.ok||!response.body){await response.body?.cancel();throw Error('Public source unavailable')}
  const stream=response.body.getReader(),decoder=new TextDecoder()
  let value='',size=0
  for(;;){
    const {done,value:chunk}=await stream.read()
    if(done)break
    size+=chunk.byteLength
    if(size>2250000){await stream.cancel();throw Error('Excess data')}
    value+=decoder.decode(chunk,{stream:true})
  }
  return JSON.parse(value+decoder.decode())
}
export function clip(value:unknown,max:number){
  return typeof value==='string'?value.slice(0,3000).replace(/<[^>]*>/g,' ').replace(/&(?:#\w+|\w+);/g,' ')
    .replace(/https?:\/\/\S+|\S+@\S+|\+?\d[\d ()-]{7,}\d/g,' ').replace(/\s+/g,' ').trim().slice(0,max):''
}
export async function ask(now:number){
  const rows:Signal[]=[]
  for(const page of [0,1]){
    const link=new URL('https://hn.algolia.com/api/v1/search_by_date')
    link.search=new URLSearchParams({tags:'ask_hn',hitsPerPage:'100',page:String(page),
      attributesToRetrieve:'objectID,created_at_i,title,story_text',attributesToHighlight:'',attributesToSnippet:''}).toString()
    const data=await sourceJSON(link)
    if(!Array.isArray(data.hits))throw Error('Unexpected index')
    for(const item of data.hits){
      if(!/^\d{1,12}$/.test(item?.objectID)||!Number.isSafeInteger(item.created_at_i)||
        item.created_at_i>now||item.created_at_i<=now-14*86400)continue
      const title=clip(item.title,190)
      if(title)rows.push({title,url:'https://news.ycombinator.com/item?id='+item.objectID,date:item.created_at_i,excerpt:clip(item.story_text,400)})
    }
    if(data.hits.length<100)break
  }
  return rows
}
export const demandSources={ask_hn:ask}
