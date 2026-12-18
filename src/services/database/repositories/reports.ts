import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import type { CategoryType } from '../types';

export type ReportEntry = {
  type: CategoryType;
  transaction_date: string;
  amount_minor: number;
  category_id: number | null;
  category_name: string | null;
};

export async function readReportEntries(db: SQLiteDBConnection, from: string, through: string): Promise<ReportEntry[]> {
  const { values } = await db.query(
    `SELECT t.type, t.transaction_date, t.amount_minor, t.category_id, c.name AS category_name
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.transaction_date BETWEEN ? AND ? ORDER BY t.transaction_date`,
    [from, through],
  );
  return (values ?? []) as ReportEntry[];
}
