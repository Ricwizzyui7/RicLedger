import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { getDatabase } from './database';
import { createRemindersRepository } from './database/repositories/reminders';
import type { Reminder, ReminderFrequency } from './database/repositories/reminders';
import type { CategoryType } from './database/types';
import { LedgerInputError, validateAmount, validateDate } from './ledgerValidation';
import { localDateString, monthLastDay, shiftCalendarDays, shiftCalendarMonths } from './localDate';

export type ReminderInput = {
  title: string;
  kind: CategoryType;
  frequency: ReminderFrequency;
  nextOn: string;
  amountTzs: string;
};

type RemindersService = {
  list(): Promise<Reminder[]>;
  save(id: number | null, data: ReminderInput): Promise<void>;
  complete(id: number, today?: string): Promise<void>;
  remove(id: number): Promise<void>;
};

export function nextReminderDate(reminder: Reminder, today: string): string | null {
  if (reminder.frequency === 'once') return null;
  if (reminder.frequency === 'weekly') {
    const todayMs = Date.parse(`${today}T00:00:00Z`);
    const dueMs = Date.parse(`${reminder.next_on}T00:00:00Z`);
    const weeks = Math.floor((todayMs - dueMs) / (7 * 86400000)) + 1;
    return shiftCalendarDays(reminder.next_on, weeks * 7);
  }
  function dateInMonth(month: string) {
    const lastDay = Number(monthLastDay(month).slice(8, 10));
    return `${month}-${String(Math.min(lastDay, reminder.anchor_day)).padStart(2, '0')}`;
  }
  const month = today.slice(0, 7);
  const sameMonth = dateInMonth(month);
  return sameMonth > today ? sameMonth : dateInMonth(shiftCalendarMonths(month, 1));
}

export function createRemindersService(connection?: SQLiteDBConnection): RemindersService {
  const repository = () => createRemindersRepository(connection ?? getDatabase());
  return {
    list: () => repository().list(),
    async save(id, input) {
      const title = input.title.trim();
      if (!title || title.length > 80) throw new LedgerInputError('Enter a title of 1 to 80 characters.');
      if (input.kind !== 'income' && input.kind !== 'expense') throw new LedgerInputError('Choose a reminder type.');
      if (!['once', 'weekly', 'monthly'].includes(input.frequency)) throw new LedgerInputError('Choose a schedule.');
      const date = validateDate(input.nextOn);
      const amount = input.amountTzs.trim() ? validateAmount(input.amountTzs) : null;
      const repo = repository();
      const previous = id === null ? undefined : (await repo.list()).find((row) => row.id === id);
      await repo.save(id, {
        title,
        kind: input.kind,
        frequency: input.frequency,
        next_on: date,
        anchor_day: previous?.next_on === date ? previous.anchor_day : Number(date.slice(-2)),
        amount_minor: amount,
      });
    },
    async complete(id, today = localDateString()) {
      const repo = repository();
      const reminder = (await repo.list()).find((row) => row.id === id);
      if (!reminder || reminder.completed || reminder.next_on > today) return;
      await repo.complete(id, reminder.next_on, nextReminderDate(reminder, today));
    },
    remove: (id) => repository().remove(id),
  };
}
