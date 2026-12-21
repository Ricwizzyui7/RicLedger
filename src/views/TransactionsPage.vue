<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title role="heading" aria-level="1">Transactions</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content class="finance-content">
      <div class="ledger">
        <p v-if="loading" role="status">Loading transactions…</p>
        <div v-else-if="loadFailed">
          <p role="alert">Could not load transactions.</p>
          <ion-button fill="outline" @click="loadLedger">Try again</ion-button>
        </div>
        <template v-else>
          <div v-if="accounts.length" class="entry-actions">
            <ion-button :disabled="formOpen || deleting" @click="startCreate('income')"> Add income </ion-button>
            <ion-button fill="outline" :disabled="formOpen || deleting" @click="startCreate('expense')">
              Add expense
            </ion-button>
            <ion-button
              fill="outline"
              :disabled="accounts.length < 2 || formOpen || deleting"
              @click="startCreate('transfer')"
            >
              Transfer
            </ion-button>
          </div>
          <p v-else class="muted">Add an account first to record income or expenses.</p>
          <p v-if="accounts.length === 1" class="muted">Add a second account to record transfers.</p>

          <form v-if="formOpen" class="entry-form ledger-card" novalidate @submit.prevent="saveTransaction">
            <h2>{{ formTitle }}</h2>
            <fieldset :disabled="saving">
              <template v-if="editingId && !isTransfer">
                <label for="transaction-type">Type</label>
                <select id="transaction-type" v-model="form.type" @change="form.categoryId = null">
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                </select>
              </template>

              <label for="transaction-amount">Amount (whole TZS)</label>
              <input
                id="transaction-amount"
                ref="amountInput"
                v-model="form.amountTzs"
                inputmode="numeric"
                autocomplete="off"
                required
              />

              <label for="transaction-account">{{ isTransfer ? 'From account' : 'Account' }}</label>
              <select id="transaction-account" v-model="form.accountId" required @change="ensureDistinctAccounts">
                <option :value="null" disabled>Choose an account</option>
                <option v-for="account in accounts" :key="account.id" :value="account.id">
                  {{ accountOptionLabel(account) }}
                </option>
              </select>

              <template v-if="isTransfer">
                <label for="transaction-destination">To account</label>
                <select id="transaction-destination" v-model="form.destinationAccountId" required>
                  <option :value="null" disabled>Choose a destination account</option>
                  <option v-for="account in destinationAccounts" :key="account.id" :value="account.id">
                    {{ accountOptionLabel(account) }}
                  </option>
                </select>
              </template>
              <template v-else>
                <label for="transaction-category">Category</label>
                <select id="transaction-category" v-model="form.categoryId" :required="form.type === 'expense'">
                  <option :value="null" :disabled="form.type === 'expense'">
                    {{ form.type === 'expense' ? 'Choose an expense category' : 'No category (optional)' }}
                  </option>
                  <option v-for="category in availableCategories" :key="category.id" :value="category.id">
                    {{ category.name }}
                  </option>
                </select>
                <p v-if="form.type === 'expense' && !availableCategories.length">
                  Add an expense category on the Categories screen.
                </p>
              </template>

              <label for="transaction-date">Date</label>
              <input id="transaction-date" v-model="form.date" type="date" required />

              <label for="transaction-note">Note (optional)</label>
              <textarea id="transaction-note" v-model="form.note" :maxlength="LEDGER_NOTE_MAX_LENGTH" rows="2" />
            </fieldset>

            <p v-if="formError" class="error" role="alert">{{ formError }}</p>
            <div class="form-actions">
              <ion-button fill="clear" type="button" :disabled="saving" @click="formOpen = false"> Cancel </ion-button>
              <ion-button type="submit" :disabled="saving"
                >Save {{ isTransfer ? 'transfer' : 'transaction' }}</ion-button
              >
            </div>
          </form>

          <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
          <p v-if="status" role="status">{{ status }}</p>
          <section class="history" aria-labelledby="transaction-history">
            <h2 id="transaction-history">History</h2>
            <label v-if="transactions.length" for="transaction-search">Search transactions</label>
            <input
              v-if="transactions.length"
              id="transaction-search"
              v-model="search"
              type="search"
              placeholder="Account, category, date or note"
            />
            <p v-if="!transactions.length" class="history-message ledger-card">No transactions yet.</p>
            <p v-else-if="!visibleTransactions.length" class="history-message ledger-card">
              No transactions match your search.
            </p>
            <ul v-else>
              <li v-for="entry in visibleTransactions" :key="`${entry.type}-${entry.id}`" class="ledger-card">
                <div class="entry-summary">
                  <span class="ledger-icon" :class="entryAppearance[entry.type].tone">
                    <ion-icon :icon="entryAppearance[entry.type].icon" aria-hidden="true" />
                  </span>
                  <div class="ledger-summary">
                    <div class="entry-heading ledger-summary-text">
                      <strong>{{ entryTitle(entry) }}</strong>
                      <p>{{ accountLabel(entry) }}</p>
                      <p>{{ formatDate(entry.transaction_date) }}</p>
                    </div>
                    <span class="ledger-amount" :class="{ income: entry.type === 'income' }">
                      {{ amountsHidden ? '' : amountPrefix[entry.type] }}{{ formatTzs(entry.amount_minor) }}
                    </span>
                  </div>
                </div>
                <p v-if="entry.note" class="entry-note">{{ entry.note }}</p>
                <div class="form-actions history-actions">
                  <ion-button fill="clear" :disabled="formOpen || deleting" @click="startEdit(entry)">
                    Edit
                  </ion-button>
                  <ion-button
                    fill="clear"
                    class="delete-button"
                    :disabled="formOpen || deleting"
                    @click="confirmDelete(entry)"
                  >
                    Delete
                  </ion-button>
                </div>
              </li>
            </ul>
          </section>
        </template>
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import {
  alertController,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
} from '@ionic/vue';
import { arrowDownOutline, arrowUpOutline, swapHorizontalOutline } from 'ionicons/icons';
import { computed, nextTick, reactive, ref } from 'vue';

import { createAccountsService, formatTzs } from '../services/accounts';
import { createCategoriesService } from '../services/categories';
import type { Account, AccountTransfer, Category, CategoryType, LedgerTransaction } from '../services/database/types';
import { LEDGER_NOTE_MAX_LENGTH, LedgerInputError } from '../services/ledgerValidation';
import { localDateString } from '../services/localDate';
import { amountsHidden } from '../services/privacy';
import { createTransactionsService } from '../services/transactions';
import type { TransactionInput } from '../services/transactions';
import { createTransfersService } from '../services/transfers';
import { takeTransactionEntry } from './transactionShortcut';

type Entry = LedgerTransaction | AccountTransfer;
type EntryType = CategoryType | 'transfer';
type EntryForm = Omit<TransactionInput, 'type'> & { type: EntryType; destinationAccountId: number | null };

const service = createTransactionsService();
const transfersService = createTransfersService();
const accountsService = createAccountsService();
const categoriesService = createCategoriesService();
const accounts = ref<Account[]>([]);
const categories = ref<Category[]>([]);
const transactions = ref<Entry[]>([]);
const search = ref('');
const loading = ref(true);
const loadFailed = ref(false);
const formOpen = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const deleting = ref(false);
const formError = ref('');
const actionError = ref('');
const status = ref('');
const amountInput = ref<HTMLInputElement | null>(null);
const form = reactive<EntryForm>({
  type: 'expense',
  accountId: null,
  categoryId: null,
  destinationAccountId: null,
  amountTzs: '',
  date: '',
  note: '',
});

const availableCategories = computed(() => categories.value.filter((category) => category.type === form.type));
const destinationAccounts = computed(() => accounts.value.filter((account) => account.id !== form.accountId));
const accountNameCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const account of accounts.value) {
    const name = account.name.trim().toLocaleLowerCase();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return counts;
});
const isTransfer = computed(() => form.type === 'transfer');
const amountPrefix = { income: '+', expense: '−', transfer: '' };
const entryAppearance = {
  income: { icon: arrowDownOutline, tone: '' },
  expense: { icon: arrowUpOutline, tone: 'warm' },
  transfer: { icon: swapHorizontalOutline, tone: 'cool' },
};
const createTitle = { income: 'Add income', expense: 'Add expense', transfer: 'Record transfer' };
const formTitle = computed(() => {
  if (editingId.value) return isTransfer.value ? 'Edit transfer' : 'Edit transaction';
  return createTitle[form.type];
});
const visibleTransactions = computed(() => {
  const term = search.value.trim().toLocaleLowerCase();
  if (!term) return transactions.value;
  return transactions.value.filter((entry) =>
    [
      entry.note,
      entryTitle(entry),
      accountLabel(entry),
      entry.transaction_date,
      entry.type,
      formatDate(entry.transaction_date),
      ...(amountsHidden.value ? [] : [formatTzs(entry.amount_minor), String(entry.amount_minor / 100)]),
    ].some((value) => value?.toLocaleLowerCase().includes(term)),
  );
});

function entryTitle(entry: Entry): string {
  if (entry.type === 'transfer') return 'Transfer';
  return entry.category_name ?? (entry.type === 'income' ? 'Income' : 'Expense');
}

function accountLabel(entry: Entry): string {
  return entry.type === 'transfer'
    ? `${accountLabelById(entry.source_account_id, entry.source_account_name)} → ${accountLabelById(entry.destination_account_id, entry.destination_account_name)}`
    : accountLabelById(entry.account_id, entry.account_name);
}

function accountOptionLabel(account: Account): string {
  return (accountNameCounts.value.get(account.name.trim().toLocaleLowerCase()) ?? 0) > 1
    ? `${account.name} · ${account.type} · #${account.id}`
    : account.name;
}

function accountLabelById(id: number, fallback: string): string {
  const account = accounts.value.find((row) => row.id === id);
  return account ? accountOptionLabel(account) : fallback;
}

const dateFormatter = new Intl.DateTimeFormat('en-TZ', { dateStyle: 'medium', timeZone: 'UTC' });

function formatDate(date: string): string {
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}

async function loadLedger() {
  loading.value = true;
  loadFailed.value = false;
  try {
    const [accountRows, categoryRows, transactionRows, transferRows] = await Promise.all([
      accountsService.list(),
      categoriesService.list(),
      service.list(),
      transfersService.list(),
    ]);
    accounts.value = accountRows;
    categories.value = categoryRows;
    transactions.value = [...transactionRows, ...transferRows].sort(
      (left, right) => right.transaction_date.localeCompare(left.transaction_date) || right.id - left.id,
    );
    const requestedEntry = takeTransactionEntry();
    if (requestedEntry && accounts.value.length) startCreate(requestedEntry.type, requestedEntry);
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}

onIonViewWillEnter(loadLedger);

async function openForm() {
  formError.value = '';
  actionError.value = '';
  status.value = '';
  formOpen.value = true;
  await nextTick();
  amountInput.value?.scrollIntoView({ block: 'nearest' });
  amountInput.value?.focus();
}

function startCreate(type: EntryType, defaults: { amountTzs?: string; note?: string } = {}) {
  editingId.value = null;
  Object.assign(form, {
    type,
    accountId: accounts.value.length === 1 ? accounts.value[0].id : null,
    categoryId: null,
    destinationAccountId: null,
    amountTzs: defaults.amountTzs ?? '',
    date: localDateString(),
    note: defaults.note ?? '',
  });
  void openForm();
}

function startEdit(entry: Entry) {
  editingId.value = entry.id;
  Object.assign(form, {
    type: entry.type,
    accountId: entry.type === 'transfer' ? entry.source_account_id : entry.account_id,
    categoryId: entry.type === 'transfer' ? null : entry.category_id,
    destinationAccountId: entry.type === 'transfer' ? entry.destination_account_id : null,
    amountTzs: String(entry.amount_minor / 100),
    date: entry.transaction_date,
    note: entry.note ?? '',
  });
  void openForm();
}

function ensureDistinctAccounts() {
  if (form.accountId === form.destinationAccountId) form.destinationAccountId = null;
}

async function saveTransaction() {
  if (saving.value) return;
  saving.value = true;
  formError.value = '';
  try {
    const input = { ...form };
    if (input.type === 'transfer') {
      if (editingId.value === null) await transfersService.create(input);
      else await transfersService.update(editingId.value, input);
    } else {
      const transaction = { ...input, type: input.type };
      if (editingId.value === null) await service.create(transaction);
      else await service.update(editingId.value, transaction);
    }
    formOpen.value = false;
    status.value = input.type === 'transfer' ? 'Transfer saved.' : 'Transaction saved.';
    await loadLedger();
  } catch (error) {
    const name = isTransfer.value ? 'transfer' : 'transaction';
    formError.value = error instanceof LedgerInputError ? error.message : `Could not save ${name}.`;
  } finally {
    saving.value = false;
  }
}

async function confirmDelete(entry: Entry) {
  if (deleting.value) return;
  deleting.value = true;
  status.value = '';
  actionError.value = '';
  const name = entry.type === 'transfer' ? 'transfer' : 'transaction';
  try {
    const alert = await alertController.create({
      header: `Delete ${name}?`,
      message: `This permanently removes the selected ${name} from your history.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'confirm' },
      ],
    });
    await alert.present();
    if ((await alert.onDidDismiss()).role !== 'confirm') return;
    const entryService = entry.type === 'transfer' ? transfersService : service;
    await entryService.remove(entry.id);
    status.value = entry.type === 'transfer' ? 'Transfer deleted.' : 'Transaction deleted.';
    await loadLedger();
  } catch {
    actionError.value = `Could not delete ${name}.`;
  } finally {
    deleting.value = false;
  }
}
</script>

<style scoped>
.ledger {
  box-sizing: border-box;
  margin: 0 auto;
  max-width: var(--ledger-content-width);
  padding: 18px 16px calc(28px + var(--ion-safe-area-bottom, 0px));
}

.entry-actions {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.entry-actions ion-button {
  --padding-end: 4px;
  --padding-start: 4px;
  font-size: var(--ledger-text-small);
  margin: 0;
  min-height: 44px;
  white-space: normal;
}

.entry-form,
.history-message,
.history li {
  padding: 16px;
}

.entry-form,
.history {
  margin-top: 24px;
}

h2 {
  font-size: var(--ledger-text-heading);
  font-weight: 700;
  margin: 0 0 12px;
}

fieldset {
  border: 0;
  display: grid;
  gap: 8px;
  margin: 0;
  min-width: 0;
  padding: 0;
}

input,
select,
textarea {
  background: var(--ledger-canvas);
  border: 1px solid var(--ledger-line);
  border-radius: 12px;
  box-sizing: border-box;
  color: var(--ledger-ink);
  display: block;
  font: inherit;
  min-height: 44px;
  min-width: 0;
  padding: 8px 12px;
  width: 100%;
}

input[type='search'] {
  background: var(--ledger-surface);
  margin-top: 6px;
}

.history label {
  color: var(--ledger-muted);
  font-size: var(--ledger-text-small);
  font-weight: 600;
}

.form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  justify-content: flex-end;
  margin-top: 8px;
}

.history ul {
  display: grid;
  gap: 12px;
  list-style: none;
  margin: 14px 0 0;
  padding: 0;
}

.entry-summary {
  align-items: start;
  display: grid;
  gap: 10px;
  grid-template-columns: auto minmax(0, 1fr);
}

.entry-heading p,
.muted,
.history-message,
.entry-note {
  color: var(--ledger-muted);
}

.entry-heading p {
  font-size: var(--ledger-text-small);
  line-height: 1.4;
  margin: 3px 0 0;
}

.entry-note {
  margin: 10px 0 0;
  overflow-wrap: anywhere;
}

.income {
  color: var(--ledger-accent);
}

.history-actions {
  border-top: 1px solid var(--ledger-line);
  margin-top: 12px;
  padding-top: 4px;
}

.history-actions ion-button {
  margin: 0;
  min-height: 44px;
}

.delete-button,
.error {
  --color: var(--ledger-error);
  color: var(--ledger-error);
}
</style>
