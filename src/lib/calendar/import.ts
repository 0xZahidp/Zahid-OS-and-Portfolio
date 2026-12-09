import { addDays } from './dates';

export type ImportEvent = {
  externalId: string; title: string; notes?: string; kind: 'holiday' | 'office' | 'personal';
  status: 'confirmed' | 'tentative' | 'undetermined' | 'cancelled';
  start_date?: string; end_date?: string; starts_at?: string; ends_at?: string;
};

export interface ImportPreviewRow {
  line: number;
  event?: ImportEvent;
  error?: string;
}

function csvRows(content: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let state: 'unquoted' | 'quoted' | 'closed' = 'unquoted';
  for (let i = 0; i <= content.length; i++) {
    const char = content[i] ?? '\n';
    if (state === 'quoted') {
      if (i === content.length) throw new Error('Unclosed CSV quote');
      if (char === '"' && content[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') state = 'closed';
      else field += char;
      continue;
    }
    if (char === ',' || char === '\r' || char === '\n') {
      row.push(field);
      field = '';
      state = 'unquoted';
      if (char === ',') continue;
      if (char === '\r' && content[i + 1] === '\n') i++;
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
      if (rows.length > 151) throw new Error('Import at most 150 rows per file');
    } else if (char === '"' && field === '' && state === 'unquoted') {
      state = 'quoted';
    } else {
      if (char === '"' || state === 'closed') throw new Error('Invalid CSV quoting');
      field += char;
    }
  }
  return rows;
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

function requireDate(input: string, format: string) {
  const value = input.trim();
  let date = value;
  if (format === 'DD/MM/YYYY' || format === 'MM/DD/YYYY') {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
    if (!match) throw new Error('Date does not match the selected format');
    date = format === 'DD/MM/YYYY' ? `${match[3]}-${match[2]}-${match[1]}` : `${match[3]}-${match[1]}-${match[2]}`;
  }
  if (!isDate(date)) throw new Error('Invalid calendar date');
  return date;
}

function verify(event: ImportEvent) {
  if (event.externalId.trim().length < 1 || event.externalId.length > 255) throw new Error('A stable source ID of up to 255 characters is required');
  if (event.title.trim().length < 1 || event.title.length > 200) throw new Error('A title of up to 200 characters is required');
  return event;
}

function markDuplicates(rows: ImportPreviewRow[]) {
  const counts = new Map<string, number>();
  for (const { event } of rows) if (event) counts.set(event.externalId, (counts.get(event.externalId) ?? 0) + 1);
  return rows.map((row) => row.event && (counts.get(row.event.externalId) ?? 0) > 1
    ? { line: row.line, error: 'Duplicate source ID in this file' } : row);
}

export function parseCalendarCsv(
  content: string, fields: Record<'id' | 'title' | 'start' | 'end' | 'kind' | 'status', string> & { notes?: string }, dateFormat: string
) {
  const [headers, ...rows] = csvRows(content.replace(/^\uFEFF/, ''));
  if (!headers || new Set(headers).size !== headers.length) throw new Error('CSV requires unique column headings');
  for (const column of [fields.id, fields.title, fields.start]) {
    if (!headers.includes(column)) throw new Error(`Missing mapped column: ${column}`);
  }
  return markDuplicates(rows.map((row, index): ImportPreviewRow => {
    const line = index + 2;
    const read = (column: string) => row[headers.indexOf(column)]?.trim() ?? '';
    try {
      if (row.length !== headers.length) throw new Error('Row has the wrong number of columns');
      const kind = read(fields.kind) || 'personal';
      const status = read(fields.status) || 'confirmed';
      if (kind !== 'personal' && kind !== 'office' && kind !== 'holiday') throw new Error('Category must be holiday, office or personal');
      if (status !== 'confirmed' && status !== 'tentative' && status !== 'undetermined' && status !== 'cancelled') throw new Error('Unknown status');
      if ((status === 'undetermined' || status === 'tentative') && kind !== 'holiday') throw new Error('This status requires a holiday');
      const event: ImportEvent = { externalId: read(fields.id), title: read(fields.title), kind, status };
      if (fields.notes) {
        const notes = read(fields.notes);
        if (notes.length > 4000) throw new Error('Notes may contain up to 4000 characters');
        if (notes) event.notes = notes;
      }
      if (status !== 'undetermined') {
        event.start_date = requireDate(read(fields.start), dateFormat);
        const last = read(fields.end) ? requireDate(read(fields.end), dateFormat) : event.start_date;
        if (last < event.start_date) throw new Error('Last day precedes start date');
        event.end_date = addDays(last, 1);
      } else if (read(fields.start) || read(fields.end)) {
        throw new Error('Remove dates for undetermined holidays');
      }
      return { line, event: verify(event) };
    } catch (cause) {
      return { line, error: cause instanceof Error ? cause.message : 'Invalid CSV row' };
    }
  }));
}

function icsText(value: string) {
  return value.replace(/\\([nN,;\\])/g, (_, char: string) => /n/i.test(char) ? '\n' : char);
}

function icsDate(value: string) {
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (!match) throw new Error('Unsupported all-day date');
  return requireDate(`${match[1]}-${match[2]}-${match[3]}`, 'YYYY-MM-DD');
}

function icsInstant(value: string) {
  const match = /^(\d{8})T([01]\d|2[0-3])([0-5]\d)([0-5]\d)Z$/.exec(value);
  if (!match) throw new Error('Only UTC timed values are supported in this importer');
  return `${icsDate(match[1])}T${match[2]}:${match[3]}:${match[4]}Z`;
}

export function parseCalendarIcs(content: string) {
  const text = content.replace(/^\uFEFF/, '').replace(/\r?\n[ \t]/g, '').trim();
  if (!/^BEGIN:VCALENDAR\r?\n[\s\S]+\r?\nEND:VCALENDAR$/i.test(text)) throw new Error('Expected a VCALENDAR file');
  const rows: ImportPreviewRow[] = [];
  const blocks = Array.from(text.matchAll(/^BEGIN:VEVENT\r?\n([\s\S]*?)^END:VEVENT\s*$/gmi));
  if (!blocks.length || blocks.length > 150) throw new Error('Import 1 to 150 calendar events per file');
  for (const [index, block] of blocks.entries()) {
    const line = index + 1;
    try {
      const fields = new Map<string, string>();
      for (const row of block[1].split(/\r?\n/)) {
        const separator = row.indexOf(':');
        if (separator === -1) continue;
        const property = row.slice(0, separator).split(';')[0].toUpperCase();
        if (['RRULE', 'RDATE', 'EXDATE', 'RECURRENCE-ID'].includes(property)) throw new Error('Recurring events are unsupported');
        if (!['UID', 'SUMMARY', 'STATUS', 'DTSTART', 'DTEND'].includes(property)) continue;
        if (fields.has(property)) throw new Error(`Repeated ${property}`);
        fields.set(property, row.slice(separator + 1));
      }
      const start = fields.get('DTSTART') ?? '';
      const end = fields.get('DTEND');
      const status = fields.get('STATUS') === 'CANCELLED' ? 'cancelled' : 'confirmed';
      if (fields.get('STATUS') === 'TENTATIVE') throw new Error('Choose an explicit holiday category using CSV for tentative closures');
      const event: ImportEvent = {
        externalId: fields.get('UID') ?? '', title: icsText(fields.get('SUMMARY') ?? ''), kind: 'personal', status,
      };
      if (/^\d{8}$/.test(start)) {
        event.start_date = icsDate(start);
        event.end_date = end ? icsDate(end) : addDays(event.start_date, 1);
        if (event.start_date >= event.end_date) throw new Error('Event end must follow its start');
      } else {
        event.starts_at = icsInstant(start);
        event.ends_at = icsInstant(end ?? '');
        if (event.starts_at >= event.ends_at) throw new Error('Event end must follow its start');
      }
      rows.push({ line, event: verify(event) });
    } catch (cause) {
      rows.push({ line, error: cause instanceof Error ? cause.message : 'Invalid calendar event' });
    }
  }
  return markDuplicates(rows);
}
