import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import { describe, expect, test, vi } from 'vitest';

import { createTransfersService } from '@/services/transfers';

const transfer = {
  accountId: 1,
  destinationAccountId: 2,
  amountTzs: '7000',
  date: '2026-12-01',
  note: 'Move to wallet',
};

function setup() {
  const query = vi.fn().mockImplementation(async (_sql: string, [id]: number[]) => {
    return { values: id === 1 || id === 2 ? [{ id }] : [] };
  });
  const run = vi.fn().mockResolvedValue({ changes: { changes: 1 } });
  const db = { query, run } as unknown as SQLiteDBConnection;
  return { service: createTransfersService(db), run };
}

describe('account transfers', () => {
  test('stores one record with both sides and no income or expense rows', async () => {
    const { service, run } = setup();
    await service.create(transfer);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO account_transfers'),
      [1, 2, 700000, '2026-12-01', 'Move to wallet'],
      true,
    );
  });

  test('rejects a transfer to the source account or to a missing account', async () => {
    const { service, run } = setup();
    await expect(service.create({ ...transfer, destinationAccountId: 1 })).rejects.toThrow('different accounts');
    await expect(service.create({ ...transfer, destinationAccountId: 9 })).rejects.toThrow('destination account');
    expect(run).not.toHaveBeenCalled();
  });
});
