'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import type { ImportPreviewRow } from '@/lib/calendar/import';

const control = 'w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink';
const defaultFields = { id: 'id', title: 'title', start: 'start', end: 'end', kind: 'kind', status: 'status', notes: 'notes' };
type ImportInput = { source: string; format: string; content: string; dateFormat: string; fields: typeof defaultFields; sheet: string };

export function CalendarImport({ token, revision, onImported }: {
  token: string; revision: number; onImported: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ input: ImportInput; rows: ImportPreviewRow[]; revision: number; existing: string[] } | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [request, setRequest] = useState('');
  const [sheets, setSheets] = useState<string[]>([]);

  async function send(body: object) {
    const response = await fetch('/api/admin/calendar', {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? 'Calendar import failed');
    return result;
  }

  async function inspect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setPreview(null);
    try {
      const form = new FormData(event.currentTarget);
      const file = form.get('file');
      if (!(file instanceof File) || file.size === 0 || file.size > 128_000) throw new Error('Choose a CSV, XLSX or ICS file up to 128 KB');
      const format = file.name.split('.').pop()?.toLowerCase();
      if (format !== 'csv' && format !== 'ics' && format !== 'xlsx') throw new Error('Select a CSV, XLSX or ICS file');
      const fields = { ...defaultFields };
      for (const key of Object.keys(fields) as (keyof typeof defaultFields)[]) fields[key] = String(form.get(key)).trim();
      const content = format === 'xlsx'
        ? btoa(Array.from(new Uint8Array(await file.arrayBuffer()), (byte) => String.fromCharCode(byte)).join(''))
        : new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const input = { format, content, source: String(form.get('source')), dateFormat: String(form.get('dateFormat')),
        fields, sheet: String(form.get('sheet') ?? '') };
      const result = await send({ ...input, command: 'preview', revision, requestId: crypto.randomUUID() }) as
        { rows: ImportPreviewRow[]; existing: string[] } | { sheets: string[] };
      if ('sheets' in result) { setSheets(result.sheets); return; }
      const { rows, existing } = result;
      setPreview({ input, rows, revision, existing });
      setSelected(rows.filter((row) => row.event).map((row) => row.line));
      setRequest(crypto.randomUUID());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to preview the file');
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!preview || !selected.length) return;
    setBusy(true);
    setError('');
    try {
      await send({ ...preview.input, command: 'import', revision: preview.revision, requestId: request, selected });
      setPreview(null);
      setOpen(false);
      onImported();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to import the selected rows');
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-3 rounded-2xl border border-line p-3">
    <Button aria-expanded={open} onClick={() => { setOpen(!open); setPreview(null); setSheets([]); setError(''); }}>Import calendar entries</Button>
    {open && <form onSubmit={(event) => void inspect(event)} className="grid gap-2 sm:grid-cols-2">
      <label className="min-w-0 text-sm">Calendar file<input className={control} name="file" type="file" accept=".csv,.ics,.xlsx"
        onChange={() => { setSheets([]); setPreview(null); }} required /></label>
      {sheets.length > 0 && <label className="text-sm">Worksheet<select className={control} name="sheet" required>
        <option value="">Select a worksheet</option>{sheets.map((sheet) => <option key={sheet}>{sheet}</option>)}
      </select></label>}
      <label className="text-sm">Source name<input className={control} name="source" maxLength={120} required /></label>
      <label className="text-sm">CSV date format<select className={control} name="dateFormat">
        <option>YYYY-MM-DD</option><option>DD/MM/YYYY</option><option>MM/DD/YYYY</option>
      </select></label>
      <details className="text-sm sm:col-span-2">
        <summary className="cursor-pointer">CSV headings</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {Object.entries(defaultFields).map(([key, value]) => <label key={key} className="capitalize">
            {key}<input className={control} name={key} defaultValue={value} />
          </label>)}
        </div>
      </details>
      <Button variant="primary" type="submit" disabled={busy}>Preview file</Button>
    </form>}
    {error && <p role="alert" className="text-sm">{error}</p>}
    {open && preview && <div className="space-y-2">
      <p className="text-sm text-ink-3">Matching source names and IDs update existing entries.</p>
      <ul className="max-h-72 space-y-2 overflow-auto">
        {preview.rows.map(({ line, event, error: rowError }) => <li key={line} className="rounded-lg bg-surface-2 p-2 text-sm">
          {event ? <label className="flex gap-2">
            <input type="checkbox" checked={selected.includes(line)} disabled={busy} onChange={(e) => {
              setSelected(e.target.checked ? [...selected, line] : selected.filter((value) => value !== line));
              setRequest(crypto.randomUUID());
            }} />
            <span className="[overflow-wrap:anywhere]">{preview.existing.includes(event.externalId) ? 'Update' : 'New'} · {event.title} · {event.kind} · {event.start_date ?? event.starts_at ?? 'Date undetermined'}</span>
          </label> : <span>Row {line} · {rowError}</span>}
        </li>)}
      </ul>
      <Button variant="primary" disabled={busy || !selected.length} onClick={() => void commit()}>Import {selected.length} selected</Button>
    </div>}
  </section>;
}
