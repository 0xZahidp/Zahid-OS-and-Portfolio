import assert from 'node:assert/strict';
import test from 'node:test';
import { writeCalendar } from '../src/lib/calendar/ics.ts';

test('writes exclusive all-day ends, UTC timed values, and byte-safe escaped text', () => {
  const title = 'বাংলা শিরোনাম, \n Next; '.repeat(6);
  const output = writeCalendar([
    { uid: 'all-day', title, dateStart: '2027-01-01', dateEnd: '2027-01-02', status: 'tentative' },
    { uid: 'timed', title: 'Synthetic', timedStart: '2027-01-01T00:15:00+06:00', timedEnd: '2027-01-01T01:15:00+06:00' },
  ], new Date('2026-12-22T12:00:00Z'));
  for (const line of output.split('\r\n')) assert(Buffer.byteLength(line) <= 75);
  const unfolded = output.replace(/\r\n /g, '');
  assert.match(unfolded, /UID:all-day@calendar.folioframe\r\n/);
  assert.match(unfolded, /DTSTART;VALUE=DATE:20270101\r\nDTEND;VALUE=DATE:20270102\r\nSTATUS:TENTATIVE/);
  assert.match(unfolded, /DTSTART:20261231T181500Z\r\nDTEND:20261231T191500Z/);
  assert(unfolded.includes('বাংলা শিরোনাম\\, \\n Next\\;'));
});
