import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCalendar } from './reminder.js'

const base='https://example.com/pdd/'
const now=Date.parse('2026-12-13T08:00:00+05:00')

test('calendar uses Kazakhstan time and leaves only light review on exam day',()=>{
  const ics=buildCalendar({date:'2026-12-14',enabled:true,base,now})
  assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,8)
  assert.match(ics,/DTSTART:20261213T050000Z/)
  assert.match(ics,/UID:pdd40-2026-12-14-0@pdd40.local/)
  assert.doesNotMatch(ics,/UID:pdd40-2026-12-14-[1-6]/)
  assert.match(ics,/URL:https:\/\/example.com\/pdd\/#plan-5/)
  assert.ok(ics.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
})

test('calendar honors quiet hours and disabled export',()=>{
  const input={date:'2026-12-14',enabled:true,base,now,quietFrom:'21:00',quietTo:'09:00'}
  const ics=buildCalendar(input)
  assert.equal((ics.match(/BEGIN:VALARM/g)||[]).length,6)
  assert.doesNotMatch(ics,/#plan-5|#plan-6/)
  assert.throws(()=>buildCalendar({...input,enabled:false}),/Включи/)
})
