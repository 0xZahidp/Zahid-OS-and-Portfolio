import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const executable = process.env.CALENDAR_PSQL;
assert(executable && process.env.CALENDAR_TEST_DATABASE === 'folioframe_calendar_verify',
  'Use CALENDAR_PSQL and the isolated folioframe_calendar_verify database');
const args = ['-X', '-h', '127.0.0.1', '-p', '55442', '-U', 'calendar_test',
  '-d', process.env.CALENDAR_TEST_DATABASE, '-qAt', '-v', 'ON_ERROR_STOP=1'];
const sql = (command) => exec(executable, [...args, '-c', command]);
const owner = randomUUID();
const mutation = (date, revision) => `SET ROLE service_role;
 SELECT public.calendar_write_wfh('${owner}', '${randomUUID()}', ${revision}, NULL, '${date}');`;

try {
  await sql(`INSERT INTO auth.users(id) VALUES ('${owner}');`);
  await sql(mutation('2028-01-03', 0));
  const results = await Promise.allSettled([sql(mutation('2028-01-05', 1)), sql(mutation('2028-01-07', 1))]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  const failure = results.find((result) => result.status === 'rejected');
  assert.match(failure.reason.stderr, /Calendar changed/);
  const balance = await sql(`SELECT public.calendar_wfh_month('${owner}', '2028-01-01')->>'remaining';`);
  assert.equal(balance.stdout.trim(), '0');
  await assert.rejects(sql(mutation('2028-01-11', 2)), /monthly WFH allowance is exhausted/);
  console.log('Concurrent requests for the final WFH slot committed exactly one booking.');
} finally {
  await sql(`DELETE FROM auth.users WHERE id = '${owner}';`);
}
