import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'

// Replay the previous public release plus the proposed increment in memory.
// No operational records or Cloudflare credentials are required.
const db=new DatabaseSync(':memory:')
const run=file=>db.exec(readFileSync(file,'utf8'))
const migrations=readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort()
for(const m of migrations.slice(0,2))run('migrations/'+m)
const baseline=readFileSync('.local/published.sql','utf8')
if(!baseline.includes('INSERT INTO company_facts('))db.exec(baseline)
for(const m of migrations.slice(2).filter(m=>m<'0012_'))run('migrations/'+m)
if(baseline.includes('INSERT INTO company_facts('))db.exec(baseline)
for(const m of migrations.filter(m=>m>='0012_'))run('migrations/'+m)
run('.local/delta.sql')
db.exec("ATTACH DATABASE 'exports/venturescope.sqlite' AS target")
assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
for(const table of ['companies','memberships','events','incubator_leads','company_facts','suggested_peers','incubator_reviews']){
  const cols=db.prepare('PRAGMA table_info('+table+')').all().map(c=>c.name).filter(c=>c!=='added').join(',')
  for(const [a,b] of [['main','target'],['target','main']]){
    const missing=db.prepare(`SELECT ${cols} FROM ${a}.${table} EXCEPT SELECT ${cols} FROM ${b}.${table} LIMIT 1`).all()
    assert.deepEqual(missing,[],table+' differs from snapshot, '+a+' minus '+b)
  }
}
console.log('Public delta and migrations match all seven snapshot tables')
db.close()
