import { describe, expect, test } from 'vitest';

import type { Reminder } from '@/services/database/repositories/reminders';
import { nextReminderDate } from '@/services/reminders';
import { reportRange, summarizeEntries } from '@/services/reports';

describe('planning dates and totals', () => {
  test('starts weeks on Monday across month and year boundaries', () => {
    expect(reportRange('weekly', '2027-01-01')).toEqual({ from: '2026-12-28', through: '2027-01-03' });
    expect(reportRange('monthly', '2028-02-01')).toEqual({ from: '2028-02-01', through: '2028-02-29' });
  });

  test('monthly reminders retain their chosen day after short months', () => {
    const reminder: Reminder = {
      id: 1,
      title: 'Salary',
      kind: 'income',
      frequency: 'monthly',
      next_on: '2026-01-31',
      anchor_day: 31,
      amount_minor: null,
      completed: 0,
    };
    expect(nextReminderDate(reminder, '2026-01-31')).toBe('2026-02-28');
    expect(nextReminderDate({ ...reminder, next_on: '2026-02-28' }, '2026-02-28')).toBe('2026-03-31');
    expect(nextReminderDate({ ...reminder, frequency: 'weekly' }, '2026-02-10')).toBe('2026-02-14');
  });

  test('adds large minor-unit values without losing precision', () => {
    const entry = {
      type: 'income' as const,
      transaction_date: '2026-12-01',
      amount_minor: 9007199254740900,
      category_id: null,
      category_name: null,
    };
    const totals = summarizeEntries([entry, entry, { ...entry, type: 'expense', amount_minor: 2500 }]);
    expect(totals.income).toBe(BigInt('18014398509481800'));
    expect(totals.expenses).toBe(BigInt(2500));
  });
});
