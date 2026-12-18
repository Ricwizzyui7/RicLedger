import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

export type Budget = {
  id: number;
  category_id: number | null;
  category_name: string | null;
  limit_minor: number;
};
type Expense = { category_id: number; amount_minor: number };

type BudgetsRepository = {
  list(month: string): Promise<Budget[]>;
  expenses(from: string, through: string): Promise<Expense[]>;
  save(month: string, categoryId: number | null, limit: number): Promise<void>;
  remove(id: number): Promise<void>;
};

export function createBudgetsRepository(db: SQLiteDBConnection): BudgetsRepository {
  return {
    async list(month) {
      const { values } = await db.query(
        `SELECT b.id, b.category_id, c.name AS category_name, b.limit_minor
         FROM budgets AS b LEFT JOIN categories AS c ON c.id = b.category_id
         WHERE b.month = ? ORDER BY b.category_id IS NOT NULL, c.name COLLATE NOCASE, b.id`,
        [month],
      );
      return (values ?? []) as Budget[];
    },
    async expenses(from, through) {
      const { values } = await db.query(
        `SELECT category_id, amount_minor FROM transactions
         WHERE type = 'expense' AND transaction_date BETWEEN ? AND ?`,
        [from, through],
      );
      return (values ?? []) as Expense[];
    },
    async save(month, categoryId, limit) {
      await db.run(
        `INSERT INTO budgets (month, category_id, limit_minor) VALUES (?, ?, ?)
         ON CONFLICT DO UPDATE SET limit_minor = excluded.limit_minor`,
        [month, categoryId, limit],
        true,
      );
    },
    async remove(id) {
      await db.run('DELETE FROM budgets WHERE id = ?', [id], true);
    },
  };
}
