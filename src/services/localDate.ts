export function localDateString(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function shiftCalendarDays(date: string, days: number): string {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function shiftCalendarMonths(month: string, months: number): string {
  const utc = new Date(`${month.slice(0, 7)}-01T00:00:00Z`);
  utc.setUTCMonth(utc.getUTCMonth() + months);
  return utc.toISOString().slice(0, 7);
}

export function monthLastDay(month: string): string {
  const utc = new Date(`${month.slice(0, 7)}-01T00:00:00Z`);
  utc.setUTCMonth(utc.getUTCMonth() + 1, 0);
  return utc.toISOString().slice(0, 10);
}
