import { Capacitor, registerPlugin } from '@capacitor/core';

import { getDatabase } from './database';
import { CURRENT_DATABASE_VERSION } from './database/migrations';
import { BackupDataError, readBackupRows, restoreRows, snapshotRows } from './database/repositories/backup';
import type { BackupRows } from './database/repositories/backup';
import { localDateString } from './localDate';
import { recordBackupSave } from './backupSaveStatus';

export const BACKUP_SIZE_LIMIT = 25 * 1024 * 1024;
const format = 'RicLedger encrypted backup';
const nativeBackup = registerPlugin<{
  save(options: { filename: string; contents: string }): Promise<{ saved: boolean }>;
}>('RicLedgerBackup');

type EncryptedBackup = { format: string; version: number; salt: string; iv: string; data: string };
export type PreparedBackup = {
  rows: BackupRows;
  schemaVersion: number;
  accounts: number;
  transactions: number;
  transfers: number;
};

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function backupKey(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  if (passphrase.length < 12) throw new BackupDataError('Use a backup passphrase of at least 12 characters.');
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function createBackup(passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await backupKey(passphrase, salt);
  const rows = await snapshotRows(getDatabase());
  const original = new TextEncoder().encode(JSON.stringify({ schema: CURRENT_DATABASE_VERSION, rows }));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, original);
  const packet: EncryptedBackup = {
    format,
    version: 1,
    salt: encodeBase64(salt),
    iv: encodeBase64(iv),
    data: encodeBase64(new Uint8Array(ciphertext)),
  };
  const text = JSON.stringify(packet);
  if (text.length > BACKUP_SIZE_LIMIT) throw new BackupDataError('This ledger is too large for a single backup file.');
  return text;
}

export async function prepareBackup(text: string, passphrase: string): Promise<PreparedBackup> {
  let original: unknown;
  try {
    if (text.length > BACKUP_SIZE_LIMIT) throw new Error('File too large');
    const packet = JSON.parse(text) as Partial<EncryptedBackup> | null;
    if (
      packet?.format !== format ||
      packet.version !== 1 ||
      typeof packet.salt !== 'string' ||
      typeof packet.iv !== 'string' ||
      typeof packet.data !== 'string'
    )
      throw new Error('Invalid envelope');
    const salt = decodeBase64(packet.salt);
    const iv = decodeBase64(packet.iv);
    if (salt.length !== 16 || iv.length !== 12) throw new Error('Invalid envelope');
    const key = await backupKey(passphrase, salt);
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, decodeBase64(packet.data));
    original = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new BackupDataError('Could not open this backup. Check the file and passphrase.');
  }
  const data = original as { schema?: unknown; rows?: unknown } | null;
  if (data?.schema !== CURRENT_DATABASE_VERSION && data?.schema !== 10 && data?.schema !== 9)
    throw new BackupDataError('This backup uses a different ledger version.');
  const rows = readBackupRows(data.rows, data.schema);
  return {
    rows,
    schemaVersion: data.schema,
    accounts: rows.accounts.length,
    transactions: rows.transactions.length,
    transfers: rows.account_transfers.length,
  };
}

export async function restoreBackup(backup: PreparedBackup): Promise<void> {
  await restoreRows(getDatabase(), backup.rows);
}

export async function saveBackupFile(contents: string): Promise<boolean> {
  const filename = `ricledger-${localDateString()}.ricledger.json`;
  if (Capacitor.getPlatform() === 'android') {
    const saved = (await nativeBackup.save({ filename, contents })).saved;
    if (saved) recordBackupSave();
    return saved;
  }
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
