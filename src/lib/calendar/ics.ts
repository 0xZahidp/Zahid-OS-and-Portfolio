export interface ExportItem {
  uid: string;
  title: string;
  notes?: string;
  status?: string;
  dateStart?: string;
  dateEnd?: string;
  timedStart?: string;
  timedEnd?: string;
}

const encode = new TextEncoder();
const escapeValue = (value: string) => value.replace(/\\/g, '\\\\')
  .replace(/\r\n|\r|\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
  .replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, '');
const instant = (value: string) => new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

function fold(line: string) {
  let result = '';
  let width = 0;
  for (const char of line) {
    const bytes = encode.encode(char).length;
    if (width + bytes > 75) {
      result += '\r\n ';
      width = 1;
    }
    result += char;
    width += bytes;
  }
  return result;
}

export function writeCalendar(items: ExportItem[], now = new Date()) {
  const rows = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FolioFrame//Private Calendar//EN', 'CALSCALE:GREGORIAN'];
  for (const item of items) {
    const allDay = item.dateStart && item.dateEnd;
    if (!allDay && !(item.timedStart && item.timedEnd)) continue;
    rows.push('BEGIN:VEVENT', `UID:${escapeValue(item.uid)}@calendar.folioframe`,
      `DTSTAMP:${instant(now.toISOString())}`, `SUMMARY:${escapeValue(item.title)}`);
    if (item.notes) rows.push(`DESCRIPTION:${escapeValue(item.notes)}`);
    if (allDay) {
      rows.push(`DTSTART;VALUE=DATE:${item.dateStart?.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${item.dateEnd?.replace(/-/g, '')}`);
    } else if (item.timedStart && item.timedEnd) {
      rows.push(`DTSTART:${instant(item.timedStart)}`, `DTEND:${instant(item.timedEnd)}`);
    }
    rows.push(item.status === 'tentative' ? 'STATUS:TENTATIVE' : 'STATUS:CONFIRMED', 'CLASS:PRIVATE', 'END:VEVENT');
  }
  rows.push('END:VCALENDAR');
  return rows.map(fold).join('\r\n') + '\r\n';
}
