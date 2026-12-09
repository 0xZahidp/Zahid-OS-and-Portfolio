import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

// Run against the dev server on 3182 with its Supabase URL set to this loopback mock.
const app = 'http://127.0.0.1:3182';
const owner = 'ee020000-0000-4000-8000-000000000001';
const other = 'ee020000-0000-4000-8000-000000000099';
const marker = 'Calendar test record 801d';
const encode = (part) => Buffer.from(JSON.stringify(part)).toString('base64url');
const jwt = (sub, aal) => `${encode({ alg: 'HS256' })}.${encode({ sub, aal })}.synthetic`;
const ownerToken = jwt(owner, 'aal2');
const weakToken = jwt(owner, 'aal1');
const wrongToken = jwt(other, 'aal2');
let unavailable = false;
let writes = 0;

const server = createServer((request, response) => {
  const { url, headers } = request;
  const send = (status, payload) => {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(payload));
  };
  if (url === '/auth/v1/user') {
    if (![`Bearer ${ownerToken}`, `Bearer ${weakToken}`, `Bearer ${wrongToken}`].includes(headers.authorization)) {
      send(401, { message: 'Synthetic auth rejected' });
      return;
    }
    const id = headers.authorization === `Bearer ${wrongToken}` ? other : owner;
    send(200, { id, aud: 'authenticated', email: 'synthetic@example.invalid', email_confirmed_at: '2026-01-01T00:00:00Z' });
  } else if (url === '/rest/v1/rpc/calendar_studio') {
    if (unavailable) send(503, { code: 'synthetic_outage', message: 'Private infrastructure detail' });
    else send(200, { revision: 0, events: [{ title: marker }] });
  } else if (url === '/rest/v1/rpc/calendar_write_event') {
    writes++;
    send(200, 1);
  } else {
    send(200, []);
  }
});
server.listen(55443, '127.0.0.1');
await once(server, 'listening');

async function calendar(token, options = {}) {
  const headers = { ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${app}/api/admin/calendar?start=2026-12-01&end=2027-01-01`, { ...options, headers });
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  return response;
}

try {
  assert.equal((await calendar()).status, 401);
  assert.equal((await calendar(undefined, { headers: { Cookie: 'folioframe_local_dev_bypass=true' } })).status, 401);
  assert.equal((await calendar(weakToken)).status, 403);
  assert.equal((await calendar(wrongToken)).status, 403);
  const valid = await calendar(ownerToken);
  assert.equal(valid.status, 200);
  assert.equal((await valid.json()).events[0].title, marker);

  const event = { id: randomUUID(), kind: 'personal', title: 'Synthetic', status: 'confirmed',
    start_date: '2026-12-10', end_date: '2026-12-11' };
  const body = JSON.stringify({ event, revision: 0, requestId: randomUUID() });
  const post = (origin) => calendar(ownerToken, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body,
  });
  assert.equal((await post('https://invalid.example')).status, 403);
  assert.equal(writes, 0);
  assert.equal((await post(app)).status, 200);
  assert.equal(writes, 1);

  unavailable = true;
  const outage = await calendar(ownerToken);
  assert.equal(outage.status, 503);
  assert.deepEqual(await outage.json(), { error: 'Calendar storage is unavailable' });
  unavailable = false;
  assert.equal((await calendar(ownerToken)).status, 200);

  for (const path of ['/', '/os', '/travel', '/api/os/settings', '/api/os/travel', '/api/content']) {
    const response = await fetch(app + path);
    assert(!(await response.text()).includes(marker), `Private test marker appeared at ${path}`);
  }
  assert.equal((await fetch(app + '/api/admin/calendar/dispatch', { method: 'POST' })).status, 403);
  console.log('Calendar API authorization, origin, no-store, outage and public payload smoke checks passed with synthetic Auth/REST.');
} finally {
  server.close();
}
