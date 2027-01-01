import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'
import {catalog} from '../src/store.ts'
import {auditPeers} from '../scripts/audit.mjs'

test('peer audit independently reconciles editorial health and visible catalog with pinned inactive evidence',
  {skip:!existsSync('exports/venturescope.sqlite')||!existsSync('exports/directory.sqlite')},async t=>{
    const db=new DatabaseSync(':memory:')
    t.after(()=>db.close())
    db.exec("ATTACH DATABASE 'file:exports/venturescope.sqlite?mode=ro' AS core")
    const DB={prepare:sql=>({all:()=>({results:db.prepare(sql).all()})})}
    const legacy=await catalog(DB)
    const raw=legacy.filter(c=>c.peers.length).length
    const stats={peerProfiles:raw}
    assert.deepEqual(auditPeers(db,legacy,stats),{raw,visible:raw,inactive:0})
    db.exec("ATTACH DATABASE 'file:exports/directory.sqlite?mode=ro' AS dir; PRAGMA query_only=ON")
    stats.directory=JSON.parse(db.prepare('SELECT stats FROM directory_meta WHERE id=1').get().stats)
    const current=await catalog(DB)
    const expected={raw,visible:current.filter(c=>c.peers.length).length,inactive:current.filter(c=>c.inactiveListing).length}
    assert(expected.visible<raw&&expected.inactive>0)
    assert.deepEqual(auditPeers(db,current,stats),expected)
    assert.throws(()=>auditPeers(db,current,{...stats,directory:{revision:'wrong'}}),/revision/)
    assert.throws(()=>auditPeers(db,current,{...stats,peerProfiles:expected.visible}),/Raw peer profiles/)
    assert.throws(()=>auditPeers(db,legacy,stats),/Visible peer profiles/)
    const first=current.find(c=>c.inactiveListing)
    const original=first.inactiveListing.source
    first.inactiveListing.source='https://example.invalid/'
    assert.throws(()=>auditPeers(db,current,stats),/inactive evidence/)
    first.inactiveListing.source=original
    current.find(c=>c.peers.length).peers[0].slug=first.slug
    assert.throws(()=>auditPeers(db,current,stats),/ peers/)
  })
