import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { getDatabase } from './database';
import { createTrackersRepository } from './database/repositories/trackers';
import type { DebtDirection, Tracker, TrackerEntry, TrackerKind } from './database/repositories/trackers';
import { LedgerInputError, validateAmount, validateDate, validateLedgerAmount } from './ledgerValidation';
import type { LedgerAmountInput } from './ledgerValidation';
import { localDateString } from './localDate';

export type TrackerSummary = Tracker & { entries: TrackerEntry[]; totalMinor: bigint };
export type TrackerInput = {
  name: string;
  targetTzs: string;
  direction: DebtDirection;
  dueOn: string;
};

type TrackersService = {
  list(): Promise<TrackerSummary[]>;
  save(id: number | null, data: TrackerInput): Promise<void>;
  add(id: number, entry: LedgerAmountInput, withdraw?: boolean): Promise<void>;
  remove(id: number): Promise<void>;
  removeEntry(trackerId: number, entryId: number): Promise<void>;
};

export function createTrackersService(kind: TrackerKind, connection?: SQLiteDBConnection): TrackersService {
  const repository = () => createTrackersRepository(connection ?? getDatabase());
  let writing = false;

  async function list(): Promise<TrackerSummary[]> {
    const repo = repository();
    const [trackers, entries] = await Promise.all([repo.list(kind), repo.entries(kind)]);
    const grouped = new Map<number, TrackerEntry[]>();
    for (const entry of entries) {
      const group = grouped.get(entry.tracker_id) ?? [];
      group.push(entry);
      grouped.set(entry.tracker_id, group);
    }
    return trackers.map((tracker) => {
      const records = grouped.get(tracker.id) ?? [];
      return {
        ...tracker,
        entries: records,
        totalMinor: records.reduce((total, entry) => total + BigInt(entry.delta_minor), BigInt(0)),
      };
    });
  }

  async function find(id: number) {
    const tracker = (await list()).find((row) => row.id === id);
    if (!tracker) throw new LedgerInputError('This record no longer exists.');
    return tracker;
  }

  async function write(action: () => Promise<void>) {
    if (writing) throw new LedgerInputError('Another change is still saving.');
    writing = true;
    try {
      await action();
    } finally {
      writing = false;
    }
  }

  return {
    list,
    save: (id, data) =>
      write(async () => {
        const name = data.name.trim();
        if (!name || name.length > 80) throw new LedgerInputError('Enter a name of 1 to 80 characters.');
        const debt = kind === 'debt';
        const target = debt || data.targetTzs.trim() ? validateAmount(data.targetTzs) : null;
        const dueOn = debt && data.dueOn ? validateDate(data.dueOn) : null;
        if (debt && data.direction !== 'payable' && data.direction !== 'receivable') {
          throw new LedgerInputError('Choose who owes this balance.');
        }
        if (id !== null) {
          const tracker = await find(id);
          if (debt && target !== null && BigInt(target) < tracker.totalMinor) {
            throw new LedgerInputError('The original amount cannot be lower than the payments recorded.');
          }
        }
        await repository().save(id, {
          kind,
          name,
          target_minor: target,
          due_on: dueOn,
          direction: debt ? data.direction : null,
        });
      }),
    add: (id, input, withdraw = false) =>
      write(async () => {
        const entry = validateLedgerAmount(input);
        if (entry.transaction_date > localDateString()) throw new LedgerInputError('Choose today or an earlier date.');
        const tracker = await find(id);
        const delta = kind === 'savings' && withdraw ? -entry.amount_minor : entry.amount_minor;
        const total = tracker.totalMinor + BigInt(delta);
        if (total < 0) throw new LedgerInputError('The withdrawal exceeds the amount saved.');
        if (kind === 'debt' && tracker.target_minor !== null && total > BigInt(tracker.target_minor)) {
          throw new LedgerInputError('The payment exceeds the outstanding amount.');
        }
        await repository().add({
          tracker_id: id,
          entry_date: entry.transaction_date,
          delta_minor: delta,
          note: entry.note,
        });
      }),
    remove: (id) =>
      write(async () => {
        if (!(await repository().remove(id, kind))) {
          throw new LedgerInputError('Remove its history entries before removing this record.');
        }
      }),
    removeEntry: (id, entryId) =>
      write(async () => {
        const tracker = await find(id);
        const entry = tracker.entries.find((row) => row.id === entryId);
        if (!entry) throw new LedgerInputError('This entry no longer exists.');
        if (tracker.totalMinor < BigInt(entry.delta_minor)) {
          throw new LedgerInputError('Remove the linked withdrawals before removing this contribution.');
        }
        await repository().removeEntry(entryId, id);
      }),
  };
}
