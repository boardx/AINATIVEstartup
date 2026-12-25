import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const commands=path=>readFileSync(path,'utf8').split('\n').filter(Boolean)
const baseline=new Set(commands('.local/published.sql'))
assert(baseline.size>0)
const delta=commands('.local/seed.sql').filter(sql=>!baseline.has(sql))
assert(delta.every(sql=>/^INSERT INTO (companies|memberships|events|incubator_leads|company_facts|incubator_reviews|suggested_peers)\(/.test(sql)))
writeFileSync('.local/delta.sql',delta.join('\n')+'\n')
console.log('Incremental public upserts',delta.length,'(deletions and renames require a separate review)')
