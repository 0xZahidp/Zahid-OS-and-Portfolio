'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { calendarZone } from '@/lib/calendar/dates';

type Reminder = { id: string; event_id?: string | null; title: string; due_at: string; state: 'open' | 'completed' | 'dismissed' };
type Policy = { effective_from: string; weekend: number[]; wfh_quota: number };
type EmailPreferences = {
  enabled: boolean; verified: boolean; deliveryConfigured: boolean;
  history: { due_at: string; state: string; attempts: number }[];
};
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const control = 'w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink';

export function CalendarControls({ token, revision, today, events, presets, onSaved }: {
  token: string; revision: number; today: string; events: { id: string; title: string }[];
  presets: { title: string; date: string }[]; onSaved: () => void;
}) {
  const [panel, setPanel] = useState<'policy' | 'reminder' | null>(null);
  const [data, setData] = useState<{ reminders: Reminder[]; policies: Policy[] } | null>(null);
  const [email, setEmail] = useState<EmailPreferences | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');

  useEffect(() => {
    if (!panel) return;
    const abort = new AbortController();
    setData(null);
    const query = (mode: string) => fetch(`/api/admin/calendar?mode=${mode}&start=${today}&end=${today}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: abort.signal,
    });
    query('controls').then(async (response) => {
      if (!response.ok) throw new Error('Unable to load calendar controls');
      const payload = await response.json();
      if (!abort.signal.aborted) setData(payload);
    }).catch((cause: Error) => { if (!abort.signal.aborted) setError(cause.message); });
    if (panel === 'reminder') {
      query('email').then(async (response) => {
        if (!response.ok) throw new Error('Unable to load email preferences');
        const payload = await response.json();
        if (!abort.signal.aborted) setEmail(payload);
      }).catch((cause: Error) => { if (!abort.signal.aborted) setError(cause.message); });
    }
    return () => abort.abort();
  }, [panel, refresh, revision, today, token]);

  async function save(command: 'policy' | 'reminder', body: object) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/calendar', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ command, body, revision, requestId: crypto.randomUUID() }), cache: 'no-store',
      });
      if (!response.ok) throw new Error((await response.json()).error ?? 'Unable to save');
      onSaved();
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save');
    } finally {
      setBusy(false);
    }
  }

  function submitPolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void save('policy', { effective_from: `${form.get('month')}-01`,
      weekend: form.getAll('weekend').map(Number), wfh_quota: Number(form.get('quota')) });
  }

  function submitReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const target = Date.parse(`${due}:00+06:00`);
    const advance = Number(form.get('advance'));
    if (!Number.isFinite(target) || !Number.isInteger(advance) || advance < 0 || advance > 10080) {
      setError('Choose a valid reminder date and advance time');
      return;
    }
    void save('reminder', { id: crypto.randomUUID(), title, event_id: form.get('event') || null,
      due_at: new Date(target - advance * 60_000).toISOString(), state: 'open' });
  }

  async function setEmailEnabled(enabled: boolean) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/calendar', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: 'email', enabled, revision, requestId: crypto.randomUUID() }), cache: 'no-store',
      });
      if (!response.ok) throw new Error((await response.json()).error ?? 'Unable to save email preference');
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save email preference');
    } finally {
      setBusy(false);
    }
  }

  const policy = data?.policies[0];
  return <section className="space-y-3 rounded-2xl border border-line p-3">
    <div className="flex flex-wrap gap-2">
      <Button aria-expanded={panel === 'policy'} onClick={() => { setPanel(panel === 'policy' ? null : 'policy'); setError(''); }}>Work policies</Button>
      <Button aria-expanded={panel === 'reminder'} onClick={() => { setPanel(panel === 'reminder' ? null : 'reminder'); setError(''); }}>Reminders</Button>
    </div>
    {error && <p role="alert" className="text-sm">{error}</p>}
    {panel && !data && !error && <p role="status" className="text-sm">Loading…</p>}
    {panel === 'policy' && data && <>
      <ul className="space-y-1 text-sm text-ink-3">
        {!data.policies.length && <li>Default policy · Saturday and Sunday off · 2 WFH days a month</li>}
        {data.policies.map((item) => <li key={item.effective_from}>{item.effective_from} · {item.weekend.map((day) => weekdays[day - 1]).join(', ') || 'No weekly holidays'} · {item.wfh_quota} WFH days</li>)}
      </ul>
      <form onSubmit={submitPolicy} className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">Effective month<input className={control} name="month" type="month" min={today.slice(0, 7)} required /></label>
        <label className="text-sm">Monthly WFH allowance<input className={control} name="quota" type="number" min={0} max={31} defaultValue={policy?.wfh_quota ?? 2} required /></label>
        <fieldset className="flex flex-wrap gap-3 sm:col-span-2"><legend className="text-sm">Weekly holidays</legend>
          {weekdays.map((name, index) => <label key={name} className="flex items-center gap-1 text-sm">
            <input type="checkbox" name="weekend" value={index + 1} defaultChecked={(policy?.weekend ?? [6, 7]).includes(index + 1)} />{name}
          </label>)}
        </fieldset>
        <Button variant="primary" type="submit" disabled={busy}>Save effective policy</Button>
      </form>
    </>}
    {panel === 'reminder' && data && <>
      {email && <section className="space-y-2 rounded-lg bg-surface-2 p-3 text-sm">
        <h3 className="font-semibold">Reminder email</h3>
        <p>Delivery goes to your verified Studio email and contains a link to Calendar.</p>
        {!email.deliveryConfigured && <p>Delivery is disabled in this environment.</p>}
        {!email.verified && <p>Verify your Studio email to enable this preference.</p>}
        <Button size="sm" disabled={busy || (!email.enabled && !email.verified)}
          onClick={() => void setEmailEnabled(!email.enabled)}>{email.enabled ? 'Turn off reminder email' : 'Opt in to reminder email'}</Button>
        {email.history.length > 0 && <details><summary className="cursor-pointer">Delivery history</summary>
          <ul className="mt-2 space-y-1">{email.history.map((item, index) => <li key={index}>
            {new Date(item.due_at).toLocaleString('en', { timeZone: calendarZone })} · {item.state} · {item.attempts} attempts
          </li>)}</ul>
        </details>}
      </section>}
      <form onSubmit={submitReminder} className="grid gap-2 sm:grid-cols-2">
        {!!presets.length && <div className="flex flex-wrap gap-2 sm:col-span-2">
          {presets.map((preset, index) => <Button size="sm" key={index} type="button" onClick={() => {
            setTitle(preset.title); setDue(`${preset.date}T09:00`);
          }}>Remind me about {preset.title}</Button>)}
        </div>}
        <label className="text-sm">Title<input className={control} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required /></label>
        <label className="min-w-0 text-sm">Date and time in Asia/Dhaka<input className={control} value={due} onChange={(e) => setDue(e.target.value)} type="datetime-local" required /></label>
        <label className="text-sm">Notify minutes before<input className={control} name="advance" type="number" min={0} max={10080} defaultValue={0} required /></label>
        <label className="text-sm">Linked entry<select className={control} name="event"><option value="">Standalone</option>
          {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
        </select></label>
        <Button variant="primary" type="submit" disabled={busy}>Add reminder</Button>
      </form>
      {!data.reminders.length && <p className="text-sm text-ink-3">No reminders yet.</p>}
      <ul className="space-y-2">
        {data.reminders.map((reminder) => <li key={reminder.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 p-2 text-sm">
          <span className="font-semibold">{reminder.title}</span>
          <span className="text-ink-3">{new Date(reminder.due_at).toLocaleString('en', { timeZone: calendarZone })} · {reminder.state === 'open' && Date.parse(reminder.due_at) <= Date.now() ? 'Due' : reminder.state}</span>
          {reminder.state === 'open' ? <>
            <Button size="sm" disabled={busy} onClick={() => void save('reminder', { ...reminder, state: 'completed' })}>Complete</Button>
            <Button size="sm" disabled={busy} onClick={() => void save('reminder', { ...reminder, state: 'dismissed' })}>Dismiss</Button>
          </> : <Button size="sm" disabled={busy} onClick={() => void save('reminder', { ...reminder, state: 'open' })}>Reopen</Button>}
        </li>)}
      </ul>
    </>}
  </section>;
}
