const lastSavedKey = 'ricledger_backup_last_saved_at';
const reminderIntervalMs = 30 * 24 * 60 * 60 * 1000;

export type BackupSaveStatus = {
  lastSavedAt: string | null;
  reminderDue: boolean;
};

export function getBackupSaveStatus(now: Date = new Date()): BackupSaveStatus {
  let saved: string | null;
  try {
    saved = localStorage.getItem(lastSavedKey);
  } catch {
    return { lastSavedAt: null, reminderDue: true };
  }

  const savedTime = saved ? Date.parse(saved) : NaN;
  const currentTime = now.getTime();
  if (!Number.isFinite(savedTime) || !Number.isFinite(currentTime) || savedTime < 0 || savedTime > currentTime) {
    return { lastSavedAt: null, reminderDue: true };
  }

  return {
    lastSavedAt: new Date(savedTime).toISOString(),
    reminderDue: currentTime - savedTime >= reminderIntervalMs,
  };
}

export function recordBackupSave(now: Date = new Date()): boolean {
  if (!Number.isFinite(now.getTime())) return false;
  try {
    localStorage.setItem(lastSavedKey, now.toISOString());
    return true;
  } catch {
    return false;
  }
}
