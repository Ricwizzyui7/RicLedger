import { createAccountsService } from '../../src/services/accounts';
import { createCategoriesService } from '../../src/services/categories';
import { closeDatabase, openDatabase } from '../../src/services/database';
import { CURRENT_DATABASE_VERSION } from '../../src/services/database/migrations';

declare global {
  interface Window {
    runSqliteIntegration: () => Promise<void>;
    sqliteIntegrationResult?: {
      ok: boolean;
      error?: string;
      databaseName?: string;
      connectionClosed?: boolean;
      stage?: string;
    };
  }
}

window.runSqliteIntegration = async () => {
  const databaseName = `ricledger_test_${crypto.randomUUID()}`;
  let connection: Awaited<ReturnType<typeof openDatabase>> | undefined;
  window.sqliteIntegrationResult = { ok: false, databaseName, stage: 'opening database' };
  const setStage = (stage: string) => {
    window.sqliteIntegrationResult = { ...window.sqliteIntegrationResult!, stage };
    document.querySelector('#result')!.textContent = JSON.stringify(window.sqliteIntegrationResult);
  };

  try {
    connection = await openDatabase({ name: databaseName, purpose: 'test' });
    setStage('checking schema');
    const tables = await connection.query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('accounts', 'categories') ORDER BY name",
    );
    if (tables.values?.map((row) => row.name).join(',') !== 'accounts,categories') {
      throw new Error('Expected accounts and categories tables');
    }

    const service = createAccountsService(connection);
    const id = await service.create({
      name: 'Synthetic browser account',
      type: 'cash',
      details: 'Integration record',
      openingBalanceTzs: 2468,
    });
    setStage('listing account');
    const listed = await service.list();
    if (listed.length !== 1 || listed[0]?.id !== id || listed[0]?.opening_balance_minor !== 246800) {
      throw new Error('Account creation/listing failed');
    }

    await service.update(id, {
      name: 'Edited browser account',
      type: 'bank',
      details: 'Edited integration record',
      openingBalanceTzs: 3100,
    });
    setStage('reconciling account');
    await service.reconcile(id, 3250);
    const updated = await service.list();
    if (
      updated[0]?.name !== 'Edited browser account' ||
      updated[0]?.opening_balance_minor !== 310000 ||
      updated[0]?.reconciled_balance_minor !== 325000 ||
      !updated[0]?.reconciled_at ||
      !updated[0]?.reconciled_on
    ) {
      throw new Error('Account editing/reconciliation failed');
    }

    setStage('preparing existing categories for migration');
    const categories = createCategoriesService(connection);
    const transport = (await categories.list()).find((category) => category.name === 'Transport');
    if (!transport) throw new Error('Expected seeded Transport category');
    await categories.rename(transport.id, 'transport');
    const legacyCategoryId = await categories.create({ name: 'Legacy category', type: 'income' });
    // Recreate the older column layout on this isolated test database to replay the upgrades.
    await connection.execute('ALTER TABLE accounts DROP COLUMN reconciled_on;', true);
    await connection.execute('PRAGMA user_version = 2;', true);

    setStage('closing before reopen');
    await closeDatabase(connection);
    connection = undefined;
    setStage('reopening database');
    connection = await openDatabase({ name: databaseName, purpose: 'test' });
    const reopened = await createAccountsService(connection).list();
    if (
      reopened.length !== 1 ||
      reopened[0]?.name !== 'Edited browser account' ||
      reopened[0]?.opening_balance_minor !== 310000 ||
      reopened[0]?.reconciled_balance_minor !== 325000
    ) {
      throw new Error('Account data did not persist after closing and reopening the database');
    }

    setStage('checking preserved categories');
    const migrated = await createCategoriesService(connection).list();
    const matches = migrated.filter((category) => category.name.toLowerCase() === 'transport');
    if (matches.length !== 1 || matches[0].id !== transport.id || matches[0].name !== 'transport') {
      throw new Error('Existing default category was changed or duplicated during migration');
    }
    if (
      !migrated.some(
        (category) =>
          category.id === legacyCategoryId && category.name === 'Legacy category' && category.type === 'income',
      )
    ) {
      throw new Error('Legacy category was not preserved during migration');
    }
    if ((await connection.getVersion()).version !== CURRENT_DATABASE_VERSION) {
      throw new Error('Expected the current schema version after reopening');
    }

    window.sqliteIntegrationResult = { ok: true, databaseName, stage: 'closing test connection' };
  } catch (error) {
    window.sqliteIntegrationResult = { ok: false, error: String(error), databaseName };
  } finally {
    let connectionClosed = false;
    if (connection) {
      try {
        setStage('closing test connection');
        await closeDatabase(connection);
        connection = undefined;
        connectionClosed = true;
      } catch (error) {
        window.sqliteIntegrationResult = {
          ok: false,
          error: `Test database close failed: ${String(error)}`,
          databaseName,
        };
      }
    }
    window.sqliteIntegrationResult = {
      ...window.sqliteIntegrationResult!,
      connectionClosed,
      stage: connectionClosed ? 'complete' : window.sqliteIntegrationResult?.stage,
    };
    document.querySelector('#result')!.textContent = JSON.stringify(window.sqliteIntegrationResult);
  }
};
