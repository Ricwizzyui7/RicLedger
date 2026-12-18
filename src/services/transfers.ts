import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { getDatabase } from './database';
import { createTransfersRepository } from './database/repositories/transfers';
import type { AccountTransfer, NewTransfer } from './database/types';
import { LedgerInputError, validateAccountId, validateLedgerAmount } from './ledgerValidation';
import type { LedgerAmountInput } from './ledgerValidation';

type TransferInput = LedgerAmountInput & {
  accountId: number | null;
  destinationAccountId: number | null;
};

type TransfersService = {
  list(): Promise<AccountTransfer[]>;
  create(input: TransferInput): Promise<void>;
  update(id: number, input: TransferInput): Promise<void>;
  remove(id: number): Promise<void>;
};

async function validateTransfer(db: SQLiteDBConnection, input: TransferInput): Promise<NewTransfer> {
  const details = validateLedgerAmount(input);
  const sourceId = await validateAccountId(db, input.accountId, 'Choose a source account.');
  if (sourceId === input.destinationAccountId) {
    throw new LedgerInputError('Choose two different accounts.');
  }
  const destinationId = await validateAccountId(db, input.destinationAccountId, 'Choose a destination account.');
  return {
    source_account_id: sourceId,
    destination_account_id: destinationId,
    ...details,
  };
}

export function createTransfersService(connection?: SQLiteDBConnection): TransfersService {
  const database = () => connection ?? getDatabase();

  return {
    list: () => createTransfersRepository(database()).findAll(),
    async create(input) {
      const db = database();
      await createTransfersRepository(db).create(await validateTransfer(db, input));
    },
    async update(id, input) {
      const db = database();
      const updated = await createTransfersRepository(db).update(id, await validateTransfer(db, input));
      if (!updated) throw new LedgerInputError('This transfer no longer exists.');
    },
    async remove(id) {
      const removed = await createTransfersRepository(database()).remove(id);
      if (!removed) throw new LedgerInputError('This transfer no longer exists.');
    },
  };
}
