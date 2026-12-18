import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { getDatabase } from './database';
import { createBudgetsRepository } from './database/repositories/budgets';
import type { Budget } from './database/repositories/budgets';
import { createCategoriesRepository } from './database/repositories/categories';
import { LedgerInputError, validateAmount } from './ledgerValidation';
import { localDateString } from './localDate';

export type BudgetProgress = Budget & {
  spentMinor: bigint;
  remainingMinor: bigint;
  percent: number;
  status: 'on-track' | 'near-limit' | 'at-limit' | 'over-limit';
};

type BudgetsService = {
  list(month: string, today?: string): Promise<BudgetProgress[]>;
  save(month: string, categoryId: number | null, limitTzs: string): Promise<void>;
  remove(id: number): Promise<void>;
};

function checkMonth(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month.startsWith('0000')) {
    throw new LedgerInputError('Choose a valid month.');
  }
}

export function createBudgetsService(connection?: SQLiteDBConnection): BudgetsService {
  const database = () => connection ?? getDatabase();
  return {
    async list(month, today = localDateString()) {
      checkMonth(month);
      const repo = createBudgetsRepository(database());
      const monthEnd = `${month}-31`;
      const [limits, expenses] = await Promise.all([
        repo.list(month),
        repo.expenses(`${month}-01`, today < monthEnd ? today : monthEnd),
      ]);
      let total = BigInt(0);
      const byCategory = new Map<number, bigint>();
      for (const expense of expenses) {
        const amount = BigInt(expense.amount_minor);
        total += amount;
        byCategory.set(expense.category_id, (byCategory.get(expense.category_id) ?? BigInt(0)) + amount);
      }
      return limits.map((limit) => {
        const spentMinor = limit.category_id === null ? total : (byCategory.get(limit.category_id) ?? BigInt(0));
        const planned = BigInt(limit.limit_minor);
        const percent = (spentMinor * BigInt(100)) / planned;
        let status: BudgetProgress['status'] = 'on-track';
        if (spentMinor > planned) status = 'over-limit';
        else if (spentMinor === planned) status = 'at-limit';
        else if (percent >= BigInt(80)) status = 'near-limit';
        return {
          ...limit,
          spentMinor,
          remainingMinor: planned - spentMinor,
          percent: Number(percent > BigInt(100) ? BigInt(100) : percent),
          status,
        };
      });
    },
    async save(month, categoryId, limitTzs) {
      checkMonth(month);
      const limit = validateAmount(limitTzs);
      const db = database();
      if (categoryId !== null && (await createCategoriesRepository(db).findById(categoryId))?.type !== 'expense') {
        throw new LedgerInputError('Choose an expense category.');
      }
      await createBudgetsRepository(db).save(month, categoryId, limit);
    },
    remove: (id) => createBudgetsRepository(database()).remove(id),
  };
}
