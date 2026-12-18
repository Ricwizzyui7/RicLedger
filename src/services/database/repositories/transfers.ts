import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import type { AccountTransfer, NewTransfer } from '../types';

type TransfersRepository = {
  findAll(): Promise<AccountTransfer[]>;
  create(transfer: NewTransfer): Promise<void>;
  update(id: number, transfer: NewTransfer): Promise<boolean>;
  remove(id: number): Promise<boolean>;
};

function transferValues(transfer: NewTransfer): (string | number | null)[] {
  return [
    transfer.source_account_id,
    transfer.destination_account_id,
    transfer.amount_minor,
    transfer.transaction_date,
    transfer.note,
  ];
}

export function createTransfersRepository(db: SQLiteDBConnection): TransfersRepository {
  return {
    async findAll() {
      const { values } = await db.query(
        `SELECT t.id, 'transfer' AS type, t.source_account_id, t.destination_account_id,
                t.amount_minor, t.transaction_date, t.note,
                s.name AS source_account_name, d.name AS destination_account_name
         FROM account_transfers AS t
         JOIN accounts AS s ON s.id = t.source_account_id
         JOIN accounts AS d ON d.id = t.destination_account_id
         ORDER BY t.transaction_date DESC, t.id DESC`,
      );
      return (values ?? []) as AccountTransfer[];
    },
    async create(transfer) {
      await db.run(
        `INSERT INTO account_transfers
         (source_account_id, destination_account_id, amount_minor, transaction_date, note)
         VALUES (?, ?, ?, ?, ?)`,
        transferValues(transfer),
        true,
      );
    },
    async update(id, transfer) {
      const { changes } = await db.run(
        `UPDATE account_transfers
         SET source_account_id = ?, destination_account_id = ?, amount_minor = ?, transaction_date = ?, note = ?
         WHERE id = ?`,
        [...transferValues(transfer), id],
        true,
      );
      return (changes?.changes ?? 0) === 1;
    },
    async remove(id) {
      const { changes } = await db.run('DELETE FROM account_transfers WHERE id = ?', [id], true);
      return (changes?.changes ?? 0) === 1;
    },
  };
}
