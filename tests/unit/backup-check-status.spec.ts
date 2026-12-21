import { beforeEach, describe, expect, test } from 'vitest';

import { getBackupCheckStatus, recordBackupCheck } from '@/services/backupCheckStatus';

describe('backup check reminder', () => {
  beforeEach(() => localStorage.clear());

  test('reminds after 30 days without claiming that a backup still exists', () => {
    const checkedAt = new Date('2026-12-01T12:00:00.000Z');
    expect(getBackupCheckStatus(checkedAt).reminderDue).toBe(true);
    expect(recordBackupCheck(checkedAt)).toBe(true);
    expect(getBackupCheckStatus(new Date('2026-12-30T12:00:00.000Z'))).toEqual({
      lastCheckedAt: checkedAt.toISOString(),
      reminderDue: false,
    });
    expect(getBackupCheckStatus(new Date('2026-12-31T12:00:00.000Z')).reminderDue).toBe(true);
  });

  test('treats a future check date as needing another check', () => {
    expect(recordBackupCheck(new Date('2026-12-21T12:00:00.000Z'))).toBe(true);
    expect(getBackupCheckStatus(new Date('2026-12-20T12:00:00.000Z'))).toEqual({
      lastCheckedAt: null,
      reminderDue: true,
    });
  });
});
