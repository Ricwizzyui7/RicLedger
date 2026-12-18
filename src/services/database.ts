import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import { defineCustomElements } from 'jeep-sqlite/loader';

import { applyMigrations } from './database/migrations';

const sqlite = new SQLiteConnection(CapacitorSQLite);
export const PRODUCTION_DATABASE_NAME = 'ricledger';

export type DatabaseOptions = {
  name?: string;
  purpose?: 'production' | 'test';
};

let db: SQLiteDBConnection | null = null;

function generateEncryptionKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function initializeWebStore(): Promise<void> {
  await defineCustomElements(window);

  if (!document.querySelector('jeep-sqlite')) {
    const element = document.createElement('jeep-sqlite') as HTMLElement & {
      wasmPath: string;
    };
    element.wasmPath = '/assets';
    element.setAttribute('autosave', 'true');
    document.body.appendChild(element);
  }

  await customElements.whenDefined('jeep-sqlite');
  await sqlite.initWebStore();
}

export async function openDatabase(options: DatabaseOptions = {}): Promise<SQLiteDBConnection> {
  const purpose = options.purpose ?? 'production';
  const name = options.name ?? PRODUCTION_DATABASE_NAME;

  if (purpose === 'test' && !/^ricledger_test_[a-z0-9_-]+$/i.test(name)) {
    throw new Error('Test database names must begin with ricledger_test_');
  }
  if (purpose === 'production' && name !== PRODUCTION_DATABASE_NAME) {
    throw new Error('Production database name cannot be changed');
  }

  const platform = Capacitor.getPlatform();

  try {
    if (platform === 'web') await initializeWebStore();

    let encrypted = false;
    let mode = 'no-encryption';

    if (platform === 'android') {
      if (!(await sqlite.isSecretStored()).result) {
        await sqlite.setEncryptionSecret(generateEncryptionKey());
      }
      encrypted = true;
      mode = 'secret';
      // A WebView reload can leave a native handle behind after this JavaScript map resets.
      // The plugin closes orphan handles here without deleting their database files.
      await sqlite.checkConnectionsConsistency();
    }

    const registered = (await sqlite.isConnection(name, false)).result;
    const connection = registered
      ? await sqlite.retrieveConnection(name, false)
      : await sqlite.createConnection(name, encrypted, mode, 0, false);
    if (!(await connection.isDBOpen()).result) await connection.open();
    await applyMigrations(connection);

    if (purpose === 'production') db = connection;
    return connection;
  } catch (error) {
    throw new Error(`Unable to initialize ${purpose} database "${name}"`, {
      cause: error,
    });
  }
}

export async function initializeDatabase(options: DatabaseOptions = {}): Promise<void> {
  const connection = await openDatabase(options);
  if (options.purpose === 'test') db = connection;
}

export async function closeDatabase(connection: SQLiteDBConnection): Promise<void> {
  await connection.close();
  await sqlite.closeConnection(connection.getConnectionDBName(), connection.getConnectionReadOnly());
  if (db === connection) db = null;
}

export async function removeTestDatabase(name: string): Promise<void> {
  if (!/^ricledger_test_[a-z0-9_-]+$/i.test(name)) {
    throw new Error('Refusing to remove a database without a test-only name');
  }
  const connection = await openDatabase({ name, purpose: 'test' });
  try {
    // Close the SQLite handle but keep the plugin connection registered for delete().
    await connection.close();
    await connection.delete();
  } finally {
    await sqlite.closeConnection(name, false);
  }
}

export function getDatabase(): SQLiteDBConnection {
  if (!db) throw new Error('Database has not been initialized');
  return db;
}
