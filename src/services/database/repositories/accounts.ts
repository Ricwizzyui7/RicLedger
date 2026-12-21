import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import type { Account, NewAccount, UpdateAccount } from '../types';

type AccountMovement = {
  account_id: number;
  delta_minor: number;
  transaction_date: string;
  movement_id: number;
  movement_kind: 'transaction' | 'transfer';
};
type AccountsRepository = {
  findAll(): Promise<Account[]>;
  findMovementsThrough(date: string): Promise<AccountMovement[]>;
  create(account: NewAccount): Promise<number>;
  findById(id: number): Promise<Account | null>;
  update(id: number, account: UpdateAccount): Promise<boolean>;
  reconcile(id: number, balanceMinor: number, reconciledAt: string, reconciledOn: string): Promise<boolean>;
};

const accountColumns =
  'id, name, type, opening_balance, details, opening_balance_minor, reconciled_balance_minor, reconciled_at, reconciled_on, reconciled_transaction_id, reconciled_transfer_id, created_at';

export function createAccountsRepository(db: SQLiteDBConnection): AccountsRepository {
  return {
    async findAll(): Promise<Account[]> {
      const result = await db.query(`SELECT ${accountColumns} FROM accounts ORDER BY name COLLATE NOCASE, id`);
      return (result.values ?? []) as Account[];
    },
    async findMovementsThrough(date: string): Promise<AccountMovement[]> {
      const { values } = await db.query(
        `SELECT account_id, CASE type WHEN 'income' THEN amount_minor ELSE -amount_minor END AS delta_minor,
                transaction_date, id AS movement_id, 'transaction' AS movement_kind
         FROM transactions WHERE transaction_date <= ?
         UNION ALL
         SELECT source_account_id, -amount_minor, transaction_date, id, 'transfer'
         FROM account_transfers WHERE transaction_date <= ?
         UNION ALL
         SELECT destination_account_id, amount_minor, transaction_date, id, 'transfer'
         FROM account_transfers WHERE transaction_date <= ?`,
        [date, date, date],
      );
      return (values ?? []) as AccountMovement[];
    },
    async create(account: NewAccount): Promise<number> {
      const result = await db.run(
        'INSERT INTO accounts (name, type, opening_balance, details, opening_balance_minor) VALUES (?, ?, 0, ?, ?)',
        [account.name, account.type, account.details, account.opening_balance_minor],
        true,
      );
      if (!result.changes?.lastId) throw new Error('Account insert returned no row ID');
      return result.changes.lastId;
    },
    async findById(id: number): Promise<Account | null> {
      const result = await db.query(`SELECT ${accountColumns} FROM accounts WHERE id = ?`, [id]);
      return (result.values?.[0] as Account | undefined) ?? null;
    },
    async update(id: number, account: UpdateAccount): Promise<boolean> {
      const { changes } = await db.run(
        'UPDATE accounts SET name = ?, type = ?, details = ?, opening_balance_minor = ? WHERE id = ?',
        [account.name, account.type, account.details, account.opening_balance_minor, id],
        true,
      );
      return changes?.changes === 1;
    },
    async reconcile(id: number, balanceMinor: number, reconciledAt: string, reconciledOn: string): Promise<boolean> {
      const { changes } = await db.run(
        `UPDATE accounts
         SET reconciled_balance_minor = ?, reconciled_at = ?, reconciled_on = ?,
             reconciled_transaction_id = (SELECT COALESCE(MAX(id), 0) FROM transactions),
             reconciled_transfer_id = (SELECT COALESCE(MAX(id), 0) FROM account_transfers)
         WHERE id = ?`,
        [balanceMinor, reconciledAt, reconciledOn, id],
        true,
      );
      return changes?.changes === 1;
    },
  };
}
