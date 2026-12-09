import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { addDays } from '../src/lib/calendar/dates.ts';

const browser = process.env.CALENDAR_TEST_BROWSER;
const output = process.env.CALENDAR_TEST_SCREENSHOTS;
assert(browser && output, 'Set CALENDAR_TEST_BROWSER and CALENDAR_TEST_SCREENSHOTS');
const base = 'http://127.0.0.1:3182';
const debug = 'http://127.0.0.1:9239';
const profile = await mkdtemp(join(tmpdir(), 'folioframe-browser-'));
const edge = spawn(browser, ['--headless=new', '--no-first-run', '--disable-gpu',
  '--remote-debugging-port=9239', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const connection = {};

async function retry(action) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const result = await action();
      if (result) return result;
    } catch {
      // Wait for the browser or a lazily compiled route.
    }
    await delay(500);
  }
  throw new Error('Timed out waiting for the calendar browser test');
}

try {
  await mkdir(output, { recursive: true });
  const tab = await retry(async () => (await (await fetch(`${debug}/json/list`)).json()).find((item) => item.type === 'page'));
  const ws = connection.ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const pending = new Map();
  let sequence = 0;
  const command = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  ws.addEventListener('message', ({ data }) => {
    const response = JSON.parse(data);
    if (response.id) {
      const handler = pending.get(response.id);
      pending.delete(response.id);
      if (response.error) handler.reject(new Error(response.error.message));
      else handler.resolve(response.result);
    }
    if (response.method === 'Fetch.requestPaused') {
      const { requestId, request } = response.params;
      const url = new URL(request.url);
      const start = url.searchParams.get('start');
      const end = url.searchParams.get('end');
      const days = [];
      for (let day = start; day && day < end; day = addDays(day, 1)) {
        days.push({ day, weekend: [0, 6].includes(new Date(day).getUTCDay()), holidays: [] });
      }
      const body = { today: '2026-12-09', todayStatus: 'Scheduled in office', revision: 1, days,
        nextHoliday: { title: 'Sample office closure', days: 7 }, upcoming: [], upcomingReminders: [],
        events: [
          { id: 'sample', title: 'Studio planning session', kind: 'office', status: 'confirmed', start_date: '2026-12-08', end_date: '2026-12-09' },
          { id: 'pending', title: 'Sample holiday awaiting confirmation', kind: 'holiday', status: 'undetermined' },
        ], wfh: { used: 0, reserved: 0, remaining: 2, dates: [] }, wfhDates: [], leaveDates: [], leaveYears: [], leaveRequests: [] };
      void command('Fetch.fulfillRequest', { requestId, responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
        body: Buffer.from(JSON.stringify(body)).toString('base64') });
    }
  });
  await command('Page.enable');
  await command('Fetch.enable', { patterns: [{ urlPattern: `${base}/api/admin/calendar?*` }] });
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const id = 'ee020000-0000-4000-8000-000000000001';
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'HS256' })}.${encode({ sub: id, aal: 'aal2', exp: expires })}.synthetic`;
  const session = { access_token: token, refresh_token: 'synthetic', expires_at: expires,
    user: { id, email: 'synthetic@example.invalid', aud: 'authenticated', app_metadata: {}, user_metadata: {}, factors: [] } };
  await command('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.setItem('sb-127-auth-token', ${JSON.stringify(JSON.stringify(session))});`,
  });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await command('Runtime.evaluate', { expression, returnByValue: true });
    if (exceptionDetails) throw new Error('Browser expression failed');
    return result.value;
  };
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1050, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: `${base}/admin?tab=calendar` });
  await retry(() => evaluate(`document.body.innerText.includes('Sample office closure')`));
  assert(await evaluate(`document.body.innerText.includes('Set Leave Allowance')`));
  assert.equal(await evaluate(`document.querySelector('[title="Toggle interactive live preview"]') !== null`), false);
  const focus = await evaluate(`(() => {
    const date = document.querySelector('button[id^="calendar-day-"][tabindex="0"]');
    date.focus();
    date.dispatchEvent(new KeyboardEvent('keydown',{ key:'ArrowRight', bubbles:true }));
    return document.activeElement.id !== date.id;
  })()`);
  assert(focus, 'ArrowRight should move calendar grid focus');
  await evaluate(`document.documentElement.classList.remove('dark'); document.documentElement.dataset.theme = 'light'; window.scrollTo(0, 0)`);
  const desktop = await command('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(output, 'calendar-desktop.png'), Buffer.from(desktop.data, 'base64'));
  await command('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: true });
  await delay(250);
  assert(await evaluate('document.documentElement.scrollWidth <= 320'), 'Calendar overflows the 320 px phone viewport');
  await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 900, deviceScaleFactor: 1, mobile: true });
  await delay(250);
  assert(await evaluate('document.documentElement.scrollWidth <= 375'), 'Calendar overflows the phone viewport');
  await evaluate(`document.documentElement.classList.add('dark'); document.documentElement.dataset.theme = 'dark'; window.scrollTo(0, 0)`);
  const mobile = await command('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(output, 'calendar-mobile.png'), Buffer.from(mobile.data, 'base64'));
  console.log('Desktop and phone calendar smoke checks passed against a synthetic API fixture.');
} finally {
  connection.ws?.close();
  edge.kill();
}
