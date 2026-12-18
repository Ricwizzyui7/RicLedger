import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

export type TrackerKind = 'savings' | 'debt';
export type DebtDirection = 'payable' | 'receivable';

export type Tracker = {
  id: number;
  kind: TrackerKind;
  name: string;
  target_minor: number | null;
  direction: DebtDirection | null;
  due_on: string | null;
};

export type TrackerEntry = {
  id: number;
  tracker_id: number;
  entry_date: string;
  delta_minor: number;
  note: string | null;
};

type TrackerFields = Omit<Tracker, 'id'>;
type EntryFields = Omit<TrackerEntry, 'id'>;

type TrackersRepository = {
  list(kind: TrackerKind): Promise<Tracker[]>;
  entries(kind: TrackerKind): Promise<TrackerEntry[]>;
  save(id: number | null, data: TrackerFields): Promise<void>;
  add(entry: EntryFields): Promise<void>;
  remove(id: number, kind: TrackerKind): Promise<boolean>;
  removeEntry(id: number, trackerId: number): Promise<void>;
};

export function createTrackersRepository(db: SQLiteDBConnection): TrackersRepository {
  return {
    async list(kind) {
      const { values } = await db.query(
        `SELECT id, kind, name, target_minor, direction, due_on FROM money_trackers
         WHERE kind = ? ORDER BY name COLLATE NOCASE, id`,
        [kind],
      );
      return (values ?? []) as Tracker[];
    },
    async entries(kind) {
      const { values } = await db.query(
        `SELECT e.id, e.tracker_id, e.entry_date, e.delta_minor, e.note
         FROM tracker_entries e JOIN money_trackers t ON t.id = e.tracker_id
         WHERE t.kind = ? ORDER BY e.entry_date DESC, e.id DESC`,
        [kind],
      );
      return (values ?? []) as TrackerEntry[];
    },
    async save(id, data) {
      const values = [data.name, data.target_minor, data.direction, data.due_on];
      if (id === null) {
        await db.run(
          'INSERT INTO money_trackers (name, target_minor, direction, due_on, kind) VALUES (?, ?, ?, ?, ?)',
          [...values, data.kind],
          true,
        );
      } else {
        await db.run(
          'UPDATE money_trackers SET name = ?, target_minor = ?, direction = ?, due_on = ? WHERE id = ? AND kind = ?',
          [...values, id, data.kind],
          true,
        );
      }
    },
    async add(entry) {
      await db.run(
        'INSERT INTO tracker_entries (tracker_id, entry_date, delta_minor, note) VALUES (?, ?, ?, ?)',
        [entry.tracker_id, entry.entry_date, entry.delta_minor, entry.note],
        true,
      );
    },
    async remove(id, kind) {
      const { changes } = await db.run(
        `DELETE FROM money_trackers WHERE id = ? AND kind = ?
         AND NOT EXISTS (SELECT 1 FROM tracker_entries WHERE tracker_id = ?)`,
        [id, kind, id],
        true,
      );
      return changes?.changes === 1;
    },
    async removeEntry(id, trackerId) {
      await db.run('DELETE FROM tracker_entries WHERE id = ? AND tracker_id = ?', [id, trackerId], true);
    },
  };
}
