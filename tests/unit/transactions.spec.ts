import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import { describe, expect, test, vi } from 'vitest';

import { createTransactionsService } from '@/services/transactions';
import type { TransactionInput } from '@/services/transactions';

const expense: TransactionInput = {
  type: 'expense',
  accountId: 1,
  categoryId: 2,
  amountTzs: ' 2500 ',
  date: '2026-11-30',
  note: '  Bus fare  ',
};

function setup() {
  const query = vi.fn().mockImplementation(async (sql: string, values: number[]) => {
    if (sql.includes('FROM accounts') && values[0] === 1) return { values: [{ id: 1 }] };
    if (sql.includes('FROM categories') && values[0] === 2) {
      return { values: [{ id: 2, type: 'expense' }] };
    }
    return { values: [] };
  });
  const run = vi.fn().mockResolvedValue({ changes: { changes: 1, lastId: 1 } });
  const db = { query, run } as unknown as SQLiteDBConnection;
  return { service: createTransactionsService(db), query, run };
}

describe('transactions service', () => {
  test('saves a dated expense with a trimmed note and integer minor units', async () => {
    const { service, run } = setup();
    await service.create(expense);
    expect(run).toHaveBeenCalledWith(
      expect.stringContaining('VALUES (?, ?, ?, ?, ?, ?)'),
      ['expense', 1, 2, 250000, '2026-11-30', 'Bus fare'],
      true,
    );
  });

  test('allows uncategorized income and an empty note', async () => {
    const { service, run } = setup();
    await service.create({ ...expense, type: 'income', categoryId: null, note: ' ' });
    expect(run).toHaveBeenCalledWith(expect.any(String), ['income', 1, null, 250000, '2026-11-30', null], true);
  });

  test.each(['', '0', '-2', '1.5', '2e4', '90071992547410'])(
    'rejects an invalid amount (%s) without writing a transaction',
    async (amountTzs) => {
      const { service, run } = setup();
      await expect(service.create({ ...expense, amountTzs })).rejects.toThrow(/amount/i);
      expect(run).not.toHaveBeenCalled();
    },
  );

  test.each(['2026-02-29', '2026-11-31', '2026-1-1', '0000-12-01'])(
    'rejects an invalid calendar date (%s)',
    async (date) => {
      const { service, run } = setup();
      await expect(service.create({ ...expense, date })).rejects.toThrow('valid transaction date');
      expect(run).not.toHaveBeenCalled();
    },
  );

  test('requires an existing account and validates category type', async () => {
    const { service, run } = setup();
    await expect(service.create({ ...expense, accountId: 99 })).rejects.toThrow('Choose an account');
    await expect(service.create({ ...expense, categoryId: null })).rejects.toThrow('expense category');
    await expect(service.create({ ...expense, type: 'income' })).rejects.toThrow('income category');
    expect(run).not.toHaveBeenCalled();
  });

  test('reports edits or deletes for a missing transaction', async () => {
    const { service, run } = setup();
    run.mockResolvedValue({ changes: { changes: 0 } });
    await expect(service.update(99, expense)).rejects.toThrow('no longer exists');
    await expect(service.remove(99)).rejects.toThrow('no longer exists');
  });
});
