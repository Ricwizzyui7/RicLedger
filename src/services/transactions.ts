import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { getDatabase } from './database';
import { createCategoriesRepository } from './database/repositories/categories';
import { createTransactionsRepository } from './database/repositories/transactions';
import type { CategoryType, LedgerTransaction, NewTransaction } from './database/types';
import { LedgerInputError, validateAccountId, validateLedgerAmount } from './ledgerValidation';
import type { LedgerAmountInput } from './ledgerValidation';

export type TransactionInput = LedgerAmountInput & {
  type: CategoryType;
  accountId: number | null;
  categoryId: number | null;
};

type TransactionsService = {
  list(): Promise<LedgerTransaction[]>;
  create(input: TransactionInput): Promise<void>;
  update(id: number, input: TransactionInput): Promise<void>;
  remove(id: number): Promise<void>;
};

async function validateInput(db: SQLiteDBConnection, input: TransactionInput): Promise<NewTransaction> {
  if (input.type !== 'income' && input.type !== 'expense') {
    throw new LedgerInputError('Choose either Income or Expense.');
  }
  const details = validateLedgerAmount(input);
  const accountId = await validateAccountId(db, input.accountId, 'Choose an account.');
  const categoryId = input.categoryId;
  if (categoryId === null) {
    if (input.type === 'expense') throw new LedgerInputError('Choose an expense category.');
  } else {
    const category =
      Number.isSafeInteger(categoryId) && categoryId > 0
        ? await createCategoriesRepository(db).findById(categoryId)
        : null;
    if (category?.type !== input.type) {
      throw new LedgerInputError(`Choose an ${input.type} category.`);
    }
  }
  return {
    type: input.type,
    account_id: accountId,
    category_id: categoryId,
    ...details,
  };
}

export function createTransactionsService(connection?: SQLiteDBConnection): TransactionsService {
  const database = () => connection ?? getDatabase();

  return {
    list: () => createTransactionsRepository(database()).findAll(),
    async create(input) {
      const db = database();
      await createTransactionsRepository(db).create(await validateInput(db, input));
    },
    async update(id, input) {
      const db = database();
      const updated = await createTransactionsRepository(db).update(id, await validateInput(db, input));
      if (!updated) throw new LedgerInputError('This transaction no longer exists.');
    },
    async remove(id) {
      const removed = await createTransactionsRepository(database()).remove(id);
      if (!removed) throw new LedgerInputError('This transaction no longer exists.');
    },
  };
}
