import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

type Migration = {
  version: number;
  sql: string;
};

const migrations: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        opening_balance INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `,
  },
  {
    version: 2,
    sql: `
      ALTER TABLE accounts ADD COLUMN details TEXT;
      ALTER TABLE accounts ADD COLUMN opening_balance_minor INTEGER;
      ALTER TABLE accounts ADD COLUMN reconciled_balance_minor INTEGER;
      ALTER TABLE accounts ADD COLUMN reconciled_at TEXT;
    `,
  },
  {
    version: 3,
    sql: `
      INSERT INTO categories (name, type)
      SELECT defaults.name, 'expense'
      FROM (
        SELECT 'Food and groceries' AS name
        UNION ALL SELECT 'Transport'
        UNION ALL SELECT 'Mobile bundles and airtime'
        UNION ALL SELECT 'Family support'
        UNION ALL SELECT 'Personal care'
        UNION ALL SELECT 'Entertainment and leisure'
        UNION ALL SELECT 'Savings and investments'
        UNION ALL SELECT 'Betting'
        UNION ALL SELECT 'Other expenses'
      ) AS defaults
      WHERE NOT EXISTS (
        SELECT 1 FROM categories
        WHERE trim(categories.name) = defaults.name COLLATE NOCASE
      );
    `,
  },
  {
    version: 4,
    sql: `
      CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
        account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
        amount_minor INTEGER NOT NULL CHECK (
          amount_minor BETWEEN 100 AND 9007199254740900 AND amount_minor % 100 = 0
        ),
        transaction_date TEXT NOT NULL,
        note TEXT,
        CHECK (type <> 'expense' OR category_id IS NOT NULL)
      );
      CREATE INDEX IF NOT EXISTS transactions_history_order
        ON transactions (transaction_date DESC, id DESC);
    `,
  },
  {
    version: 5,
    sql: `
      CREATE TABLE IF NOT EXISTS account_transfers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        destination_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        amount_minor INTEGER NOT NULL CHECK (
          amount_minor BETWEEN 100 AND 9007199254740900 AND amount_minor % 100 = 0
        ),
        transaction_date TEXT NOT NULL,
        note TEXT,
        CHECK (source_account_id <> destination_account_id)
      );
      CREATE INDEX IF NOT EXISTS account_transfers_history_order
        ON account_transfers (transaction_date DESC, id DESC);
    `,
  },
  {
    version: 6,
    sql: 'ALTER TABLE accounts ADD COLUMN reconciled_on TEXT;',
  },
  {
    version: 7,
    sql: `
      CREATE TABLE IF NOT EXISTS budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        month TEXT NOT NULL,
        category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
        limit_minor INTEGER NOT NULL CHECK (
          limit_minor BETWEEN 100 AND 9007199254740900 AND limit_minor % 100 = 0
        )
      );
      CREATE UNIQUE INDEX IF NOT EXISTS budgets_overall_month ON budgets(month) WHERE category_id IS NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS budgets_category_month ON budgets(month, category_id);
    `,
  },
  {
    version: 8,
    sql: `
      CREATE TABLE IF NOT EXISTS money_trackers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL CHECK (kind IN ('savings', 'debt')),
        name TEXT NOT NULL,
        target_minor INTEGER CHECK (
          target_minor BETWEEN 100 AND 9007199254740900 AND target_minor % 100 = 0
        ),
        direction TEXT CHECK (direction IN ('payable', 'receivable')),
        due_on TEXT,
        CHECK (kind <> 'debt' OR (direction IS NOT NULL AND target_minor IS NOT NULL)),
        CHECK (kind <> 'savings' OR (direction IS NULL AND due_on IS NULL))
      );
      CREATE TABLE IF NOT EXISTS tracker_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tracker_id INTEGER NOT NULL REFERENCES money_trackers(id) ON DELETE RESTRICT,
        entry_date TEXT NOT NULL,
        delta_minor INTEGER NOT NULL CHECK (
          abs(delta_minor) BETWEEN 100 AND 9007199254740900 AND delta_minor % 100 = 0
        ),
        note TEXT
      );
      CREATE INDEX IF NOT EXISTS tracker_entries_history ON tracker_entries(tracker_id, entry_date DESC, id DESC);
    `,
  },
  {
    version: 9,
    sql: `
      CREATE TABLE IF NOT EXISTS reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
        frequency TEXT NOT NULL CHECK (frequency IN ('once', 'weekly', 'monthly')),
        next_on TEXT NOT NULL,
        anchor_day INTEGER NOT NULL CHECK (anchor_day BETWEEN 1 AND 31),
        amount_minor INTEGER CHECK (
          amount_minor BETWEEN 100 AND 9007199254740900 AND amount_minor % 100 = 0
        ),
        completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1))
      );
    `,
  },
  {
    version: 10,
    sql: `
      CREATE TABLE IF NOT EXISTS salary_plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        month TEXT NOT NULL UNIQUE,
        salary_minor INTEGER NOT NULL CHECK (
          salary_minor BETWEEN 100 AND 9007199254740900 AND salary_minor % 100 = 0
        )
      );
      CREATE TABLE IF NOT EXISTS salary_plan_allocations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        plan_id INTEGER NOT NULL REFERENCES salary_plans(id) ON DELETE RESTRICT,
        account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        amount_minor INTEGER NOT NULL CHECK (
          amount_minor BETWEEN 100 AND 9007199254740900 AND amount_minor % 100 = 0
        ),
        UNIQUE (plan_id, account_id)
      );
      CREATE INDEX IF NOT EXISTS salary_plan_allocations_by_plan
        ON salary_plan_allocations (plan_id);
    `,
  },
  {
    version: 11,
    sql: `
      ALTER TABLE accounts ADD COLUMN reconciled_transaction_id INTEGER;
      ALTER TABLE accounts ADD COLUMN reconciled_transfer_id INTEGER;
    `,
  },
];

export const CURRENT_DATABASE_VERSION = migrations.at(-1)?.version ?? 0;

export async function applyMigrations(db: SQLiteDBConnection): Promise<void> {
  const current = (await db.getVersion()).version ?? 0;
  const latest = CURRENT_DATABASE_VERSION;
  if (current > latest) {
    throw new Error(`Database version ${current} is newer than supported version ${latest}`);
  }

  for (const migration of migrations) {
    if (migration.version <= current) continue;
    // Commit the version marker with the change so a retry cannot replay a committed ALTER TABLE.
    await db.execute(`${migration.sql}\nPRAGMA user_version = ${migration.version};`, true);
  }
}
