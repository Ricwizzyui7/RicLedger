import { beforeEach, describe, expect, test } from 'vitest';

import { getBackupSaveStatus, recordBackupSave } from '@/services/backupSaveStatus';

describe('backup save reminder', () => {
  beforeEach(() => localStorage.clear());

  test('reminds when no Android save has been confirmed or 30 days have passed', () => {
    const savedAt = new Date('2026-12-01T12:00:00.000Z');
    expect(getBackupSaveStatus(savedAt).reminderDue).toBe(true);
    expect(recordBackupSave(savedAt)).toBe(true);
    expect(getBackupSaveStatus(new Date('2026-12-30T12:00:00.000Z'))).toEqual({
      lastSavedAt: savedAt.toISOString(),
      reminderDue: false,
    });
    expect(getBackupSaveStatus(new Date('2026-12-31T12:00:00.000Z')).reminderDue).toBe(true);
  });

  test('does not trust a saved timestamp in the future', () => {
    expect(recordBackupSave(new Date('2026-12-21T12:00:00.000Z'))).toBe(true);
    expect(getBackupSaveStatus(new Date('2026-12-20T12:00:00.000Z'))).toEqual({
      lastSavedAt: null,
      reminderDue: true,
    });
  });
});
