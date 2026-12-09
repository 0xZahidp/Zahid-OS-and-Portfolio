import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, dhakaDate, monthStart, weekStart } from '../src/lib/calendar/dates.ts';

test('uses the Dhaka civil date across local midnight and year boundaries', () => {
  assert.equal(dhakaDate(new Date('2026-12-31T17:59:59Z')), '2026-12-31');
  assert.equal(dhakaDate(new Date('2026-12-31T18:00:00Z')), '2027-01-01');
  assert.equal(monthStart('2026-12-31', 1), '2027-01-01');
});

test('handles leap days and Monday week start', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(weekStart('2027-01-03'), '2026-12-28');
});
