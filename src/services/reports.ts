import { getDatabase } from './database';
import { readReportEntries } from './database/repositories/reports';
import type { ReportEntry } from './database/repositories/reports';
import { validateDate } from './ledgerValidation';
import { localDateString, monthLastDay, shiftCalendarDays, shiftCalendarMonths } from './localDate';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly';
type Range = { from: string; through: string };
type Totals = { income: bigint; expenses: bigint };
type CategoryTotal = { id: number | null; name: string; amount: bigint };
export type LedgerReport = {
  range: Range;
  totals: Totals;
  previous: Totals;
  categories: CategoryTotal[];
  trends: ({ month: string } & Totals)[];
  betting: bigint;
};

const zero = BigInt(0);

export function reportRange(period: ReportPeriod, date: string): Range {
  const anchor = validateDate(date);
  if (period === 'daily') return { from: anchor, through: anchor };
  if (period === 'monthly') return { from: `${anchor.slice(0, 7)}-01`, through: monthLastDay(anchor) };
  const weekday = new Date(`${anchor}T00:00:00Z`).getUTCDay();
  const from = shiftCalendarDays(anchor, -((weekday + 6) % 7));
  return { from, through: shiftCalendarDays(from, 6) };
}

export function summarizeEntries(entries: readonly ReportEntry[]): Totals {
  let income = zero;
  let expenses = zero;
  for (const entry of entries) {
    if (entry.type === 'income') income += BigInt(entry.amount_minor);
    else expenses += BigInt(entry.amount_minor);
  }
  return { income, expenses };
}

function inRange(row: ReportEntry, range: Range) {
  return row.transaction_date >= range.from && row.transaction_date <= range.through;
}

export function ratioPercent(value: bigint, scale: bigint): number {
  if (scale <= zero || value <= zero) return 0;
  return value >= scale ? 100 : Number((value * BigInt(100)) / scale);
}

export async function loadReport(period: ReportPeriod, date: string, today = localDateString()): Promise<LedgerReport> {
  const range = reportRange(period, date);
  const previousRange = reportRange(period, shiftCalendarDays(range.from, -1));
  const months = Array.from({ length: 6 }, (_, index) => shiftCalendarMonths(date, index - 5));
  const trendStart = `${months[0]}-01`;
  const trendEnd = monthLastDay(months[5]);
  const from = previousRange.from < trendStart ? previousRange.from : trendStart;
  const reportEnd = range.through > trendEnd ? range.through : trendEnd;
  const entries = await readReportEntries(getDatabase(), from, reportEnd < today ? reportEnd : today);
  const currentEntries = entries.filter((row) => inRange(row, range));
  const groups = new Map<number | null, CategoryTotal>();
  for (const entry of currentEntries) {
    if (entry.type !== 'expense') continue;
    const current = groups.get(entry.category_id) ?? {
      id: entry.category_id,
      name: entry.category_name ?? 'Uncategorized',
      amount: zero,
    };
    current.amount += BigInt(entry.amount_minor);
    groups.set(entry.category_id, current);
  }
  const categories = [...groups.values()].sort((left, right) =>
    left.amount === right.amount ? left.name.localeCompare(right.name) : left.amount > right.amount ? -1 : 1,
  );
  return {
    range,
    categories,
    totals: summarizeEntries(currentEntries),
    previous: summarizeEntries(entries.filter((row) => inRange(row, previousRange))),
    trends: months.map((month) => ({
      month,
      ...summarizeEntries(entries.filter((row) => row.transaction_date.startsWith(month))),
    })),
    betting: categories
      .filter((row) => row.name.trim().toLowerCase() === 'betting')
      .reduce((sum, row) => sum + row.amount, zero),
  };
}
