import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

export type SalaryPlan = {
  id: number;
  month: string;
  salary_minor: number;
};

export type SalaryAllocation = {
  id: number;
  plan_id: number;
  account_id: number;
  account_name: string;
  amount_minor: number;
};

type SalaryPlansRepository = {
  findMonth(month: string): Promise<SalaryPlan | null>;
  allocations(planId: number): Promise<SalaryAllocation[]>;
  savePlan(month: string, salaryMinor: number): Promise<void>;
  saveAllocation(planId: number, accountId: number, amountMinor: number): Promise<void>;
  removeAllocation(planId: number, accountId: number): Promise<void>;
  removePlan(planId: number): Promise<void>;
};

export function createSalaryPlansRepository(db: SQLiteDBConnection): SalaryPlansRepository {
  return {
    async findMonth(month: string): Promise<SalaryPlan | null> {
      const { values } = await db.query('SELECT id, month, salary_minor FROM salary_plans WHERE month = ?', [month]);
      return (values?.[0] as SalaryPlan | undefined) ?? null;
    },
    async allocations(planId: number): Promise<SalaryAllocation[]> {
      const { values } = await db.query(
        `SELECT allocation.id, allocation.plan_id, allocation.account_id, account.name AS account_name,
                allocation.amount_minor
         FROM salary_plan_allocations AS allocation
         JOIN accounts AS account ON account.id = allocation.account_id
         WHERE allocation.plan_id = ? ORDER BY account.name COLLATE NOCASE, allocation.id`,
        [planId],
      );
      return (values ?? []) as SalaryAllocation[];
    },
    async savePlan(month: string, salaryMinor: number): Promise<void> {
      await db.run(
        `INSERT INTO salary_plans (month, salary_minor) VALUES (?, ?)
         ON CONFLICT(month) DO UPDATE SET salary_minor = excluded.salary_minor`,
        [month, salaryMinor],
        true,
      );
    },
    async saveAllocation(planId: number, accountId: number, amountMinor: number): Promise<void> {
      await db.run(
        `INSERT INTO salary_plan_allocations (plan_id, account_id, amount_minor) VALUES (?, ?, ?)
         ON CONFLICT(plan_id, account_id) DO UPDATE SET amount_minor = excluded.amount_minor`,
        [planId, accountId, amountMinor],
        true,
      );
    },
    async removeAllocation(planId: number, accountId: number): Promise<void> {
      await db.run(
        'DELETE FROM salary_plan_allocations WHERE plan_id = ? AND account_id = ?',
        [planId, accountId],
        true,
      );
    },
    async removePlan(planId: number): Promise<void> {
      await db.executeSet(
        [
          { statement: 'DELETE FROM salary_plan_allocations WHERE plan_id = ?', values: [planId] },
          { statement: 'DELETE FROM salary_plans WHERE id = ?', values: [planId] },
        ],
        true,
      );
    },
  };
}
