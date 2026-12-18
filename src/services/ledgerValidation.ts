import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { toMinorUnits } from './accounts';
import { createAccountsRepository } from './database/repositories/accounts';
import type { NewTransaction } from './database/types';

export const LEDGER_NOTE_MAX_LENGTH = 240;
export class LedgerInputError extends Error {}

export type LedgerAmountInput = { amountTzs: string; date: string; note: string };

export function validateAmount(value: string): number {
  const amount = value.trim();
  if (!/^\d+$/.test(amount) || Number(amount) === 0) {
    throw new LedgerInputError('Enter a positive amount in whole TZS.');
  }
  try {
    return toMinorUnits(Number(amount));
  } catch {
    throw new LedgerInputError('This amount exceeds the supported range.');
  }
}

export function validateDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith('0000') ||
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new LedgerInputError('Enter a valid date.');
  }
  return value;
}

export function validateLedgerAmount(
  input: LedgerAmountInput,
): Pick<NewTransaction, 'amount_minor' | 'transaction_date' | 'note'> {
  const amount = validateAmount(input.amountTzs);
  let date: string;
  try {
    date = validateDate(input.date);
  } catch {
    throw new LedgerInputError('Enter a valid transaction date.');
  }
  const note = input.note.trim();
  if (note.length > LEDGER_NOTE_MAX_LENGTH) {
    throw new LedgerInputError(`Use ${LEDGER_NOTE_MAX_LENGTH} characters or fewer for the note.`);
  }
  return { amount_minor: amount, transaction_date: date, note: note || null };
}

export async function validateAccountId(db: SQLiteDBConnection, id: number | null, message: string): Promise<number> {
  if (id === null || !Number.isSafeInteger(id) || id <= 0 || !(await createAccountsRepository(db).findById(id))) {
    throw new LedgerInputError(message);
  }
  return id;
}
