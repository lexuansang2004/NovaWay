// Dates remain calendar strings; never convert a local midnight to UTC.
export const MIN_CALENDAR_DATE = '1900-01-01';
export const MAX_CALENDAR_DATE = '9999-12-31';

export function calendarDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}
export function dateString(date: Date): string { return date.toISOString().slice(0, 10); }
export function displayCalendarDate(value: string): string {
  return calendarDate(value) ? value.slice(8, 10) + '/' + value.slice(5, 7) + '/' + value.slice(0, 4) : value;
}
export function dateLabel(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeZone: 'UTC' }).format(calendarDate(value)!);
}
export function clampCalendarDate(value: string, max = MAX_CALENDAR_DATE): string {
  return value < MIN_CALENDAR_DATE ? MIN_CALENDAR_DATE : value > max ? max : value;
}
export function moveCalendarDate(value: string, days: number, max = MAX_CALENDAR_DATE): string {
  const date = calendarDate(value)!;
  date.setUTCDate(date.getUTCDate() + days);
  // Clamp before formatting, including the 9999/10000 boundary.
  if (date.getUTCFullYear() > 9999) return max;
  return clampCalendarDate(dateString(date), max);
}
export function moveCalendarMonth(value: string, months: number, max = MAX_CALENDAR_DATE): string {
  const date = calendarDate(value)!, day = date.getUTCDate();
  date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() + months);
  if (date.getUTCFullYear() > 9999) return max;
  const end = new Date(date.getTime()); end.setUTCMonth(end.getUTCMonth() + 1); end.setUTCDate(0);
  date.setUTCDate(Math.min(day, end.getUTCDate()));
  return clampCalendarDate(dateString(date), max);
}
export function calendarCells(month: string): string[] {
  const first = calendarDate(month + '-01')!;
  const start = new Date(first.getTime()); start.setUTCDate(1 - (first.getUTCDay() + 6) % 7);
  const last = new Date(first.getTime()); last.setUTCMonth(last.getUTCMonth() + 1); last.setUTCDate(0);
  const length = Math.ceil(((first.getUTCDay() + 6) % 7 + last.getUTCDate()) / 7) * 7;
  return Array.from({ length }, (_, i) => {
    const day = new Date(start.getTime()); day.setUTCDate(day.getUTCDate() + i);
    return day.getUTCFullYear() > 9999 ? '' : dateString(day);
  });
}
