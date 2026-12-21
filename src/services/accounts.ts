import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { getDatabase } from './database';
import { createAccountsRepository } from './database/repositories/accounts';
import type { Account, NewAccount } from './database/types';
import { localDateString } from './localDate';
import { amountsHidden } from './privacy';

export type AccountInput = {
  name: string;
  type: string;
  details: string;
  openingBalanceTzs: number | null;
};

export type AccountWithBalance = Account & {
  balanceMinor: bigint | null;
  balanceSource: 'opening' | 'recorded' | 'reconciled';
};

export class AccountInputError extends Error {}

type AccountsService = {
  list(): Promise<Account[]>;
  listWithBalances(throughDate?: string): Promise<AccountWithBalance[]>;
  create(input: AccountInput): Promise<number>;
  update(id: number, input: AccountInput): Promise<void>;
  reconcile(id: number, observedBalanceTzs: number): Promise<void>;
  currentBalance(account: Account): number | null;
};

export function reconciliationDay(account: Account): string | null {
  if (account.reconciled_on) {
    const recordedDay = new Date(`${account.reconciled_on}T12:00:00Z`);
    if (!Number.isNaN(recordedDay.getTime()) && recordedDay.toISOString().slice(0, 10) === account.reconciled_on) {
      return account.reconciled_on;
    }
  }
  if (!account.reconciled_at) return null;
  const previousTimestamp = new Date(account.reconciled_at);
  return Number.isNaN(previousTimestamp.getTime()) ? null : localDateString(previousTimestamp);
}

const reconciliationDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatReconciliationDay(day: string): string {
  return reconciliationDateFormatter.format(new Date(`${day}T12:00:00Z`));
}

export function toMinorUnits(tzs: number): number;
export function toMinorUnits(tzs: number | null): number | null;
export function toMinorUnits(tzs: number | null): number | null {
  if (tzs === null) return null;
  if (!Number.isSafeInteger(tzs) || tzs < 0 || !Number.isSafeInteger(tzs * 100)) {
    throw new AccountInputError('Balance must be a non-negative whole TZS amount');
  }
  return tzs * 100;
}

function validateAccount(input: AccountInput, requireBalance: boolean): NewAccount {
  const name = input.name.trim();
  const type = input.type.trim();
  const details = input.details.trim();
  if (!name || !type) throw new AccountInputError('Account name and type are required');
  if (requireBalance && input.openingBalanceTzs === null) {
    throw new AccountInputError('Opening balance is required');
  }
  return {
    name,
    type,
    details: details || null,
    opening_balance_minor: toMinorUnits(input.openingBalanceTzs),
  };
}

function validateAccountId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AccountInputError('This account no longer exists. Refresh accounts and try again.');
  }
}

export function createAccountsService(connection?: SQLiteDBConnection): AccountsService {
  // Resolve the production connection only when a database operation is requested.
  // This keeps importing and constructing the service safe before startup finishes.
  const repository = () => createAccountsRepository(connection ?? getDatabase());
  return {
    list: () => repository().findAll(),
    async listWithBalances(throughDate = localDateString()): Promise<AccountWithBalance[]> {
      const accounts = repository();
      const [rows, movements] = await Promise.all([accounts.findAll(), accounts.findMovementsThrough(throughDate)]);
      const cutoffs = new Map<
        number,
        { day: string | null; transactionId: number | null; transferId: number | null }
      >();
      for (const account of rows) {
        if (account.reconciled_balance_minor === null) continue;
        const day = reconciliationDay(account);
        if (day === null || day <= throughDate) {
          cutoffs.set(account.id, {
            day,
            transactionId: account.reconciled_transaction_id,
            transferId: account.reconciled_transfer_id,
          });
        }
      }
      // Sum each movement as an integer so a long history cannot lose precision.
      const totals = new Map<number, bigint>();
      for (const movement of movements) {
        const cutoff = cutoffs.get(movement.account_id);
        if (cutoff) {
          if (cutoff.day === null || movement.transaction_date < cutoff.day) continue;
          if (movement.transaction_date === cutoff.day) {
            const marker = movement.movement_kind === 'transaction' ? cutoff.transactionId : cutoff.transferId;
            // Null markers belong to older reconciliations and retain their date-only cutoff.
            if (marker === null || movement.movement_id <= marker) continue;
          }
        }
        const previous = totals.get(movement.account_id) ?? BigInt(0);
        totals.set(movement.account_id, previous + BigInt(movement.delta_minor));
      }
      return rows.map((account) => {
        const movement = totals.get(account.id);
        const reconciled = cutoffs.has(account.id);
        const baseline = reconciled ? account.reconciled_balance_minor : account.opening_balance_minor;
        const baselineSource = reconciled ? 'reconciled' : 'opening';
        return {
          ...account,
          balanceMinor: baseline === null ? null : BigInt(baseline) + (movement ?? BigInt(0)),
          balanceSource: movement === undefined || baseline === null ? baselineSource : 'recorded',
        };
      });
    },
    async create(input: AccountInput): Promise<number> {
      return repository().create(validateAccount(input, true));
    },
    async update(id: number, input: AccountInput): Promise<void> {
      validateAccountId(id);
      if (!(await repository().update(id, validateAccount(input, false)))) {
        throw new AccountInputError('This account no longer exists. Refresh accounts and try again.');
      }
    },
    async reconcile(id: number, observedBalanceTzs: number): Promise<void> {
      validateAccountId(id);
      const balanceMinor = toMinorUnits(observedBalanceTzs);
      if (balanceMinor === null) throw new AccountInputError('Observed balance is required');
      const now = new Date();
      if (!(await repository().reconcile(id, balanceMinor, now.toISOString(), localDateString(now)))) {
        throw new AccountInputError('This account no longer exists. Refresh accounts and try again.');
      }
    },
    currentBalance(account: Account): number | null {
      return account.reconciled_balance_minor ?? account.opening_balance_minor;
    },
  };
}

export function formatTzs(minorUnits: number | bigint | null): string {
  if (minorUnits === null) return 'Balance not set';
  if (amountsHidden.value) return 'Amount hidden';
  const wholeTzs = typeof minorUnits === 'bigint' ? minorUnits / BigInt(100) : Math.round(minorUnits / 100);
  return `TZS ${new Intl.NumberFormat('en-TZ', { maximumFractionDigits: 0 }).format(wholeTzs)}`;
}
