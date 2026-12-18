import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import type { LedgerTransaction, NewTransaction } from '../types';

type TransactionsRepository = {
  findAll(): Promise<LedgerTransaction[]>;
  create(transaction: NewTransaction): Promise<void>;
  update(id: number, transaction: NewTransaction): Promise<boolean>;
  remove(id: number): Promise<boolean>;
};

function transactionValues(transaction: NewTransaction): (string | number | null)[] {
  return [
    transaction.type,
    transaction.account_id,
    transaction.category_id,
    transaction.amount_minor,
    transaction.transaction_date,
    transaction.note,
  ];
}

export function createTransactionsRepository(db: SQLiteDBConnection): TransactionsRepository {
  return {
    async findAll() {
      const { values } = await db.query(
        `SELECT t.id, t.type, t.account_id, t.category_id, t.amount_minor,
                t.transaction_date, t.note, a.name AS account_name, c.name AS category_name
         FROM transactions AS t
         JOIN accounts AS a ON a.id = t.account_id
         LEFT JOIN categories AS c ON c.id = t.category_id
         ORDER BY t.transaction_date DESC, t.id DESC`,
      );
      return (values ?? []) as LedgerTransaction[];
    },
    async create(transaction) {
      await db.run(
        `INSERT INTO transactions (type, account_id, category_id, amount_minor, transaction_date, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
        transactionValues(transaction),
        true,
      );
    },
    async update(id, transaction) {
      const { changes } = await db.run(
        `UPDATE transactions
         SET type = ?, account_id = ?, category_id = ?, amount_minor = ?, transaction_date = ?, note = ?
         WHERE id = ?`,
        [...transactionValues(transaction), id],
        true,
      );
      return (changes?.changes ?? 0) === 1;
    },
    async remove(id) {
      const { changes } = await db.run('DELETE FROM transactions WHERE id = ?', [id], true);
      return (changes?.changes ?? 0) === 1;
    },
  };
}
