import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { getDatabase } from './database';
import { createSalaryPlansRepository } from './database/repositories/salaryPlans';
import type { SalaryAllocation, SalaryPlan } from './database/repositories/salaryPlans';
import { LedgerInputError, validateAccountId, validateAmount, validateDate } from './ledgerValidation';

export type SalaryPlanSummary = SalaryPlan & {
  allocations: SalaryAllocation[];
  allocatedMinor: bigint;
  remainingMinor: bigint;
};

type SalaryPlansService = {
  get(month: string): Promise<SalaryPlanSummary | null>;
  savePlan(month: string, salaryTzs: string): Promise<void>;
  saveAllocation(month: string, accountId: number | null, amountTzs: string): Promise<void>;
  removeAllocation(month: string, accountId: number): Promise<void>;
  removePlan(month: string): Promise<void>;
};

function validateMonth(month: string): string {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new LedgerInputError('Choose a valid month.');
  try {
    validateDate(`${month}-01`);
  } catch {
    throw new LedgerInputError('Choose a valid month.');
  }
  return month;
}

export function createSalaryPlansService(connection?: SQLiteDBConnection): SalaryPlansService {
  const database = () => connection ?? getDatabase();

  async function get(month: string): Promise<SalaryPlanSummary | null> {
    const repo = createSalaryPlansRepository(database());
    const plan = await repo.findMonth(validateMonth(month));
    if (!plan) return null;
    const allocations = await repo.allocations(plan.id);
    const allocatedMinor = allocations.reduce((total, row) => total + BigInt(row.amount_minor), 0n);
    return { ...plan, allocations, allocatedMinor, remainingMinor: BigInt(plan.salary_minor) - allocatedMinor };
  }

  return {
    get,
    async savePlan(month: string, salaryTzs: string): Promise<void> {
      const validMonth = validateMonth(month);
      const salaryMinor = validateAmount(salaryTzs);
      const current = await get(validMonth);
      if (current && current.allocatedMinor > BigInt(salaryMinor)) {
        throw new LedgerInputError('Salary cannot be less than the allocated total.');
      }
      await createSalaryPlansRepository(database()).savePlan(validMonth, salaryMinor);
    },
    async saveAllocation(month: string, accountId: number | null, amountTzs: string): Promise<void> {
      const validMonth = validateMonth(month);
      const amountMinor = validateAmount(amountTzs);
      const db = database();
      const validAccountId = await validateAccountId(db, accountId, 'Choose an account.');
      const plan = await get(validMonth);
      if (!plan) throw new LedgerInputError('Set the monthly salary before allocating it.');
      const otherTotal = plan.allocations.reduce(
        (total, row) => total + (row.account_id === validAccountId ? 0n : BigInt(row.amount_minor)),
        0n,
      );
      if (otherTotal + BigInt(amountMinor) > BigInt(plan.salary_minor)) {
        throw new LedgerInputError('Allocations cannot exceed the monthly salary.');
      }
      await createSalaryPlansRepository(db).saveAllocation(plan.id, validAccountId, amountMinor);
    },
    async removeAllocation(month: string, accountId: number): Promise<void> {
      const plan = await get(validateMonth(month));
      if (!plan || !plan.allocations.some((row) => row.account_id === accountId)) {
        throw new LedgerInputError('This allocation no longer exists.');
      }
      await createSalaryPlansRepository(database()).removeAllocation(plan.id, accountId);
    },
    async removePlan(month: string): Promise<void> {
      const plan = await get(validateMonth(month));
      if (!plan) throw new LedgerInputError('This salary plan no longer exists.');
      await createSalaryPlansRepository(database()).removePlan(plan.id);
    },
  };
}
