const lastCheckedKey = 'ricledger_backup_last_checked_at';
const reminderIntervalMs = 30 * 24 * 60 * 60 * 1000;

export type BackupCheckStatus = {
  lastCheckedAt: string | null;
  reminderDue: boolean;
};

export function getBackupCheckStatus(now: Date = new Date()): BackupCheckStatus {
  let saved: string | null;
  try {
    saved = localStorage.getItem(lastCheckedKey);
  } catch {
    return { lastCheckedAt: null, reminderDue: true };
  }

  const checkedTime = saved ? Date.parse(saved) : NaN;
  const currentTime = now.getTime();
  if (!Number.isFinite(checkedTime) || !Number.isFinite(currentTime) || checkedTime < 0 || checkedTime > currentTime) {
    return { lastCheckedAt: null, reminderDue: true };
  }

  return {
    lastCheckedAt: new Date(checkedTime).toISOString(),
    reminderDue: currentTime - checkedTime >= reminderIntervalMs,
  };
}

export function recordBackupCheck(now: Date = new Date()): boolean {
  if (!Number.isFinite(now.getTime())) return false;
  try {
    localStorage.setItem(lastCheckedKey, now.toISOString());
    return true;
  } catch {
    return false;
  }
}
