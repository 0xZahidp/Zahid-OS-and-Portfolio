import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { writeCalendar } from '../src/lib/calendar/ics.ts';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(context.parentURL?.endsWith('/calendar/import.ts') && specifier === './dates'
      ? './dates.ts' : specifier, context);
  },
});
const { parseCalendarCsv, parseCalendarIcs } = await import('../src/lib/calendar/import.ts');
hooks.deregister();

const fields = { id: 'id', title: 'title', start: 'start', end: 'end', status: 'status', kind: 'kind' };

test('CSV preserves source identity, maps explicit dates, and keeps pending holidays dateless', () => {
  const rows = parseCalendarCsv(
    '\uFEFFid,title,start,end,kind,status\r\n0012,"Two\r\nlines",02/01/2027,,office,confirmed\r\n0013,Pending,,,holiday,undetermined',
    fields, 'DD/MM/YYYY',
  );
  assert.equal(rows[0].event.externalId, '0012');
  assert.equal(rows[0].event.title, 'Two\r\nlines');
  assert.equal(rows[0].event.end_date, '2027-01-03');
  assert.equal(rows[1].event.start_date, undefined);
});

test('CSV surfaces duplicate identity and rejects ambiguous or malformed content', () => {
  const rows = parseCalendarCsv(
    'id,title,start\n0012,One,2027-01-01\n0012,Two,2027-01-02\n0013,Three,02/03/2027',
    fields, 'YYYY-MM-DD',
  );
  assert.match(rows[0].error, /Duplicate/);
  assert.match(rows[1].error, /Duplicate/);
  assert.match(rows[2].error, /Invalid/);
  assert.throws(() => parseCalendarCsv('id,title,start\n0012,"broken', fields, 'YYYY-MM-DD'), /Unclosed/);
});

test('ICS export and import preserve all-day dates and text, and report recurrence limits', () => {
  const output = writeCalendar([
    { uid: 'sample', title: 'বাংলা, test', dateStart: '2027-01-01', dateEnd: '2027-01-02' },
    { uid: 'timed', title: 'Sample', timedStart: '2027-01-01T09:00:00+06:00', timedEnd: '2027-01-01T10:00:00+06:00' },
  ]);
  const rows = parseCalendarIcs(output);
  assert.equal(rows[0].event.title, 'বাংলা, test');
  assert.equal(rows[0].event.end_date, '2027-01-02');
  assert.equal(rows[1].event.starts_at, '2027-01-01T03:00:00Z');
  assert.match(parseCalendarIcs(output.replace('SUMMARY:Sample', 'RRULE:FREQ=DAILY\r\nSUMMARY:Sample'))[1].error, /Recurring/);
});
