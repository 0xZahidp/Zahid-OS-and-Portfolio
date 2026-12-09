export const calendarZone = 'Asia/Dhaka';
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: calendarZone, year: 'numeric', month: '2-digit', day: '2-digit',
});

export function dhakaDate(instant = new Date()) {
  const parts = Object.fromEntries(dayFormatter.formatToParts(instant).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function addDays(day: string, count: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().split('T')[0];
}

export function monthStart(day: string, offset = 0) {
  const date = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().split('T')[0];
}

export function weekStart(day: string) {
  return addDays(day, -(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7);
}

export function formatDay(day: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}
