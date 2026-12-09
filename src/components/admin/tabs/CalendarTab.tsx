'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { Button } from '@/components/ui/Button';
import { confirmModal } from '@/components/ui/ConfirmDialog';
import { addDays, calendarZone, dhakaDate, formatDay, monthStart, weekStart } from '@/lib/calendar/dates';
import { suggestBreaks, type PlannerSuggestion } from '@/lib/calendar/planner';
import { CalendarImport } from './CalendarImport';
import { CalendarControls } from './CalendarControls';

const views = ['Month', 'Week', 'Day', 'Year', 'Agenda'] as const;
type View = typeof views[number];
type Kind = 'holiday' | 'office' | 'personal';
type CalendarEvent = {
  id: string; kind: Kind; title: string; notes?: string;
  status: 'confirmed' | 'tentative' | 'undetermined' | 'cancelled';
  start_date?: string | null; end_date?: string | null;
  starts_at?: string | null; ends_at?: string | null;
};
type Day = { day: string; weekend: boolean; holidays: { id: string; title: string }[] };
type Snapshot = {
  today: string; revision: number; days: Day[]; events: CalendarEvent[];
  nextHoliday: { title: string; days: number; date?: string } | null;
  wfh: { used: number; reserved: number; remaining: number; dates: string[] };
  wfhDates: string[];
  leaveDates: string[];
  leaveYears: { starts: string; ends: string; used: number; reserved: number; remaining: number }[];
  leaveRequests: { id: string; starts: string; ends: string; cancelled: boolean }[];
  todayStatus?: string;
  upcoming?: { id: string; kind: 'office' | 'personal'; title: string; date: string }[];
  upcomingReminders?: { id: string; title: string; due_at: string }[];
};
type LeaveCommand = {
  command: 'leave'; operation: 'year' | 'book' | 'cancel';
  id?: string; start?: string; end?: string; allowance?: number; opening?: number;
};
const kinds = { holiday: 'Office Holiday', office: 'Office Event', personal: 'Personal Event' };
const control = 'w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink';
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: calendarZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function bounds(day: string, view: View) {
  if (view === 'Day') return [day, addDays(day, 1)];
  if (view === 'Week') {
    const start = weekStart(day);
    return [start, addDays(start, 7)];
  }
  if (view === 'Year') return [`${day.slice(0, 4)}-01-01`, `${Number(day.slice(0, 4)) + 1}-01-01`];
  const start = monthStart(day);
  const end = monthStart(day, 1);
  return view === 'Month' ? [weekStart(start), addDays(weekStart(addDays(end, -1)), 7)] : [start, end];
}

function occurs(event: CalendarEvent, day: string) {
  if (event.start_date && event.end_date) return event.start_date <= day && event.end_date > day;
  if (!event.starts_at || !event.ends_at) return false;
  return dhakaDate(new Date(event.starts_at)) <= day &&
    dhakaDate(new Date(Date.parse(event.ends_at) - 1)) >= day;
}

function EventEditor({ event, day, saving, error, onSave, onClose }: {
  event: CalendarEvent; day: string; saving: boolean; error: string;
  onSave: (event: CalendarEvent) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState(event.kind);
  const [status, setStatus] = useState(event.status);
  const [timed, setTimed] = useState(Boolean(event.starts_at));
  const [validation, setValidation] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const start = String(form.get('start') ?? '');
    const end = String(form.get('end') ?? '');
    if (status !== 'undetermined' && (!start || !end || (timed ? start >= end : start > end))) {
      setValidation('Choose an end on or after the start, with a later end time for timed events.');
      return;
    }
    onSave({
      id: event.id, kind, status,
      title: String(form.get('title')), notes: String(form.get('notes')),
      start_date: !timed && start ? start : null,
      end_date: !timed && end ? addDays(end, 1) : null,
      starts_at: timed && start ? `${start}:00+06:00` : null,
      ends_at: timed && end ? `${end}:00+06:00` : null,
    });
  }

  const localTime = (instant?: string | null) =>
    instant ? `${dhakaDate(new Date(instant))}T${clock.format(new Date(instant))}` : `${day}T09:00`;

  return (
    <dialog ref={dialog} onCancel={onClose} aria-labelledby="calendar-editor-title"
      className="fixed inset-x-0 bottom-0 m-0 ml-auto max-h-dvh w-full overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 text-ink backdrop:bg-black/50 sm:inset-y-0 sm:left-auto sm:h-dvh sm:max-w-md sm:rounded-none">
      <form onSubmit={submit} className="space-y-4">
        <h2 id="calendar-editor-title" className="text-lg font-semibold">Calendar entry</h2>
        <label className="block text-sm">Title<input className={control} name="title" defaultValue={event.title} maxLength={200} required autoFocus /></label>
        <label className="block text-sm">Category<select className={control} value={kind} onChange={(e) => {
          setKind(e.target.value as Kind);
          setStatus('confirmed');
          if (e.target.value === 'holiday') setTimed(false);
        }}>{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        {kind === 'holiday' && <label className="block text-sm">Holiday status<select className={control} value={status}
          onChange={(e) => setStatus(e.target.value as CalendarEvent['status'])}>
          <option value="confirmed">Confirmed</option><option value="tentative">Tentative</option><option value="undetermined">Date undetermined</option>
        </select></label>}
        {kind !== 'holiday' && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} /> Timed event in Asia/Dhaka
        </label>}
        {status !== 'undetermined' && <div key={String(timed)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block min-w-0 text-sm">Start<input name="start" className={control} required type={timed ? 'datetime-local' : 'date'}
            defaultValue={timed ? localTime(event.starts_at) : event.start_date ?? day} /></label>
          <label className="block min-w-0 text-sm">{timed ? 'End' : 'Last day'}<input name="end" className={control} required type={timed ? 'datetime-local' : 'date'}
            defaultValue={timed ? localTime(event.ends_at) : event.end_date ? addDays(event.end_date, -1) : day} /></label>
        </div>}
        <label className="block text-sm">Private notes<textarea name="notes" className={control} defaultValue={event.notes} maxLength={4000} rows={4} /></label>
        {validation && <p role="alert" className="text-sm">{validation}</p>}
        {error && <p role="alert" className="text-sm">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving…' : 'Save entry'}</Button>
          <Button type="button" onClick={onClose}>Close</Button>
          {!!event.title && <Button type="button" disabled={saving} onClick={() => setConfirmCancel(true)}>Cancel entry</Button>}
        </div>
        {confirmCancel && <div className="space-y-2 rounded-lg border border-line p-3 text-sm">
          <p>Remove this entry from active calendar views?</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={saving} onClick={() => onSave({ ...event, status: 'cancelled' })}>Confirm cancellation</Button>
            <Button type="button" onClick={() => setConfirmCancel(false)}>Keep entry</Button>
          </div>
        </div>}
      </form>
    </dialog>
  );
}

export function CalendarTab() {
  const { session } = useAdminAuth();
  const token = session?.access_token;
  const [selected, setSelected] = useState(dhakaDate);
  const [view, setView] = useState<View>('Month');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [editor, setEditor] = useState<CalendarEvent | null>(null);
  const [saving, setSaving] = useState(false);
  const [leavePanel, setLeavePanel] = useState<'year' | 'book' | null>(null);
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [plannerResults, setPlannerResults] = useState<{
    suggestions: PlannerSuggestion[]; revision: number; projection: Snapshot;
  } | null>(null);
  const [plannerBusy, setPlannerBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [start, end] = bounds(selected, view);
  const month = monthStart(selected);

  useEffect(() => {
    setSnapshot(null);
    setError('');
    if (!token) return;
    const abort = new AbortController();
    fetch(`/api/admin/calendar?start=${start}&end=${end}&month=${month}`, {
      signal: abort.signal, headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
    }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'Calendar access denied');
      if (!abort.signal.aborted) setSnapshot(body);
    }).catch((cause: Error) => {
      if (!abort.signal.aborted) setError(cause.message);
    });
    return () => abort.abort();
  }, [token, start, end, month, reload]);

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') setReload((value) => value + 1); };
    let lastDay = dhakaDate();
    const timer = window.setInterval(() => {
      const currentDay = dhakaDate();
      if (currentDay !== lastDay) { lastDay = currentDay; refresh(); }
    }, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  async function save(command: { event: CalendarEvent } | { command: 'wfh'; day?: string; previous?: string } |
    LeaveCommand | { command: 'plan'; kind: 'leave' | 'wfh'; dates: string[] }, revision = snapshot?.revision) {
    if (!snapshot || !token) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/admin/calendar', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...command, revision, requestId: crypto.randomUUID() }),
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error ?? (response.status === 401 || response.status === 403
          ? 'Verify your Studio session to continue.' : 'Unable to save calendar changes'));
      }
      setEditor(null);
      setLeavePanel(null);
      setPlannerResults(null);
      setReload((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save event');
    } finally {
      setSaving(false);
    }
  }

  function step(direction: number) {
    if (view === 'Day' || view === 'Week') setSelected(addDays(selected, direction * (view === 'Day' ? 1 : 7)));
    else setSelected(monthStart(selected, direction * (view === 'Year' ? 12 : 1)));
  }

  function moveGridFocus(e: KeyboardEvent<HTMLButtonElement>, day: string) {
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!offset) return;
    e.preventDefault();
    const next = addDays(day, offset);
    const target = document.getElementById(`calendar-day-${next}`);
    if (target) {
      setSelected(next);
      target.focus();
    }
  }

  async function plan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = new FormData(e.currentTarget);
    const from = String(input.get('from'));
    const to = addDays(String(input.get('through')), 1);
    const mode = input.get('mode') === 'remote' ? 'remote' : 'vacation';
    setPlannerBusy(true);
    setError('');
    setPlannerResults(null);
    try {
      const response = await fetch(`/api/admin/calendar?mode=planner&start=${from}&end=${to}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
      });
      const data = await response.json() as Snapshot & {
        error?: string; wfhBalances: Record<string, number>; neighborWfh: string[];
      };
      if (!response.ok) throw new Error(data.error ?? 'Unable to calculate recommendations');
      const tentativeHolidays = data.events.filter((event) => event.kind === 'holiday' && event.status === 'tentative');
      const leave = new Set(data.leaveDates);
      const wfh = new Set(data.wfhDates);
      const suggestions = suggestBreaks(data.days.map((day) => ({
        date: day.day, closed: day.weekend || day.holidays.length > 0,
        tentative: tentativeHolidays.some((event) => occurs(event, day.day)),
        leave: leave.has(day.day), remote: wfh.has(day.day), month: day.day.slice(0, 7),
        leaveYear: data.leaveYears.find((year) => year.starts <= day.day && year.ends > day.day)?.starts ?? null,
      })), {
        mode, maximumLeave: Number(input.get('budget')), useTentative: input.has('tentative'),
        leaveBalances: Object.fromEntries(data.leaveYears.map((year) => [year.starts, year.remaining])),
        wfhBalances: data.wfhBalances, existingWfh: data.neighborWfh,
        adjacentDates: (day) => [addDays(day, -1), addDays(day, 1)],
      });
      setPlannerResults({ suggestions, revision: data.revision, projection: data });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to calculate recommendations');
    } finally {
      setPlannerBusy(false);
    }
  }

  async function download(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = new FormData(e.currentTarget);
    const params = new URLSearchParams({
      start: String(input.get('from')), end: addDays(String(input.get('through')), 1), format: 'ics',
    });
    for (const category of input.getAll('category')) params.append('category', String(category));
    if (input.has('notes')) params.set('notes', 'true');
    if (!params.has('category')) { setError('Select at least one category to export.'); return; }
    setError('');
    try {
      const response = await fetch(`/api/admin/calendar?${params}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      if (!response.ok) throw new Error((await response.json()).error ?? 'Unable to export calendar');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'folioframe-calendar.ics';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to export calendar');
    }
  }

  const events = useMemo(() => snapshot?.events.filter((event) =>
    (!category || category === event.kind) && event.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())) ?? [], [snapshot, category, search]);
  const eventDays = useMemo(() => {
    const index = new Map<string, CalendarEvent[]>();
    for (const { day } of snapshot?.days ?? []) index.set(day, events.filter((event) => occurs(event, day)));
    return index;
  }, [snapshot, events]);
  if (!token) return <p className="p-6 text-sm">Sign in with two-factor authentication to open Calendar.</p>;
  const days = snapshot?.days ?? [];
  const shownDays = view === 'Day' || view === 'Month' ? days.filter((item) => item.day === selected) : days;
  const pending = events.filter((event) => event.status === 'undetermined');
  const leaveYear = snapshot?.leaveYears.find((year) => year.starts <= selected && year.ends > selected);
  const leavePreview = days.filter((item) => item.day >= leaveStart && item.day <= leaveEnd && !item.weekend && !item.holidays.length);
  const selectedMonthDays = days.filter((item) => item.day.startsWith(month.slice(0, 7)));
  const period = view === 'Year' ? selected.slice(0, 4) : formatDay(selected, { month: 'long', year: 'numeric' });
  const todayStatus = snapshot?.todayStatus;
  return (
    <section className="mx-auto flex max-w-screen-2xl flex-col gap-4 p-3 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-semibold">{period}</h2><p className="text-sm text-ink-3">{calendarZone}</p></div>
        <Button variant="primary" disabled={!snapshot} onClick={() => setEditor({
          id: crypto.randomUUID(), kind: 'personal', title: '', status: 'confirmed',
        })}><Plus size={16} /> Add entry</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface-2 p-3 text-sm">
          <p className="text-ink-3">Today in Dhaka</p>
          <p className="font-semibold">{snapshot?.today ?? dhakaDate()}{todayStatus ? ` · ${todayStatus}` : ''}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface-2 p-3 text-sm">
          <p className="text-ink-3">Next confirmed office holiday</p>
          <p className="font-semibold">{snapshot?.nextHoliday ? `${snapshot.nextHoliday.title} · ${snapshot.nextHoliday.days === 0 ? 'Today' : `${snapshot.nextHoliday.days} days`}` : '—'}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button aria-label="Previous period" onClick={() => step(-1)}><ChevronLeft size={16} /></Button>
        <Button onClick={() => setSelected(dhakaDate())}>Today</Button>
        <Button aria-label="Next period" onClick={() => step(1)}><ChevronRight size={16} /></Button>
        <input aria-label="Jump to date" type="date" value={selected} className={`${control} !w-auto`} onChange={(e) => { if (e.target.value) setSelected(e.target.value); }} />
        <select aria-label="Calendar view" className={`${control} !w-auto`} value={view} onChange={(e) => setView(e.target.value as View)}>
          {views.map((item) => <option key={item}>{item}</option>)}
        </select>
        <input aria-label="Search event titles" placeholder="Search titles" value={search} className={`${control} !w-auto max-w-full`} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Event category" className={`${control} !w-auto`} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {error && <div role="alert" className="rounded-xl border border-line p-3 text-sm">{error} <Button size="sm" onClick={() => setReload((value) => value + 1)}>Reload</Button></div>}
      {!snapshot && !error && <div role="status" className="h-40 rounded-xl bg-surface-2 p-3 motion-safe:animate-pulse">Loading calendar…</div>}
      {snapshot && view === 'Month' && <div className="grid grid-cols-7 overflow-hidden rounded-xl border border-line">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label) => <div key={label} className="p-1 text-center text-xs text-ink-3 sm:p-2">{label}</div>)}
        {days.map(({ day, weekend, holidays }) => {
          const entries = eventDays.get(day) ?? [];
          return <button key={day} id={`calendar-day-${day}`} tabIndex={selected === day ? 0 : -1} onKeyDown={(e) => moveGridFocus(e, day)}
            aria-pressed={selected === day} aria-label={`${formatDay(day, { dateStyle: 'full' })}, ${entries.length} entries`}
            onClick={() => { setSelected(day); if (day < monthStart(selected) || day >= monthStart(selected, 1)) setView('Day'); }}
            className={`min-h-12 min-w-0 border-t border-line p-1 text-left text-xs focus-visible:outline focus-visible:outline-2 sm:min-h-20 sm:p-2 ${selected === day || weekend || holidays.length ? 'bg-surface-2' : 'bg-surface'}`}>
            <span className={selected === day ? 'font-bold text-brand-600 dark:text-brand-300' : ''}>{Number(day.slice(-2))}</span>
            <span className="ml-1 text-ink-3 sm:hidden">{entries.length ? '•' : ''}</span>
            {entries.slice(0, 2).map((entry) => <span key={entry.id} className="hidden truncate text-ink-3 sm:block">{entry.title}</span>)}
            {entries.length > 2 && <span className="hidden text-ink-3 sm:block">+{entries.length - 2} more</span>}
          </button>;
        })}
      </div>}
      {snapshot && view === 'Year' && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 12 }, (_, index) => monthStart(start, index)).map((month) => {
          const total = days.filter((item) => item.day.slice(0, 7) === month.slice(0, 7) && (item.weekend || item.holidays.length)).length;
          return <button key={month} className="rounded-xl border border-line p-3 text-left" onClick={() => { setSelected(month); setView('Month'); }}>
            <div className="font-semibold">{formatDay(month, { month: 'long' })}</div><div className="text-sm text-ink-3">{total} closure days</div>
          </button>;
        })}
      </div>}
      {snapshot && view !== 'Year' && <div className={view === 'Week' ? 'grid gap-2 xl:grid-cols-7' : 'space-y-2'}>
        {shownDays.filter(({ day }) => view !== 'Agenda' || eventDays.get(day)?.length ||
          snapshot.wfhDates.includes(day) || snapshot.leaveDates.includes(day)).map(({ day, weekend }) => {
          const entries = eventDays.get(day) ?? [];
          return <article key={day} className="min-w-0 rounded-xl border border-line bg-surface p-3">
            <h3 className="mb-2 flex flex-wrap items-center gap-2 font-semibold"><CalendarDays size={15} />{formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' })}</h3>
            {weekend && <p className="text-sm text-ink-3">Weekly holiday</p>}
            {snapshot.wfhDates.includes(day) && <p className="text-sm text-ink-3">Working from home</p>}
            {snapshot.leaveDates.includes(day) && <p className="text-sm text-ink-3">Annual leave</p>}
            {!entries.length && !weekend && !snapshot.wfhDates.includes(day) && !snapshot.leaveDates.includes(day) && <p className="text-sm text-ink-3">No matching entries</p>}
            {entries.map((event) => <button key={event.id} onClick={() => setEditor(event)} className="mt-1 block w-full rounded-lg bg-surface-2 p-2 text-left text-sm [overflow-wrap:anywhere]">
              <span className="block font-medium">{event.title}</span>
              <span className="text-xs text-ink-3">{kinds[event.kind]}{event.status === 'tentative' ? ' · Tentative' : ''}{event.starts_at ? ` · ${clock.format(new Date(event.starts_at))}` : ''}</span>
            </button>)}
          </article>;
        })}
        {view === 'Agenda' && !events.some((event) => event.status !== 'undetermined') &&
          !snapshot.wfhDates.length && !snapshot.leaveDates.length && <p className="text-sm text-ink-3">No matching entries in this period.</p>}
      </div>}
      {pending.length > 0 && <section className="rounded-xl border border-line p-3"><h3 className="font-semibold">Holidays awaiting a date</h3>
        {pending.map((event) => <button key={event.id} className="mt-2 block rounded-lg bg-surface-2 px-3 py-2 text-left text-sm" onClick={() => setEditor(event)}>{event.title}</button>)}
      </section>}
      {snapshot?.upcoming && <details className="rounded-2xl border border-line bg-surface-2 p-3 text-sm">
        <summary className="cursor-pointer font-semibold">Upcoming events and reminders</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {(['office', 'personal'] as const).map((kind) => {
            const upcoming = snapshot.upcoming?.filter((event) => event.kind === kind) ?? [];
            return <div key={kind}>
              <h3 className="font-semibold">{kind === 'office' ? 'Office events' : 'Personal events'}</h3>
              {upcoming.length === 0 && <p className="text-ink-3">No upcoming events.</p>}
              {upcoming.map((event) => <button type="button" key={event.id} className="mt-1 block text-left underline [overflow-wrap:anywhere]"
                onClick={() => { setSelected(event.date); setView('Day'); }}>{event.date} · {event.title}</button>)}
            </div>;
          })}
          <div><h3 className="font-semibold">Reminders</h3>
            {!snapshot.upcomingReminders?.length && <p className="text-ink-3">No open reminders.</p>}
            {snapshot.upcomingReminders?.map((reminder) => <p key={reminder.id} className="mt-1 [overflow-wrap:anywhere]">
              {new Date(reminder.due_at).toLocaleString('en', { timeZone: calendarZone })} · {reminder.title}
            </p>)}
          </div>
        </div>
      </details>}
      {snapshot && <section aria-label="Monthly WFH" className="rounded-2xl border border-line bg-surface-2 p-3">
        <h3 className="font-semibold">WFH · {formatDay(month, { month: 'long', year: 'numeric' })}</h3>
        <p className="text-sm text-ink-3">{snapshot.wfh.used} used · {snapshot.wfh.reserved} reserved · {snapshot.wfh.remaining} remaining</p>
        <ul className="mt-2 space-y-2">
          {snapshot.wfh.dates.map((day) => <li key={day} className="flex flex-wrap items-center gap-2 text-sm">
            <span>{formatDay(day, { dateStyle: 'medium' })}</span>
            <Button size="sm" disabled={saving || selected === day} onClick={() => void save({ command: 'wfh', previous: day, day: selected })}>Move to selected date</Button>
            <Button size="sm" disabled={saving} onClick={() => void save({ command: 'wfh', previous: day })}>Cancel WFH</Button>
          </li>)}
        </ul>
        <Button size="sm" className="mt-2" disabled={saving || snapshot.wfhDates.includes(selected)}
          onClick={() => void save({ command: 'wfh', day: selected })}>Book WFH for {formatDay(selected, { month: 'short', day: 'numeric' })}</Button>
      </section>}
      {snapshot && <section aria-label="Annual leave" className="space-y-2 rounded-2xl border border-line bg-surface-2 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h3 className="font-semibold">Annual leave</h3>
            {leaveYear && <p className="text-sm text-ink-3">{leaveYear.used} used · {leaveYear.reserved} reserved · {leaveYear.remaining} remaining</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => {
              setLeaveStart(leaveYear?.starts ?? `${selected.slice(0, 4)}-01-01`);
              setLeaveEnd(leaveYear ? addDays(leaveYear.ends, -1) : `${selected.slice(0, 4)}-12-31`);
              setLeavePanel('year');
            }}>{leaveYear ? 'Edit leave allowance' : 'Set Leave Allowance'}</Button>
            {leaveYear && <Button size="sm" onClick={() => {
              setLeaveStart(selected); setLeaveEnd(selected); setLeavePanel('book');
            }}>Book leave</Button>}
          </div>
        </div>
        {leavePanel && <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault();
          if (leaveStart > leaveEnd) { setError('The last day must be on or after the start date.'); return; }
          const form = new FormData(e.currentTarget);
          void save({ command: 'leave', operation: leavePanel, id: crypto.randomUUID(),
            start: leaveStart, end: addDays(leaveEnd, 1),
            ...(leavePanel === 'year' ? { allowance: Number(form.get('allowance')), opening: Number(form.get('opening')) } : {}),
          });
        }}>
          <label className="min-w-0 text-sm">Start<input className={control} type="date" value={leaveStart} required onChange={(e) => setLeaveStart(e.target.value)} /></label>
          <label className="min-w-0 text-sm">Last day<input className={control} type="date" value={leaveEnd} required onChange={(e) => setLeaveEnd(e.target.value)} /></label>
          {leavePanel === 'year' ? <>
            <label className="text-sm">Entitlement<input className={control} type="number" name="allowance" min={0} max={366} required /></label>
            <label className="text-sm">Previously used<input className={control} type="number" name="opening" min={0} max={366} defaultValue={0} required /></label>
          </> : <p className="text-sm sm:col-span-2">{leaveStart >= start && leaveEnd < end
            ? `${leavePreview.length} chargeable dates: ${leavePreview.map(({ day }) => day).join(', ') || 'none'}`
            : 'Choose a wider calendar view to preview every chargeable date.'}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" size="sm" disabled={saving || (leavePanel === 'book' && !(leaveStart >= start && leaveEnd < end && leavePreview.length))} variant="primary">Confirm</Button>
            <Button type="button" size="sm" onClick={() => setLeavePanel(null)}>Close</Button>
          </div>
        </form>}
        {snapshot.leaveRequests.map((request) => <div key={request.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span>{request.starts} to {addDays(request.ends, -1)}{request.cancelled ? ' · Cancelled' : ''}</span>
          {!request.cancelled && <Button size="sm" disabled={saving} onClick={() => void save({ command: 'leave', operation: 'cancel', id: request.id })}>Cancel leave</Button>}
        </div>)}
      </section>}
      {snapshot && (view === 'Month' || view === 'Agenda') && <p className="text-sm text-ink-3">
        {selectedMonthDays.filter((item) => !item.weekend && !item.holidays.length).length} scheduled working days ·{' '}
        {selectedMonthDays.filter((item) => item.weekend || item.holidays.length || snapshot.leaveDates.includes(item.day)).length} days off ·{' '}
        {selectedMonthDays.filter((item) => !item.weekend && !item.holidays.length && !snapshot.leaveDates.includes(item.day) && !snapshot.wfhDates.includes(item.day)).length} scheduled in-office days
      </p>}
      {snapshot && <section className="space-y-3 rounded-2xl border border-line p-3">
        <Button onClick={() => setPlannerOpen((open) => !open)} aria-expanded={plannerOpen}>Vacation and WFH planner</Button>
        {plannerOpen && <>
          <form onSubmit={(event) => void plan(event)} className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm">First date<input className={control} name="from" type="date" defaultValue={selected} required /></label>
            <label className="text-sm">Last date<input className={control} name="through" type="date" defaultValue={addDays(monthStart(selected, 1), -1)} required /></label>
            <label className="text-sm">Goal<select className={control} name="mode"><option value="vacation">Consecutive days off</option><option value="remote">Consecutive days away from the office</option></select></label>
            <label className="text-sm">Maximum additional leave days<input className={control} name="budget" type="number" min={0} max={366} defaultValue={0} required /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tentative" /> Include tentative closures</label>
            <Button type="submit" disabled={plannerBusy} variant="primary">{plannerBusy ? 'Calculating…' : 'Find dates'}</Button>
          </form>
          {plannerResults?.suggestions.length === 0 && <p className="text-sm text-ink-3">No eligible breaks in this period.</p>}
          {plannerResults?.suggestions.map((result) => <article key={result.start} className="rounded-xl bg-surface-2 p-3 text-sm">
            <h3 className="font-semibold">{result.start} to {result.end}</h3>
            <p>{result.length} days away from the office · {result.off} days off · {result.remote} remote working days</p>
            {!!result.leaveDates.length && <p>Additional leave: {result.leaveDates.join(', ')}</p>}
            {!!result.wfhDates.length && <p>Recommended WFH: {result.wfhDates.join(', ')}</p>}
            {!!result.tentativeDates.length && <p>Depends on tentative dates: {result.tentativeDates.join(', ')}</p>}
            <details className="mt-2">
              <summary className="cursor-pointer">Review day-by-day breakdown</summary>
              <ul className="mt-2 max-h-52 space-y-1 overflow-auto">
                {plannerResults.projection.days.filter(({ day }) => day >= result.start && day <= result.end)
                  .map(({ day, weekend, holidays }) => {
                    const meetings = plannerResults.projection.events.filter((entry) => entry.kind !== 'holiday' && occurs(entry, day));
                    const labels = [
                      ...(weekend ? ['Weekly holiday'] : []),
                      ...holidays.map(({ title }) => title),
                      ...(result.tentativeDates.includes(day) ? ['Tentative closure'] : []),
                      ...(plannerResults.projection.wfhDates.includes(day) ? ['Booked WFH'] : []),
                      ...(plannerResults.projection.leaveDates.includes(day) ? ['Booked leave'] : []),
                      ...(result.wfhDates.includes(day) ? ['Suggested WFH'] : []),
                      ...(result.leaveDates.includes(day) ? ['Additional leave'] : []),
                      ...meetings.map(({ title }) => `Scheduled event: ${title}`),
                    ];
                    return <li key={day} className="[overflow-wrap:anywhere]">{day} · {labels.join(' · ')}</li>;
                  })}
              </ul>
            </details>
            <Button type="button" size="sm" className="mt-2" onClick={() => {
              setSelected(result.start);
              setView('Month');
              setPlannerOpen(false);
            }}>Review dates</Button>
            {!result.tentativeDates.length && (result.leaveDates.length > 0 || result.wfhDates.length > 0) &&
              <Button type="button" size="sm" variant="primary" className="ml-2 mt-2" disabled={saving}
                onClick={() => void (async () => {
                  const kind = result.leaveDates.length ? 'leave' : 'wfh';
                  const dates = kind === 'leave' ? result.leaveDates : result.wfhDates;
                  if (await confirmModal({ title: `Book ${kind === 'leave' ? 'annual leave' : 'WFH'}?`,
                    message: dates.join(', '), confirmText: 'Book these dates' })) {
                    await save({ command: 'plan', kind, dates }, plannerResults.revision);
                  }
                })()}>Book these dates</Button>}
          </article>)}
        </>}
      </section>}
      {snapshot && <section className="rounded-2xl border border-line p-3">
        <Button onClick={() => setExportOpen((open) => !open)} aria-expanded={exportOpen}>Export calendar</Button>
        {exportOpen && <form onSubmit={(event) => void download(event)} className="mt-3 grid gap-2 sm:grid-cols-2">
          <p className="text-sm text-ink-3 sm:col-span-2">Download an ICS snapshot. Importing it elsewhere creates a copy of the selected data.</p>
          <label className="text-sm">First date<input className={control} name="from" type="date" defaultValue={start} required /></label>
          <label className="text-sm">Last date<input className={control} name="through" type="date" defaultValue={addDays(end, -1)} required /></label>
          {Object.entries({ ...kinds, weekly: 'Weekly holidays', wfh: 'WFH', leave: 'Annual leave', reminder: 'Open reminders' }).map(([key, label]) =>
            <label key={key} className="flex items-center gap-2 text-sm"><input name="category" type="checkbox" value={key} defaultChecked={key in kinds} />{label}</label>)}
          <label className="flex items-center gap-2 text-sm"><input name="notes" type="checkbox" />Include private notes</label>
          <Button variant="primary" type="submit">Download ICS</Button>
        </form>}
      </section>}
      {snapshot && <div className="grid gap-4 lg:grid-cols-2">
        <CalendarImport token={token} revision={snapshot.revision} onImported={() => setReload((value) => value + 1)} />
        <CalendarControls token={token} revision={snapshot.revision} today={snapshot.today}
          events={snapshot.events} onSaved={() => setReload((value) => value + 1)}
          presets={[
            ...(snapshot.nextHoliday?.date ? [{ title: snapshot.nextHoliday.title, date: snapshot.nextHoliday.date }] : []),
            ...(snapshot.wfhDates.includes(selected) ? [{ title: 'WFH', date: selected }] : []),
            ...(snapshot.leaveDates.includes(selected) ? [{ title: 'Annual leave', date: selected }] : []),
          ]} />
      </div>}
      {editor && <EventEditor key={editor.id} event={editor} day={selected} saving={saving} error={error} onClose={() => setEditor(null)} onSave={(event) => void save({ event })} />}
    </section>
  );
}
