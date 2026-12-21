import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import { describe, expect, test, vi } from 'vitest';

import { applyMigrations, CURRENT_DATABASE_VERSION } from '@/services/database/migrations';
import { createAccountsRepository } from '@/services/database/repositories/accounts';
import { createCategoriesRepository } from '@/services/database/repositories/categories';

function fakeDatabase() {
  return {
    getVersion: vi.fn().mockResolvedValue({ version: 0 }),
    execute: vi.fn().mockResolvedValue({}),
    run: vi.fn().mockResolvedValue({ changes: { lastId: 7, changes: 1 } }),
    query: vi.fn().mockResolvedValue({
      values: [
        {
          id: 7,
          name: 'Synthetic',
          type: 'cash',
          opening_balance: 0,
          details: 'Test note',
          opening_balance_minor: 5000,
          reconciled_balance_minor: null,
          reconciled_at: null,
          reconciled_on: null,
          reconciled_transaction_id: null,
          reconciled_transfer_id: null,
          created_at: 'today',
        },
      ],
    }),
  } as unknown as SQLiteDBConnection;
}

describe('database migrations', () => {
  test('adds salary plans without changing existing account or transaction rows', async () => {
    const db = fakeDatabase();
    vi.mocked(db.getVersion).mockResolvedValue({ version: 9 });
    await applyMigrations(db);
    const [sql] = vi.mocked(db.execute).mock.calls[0];
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS salary_plans');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS salary_plan_allocations');
    expect(sql).not.toMatch(/\b(DROP TABLE|DELETE FROM|UPDATE accounts|ALTER TABLE)\b/i);
    expect(sql).toContain('PRAGMA user_version = 10;');
    expect(db.execute).toHaveBeenCalledTimes(1);
  });

  test('creates the current schema additively and records each version', async () => {
    const db = fakeDatabase();
    await applyMigrations(db);
    const statements = vi.mocked(db.execute).mock.calls.map(([sql]) => sql);
    const schemaStatements = statements.filter((sql) => /CREATE TABLE|ALTER TABLE/i.test(sql));
    expect(schemaStatements[0]).toContain('CREATE TABLE IF NOT EXISTS accounts');
    expect(schemaStatements[0]).toContain('CREATE TABLE IF NOT EXISTS categories');
    expect(schemaStatements[1]).toContain('ALTER TABLE accounts ADD COLUMN details TEXT');
    expect(schemaStatements[1]).toContain('opening_balance_minor INTEGER');
    expect(schemaStatements.join('\n')).not.toMatch(/DROP\s+TABLE|DELETE\s+FROM|UPDATE\s+accounts/i);
    expect(statements).toHaveLength(CURRENT_DATABASE_VERSION);
    statements.forEach((sql, index) => {
      expect(sql).toContain(`PRAGMA user_version = ${index + 1};`);
    });
    expect(vi.mocked(db.execute).mock.calls.every(([, transaction]) => transaction)).toBe(true);
  });

  test('runs only unapplied migrations', async () => {
    const db = fakeDatabase();
    vi.mocked(db.getVersion).mockResolvedValue({ version: 1 });
    await applyMigrations(db);
    expect(db.execute).toHaveBeenCalledTimes(CURRENT_DATABASE_VERSION - 1);
    expect(vi.mocked(db.execute).mock.calls[0][0]).toContain('opening_balance_minor INTEGER');
    expect(db.execute).toHaveBeenLastCalledWith(
      expect.stringContaining(`PRAGMA user_version = ${CURRENT_DATABASE_VERSION};`),
      true,
    );
  });

  test('seeds expense categories and adds transaction history when upgrading from version 2', async () => {
    const db = fakeDatabase();
    vi.mocked(db.getVersion).mockResolvedValue({ version: 2 });
    await applyMigrations(db);
    expect(db.execute).toHaveBeenCalledTimes(CURRENT_DATABASE_VERSION - 2);
    const [sql] = vi.mocked(db.execute).mock.calls[0];
    expect(sql).toContain("SELECT defaults.name, 'expense'");
    expect(sql).toContain('WHERE NOT EXISTS');
    expect(sql).not.toMatch(/\b(DROP|DELETE|UPDATE|ALTER|REPLACE)\b/i);
    expect(sql).toContain('PRAGMA user_version = 3;');
    expect(db.execute).toHaveBeenNthCalledWith(2, expect.stringContaining('PRAGMA user_version = 4;'), true);
  });

  test('adds transaction storage without rewriting earlier records', async () => {
    const db = fakeDatabase();
    vi.mocked(db.getVersion).mockResolvedValue({ version: 3 });
    await applyMigrations(db);
    expect(db.execute).toHaveBeenCalledTimes(CURRENT_DATABASE_VERSION - 3);
    const [sql] = vi.mocked(db.execute).mock.calls[0];
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS transactions');
    expect(sql).toContain('REFERENCES accounts(id) ON DELETE RESTRICT');
    expect(sql).toContain('REFERENCES categories(id) ON DELETE RESTRICT');
    expect(sql).not.toMatch(/\b(DROP|ALTER|UPDATE)\b/i);
    expect(sql).toContain('PRAGMA user_version = 4;');
  });

  test('stores transfers separately from income and expenses', async () => {
    const db = fakeDatabase();
    vi.mocked(db.getVersion).mockResolvedValue({ version: 4 });
    await applyMigrations(db);
    const [sql] = vi.mocked(db.execute).mock.calls[0];
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS account_transfers');
    expect(sql).toContain('CHECK (source_account_id <> destination_account_id)');
    expect(sql).not.toMatch(/\b(DROP|ALTER|UPDATE)\b/i);
    expect(sql).toContain('PRAGMA user_version = 5;');
  });

  test('adds a local reconciliation date without backfilling existing records', async () => {
    const db = fakeDatabase();
    vi.mocked(db.getVersion).mockResolvedValue({ version: 5 });
    await applyMigrations(db);
    expect(db.execute).toHaveBeenNthCalledWith(
      1,
      'ALTER TABLE accounts ADD COLUMN reconciled_on TEXT;\nPRAGMA user_version = 6;',
      true,
    );
  });

  test('adds reconciliation ID cutoffs without changing older balances or dates', async () => {
    const db = fakeDatabase();
    vi.mocked(db.getVersion).mockResolvedValue({ version: 10 });
    await applyMigrations(db);
    const [sql] = vi.mocked(db.execute).mock.calls[0];
    expect(sql).toContain('ALTER TABLE accounts ADD COLUMN reconciled_transaction_id INTEGER');
    expect(sql).toContain('ALTER TABLE accounts ADD COLUMN reconciled_transfer_id INTEGER');
    expect(sql).not.toMatch(/\b(DROP|DELETE|UPDATE)\b/i);
    expect(sql).toContain('PRAGMA user_version = 11;');
    expect(db.execute).toHaveBeenCalledTimes(1);
  });

  test('does not rerun the current version, rejects future versions and propagates failures', async () => {
    const currentDb = fakeDatabase();
    vi.mocked(currentDb.getVersion).mockResolvedValue({ version: CURRENT_DATABASE_VERSION });
    await applyMigrations(currentDb);
    expect(currentDb.execute).not.toHaveBeenCalled();

    const futureDb = fakeDatabase();
    vi.mocked(futureDb.getVersion).mockResolvedValue({ version: CURRENT_DATABASE_VERSION + 1 });
    await expect(applyMigrations(futureDb)).rejects.toThrow('newer than supported');

    const failingDb = fakeDatabase();
    vi.mocked(failingDb.execute).mockRejectedValue(new Error('migration failure'));
    await expect(applyMigrations(failingDb)).rejects.toThrow('migration failure');
  });
});

describe('typed repositories', () => {
  test('creates and retrieves an account with details and integer minor units', async () => {
    const db = fakeDatabase();
    const repo = createAccountsRepository(db);
    const id = await repo.create({
      name: 'Synthetic',
      type: 'cash',
      details: 'Test note',
      opening_balance_minor: 5000,
    });
    expect(id).toBe(7);
    expect(db.run).toHaveBeenCalledWith(
      'INSERT INTO accounts (name, type, opening_balance, details, opening_balance_minor) VALUES (?, ?, 0, ?, ?)',
      ['Synthetic', 'cash', 'Test note', 5000],
      true,
    );
    expect(await repo.findById(id)).toMatchObject({
      id: 7,
      name: 'Synthetic',
      opening_balance: 0,
      opening_balance_minor: 5000,
    });
  });

  test('updates fields, reconciles balances and handles missing rows or IDs', async () => {
    const db = fakeDatabase();
    const repo = createAccountsRepository(db);
    expect(
      await repo.update(7, {
        name: 'Renamed',
        type: 'bank',
        details: 'updated',
        opening_balance_minor: 9300,
      }),
    ).toBe(true);
    expect(db.run).toHaveBeenCalledWith(
      'UPDATE accounts SET name = ?, type = ?, details = ?, opening_balance_minor = ? WHERE id = ?',
      ['Renamed', 'bank', 'updated', 9300, 7],
      true,
    );
    expect(await repo.reconcile(7, 12000, '2026-12-01T00:00:00.000Z', '2026-12-01')).toBe(true);
    const [reconcileSql, reconcileValues, saveChanges] = vi.mocked(db.run).mock.lastCall ?? [];
    expect(reconcileSql).toContain('reconciled_balance_minor = ?');
    expect(reconcileSql).toContain('reconciled_transaction_id = (SELECT COALESCE(MAX(id), 0) FROM transactions)');
    expect(reconcileSql).toContain('reconciled_transfer_id = (SELECT COALESCE(MAX(id), 0) FROM account_transfers)');
    expect(reconcileValues).toEqual([12000, '2026-12-01T00:00:00.000Z', '2026-12-01', 7]);
    expect(saveChanges).toBe(true);
    vi.mocked(db.run).mockResolvedValue({ changes: {} });
    expect(
      await repo.update(999, {
        name: 'Missing',
        type: 'cash',
        details: null,
        opening_balance_minor: 0,
      }),
    ).toBe(false);
    expect(await repo.reconcile(999, 0, '2026-12-01T00:00:00.000Z', '2026-12-01')).toBe(false);
    await expect(repo.create({ name: 'X', type: 'cash', details: null, opening_balance_minor: 0 })).rejects.toThrow(
      'no row ID',
    );
    vi.mocked(db.query).mockResolvedValue({ values: [] });
    expect(await repo.findById(999)).toBeNull();
  });

  test('creates categories and reports missing inserted IDs or records', async () => {
    const db = fakeDatabase();
    const categories = createCategoriesRepository(db);
    expect(await categories.create({ name: 'Synthetic category', type: 'expense' })).toBe(7);
    vi.mocked(db.run).mockResolvedValue({ changes: {} });
    await expect(categories.create({ name: 'Other', type: 'income' })).rejects.toThrow('no row ID');
    vi.mocked(db.query).mockResolvedValue({ values: [] });
    expect(await categories.findById(999)).toBeNull();
  });
});
