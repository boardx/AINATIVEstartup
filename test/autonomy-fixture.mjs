import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
export const day=86400
export function fixture(t){
 const db=new DatabaseSync(':memory:')
 const now=Math.floor(Date.now()/1000)
 for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+f,'utf8'))
 const net=t.mock.method(globalThis,'fetch',()=>{throw Error('No external requests')})
 t.after(()=>{db.close();assert.equal(net.mock.callCount(),0)})
 const DB={prepare(sql,...args){
  const stmt=db.prepare(sql)
  return {execute:()=>({success:true,results:stmt.all(...args)}),bind:(...values)=>DB.prepare(sql,...values),first:async()=>stmt.get(...args)??null,
   all:async()=>({success:true,results:stmt.all(...args)}),run:async()=>({success:true,meta:stmt.run(...args)})}
 },async batch(stmts){
  db.exec('BEGIN')
  try{const rows=[];for(const s of stmts)rows.push(s.execute());db.exec('COMMIT');return rows}
  catch(e){db.exec('ROLLBACK');throw e}
 }}
 const policy=(mode='site',expires=now+day*60)=>db.prepare("UPDATE gs_policy SET revision=revision+1,mode=?,expires=?").run(mode,expires)
 return {DB,db,now,policy,tick:Math.floor(now/300)*300}
}
