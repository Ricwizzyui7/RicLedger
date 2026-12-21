import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { CURRENT_DATABASE_VERSION } from '../migrations';

const columns = {
  accounts: [
    'id',
    'name',
    'type',
    'opening_balance',
    'created_at',
    'details',
    'opening_balance_minor',
    'reconciled_balance_minor',
    'reconciled_at',
    'reconciled_on',
    'reconciled_transaction_id',
    'reconciled_transfer_id',
  ],
  categories: ['id', 'name', 'type', 'created_at'],
  transactions: ['id', 'type', 'account_id', 'category_id', 'amount_minor', 'transaction_date', 'note'],
  account_transfers: ['id', 'source_account_id', 'destination_account_id', 'amount_minor', 'transaction_date', 'note'],
  budgets: ['id', 'month', 'category_id', 'limit_minor'],
  money_trackers: ['id', 'kind', 'name', 'target_minor', 'direction', 'due_on'],
  tracker_entries: ['id', 'tracker_id', 'entry_date', 'delta_minor', 'note'],
  reminders: ['id', 'title', 'kind', 'frequency', 'next_on', 'anchor_day', 'amount_minor', 'completed'],
  salary_plans: ['id', 'month', 'salary_minor'],
  salary_plan_allocations: ['id', 'plan_id', 'account_id', 'amount_minor'],
} as const;

type Table = keyof typeof columns;
type Cell = string | number | null;
export type BackupRows = Record<Table, Cell[][]>;
type QueryRow = Record<string, Cell | undefined>;
type Insert = { statement: string; values: Cell[] };
const tables = Object.keys(columns) as Table[];
const defaults = new Set([
  'Food and groceries',
  'Transport',
  'Mobile bundles and airtime',
  'Family support',
  'Personal care',
  'Entertainment and leisure',
  'Savings and investments',
  'Betting',
  'Other expenses',
]);

export class BackupDataError extends Error {}

function emptyRows(): BackupRows {
  return {
    accounts: [],
    categories: [],
    transactions: [],
    account_transfers: [],
    budgets: [],
    money_trackers: [],
    tracker_entries: [],
    reminders: [],
    salary_plans: [],
    salary_plan_allocations: [],
  };
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validCell(value: unknown): value is Cell {
  return (
    value === null ||
    typeof value === 'string' ||
    (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER)
  );
}

const money = (value: Cell) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value % 100 === 0;
const date = (value: Cell) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const isText = (value: Cell) => typeof value === 'string' && value.trim() !== '';
const nullableText = (value: Cell) => value === null || typeof value === 'string';
const balance = (value: Cell) => value === null || value === 0 || money(value);
const cutoffId = (value: Cell) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function validFields(table: Table, row: Cell[]) {
  switch (table) {
    case 'accounts':
      return (
        isText(row[1]) &&
        isText(row[2]) &&
        typeof row[3] === 'number' &&
        isText(row[4]) &&
        nullableText(row[5]) &&
        balance(row[6]) &&
        balance(row[7]) &&
        nullableText(row[8]) &&
        (row[9] === null || date(row[9])) &&
        ((row[10] === null && row[11] === null) ||
          (row[7] !== null && cutoffId(row[10]) && cutoffId(row[11])))
      );
    case 'categories':
      return isText(row[1]) && isText(row[2]) && isText(row[3]);
    case 'transactions':
      return (
        (row[1] === 'income' || (row[1] === 'expense' && row[3] !== null)) &&
        money(row[4]) &&
        date(row[5]) &&
        nullableText(row[6])
      );
    case 'account_transfers':
      return row[1] !== row[2] && money(row[3]) && date(row[4]) && nullableText(row[5]);
    case 'budgets':
      return typeof row[1] === 'string' && date(`${row[1]}-01`) && money(row[3]);
    case 'money_trackers':
      return (
        isText(row[2]) &&
        ((row[1] === 'savings' && row[4] === null && row[5] === null && (row[3] === null || money(row[3]))) ||
          (row[1] === 'debt' &&
            money(row[3]) &&
            (row[4] === 'payable' || row[4] === 'receivable') &&
            (row[5] === null || date(row[5]))))
      );
    case 'tracker_entries':
      return date(row[2]) && typeof row[3] === 'number' && money(Math.abs(row[3])) && nullableText(row[4]);
    case 'reminders':
      return (
        isText(row[1]) &&
        (row[2] === 'income' || row[2] === 'expense') &&
        (row[3] === 'once' || row[3] === 'weekly' || row[3] === 'monthly') &&
        date(row[4]) &&
        typeof row[5] === 'number' &&
        Number.isInteger(row[5]) &&
        row[5] >= 1 &&
        row[5] <= 31 &&
        (row[6] === null || money(row[6])) &&
        (row[7] === 0 || row[7] === 1)
      );
    case 'salary_plans':
      return typeof row[1] === 'string' && date(`${row[1]}-01`) && money(row[2]);
    case 'salary_plan_allocations':
      return (
        typeof row[1] === 'number' &&
        Number.isSafeInteger(row[1]) &&
        row[1] > 0 &&
        typeof row[2] === 'number' &&
        Number.isSafeInteger(row[2]) &&
        row[2] > 0 &&
        money(row[3])
      );
  }
}

export function readBackupRows(value: unknown, schemaVersion = CURRENT_DATABASE_VERSION): BackupRows {
  if (schemaVersion !== 9 && schemaVersion !== 10 && schemaVersion !== 11) {
    throw new BackupDataError('This backup uses a different ledger version.');
  }
  const sourceTables = schemaVersion === 9
    ? tables.filter((table) => table !== 'salary_plans' && table !== 'salary_plan_allocations')
    : tables;
  if (!object(value) || Object.keys(value).length !== sourceTables.length) {
    throw new BackupDataError('This backup has an incompatible data format.');
  }
  const result = emptyRows();
  for (const table of sourceTables) {
    const source = value[table];
    if (!Array.isArray(source) || source.length > 100_000) {
      throw new BackupDataError('This backup has missing or unsupported records.');
    }
    const ids = new Set<number>();
    result[table] = source.map((row: unknown) => {
      const expectedWidth = table === 'accounts' && schemaVersion < 11 ? columns[table].length - 2 : columns[table].length;
      const normalized = Array.isArray(row) && table === 'accounts' && schemaVersion < 11 ? [...row, null, null] : row;
      if (
        !Array.isArray(row) ||
        row.length !== expectedWidth ||
        !row.every(validCell) ||
        typeof row[0] !== 'number' ||
        !Number.isSafeInteger(row[0]) ||
        row[0] < 1 ||
        ids.has(row[0]) ||
        !Array.isArray(normalized) ||
        !validFields(table, normalized)
      ) {
        throw new BackupDataError('This backup contains an invalid record.');
      }
      ids.add(row[0]);
      return [...normalized];
    });
  }
  validateRelationships(result);
  return result;
}

function validateRelationships(rows: BackupRows) {
  const accounts = new Set(rows.accounts.map((row) => row[0]));
  const categories = new Map(rows.categories.map((row) => [row[0], row[2]]));
  const trackers = new Map(rows.money_trackers.map((row) => [row[0], row[1]]));
  const invalid =
    rows.transactions.some(
      ([, type, account, category]) =>
        !accounts.has(account) || (category !== null && categories.get(category) !== type),
    ) ||
    rows.account_transfers.some(([, from, to]) => !accounts.has(from) || !accounts.has(to)) ||
    rows.budgets.some(([, , category]) => category !== null && categories.get(category) !== 'expense') ||
    rows.tracker_entries.some(
      ([, tracker, , delta]) =>
        !trackers.has(tracker) || (trackers.get(tracker) === 'debt' && (typeof delta !== 'number' || delta <= 0)),
    );
  if (invalid) throw new BackupDataError('This backup contains references to missing or incompatible records.');
  const totals = new Map<Cell, bigint>();
  for (const [, trackerId, , amount] of rows.tracker_entries) {
    totals.set(trackerId, (totals.get(trackerId) ?? BigInt(0)) + BigInt(Number(amount)));
  }
  for (const [id, kind, , target] of rows.money_trackers) {
    const total = totals.get(id) ?? BigInt(0);
    if (total < 0 || (kind === 'debt' && total > BigInt(Number(target)))) {
      throw new BackupDataError('This backup contains an inconsistent tracker balance.');
    }
  }
  const salaryByPlan = new Map<Cell, bigint>();
  const months = new Set<Cell>();
  for (const [id, month, amount] of rows.salary_plans) {
    if (months.has(month)) throw new BackupDataError('This backup contains duplicate salary months.');
    months.add(month);
    salaryByPlan.set(id, BigInt(Number(amount)));
  }
  const allocationTotals = new Map<Cell, bigint>();
  const destinations = new Set<string>();
  for (const [, planId, accountId, amount] of rows.salary_plan_allocations) {
    const destination = `${planId}:${accountId}`;
    if (!salaryByPlan.has(planId) || !accounts.has(accountId) || destinations.has(destination)) {
      throw new BackupDataError('This backup contains invalid salary allocations.');
    }
    destinations.add(destination);
    allocationTotals.set(planId, (allocationTotals.get(planId) ?? 0n) + BigInt(Number(amount)));
  }
  for (const [planId, total] of allocationTotals) {
    if (total > (salaryByPlan.get(planId) ?? 0n)) {
      throw new BackupDataError('This backup overallocates a salary.');
    }
  }
}

export async function snapshotRows(db: SQLiteDBConnection): Promise<BackupRows> {
  const result = emptyRows();
  const width = Math.max(...tables.map((table) => columns[table].length));
  const selects = tables.map((table) => {
    const fields = Array.from({ length: width }, (_, index) => `${columns[table][index] ?? 'NULL'} AS cell_${index}`);
    return `SELECT '${table}' AS table_name, ${fields.join(', ')} FROM ${table}`;
  });
  // A single read sees a consistent database snapshot even if another page is saving.
  const { values } = await db.query(`${selects.join(' UNION ALL ')} ORDER BY table_name, cell_0`);
  for (const row of (values ?? []) as QueryRow[]) {
    const table = row.table_name as Table;
    result[table].push(columns[table].map((_, index) => row[`cell_${index}`] ?? null));
  }
  return result;
}

function insert(table: Table, row: Cell[]): Insert {
  return {
    statement: `INSERT INTO ${table} (${columns[table].join(', ')}) VALUES (${row.map(() => '?').join(', ')})`,
    values: row,
  };
}

export async function restoreRows(db: SQLiteDBConnection, rows: BackupRows): Promise<void> {
  const current = await snapshotRows(db);
  if (
    tables.some((table) => table !== 'categories' && current[table].length) ||
    current.categories.some(([, name, type]) => typeof name !== 'string' || !defaults.has(name) || type !== 'expense')
  ) {
    throw new BackupDataError('Restore requires an empty ledger with only default categories.');
  }

  const statements: Insert[] = current.categories.map(([id, name, type]) => ({
    statement: 'DELETE FROM categories WHERE id = ? AND name = ? AND type = ?',
    values: [id, name, type],
  }));
  for (const table of tables) {
    for (const row of rows[table]) {
      statements.push(insert(table, row));
    }
  }

  // A reconciliation can refer to an ID that was later deleted. Explicit row
  // inserts alone would lower AUTOINCREMENT's next ID after restore, causing a
  // new same-day entry to be mistaken for one included in that reconciliation.
  for (const [table, markerColumn] of [
    ['transactions', 10],
    ['account_transfers', 11],
  ] as const) {
    const highWater = rows.accounts.reduce((maximum, row) => {
      const marker = row[markerColumn];
      return typeof marker === 'number' ? Math.max(maximum, marker) : maximum;
    }, 0);
    if (highWater === 0) continue;
    statements.push({
      statement: 'INSERT INTO sqlite_sequence (name, seq) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = ?)',
      values: [table, highWater, table],
    });
    statements.push({
      statement: 'UPDATE sqlite_sequence SET seq = MAX(seq, ?) WHERE name = ?',
      values: [highWater, table],
    });
  }

  if (statements.length) await db.executeSet(statements, true);
}
