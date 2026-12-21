import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import { describe, expect, test, vi } from 'vitest';

import { createAccountsService, formatTzs } from '@/services/accounts';
import type { Account } from '@/services/database/types';

const account: Account = {
  id: 7,
  name: 'Wallet',
  type: 'mobile',
  opening_balance: 1234,
  details: null,
  opening_balance_minor: 5000,
  reconciled_balance_minor: null,
  reconciled_at: null,
  reconciled_on: null,
  reconciled_transaction_id: null,
  reconciled_transfer_id: null,
  created_at: '2026-01-01 00:00:00',
};

function fakeDatabase(values: Account[] = [account]) {
  return {
    run: vi.fn().mockResolvedValue({ changes: { lastId: 7, changes: 1 } }),
    query: vi.fn().mockResolvedValue({ values }),
  } as unknown as SQLiteDBConnection;
}

const input = {
  name: '  Wallet  ',
  type: ' mobile ',
  details: '  provider account  ',
  openingBalanceTzs: 75,
};

describe('account management service', () => {
  test('creates and lists accounts with balances stored in 100 minor units per TZS', async () => {
    const db = fakeDatabase();
    const service = createAccountsService(db);
    expect(await service.create(input)).toBe(7);
    expect(db.run).toHaveBeenCalledWith(
      expect.stringContaining('opening_balance_minor'),
      ['Wallet', 'mobile', 'provider account', 7500],
      true,
    );
    expect(await service.list()).toEqual([account]);
    expect(formatTzs(service.currentBalance(account))).toMatch(/^TZS 50$/);
  });

  test('edits account details while leaving legacy balances unknown and untouched', async () => {
    const legacy: Account = {
      ...account,
      opening_balance: 1234,
      details: null,
      opening_balance_minor: null,
      reconciled_balance_minor: null,
      reconciled_at: null,
    };
    const db = fakeDatabase([legacy]);
    const service = createAccountsService(db);
    await service.update(7, { ...input, name: 'Renamed wallet', openingBalanceTzs: null });
    expect(db.run).toHaveBeenCalledWith(
      'UPDATE accounts SET name = ?, type = ?, details = ?, opening_balance_minor = ? WHERE id = ?',
      ['Renamed wallet', 'mobile', 'provider account', null, 7],
      true,
    );
    expect(db.run.mock.calls[0][0]).not.toContain('opening_balance =');
    expect(service.currentBalance(legacy)).toBeNull();
    expect(formatTzs(service.currentBalance(legacy))).toBe('Balance not set');
  });

  test('saves a confirmed reconciliation in minor units', async () => {
    const db = fakeDatabase();
    const service = createAccountsService(db);
    await service.reconcile(7, 901);
    const [sql, params] = vi.mocked(db.run).mock.calls[0];
    expect(sql).toContain('reconciled_balance_minor = ?');
    expect(params?.[0]).toBe(90100);
    expect(params?.[1]).toEqual(expect.any(String));
    expect(params?.[2]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('reports an account that disappeared instead of claiming its edit or reconciliation was saved', async () => {
    const db = fakeDatabase();
    vi.mocked(db.run).mockResolvedValue({ changes: { changes: 0 } });
    const service = createAccountsService(db);
    await expect(service.update(7, input)).rejects.toThrow('no longer exists');
    await expect(service.reconcile(7, 901)).rejects.toThrow('no longer exists');
    await expect(service.update(0, input)).rejects.toThrow('no longer exists');
    expect(db.run).toHaveBeenCalledTimes(2);
  });

  test('uses known opening balances and applies only later movements after reconciliation', async () => {
    const legacy = { ...account, id: 8, opening_balance_minor: null };
    const reconciled = {
      ...account,
      id: 9,
      reconciled_balance_minor: 1500,
      reconciled_on: '2026-11-30',
    };
    const olderReconciliation = {
      ...account,
      id: 10,
      reconciled_balance_minor: 2400,
      reconciled_at: new Date(2026, 10, 30, 12).toISOString(),
    };
    const db = fakeDatabase();
    vi.mocked(db.query)
      .mockResolvedValueOnce({ values: [account, legacy, reconciled, olderReconciliation] })
      .mockResolvedValueOnce({
        values: [
          { account_id: 7, delta_minor: 2000, transaction_date: '2026-11-29' },
          { account_id: 7, delta_minor: -1300, transaction_date: '2026-12-01' },
          { account_id: 8, delta_minor: 700, transaction_date: '2026-12-01' },
          { account_id: 9, delta_minor: -500, transaction_date: '2026-11-29' },
          { account_id: 9, delta_minor: -200, transaction_date: '2026-11-30' },
          { account_id: 9, delta_minor: 900, transaction_date: '2026-12-01' },
          { account_id: 10, delta_minor: -100, transaction_date: '2026-11-30' },
          { account_id: 10, delta_minor: -300, transaction_date: '2026-12-01' },
        ],
      });
    const results = await createAccountsService(db).listWithBalances('2026-12-01');
    expect(results.map((row) => [row.balanceSource, formatTzs(row.balanceMinor)])).toEqual([
      ['recorded', 'TZS 57'],
      ['opening', 'Balance not set'],
      ['recorded', 'TZS 24'],
      ['recorded', 'TZS 21'],
    ]);
    expect(db.query).toHaveBeenLastCalledWith(expect.stringContaining('FROM account_transfers'), [
      '2026-12-01',
      '2026-12-01',
      '2026-12-01',
    ]);
  });

  test('does not use a later reconciliation for an earlier balance date', async () => {
    const reconciled = {
      ...account,
      reconciled_balance_minor: 15000,
      reconciled_on: '2026-12-01',
    };
    const legacy = { ...reconciled, id: 8, opening_balance_minor: null };
    const db = fakeDatabase();
    vi.mocked(db.query)
      .mockResolvedValueOnce({ values: [reconciled, legacy] })
      .mockResolvedValueOnce({
        values: [
          { account_id: 7, delta_minor: 1000, transaction_date: '2026-11-28' },
          { account_id: 7, delta_minor: 2000, transaction_date: '2026-11-30' },
          { account_id: 8, delta_minor: 2000, transaction_date: '2026-11-30' },
        ],
      });
    const results = await createAccountsService(db).listWithBalances('2026-11-30');
    expect(results.map((row) => [row.balanceSource, row.balanceMinor])).toEqual([
      ['recorded', 8000n],
      ['opening', null],
    ]);
  });

  test('counts entries inserted after reconciliation on the same day for each account', async () => {
    const first: Account = {
      ...account,
      reconciled_balance_minor: 10_000,
      reconciled_on: '2026-12-01',
      reconciled_transaction_id: 4,
      reconciled_transfer_id: 2,
    };
    const second: Account = {
      ...first,
      id: 8,
      reconciled_balance_minor: 20_000,
      reconciled_transaction_id: 6,
      reconciled_transfer_id: 4,
    };
    const db = fakeDatabase();
    vi.mocked(db.query)
      .mockResolvedValueOnce({ values: [first, second] })
      .mockResolvedValueOnce({
        values: [
          { account_id: 7, delta_minor: -1000, transaction_date: '2026-12-01', movement_id: 4, movement_kind: 'transaction' },
          { account_id: 7, delta_minor: -2000, transaction_date: '2026-12-01', movement_id: 5, movement_kind: 'transaction' },
          { account_id: 7, delta_minor: -500, transaction_date: '2026-12-01', movement_id: 3, movement_kind: 'transfer' },
          { account_id: 8, delta_minor: 500, transaction_date: '2026-12-01', movement_id: 3, movement_kind: 'transfer' },
          { account_id: 7, delta_minor: 3000, transaction_date: '2026-12-02', movement_id: 3, movement_kind: 'transaction' },
          { account_id: 7, delta_minor: 900, transaction_date: '2026-11-30', movement_id: 7, movement_kind: 'transaction' },
        ],
      });

    const results = await createAccountsService(db).listWithBalances('2026-12-02');
    expect(results.map((row) => [row.balanceSource, row.balanceMinor])).toEqual([
      ['recorded', 10_500n],
      ['reconciled', 20_000n],
    ]);
  });

  test('rejects empty names, missing create balances, negative amounts and fractions', async () => {
    const service = createAccountsService(fakeDatabase());
    await expect(service.create({ ...input, name: '   ' })).rejects.toThrow('name and type are required');
    await expect(service.create({ ...input, openingBalanceTzs: null })).rejects.toThrow('Opening balance is required');
    await expect(service.create({ ...input, openingBalanceTzs: -1 })).rejects.toThrow('non-negative whole TZS');
    await expect(service.create({ ...input, openingBalanceTzs: 1.5 })).rejects.toThrow('non-negative whole TZS');
    await expect(service.reconcile(7, Number.MAX_SAFE_INTEGER)).rejects.toThrow('non-negative whole TZS');
  });
});
