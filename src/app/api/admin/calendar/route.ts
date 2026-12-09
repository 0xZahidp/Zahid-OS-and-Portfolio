import { NextRequest, NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/auth/admin-auth';
import { supabaseServer } from '@/lib/supabase/server';
import { addDays, dhakaDate } from '@/lib/calendar/dates';
import { writeCalendar, type ExportItem } from '@/lib/calendar/ics';
import { parseCalendarCsv, parseCalendarIcs } from '@/lib/calendar/import';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store' };
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { headers, status });
}

function isDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

export async function GET(req: NextRequest) {
  const auth = await verifyAdmin(req, true);
  if ('status' in auth) return reply({ error: 'Calendar access denied' }, auth.status);

  const start = req.nextUrl.searchParams.get('start');
  const end = req.nextUrl.searchParams.get('end');
  const month = req.nextUrl.searchParams.get('month') ?? start;
  if (!isDate(start) || !isDate(end) || !isDate(month)) return reply({ error: 'Enter valid calendar dates' }, 400);

  try {
    if (req.nextUrl.searchParams.get('mode') === 'email') {
      const result = await supabaseServer().rpc('calendar_email_preferences', { p_owner: auth.ownerId });
      return result.error ? reply({ error: 'Email preferences are unavailable' }, 503)
        : reply({ ...result.data, verified: Boolean(auth.verifiedEmail), deliveryConfigured: process.env.CALENDAR_EMAIL_ENABLED === 'true' });
    }
    if (req.nextUrl.searchParams.get('mode') === 'controls') {
      const result = await supabaseServer().rpc('calendar_controls', { p_owner: auth.ownerId });
      return result.error ? reply({ error: 'Calendar settings are unavailable' }, 503) : reply(result.data);
    }
    const planner = req.nextUrl.searchParams.get('mode') === 'planner';
    const args = { p_owner: auth.ownerId, p_start: start, p_end: end };
    const format = req.nextUrl.searchParams.get('format');
    const result = planner ? await supabaseServer().rpc('calendar_planner', args)
      : await supabaseServer().rpc(format === 'ics' ? 'calendar_workspace' : 'calendar_studio', { ...args, p_month: month });
    if (!result.error && format === 'ics') {
      const categories = new Set(req.nextUrl.searchParams.getAll('category'));
      const includeNotes = req.nextUrl.searchParams.get('notes') === 'true';
      const items: ExportItem[] = [];
      for (const event of result.data.events) {
        if (!categories.has(event.kind) || event.status === 'undetermined') continue;
        items.push({
          uid: String(event.id), title: String(event.title), status: event.status,
          notes: includeNotes ? event.notes : undefined,
          dateStart: event.start_date, dateEnd: event.end_date, timedStart: event.starts_at, timedEnd: event.ends_at,
        });
      }
      for (const [category, dates, title] of [
        ['wfh', result.data.wfhDates, 'Working from home'],
        ['leave', result.data.leaveDates, 'Annual leave'],
        ['weekly', result.data.days.filter((day: { weekend: boolean }) => day.weekend).map((day: { day: string }) => day.day), 'Weekly holiday'],
      ] as const) {
        if (!categories.has(category)) continue;
        for (const date of dates) items.push({ uid: `${category}-${date}`, title, dateStart: date, dateEnd: addDays(date, 1) });
      }
      if (categories.has('reminder')) {
        const controls = await supabaseServer().rpc('calendar_controls', { p_owner: auth.ownerId });
        if (controls.error) return reply({ error: 'Calendar reminders are unavailable' }, 503);
        for (const reminder of controls.data.reminders) {
          const due = new Date(reminder.due_at);
          const date = dhakaDate(due);
          if (reminder.state !== 'open' || !start || !end || date < start || date >= end) continue;
          items.push({ uid: reminder.id, title: reminder.title, timedStart: due.toISOString(),
            timedEnd: new Date(due.getTime() + 60_000).toISOString() });
        }
      }
      return new NextResponse(writeCalendar(items), {
        headers: { ...headers, 'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'attachment; filename="folioframe-calendar.ics"' },
      });
    }
    if (!result.error) return reply(result.data);
    if (result.error.code === '22023') return reply({ error: 'Select a range of 1 to 366 days' }, 400);
  } catch {
    // Suppress provider details in private responses and logs.
  }
  return reply({ error: 'Calendar storage is unavailable' }, 503);
}

export async function POST(req: NextRequest) {
  const auth = await verifyAdmin(req, true);
  if ('status' in auth) return reply({ error: 'Calendar access denied' }, auth.status);
  const reader = req.body?.getReader();
  if (!reader) return reply({ error: 'Event body is required' }, 400);

  let input: Record<string, unknown>;
  try {
    const buffer = new Uint8Array(256 * 1024);
    let length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > buffer.length) {
        await reader.cancel();
        return reply({ error: 'Event body is too large' }, 413);
      }
      buffer.set(value, length);
      length += value.byteLength;
    }
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length)));
  } catch {
    return reply({ error: 'Invalid event body' }, 400);
  }
  const event = input?.event as Record<string, unknown> | undefined;
  if (
    typeof input?.requestId !== 'string' || !uuid.test(input.requestId) ||
    typeof input.revision !== 'number' || !Number.isSafeInteger(input.revision) || input.revision < 0
  ) return reply({ error: 'Invalid calendar request or revision' }, 400);
  if (input.command === 'plan') {
    const { dates, kind } = input;
    if (!Array.isArray(dates) || dates.length < 1 || dates.length > 366 ||
      !dates.every((value) => typeof value === 'string' && isDate(value)) || (kind !== 'leave' && kind !== 'wfh')) {
      return reply({ error: 'Choose valid planner dates' }, 400);
    }
    try {
      const result = await supabaseServer().rpc('calendar_book_plan', {
        p_owner: auth.ownerId, p_request: input.requestId, p_revision: input.revision, p_days: dates, p_kind: kind,
      });
      if (!result.error) return reply({ revision: result.data });
      if (result.error.code === 'P0001') return reply({ error: result.error.message }, 409);
      if (result.error.code === '40001') return reply({ error: 'Calendar changed. Calculate a new recommendation.' }, 409);
      if (/^(22|23)/.test(result.error.code)) return reply({ error: 'Check the selected planner dates' }, 400);
    } catch {
      // Keep private diagnostics out of logs and responses.
    }
    return reply({ error: 'Calendar storage is unavailable' }, 503);
  }
  if (input.command === 'email') {
    if (typeof input.enabled !== 'boolean') return reply({ error: 'Choose whether to enable email' }, 400);
    if (input.enabled && !auth.verifiedEmail) return reply({ error: 'Verify your Studio email before opting in' }, 403);
    try {
      const result = await supabaseServer().rpc('calendar_email_preferences', { p_owner: auth.ownerId, p_enabled: input.enabled });
      if (!result.error) return reply(result.data);
    } catch {
      // Keep private diagnostics out of logs and responses.
    }
    return reply({ error: 'Email preferences are unavailable' }, 503);
  }
  if (input.command === 'policy' || input.command === 'reminder') {
    if (!input.body || typeof input.body !== 'object' || Array.isArray(input.body)) {
      return reply({ error: 'Invalid calendar settings' }, 400);
    }
    try {
      const result = await supabaseServer().rpc('calendar_write_control', {
        p_owner: auth.ownerId, p_request: input.requestId, p_revision: input.revision,
        p_operation: input.command, p_body: input.body,
      });
      if (!result.error) return reply({ revision: result.data });
      if (result.error.code === 'P0001') return reply({ error: result.error.message }, 409);
      if (result.error.code === '40001') return reply({ error: 'Calendar changed. Reload before saving.' }, 409);
      if (/^(22|23)/.test(result.error.code)) return reply({ error: 'Check the calendar settings, date or record' }, 400);
    } catch {
      // Keep private diagnostics out of logs and responses.
    }
    return reply({ error: 'Calendar storage is unavailable' }, 503);
  }
  if (input.command === 'import' || input.command === 'preview') {
    const { source, format, content, selected, fields, dateFormat, sheet } = input;
    const tabular = format === 'csv' || format === 'xlsx';
    if (typeof source !== 'string' || !source.trim() || source.length > 120 ||
      typeof content !== 'string' || content.length > (format === 'xlsx' ? 174_768 : 128_000) ||
      (!tabular && format !== 'ics') ||
      (format === 'xlsx' && (typeof sheet !== 'string' || sheet.length > 31)) ||
      (tabular && (!fields || typeof fields !== 'object' ||
        !['id', 'title', 'start', 'end', 'kind', 'status', 'notes'].every((key) =>
          typeof (fields as Record<string, unknown>)[key] === 'string') ||
        (dateFormat !== 'YYYY-MM-DD' && dateFormat !== 'DD/MM/YYYY' && dateFormat !== 'MM/DD/YYYY')))) {
      return reply({ error: 'Check the import source, file and column mapping' }, 400);
    }
    let rows;
    try {
      let tabularText = content;
      if (format === 'xlsx') {
        const { openCalendarWorkbook } = await import('@/lib/calendar/workbook');
        const workbook = await openCalendarWorkbook(content, String(sheet), String(dateFormat));
        if (workbook.csv === undefined) return input.command === 'preview' ? reply({ sheets: workbook.names }) :
          reply({ error: 'Choose a worksheet before importing' }, 400);
        tabularText = workbook.csv;
      }
      rows = format === 'ics' ? parseCalendarIcs(content) :
        parseCalendarCsv(tabularText, fields as Parameters<typeof parseCalendarCsv>[1], String(dateFormat));
    } catch (cause) {
      return reply({ error: cause instanceof Error ? cause.message : 'Invalid import file' }, 400);
    }
    if (input.command === 'preview') {
      try {
        const matches = await supabaseServer().rpc('calendar_import_matches', {
          p_owner: auth.ownerId, p_source: source.trim(), p_ids: rows.flatMap(({ event }) => event ? [event.externalId] : []),
        });
        if (!matches.error) return reply({ rows, existing: matches.data });
      } catch {
        // Keep private diagnostics out of logs and responses.
      }
      return reply({ error: 'Unable to compare imported records with the calendar' }, 503);
    }
    if (!Array.isArray(selected) || !selected.length || selected.length > 150 ||
      !selected.every((line) => typeof line === 'number' && Number.isInteger(line))) {
      return reply({ error: 'Select valid rows to import' }, 400);
    }
    const selection = new Set(selected);
    const chosen = rows.filter((row) => selection.has(row.line) && row.event);
    if (chosen.length !== selection.size) return reply({ error: 'Review the selected rows' }, 400);
    try {
      const result = await supabaseServer().rpc('calendar_import_events', {
        p_owner: auth.ownerId, p_request: input.requestId, p_revision: input.revision,
        p_source: source.trim(), p_rows: chosen.map((row) => row.event),
      });
      if (!result.error) return reply({ revision: result.data, count: chosen.length });
      if (result.error.code === 'P0001') return reply({ error: result.error.message }, 409);
      if (result.error.code === '40001') return reply({ error: 'Calendar changed. Reload and preview the file again.' }, 409);
      if (/^(22|23)/.test(result.error.code)) return reply({ error: 'The selected rows violate calendar constraints' }, 400);
    } catch {
      // Keep private diagnostics out of logs and responses.
    }
    return reply({ error: 'Calendar storage is unavailable' }, 503);
  }
  if (input.command === 'leave') {
    const { operation, id, start, end, allowance, opening } = input;
    if (
      (operation !== 'book' && operation !== 'cancel' && operation !== 'year') ||
      (operation !== 'year' && (typeof id !== 'string' || !uuid.test(id))) ||
      (operation !== 'cancel' && (typeof start !== 'string' || !isDate(start) || typeof end !== 'string' || !isDate(end))) ||
      (operation === 'year' && (typeof allowance !== 'number' || !Number.isInteger(allowance) ||
        typeof opening !== 'number' || !Number.isInteger(opening) || opening < 0 || opening > allowance || allowance > 366))
    ) return reply({ error: 'Check the leave dates and allowance' }, 400);
    try {
      const result = await supabaseServer().rpc('calendar_write_leave', {
        p_owner: auth.ownerId, p_request: input.requestId, p_revision: input.revision, p_operation: operation,
        p_id: operation === 'year' ? null : id,
        p_start: operation === 'cancel' ? null : start, p_end: operation === 'cancel' ? null : end,
        p_allowance: operation === 'year' ? allowance : null, p_opening: operation === 'year' ? opening : null,
      });
      if (!result.error) return reply({ revision: result.data });
      if (result.error.code === 'P0001') return reply({ error: result.error.message }, 409);
      if (result.error.code === '40001') return reply({ error: 'Calendar changed. Reload before saving.' }, 409);
      if (/^(22|23)/.test(result.error.code)) return reply({ error: 'Check the leave dates and allowance' }, 400);
    } catch {
      // Keep private diagnostics out of logs and responses.
    }
    return reply({ error: 'Calendar storage is unavailable' }, 503);
  }
  if (input.command === 'wfh') {
    const previous = input.previous ?? null;
    const day = input.day ?? null;
    if ((previous !== null && (typeof previous !== 'string' || !isDate(previous))) ||
      (day !== null && (typeof day !== 'string' || !isDate(day))) || (previous === null && day === null)) {
      return reply({ error: 'Enter valid WFH dates' }, 400);
    }
    try {
      const result = await supabaseServer().rpc('calendar_write_wfh', {
        p_owner: auth.ownerId, p_request: input.requestId, p_revision: input.revision,
        p_previous: previous, p_day: day,
      });
      if (!result.error) return reply({ revision: result.data });
      if (result.error.code === 'P0001') return reply({ error: result.error.message }, 409);
      if (result.error.code === '40001') return reply({ error: 'Calendar changed. Reload before saving.' }, 409);
    } catch {
      // Keep private diagnostics out of logs and responses.
    }
    return reply({ error: 'Calendar storage is unavailable' }, 503);
  }
  if (
    typeof event?.id !== 'string' || !uuid.test(event.id) ||
    typeof event.title !== 'string' || !event.title.trim() || event.title.length > 200 ||
    (event.notes !== undefined && (typeof event.notes !== 'string' || event.notes.length > 4000))
  ) return reply({ error: 'Enter a valid event and revision' }, 400);

  for (const key of ['start_date', 'end_date'] as const) {
    if (event[key] != null && (typeof event[key] !== 'string' || !isDate(event[key]))) {
      return reply({ error: 'Enter valid event dates' }, 400);
    }
  }
  for (const key of ['starts_at', 'ends_at'] as const) {
    const value = event[key];
    if (value != null && (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !Number.isFinite(Date.parse(value)))) return reply({ error: 'Timed events require a time zone offset' }, 400);
  }
  if (typeof event.kind !== 'string' || !['holiday', 'office', 'personal'].includes(event.kind) ||
    typeof event.status !== 'string' || !['confirmed', 'tentative', 'undetermined', 'cancelled'].includes(event.status)) {
    return reply({ error: 'Invalid event type or status' }, 400);
  }
  try {
    const result = await supabaseServer().rpc('calendar_write_event', {
      p_owner: auth.ownerId,
      p_request: input.requestId,
      p_revision: input.revision,
      p_event: {
        id: event.id, kind: event.kind, title: event.title.trim(), status: event.status,
        notes: event.notes, start_date: event.start_date, end_date: event.end_date,
        starts_at: event.starts_at, ends_at: event.ends_at,
      },
    });
    if (!result.error) return reply({ revision: result.data });
    if (result.error.code === '40001') return reply({ error: 'Calendar changed. Reload before saving.' }, 409);
    if (result.error.code === 'P0001') return reply({ error: result.error.message }, 409);
    if (/^(22|23)/.test(result.error.code)) return reply({ error: 'Check the event dates, type and status' }, 400);
  } catch {
    // Keep private diagnostics out of logs and responses.
  }
  return reply({ error: 'Calendar storage is unavailable' }, 503);
}
