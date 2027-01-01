import {parseFeed,blocks,match,references,floors} from '../src/cloud-research.ts'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new DatabaseSync('exports/directory.sqlite',{readOnly:true})
const ro={prepare:q=>({bind:(...a)=>({all:async()=>({results:db.prepare(q).all(...a)})})})}
const report={}
for(const [feed,p] of Object.entries({yc:'depth/yc.json',portfolio:'depth/portfolio.html',speedrun:'',market:'depth/marketwatch.csv',proof:'depth/wnp.json',india:'depth/india.json',funding:'depth/presspool.jsonl',investment:'scale/a16z/investments.html'})){
 const refs=await references(ro,'gs-06c0661e25fa64',feed)
 const profiles=(p?[p]:Array.from({length:7},(_,n)=>'scale/a16z/SR00'+(n+1)+'.html')).flatMap(file=>parseFeed(feed,readFileSync('.local/'+file,'utf8'),'2026-12-27'))
 const {stats,cards}=match(feed,profiles,refs)
 const data=blocks(cards)
 report[feed]={...stats,refs:refs.length,largest:Math.max(...data.map(x=>Buffer.byteLength(x)))}
 assert(profiles.length>=floors[feed]&&stats.matched>=100,feed)
 assert(!data.some(x=>x.includes('mailto:')))
}
console.log(JSON.stringify(report,null,2))
