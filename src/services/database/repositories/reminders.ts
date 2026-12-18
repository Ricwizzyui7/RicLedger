import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import type { CategoryType } from '../types';

export type ReminderFrequency = 'once' | 'weekly' | 'monthly';
export type Reminder = {
  id: number;
  title: string;
  kind: CategoryType;
  frequency: ReminderFrequency;
  next_on: string;
  anchor_day: number;
  amount_minor: number | null;
  completed: number;
};

type ReminderFields = Omit<Reminder, 'id' | 'completed'>;
type RemindersRepository = {
  list(): Promise<Reminder[]>;
  save(id: number | null, fields: ReminderFields): Promise<void>;
  complete(id: number, expectedDate: string, nextDate: string | null): Promise<void>;
  remove(id: number): Promise<void>;
};

export function createRemindersRepository(db: SQLiteDBConnection): RemindersRepository {
  return {
    async list() {
      const { values } = await db.query(
        `SELECT id, title, kind, frequency, next_on, anchor_day, amount_minor, completed
         FROM reminders ORDER BY completed, next_on, id`,
      );
      return (values ?? []) as Reminder[];
    },
    async save(id, reminder) {
      const fields = [
        reminder.title,
        reminder.kind,
        reminder.frequency,
        reminder.next_on,
        reminder.anchor_day,
        reminder.amount_minor,
      ];
      if (id === null) {
        await db.run(
          'INSERT INTO reminders (title, kind, frequency, next_on, anchor_day, amount_minor) VALUES (?, ?, ?, ?, ?, ?)',
          fields,
          true,
        );
      } else {
        await db.run(
          `UPDATE reminders SET title = ?, kind = ?, frequency = ?, next_on = ?, anchor_day = ?,
           amount_minor = ?, completed = 0 WHERE id = ?`,
          [...fields, id],
          true,
        );
      }
    },
    async complete(id, expectedDate, nextDate) {
      if (nextDate === null) {
        await db.run('UPDATE reminders SET completed = 1 WHERE id = ? AND next_on = ?', [id, expectedDate], true);
      } else {
        await db.run(
          'UPDATE reminders SET next_on = ? WHERE id = ? AND next_on = ?',
          [nextDate, id, expectedDate],
          true,
        );
      }
    },
    async remove(id) {
      await db.run('DELETE FROM reminders WHERE id = ?', [id], true);
    },
  };
}
