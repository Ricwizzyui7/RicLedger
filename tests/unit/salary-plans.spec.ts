import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import { describe, expect, test, vi } from 'vitest';

import { createSalaryPlansService } from '@/services/salaryPlans';

function fakeDatabase() {
  const plan = { id: 7, month: '2026-12', salary_minor: 200_000_00 };
  const allocations = [{ id: 1, plan_id: 7, account_id: 1, account_name: 'Cash', amount_minor: 80_000_00 }];
  const query = vi.fn(async (sql: string, values?: (string | number)[]) => {
    if (sql.includes('FROM salary_plans')) return { values: values?.[0] === plan.month ? [plan] : [] };
    if (sql.includes('FROM salary_plan_allocations')) return { values: allocations };
    if (sql.includes('FROM accounts WHERE id'))
      return { values: [1, 2].includes(Number(values?.[0])) ? [{ id: values?.[0] }] : [] };
    throw new Error('Unexpected query');
  });
  const run = vi.fn().mockResolvedValue({ changes: { changes: 1 } });
  return { db: { query, run } as unknown as SQLiteDBConnection, query, run };
}

describe('monthly salary allocation plans', () => {
  test('calculates totals without changing ledger transactions or balances', async () => {
    const { db, query, run } = fakeDatabase();
    const service = createSalaryPlansService(db);
    const plan = await service.get('2026-12');
    expect(plan?.allocatedMinor).toBe(8_000_000n);
    expect(plan?.remainingMinor).toBe(12_000_000n);
    expect(run).not.toHaveBeenCalled();
    expect(query.mock.calls.some(([sql]) => sql.includes('FROM transactions'))).toBe(false);
  });

  test('rejects invalid amounts and amounts above the salary before writing', async () => {
    const { db, run } = fakeDatabase();
    const service = createSalaryPlansService(db);
    await expect(service.savePlan('2026-13', '200000')).rejects.toThrow('valid month');
    await expect(service.savePlan('2026-12', '79999')).rejects.toThrow('less than the allocated total');
    await expect(service.saveAllocation('2026-12', 2, '120001')).rejects.toThrow('cannot exceed');
    await expect(service.saveAllocation('2026-12', 2, '1.5')).rejects.toThrow('whole TZS');
    expect(run).not.toHaveBeenCalled();
  });

  test('saves a valid allocation to an existing account using integer minor units', async () => {
    const { db, run } = fakeDatabase();
    const service = createSalaryPlansService(db);
    await expect(service.saveAllocation('2026-12', 9, '1000')).rejects.toThrow('Choose an account');
    await service.saveAllocation('2026-12', 2, '120000');
    expect(run).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO salary_plan_allocations'),
      [7, 2, 12_000_000],
      true,
    );
    expect(run.mock.calls.some(([sql]) => sql.includes('transactions') || sql.includes('account_transfers'))).toBe(
      false,
    );
  });
});
