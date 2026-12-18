import type { CategoryType } from '../services/database/types';

type TransactionShortcut = { type: CategoryType; amountTzs?: string; note?: string };

let pendingEntry: TransactionShortcut | null = null;

export function requestTransactionEntry(type: CategoryType, fields: Omit<TransactionShortcut, 'type'> = {}): void {
  pendingEntry = { type, ...fields };
}

export function takeTransactionEntry(): TransactionShortcut | null {
  const entry = pendingEntry;
  pendingEntry = null;
  return entry;
}
