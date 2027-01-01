import test from 'node:test'
import assert from 'node:assert/strict'
import {calendarText,reviewDates} from '../public/recheck.js'

test('only future review days that end before expiry, across UTC year boundaries',()=>{
  const now=Date.parse('2026-12-26T23:59:59Z')/1000
  const end=now+86400*29
  const days=reviewDates(now,end,now)
  assert.deepEqual(days.map(d=>new Date(d.start*1000).toISOString().slice(0,10)),['2027-01-02','2027-01-09'])
  assert.deepEqual(reviewDates(now,end,days[0].start),[days[1]])
  assert.deepEqual(reviewDates(now,days[0].start+86399,now),[])
  assert.deepEqual(reviewDates(now,end,now-1),[])
  assert.deepEqual(reviewDates(null,end,now),[])
  for(const en of [false,true]){
    const text=calendarText(days[0].start,en,now)
    assert.match(text,/DTSTART;VALUE=DATE:20270102\r\nDTEND;VALUE=DATE:20270103/)
    assert(!/VALARM|ATTENDEE|ORGANIZER|LOCATION|account|[?&]/i.test(text))
    assert.ok(text.split('\r\n').every(s=>Buffer.byteLength(s)<=75))
  }
})

