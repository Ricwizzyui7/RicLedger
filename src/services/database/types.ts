export type Account = {
  id: number;
  name: string;
  type: string;
  opening_balance: number;
  details: string | null;
  opening_balance_minor: number | null;
  reconciled_balance_minor: number | null;
  reconciled_at: string | null;
  reconciled_on: string | null;
  reconciled_transaction_id: number | null;
  reconciled_transfer_id: number | null;
  created_at: string;
};

export type NewAccount = Pick<Account, 'name' | 'type' | 'details' | 'opening_balance_minor'>;
export type UpdateAccount = NewAccount;

export type Category = {
  id: number;
  name: string;
  type: string;
  created_at: string;
};

export type CategoryType = 'expense' | 'income';
export type NewCategory = { name: string; type: CategoryType };

export type NewTransaction = {
  type: CategoryType;
  account_id: number;
  category_id: number | null;
  amount_minor: number;
  transaction_date: string;
  note: string | null;
};

export type LedgerTransaction = NewTransaction & {
  id: number;
  account_name: string;
  category_name: string | null;
};

export type NewTransfer = Pick<NewTransaction, 'amount_minor' | 'transaction_date' | 'note'> & {
  source_account_id: number;
  destination_account_id: number;
};

export type AccountTransfer = NewTransfer & {
  id: number;
  type: 'transfer';
  source_account_name: string;
  destination_account_name: string;
};
