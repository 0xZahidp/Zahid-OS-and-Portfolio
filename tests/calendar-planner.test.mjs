import assert from 'node:assert/strict';
import test from 'node:test';
import { suggestBreaks } from '../src/lib/calendar/planner.ts';
import { addDays } from '../src/lib/calendar/dates.ts';

const days = Array.from({ length: 5 }, (_, index) => ({
  date: addDays('2026-12-24', index),
  closed: index >= 1 && index <= 3,
  tentative: false,
  leave: false,
  remote: false,
  month: '2026-12',
  leaveYear: '2026-01-01',
}));
const options = {
  maximumLeave: 1, useTentative: false, leaveBalances: { '2026-01-01': 1 },
  wfhBalances: { '2026-12': 2 }, existingWfh: [],
  adjacentDates: (date) => [addDays(date, -1), addDays(date, 1)],
};

test('vacation maximizes actual days off, then takes the earliest tied result', () => {
  const [best] = suggestBreaks(days, { ...options, mode: 'vacation' });
  assert.equal(best.length, 4);
  assert.equal(best.remote, 0);
  assert.deepEqual(best.leaveDates, ['2026-12-24']);
});

test('remote optimization separates WFH from three actual days off', () => {
  const [best] = suggestBreaks(days, { ...options, mode: 'remote' });
  assert.equal(best.length, 5);
  assert.equal(best.off, 3);
  assert.equal(best.remote, 2);
  assert.deepEqual(best.wfhDates, ['2026-12-24', '2026-12-28']);
  assert.deepEqual(best.leaveDates, []);
});

test('tentative closures require opt-in and an adjacent booking outside the range constrains WFH', () => {
  const inputs = days.map((day, index) => ({ ...day, closed: index === 2 || index === 3, tentative: index === 1 }));
  const [confirmed] = suggestBreaks(inputs, { ...options, maximumLeave: 0, mode: 'vacation' });
  const [tentative] = suggestBreaks(inputs, { ...options, maximumLeave: 0, useTentative: true, mode: 'vacation' });
  assert.equal(confirmed.length, 2);
  assert.equal(tentative.length, 3);
  assert.deepEqual(tentative.tentativeDates, ['2026-12-25']);
  const [remote] = suggestBreaks(days, { ...options, existingWfh: ['2026-12-23'], mode: 'remote' });
  assert.equal(remote.length, 4);
});
