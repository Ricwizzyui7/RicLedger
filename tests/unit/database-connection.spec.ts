import { beforeEach, describe, expect, test, vi } from 'vitest';

import { openDatabase } from '@/services/database';
import { CURRENT_DATABASE_VERSION } from '@/services/database/migrations';

const mock = vi.hoisted(() => {
  const connection = {
    isDBOpen: vi.fn(),
    open: vi.fn(),
    getVersion: vi.fn(),
  };
  return {
    connection,
    isSecretStored: vi.fn(),
    checkConnectionsConsistency: vi.fn(),
    isConnection: vi.fn(),
    retrieveConnection: vi.fn(),
    createConnection: vi.fn(),
  };
});

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));
vi.mock('@capacitor-community/sqlite', () => ({
  CapacitorSQLite: {},
  SQLiteConnection: class {
    isSecretStored = mock.isSecretStored;
    checkConnectionsConsistency = mock.checkConnectionsConsistency;
    isConnection = mock.isConnection;
    retrieveConnection = mock.retrieveConnection;
    createConnection = mock.createConnection;
  },
}));
vi.mock('jeep-sqlite/loader', () => ({ defineCustomElements: vi.fn() }));

describe('database connection startup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.isSecretStored.mockResolvedValue({ result: true });
    mock.checkConnectionsConsistency.mockResolvedValue({ result: false });
    mock.isConnection.mockResolvedValue({ result: false });
    mock.retrieveConnection.mockResolvedValue(mock.connection);
    mock.createConnection.mockResolvedValue(mock.connection);
    mock.connection.isDBOpen.mockResolvedValue({ result: false });
    mock.connection.open.mockResolvedValue(undefined);
    mock.connection.getVersion.mockResolvedValue({ version: CURRENT_DATABASE_VERSION });
  });

  test('reconciles an orphan native handle before creating and opening the test connection', async () => {
    const connection = await openDatabase({ name: 'ricledger_test_reload', purpose: 'test' });
    expect(connection).toBe(mock.connection);
    expect(mock.checkConnectionsConsistency).toHaveBeenCalledOnce();
    expect(mock.createConnection).toHaveBeenCalledWith('ricledger_test_reload', true, 'secret', 0, false);
    expect(mock.connection.open).toHaveBeenCalledOnce();
    expect(mock.connection.getVersion).toHaveBeenCalledOnce();
    expect(mock.checkConnectionsConsistency.mock.invocationCallOrder[0]).toBeLessThan(
      mock.createConnection.mock.invocationCallOrder[0],
    );
  });

  test('reuses a registered open connection without reopening it', async () => {
    mock.isConnection.mockResolvedValue({ result: true });
    mock.connection.isDBOpen.mockResolvedValue({ result: true });
    const connection = await openDatabase({ name: 'ricledger_test_reload', purpose: 'test' });
    expect(connection).toBe(mock.connection);
    expect(mock.retrieveConnection).toHaveBeenCalledWith('ricledger_test_reload', false);
    expect(mock.createConnection).not.toHaveBeenCalled();
    expect(mock.connection.open).not.toHaveBeenCalled();
    expect(mock.connection.getVersion).toHaveBeenCalledOnce();
  });

  test('rejects a test request for the production name before touching native SQLite', async () => {
    await expect(openDatabase({ name: 'ricledger', purpose: 'test' })).rejects.toThrow(
      'Test database names must begin with ricledger_test_',
    );
    expect(mock.checkConnectionsConsistency).not.toHaveBeenCalled();
    expect(mock.createConnection).not.toHaveBeenCalled();
  });
});
