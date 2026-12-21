import { Buffer } from 'node:buffer';
import { webcrypto } from 'node:crypto';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { prepareBackup } from '@/services/backup';
import { readBackupRows } from '@/services/database/repositories/backup';

const legacyRows = {
  accounts: [],
  categories: [],
  transactions: [],
  account_transfers: [],
  budgets: [],
  money_trackers: [],
  tracker_entries: [],
  reminders: [],
};

describe('salary allocations in backups', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('accepts the older v9 shape without rewriting its existing rows', () => {
    const rows = readBackupRows(legacyRows, 9);
    expect(rows.salary_plans).toEqual([]);
    expect(rows.salary_plan_allocations).toEqual([]);
    expect(rows.accounts).toEqual([]);
    expect(() => readBackupRows(legacyRows)).toThrow('incompatible data format');
  });

  test('restores v10 account rows with unknown reconciliation cutoffs', () => {
    const v10 = {
      ...legacyRows,
      accounts: [[1, 'Cash', 'cash', 12345, '2026-12-01', null, 0, 5000, '2026-12-01T12:00:00.000Z', '2026-12-01']],
      salary_plans: [],
      salary_plan_allocations: [],
    };
    const rows = readBackupRows(v10, 10);
    expect(rows.accounts[0]).toEqual([...v10.accounts[0], null, null]);
    expect(rows.accounts[0][3]).toBe(12345);
  });

  test('retains v11 reconciliation cutoffs in a backup', () => {
    const rows = {
      ...legacyRows,
      accounts: [[1, 'Cash', 'cash', 0, '2026-12-01', null, 0, 5000, '2026-12-01T12:00:00.000Z', '2026-12-01', 4, 2]],
      salary_plans: [],
      salary_plan_allocations: [],
    };
    expect(readBackupRows(rows).accounts[0]).toEqual(rows.accounts[0]);
    expect(() => readBackupRows({ ...rows, accounts: [[...rows.accounts[0].slice(0, 11), null]] })).toThrow(
      'invalid record',
    );
  });

  test('rejects missing account references and overallocated salary plans', () => {
    const rows = {
      ...legacyRows,
      accounts: [[1, 'Cash', 'cash', 0, '2026-12-01', null, 0, null, null, null, null, null]],
      salary_plans: [[1, '2026-12', 10_000_00]],
      salary_plan_allocations: [[1, 1, 1, 11_000_00]],
    };
    expect(() => readBackupRows(rows)).toThrow('overallocates');
    expect(() => readBackupRows({ ...rows, salary_plan_allocations: [[1, 1, 2, 1_000_00]] })).toThrow(
      'invalid salary allocations',
    );
  });

  test('opens an encrypted v9 backup and leaves its legacy opening balance untouched', async () => {
    vi.stubGlobal('crypto', webcrypto);
    const passphrase = 'Synthetic backup phrase';
    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    const keyMaterial = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, [
      'deriveKey',
    ]);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt'],
    );
    const rows = {
      ...legacyRows,
      accounts: [[1, 'Legacy wallet', 'cash', 12345, '2026-12-01', null, null, null, null, null]],
    };
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(JSON.stringify({ schema: 9, rows })),
    );
    const packet = JSON.stringify({
      format: 'RicLedger encrypted backup',
      version: 1,
      salt: Buffer.from(salt).toString('base64'),
      iv: Buffer.from(iv).toString('base64'),
      data: Buffer.from(cipher).toString('base64'),
    });
    const prepared = await prepareBackup(packet, passphrase);
    expect(prepared.rows.accounts[0][3]).toBe(12345);
    expect(prepared.rows.accounts[0][6]).toBeNull();
    expect(prepared.rows.salary_plans).toEqual([]);
    expect(prepared.rows.salary_plan_allocations).toEqual([]);
  });
});
