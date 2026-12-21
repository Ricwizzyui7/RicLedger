<template>
  <ion-page>
    <ion-header class="ion-no-border" :inert="dialogOpen">
      <ion-toolbar>
        <ion-title role="heading" aria-level="1">Accounts</ion-title>
        <ion-buttons slot="end">
          <ion-button class="add-account" :disabled="loading || loadFailed" @click="startCreate">
            <ion-icon slot="start" :icon="addOutline" aria-hidden="true" />
            Add
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="accounts-content">
      <div class="account-grid" :inert="dialogOpen">
        <p v-if="loading" class="message-card" role="status">Loading your accounts…</p>
        <section v-else-if="loadFailed" class="message-card ledger-card">
          <p role="alert">Could not load accounts.</p>
          <ion-button fill="outline" @click="refreshAndHandleRequest">Try again</ion-button>
        </section>
        <section v-else-if="accounts.length === 0" class="empty-state ledger-card">
          <account-icon type="Wallet" />
          <h2>Start with your first account</h2>
          <p>Add a wallet or cash account to begin tracking your money.</p>
          <ion-button @click="startCreate">Add account</ion-button>
        </section>

        <ion-card
          v-for="account in !loading && !loadFailed ? accountCards : []"
          :key="account.id"
          class="account-card ledger-card"
        >
          <ion-card-content>
            <div class="account-topline">
              <account-icon :type="account.type" />
              <div class="account-heading">
                <h2>{{ account.name }}</h2>
                <p class="account-type">{{ account.type }}</p>
              </div>
              <ion-button fill="clear" @click="startEdit(account)">Edit</ion-button>
            </div>
            <div class="account-balance">
              <p class="balance-label">{{ balanceLabels[account.balanceSource] }}</p>
              <p class="balance-value ledger-amount" :class="{ unknown: account.balanceMinor === null }">
                {{ formatTzs(account.balanceMinor) }}
              </p>
            </div>
            <p class="reconciliation-status" :class="{ pending: account.reconciled_balance_minor === null }">
              <ion-icon :icon="calendarOutline" aria-hidden="true" />
              <template v-if="account.reconciliationDate">
                Last reconciled
                <time :datetime="account.reconciliationDay ?? undefined">{{ account.reconciliationDate }}</time>
              </template>
              <template v-else-if="account.reconciled_balance_minor === null">Not reconciled yet</template>
              <template v-else>Reconciliation date unavailable</template>
            </p>
            <p v-if="account.details" class="account-details">{{ account.details }}</p>
            <ion-button
              class="reconcile-button"
              fill="outline"
              :data-reconcile-id="account.id"
              @click="startReconcile(account)"
            >
              <ion-icon slot="start" :icon="checkmarkCircleOutline" aria-hidden="true" />
              Reconcile balance
            </ion-button>
          </ion-card-content>
        </ion-card>
      </div>

      <div v-if="formOpen" class="form-backdrop">
        <form
          ref="accountDialog"
          class="account-form"
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-dialog-title"
          @keydown="onDialogKeydown($event, 'account')"
          @submit.prevent="saveAccount"
        >
          <div class="form-heading">
            <h2 id="account-dialog-title" ref="accountDialogHeading" tabindex="-1">
              {{ editing ? 'Edit account' : 'Add account' }}
            </h2>
            <ion-button fill="clear" type="button" :disabled="saving" @click="closeAccountForm">Close</ion-button>
          </div>
          <label
            >Account name<ion-input
              :value="form.name"
              @ionInput="setName"
              required
              :maxlength="80"
              placeholder="e.g. HaloPesa"
          /></label>
          <label
            >Account type<ion-input
              :value="form.type"
              @ionInput="setType"
              required
              :maxlength="60"
              placeholder="e.g. Mobile wallet or Cash"
          /></label>
          <label
            >Details<ion-textarea
              :value="form.details"
              @ionInput="setDetails"
              auto-grow
              :maxlength="240"
              placeholder="Optional notes"
          /></label>
          <label
            >Opening balance (whole TZS)<ion-input
              :value="form.openingBalanceTzs"
              @ionInput="setOpeningBalance"
              type="number"
              min="0"
              step="1"
              :required="editing === null"
              inputmode="numeric"
          /></label>
          <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
          <div class="form-actions">
            <ion-button fill="clear" type="button" :disabled="saving" @click="closeAccountForm">Cancel</ion-button>
            <ion-button type="submit" :disabled="saving">{{ saving ? 'Saving…' : 'Save account' }}</ion-button>
          </div>
        </form>
      </div>

      <div v-if="reconciling" class="form-backdrop">
        <form
          ref="reconciliationDialog"
          class="account-form"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reconciliation-dialog-title"
          aria-describedby="reconciliation-instructions"
          @keydown="onDialogKeydown($event, 'reconciliation')"
          @submit.prevent="saveReconciliation"
        >
          <div class="form-heading">
            <h2 id="reconciliation-dialog-title" ref="reconciliationDialogHeading" tabindex="-1">
              Reconcile {{ reconciling.name }}
            </h2>
          </div>
          <p id="reconciliation-instructions" class="subheading">
            Compare with your actual cash, bank, or wallet balance. This check uses
            <time :datetime="reconcileDay">{{ formatReconciliationDay(reconcileDay) }}</time>
            as its date. Entries added afterward for this date or later will change the balance; earlier-dated entries
            remain in history.
          </p>
          <div class="balance-comparison">
            <span>Ledger balance now</span>
            <strong>{{ formatTzs(reconciling.balanceMinor) }}</strong>
          </div>
          <label
            >Observed balance (whole TZS)<ion-input
              :value="reconcileAmount"
              @ionInput="setReconcileAmount"
              type="number"
              min="0"
              step="1"
              required
              inputmode="numeric"
          /></label>
          <p class="comparison-result" aria-live="polite">{{ comparisonText }}</p>
          <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
          <div class="form-actions">
            <ion-button fill="clear" type="button" :disabled="saving" @click="closeReconciliation">Cancel</ion-button>
            <ion-button type="submit" :disabled="saving">Save balance</ion-button>
          </div>
        </form>
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonPage,
  IonTextarea,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
} from '@ionic/vue';
import { addOutline, calendarOutline, checkmarkCircleOutline } from 'ionicons/icons';
import { computed, nextTick, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import {
  AccountInputError,
  createAccountsService,
  formatReconciliationDay,
  formatTzs,
  reconciliationDay,
  type AccountInput,
  type AccountWithBalance,
} from '../services/accounts';
import type { Account } from '../services/database/types';
import { localDateString } from '../services/localDate';
import { amountsHidden } from '../services/privacy';
import AccountIcon from './AccountIcon.vue';

const service = createAccountsService();
const route = useRoute();
const router = useRouter();
const accounts = ref<AccountWithBalance[]>([]);
const accountCards = computed(() =>
  accounts.value.map((account) => {
    const day = account.reconciled_balance_minor === null ? null : reconciliationDay(account);
    return {
      ...account,
      reconciliationDay: day,
      reconciliationDate: day ? formatReconciliationDay(day) : null,
    };
  }),
);
const balanceLabels = {
  opening: 'Opening balance',
  recorded: 'Recorded balance',
  reconciled: 'Reconciled balance',
};
const loading = ref(true);
const saving = ref(false);
const loadFailed = ref(false);
const formError = ref('');
const formOpen = ref(false);
const dialogOpen = computed(() => formOpen.value || reconciling.value !== null);
const editing = ref<number | null>(null);
const reconciling = ref<AccountWithBalance | null>(null);
const reconcileAmount = ref('');
const reconcileDay = ref(localDateString());
const accountDialog = ref<HTMLFormElement | null>(null);
const reconciliationDialog = ref<HTMLFormElement | null>(null);
const accountDialogHeading = ref<HTMLElement | null>(null);
const reconciliationDialogHeading = ref<HTMLElement | null>(null);
let focusReturnTarget: HTMLElement | null = null;
const form = reactive({ name: '', type: '', details: '', openingBalanceTzs: '0' });

function inputValue(event: Event): string {
  if (!(event instanceof CustomEvent)) return '';
  const value: unknown = event.detail?.value;
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function setName(event: Event) {
  form.name = inputValue(event);
}
function setType(event: Event) {
  form.type = inputValue(event);
}
function setDetails(event: Event) {
  form.details = inputValue(event);
}
function setOpeningBalance(event: Event) {
  form.openingBalanceTzs = inputValue(event);
}
function setReconcileAmount(event: Event) {
  reconcileAmount.value = inputValue(event);
}

function parseWholeTzs(value: string, requiredMessage: string | null): number | null {
  const normalized = value.trim();
  if (!normalized) {
    if (requiredMessage) throw new AccountInputError(requiredMessage);
    return null;
  }
  if (!/^\d+$/.test(normalized)) {
    throw new AccountInputError('Balance must be a non-negative whole TZS amount');
  }
  const amount = Number(normalized);
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(amount * 100)) {
    throw new AccountInputError('Balance is outside the supported range');
  }
  return amount;
}

const observedMinor = computed(() => {
  try {
    const amount = parseWholeTzs(reconcileAmount.value, null);
    return amount === null ? null : BigInt(amount) * 100n;
  } catch {
    return null;
  }
});

const comparisonText = computed(() => {
  if (!reconcileAmount.value.trim()) return 'Enter the actual balance to compare with RicLedger.';
  if (observedMinor.value === null) return 'Enter a non-negative whole TZS amount to compare.';
  const ledgerMinor = reconciling.value?.balanceMinor;
  if (ledgerMinor == null) return 'This will set the account balance for the check date.';
  if (amountsHidden.value) return 'Difference hidden by your Privacy setting.';
  const difference = observedMinor.value - ledgerMinor;
  if (difference === 0n) return 'Observed balance matches the ledger balance.';
  return difference > 0n
    ? `Observed balance is ${formatTzs(difference)} higher than the ledger.`
    : `Observed balance is ${formatTzs(-difference)} lower than the ledger.`;
});

function rememberFocus() {
  focusReturnTarget = document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

function focusDialog(kind: 'account' | 'reconciliation') {
  void nextTick(() => {
    (kind === 'account' ? accountDialogHeading.value : reconciliationDialogHeading.value)?.focus();
  });
}

async function restoreFocus(reconciliationAccountId?: number) {
  await nextTick();
  const fallback = reconciliationAccountId
    ? document.querySelector<HTMLElement>(`[data-reconcile-id="${reconciliationAccountId}"]`)
    : document.querySelector<HTMLElement>('.add-account');
  const target = reconciliationAccountId ? fallback : focusReturnTarget?.isConnected ? focusReturnTarget : fallback;
  target?.focus();
  focusReturnTarget = null;
}

function closeAccountForm() {
  formOpen.value = false;
  void restoreFocus();
}

function closeReconciliation() {
  const accountId = reconciling.value?.id;
  reconciling.value = null;
  void restoreFocus(accountId);
}

function onDialogKeydown(event: KeyboardEvent, kind: 'account' | 'reconciliation') {
  if (event.key === 'Escape') {
    if (saving.value) return;
    event.preventDefault();
    if (kind === 'account') closeAccountForm();
    else closeReconciliation();
    return;
  }
  if (event.key !== 'Tab') return;
  const dialog = kind === 'account' ? accountDialog.value : reconciliationDialog.value;
  if (!dialog) return;
  const focusable = Array.from(
    dialog.querySelectorAll<HTMLElement>(
      'ion-button:not([disabled]), ion-input:not([disabled]), ion-textarea:not([disabled]), button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])',
    ),
  );
  const first = focusable[0];
  const last = focusable.at(-1);
  if (!first || !last) return;
  const active = document.activeElement;
  const heading = kind === 'account' ? accountDialogHeading.value : reconciliationDialogHeading.value;
  if (event.shiftKey && (active === first || active === heading)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

async function refreshAccounts() {
  loading.value = true;
  loadFailed.value = false;
  try {
    accounts.value = await service.listWithBalances();
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}

async function refreshAndHandleRequest() {
  await refreshAccounts();
  if (loadFailed.value || route.query.reconcile === undefined) return;

  const requested = route.query.reconcile;
  const id = typeof requested === 'string' && /^[1-9]\d*$/.test(requested) ? Number(requested) : NaN;
  const account = Number.isSafeInteger(id) ? accounts.value.find((item) => item.id === id) : undefined;
  if (account) startReconcile(account);

  const query = { ...route.query };
  delete query.reconcile;
  await router.replace({ name: 'Accounts', query });
}

onIonViewWillEnter(refreshAndHandleRequest);

function startCreate() {
  rememberFocus();
  reconciling.value = null;
  editing.value = null;
  Object.assign(form, { name: '', type: '', details: '', openingBalanceTzs: '0' });
  formError.value = '';
  formOpen.value = true;
  focusDialog('account');
}

function startEdit(account: Account) {
  rememberFocus();
  reconciling.value = null;
  editing.value = account.id;
  Object.assign(form, {
    name: account.name,
    type: account.type,
    details: account.details ?? '',
    openingBalanceTzs:
      account.opening_balance_minor === null ? '' : String(Math.round(account.opening_balance_minor / 100)),
  });
  formError.value = '';
  formOpen.value = true;
  focusDialog('account');
}

async function saveAccount() {
  saving.value = true;
  formError.value = '';
  try {
    const input: AccountInput = {
      ...form,
      openingBalanceTzs: parseWholeTzs(
        form.openingBalanceTzs,
        editing.value === null ? 'Opening balance is required' : null,
      ),
    };
    if (editing.value === null) await service.create(input);
    else await service.update(editing.value, input);
    await refreshAccounts();
    closeAccountForm();
  } catch (error) {
    formError.value = error instanceof AccountInputError ? error.message : 'Could not save account.';
  } finally {
    saving.value = false;
  }
}

function startReconcile(account: AccountWithBalance) {
  rememberFocus();
  formOpen.value = false;
  reconciling.value = account;
  reconcileAmount.value = '';
  reconcileDay.value = localDateString();
  formError.value = '';
  focusDialog('reconciliation');
}

async function saveReconciliation() {
  if (!reconciling.value) return;
  saving.value = true;
  formError.value = '';
  try {
    const today = localDateString();
    if (today !== reconcileDay.value) {
      reconcileDay.value = today;
      throw new AccountInputError('The date changed. Review the new date and save again.');
    }
    const amount = parseWholeTzs(reconcileAmount.value, 'Observed balance is required');
    if (amount === null) throw new AccountInputError('Observed balance is required');
    await service.reconcile(reconciling.value.id, amount);
    await refreshAccounts();
    closeReconciliation();
  } catch (error) {
    formError.value = error instanceof AccountInputError ? error.message : 'Could not save balance.';
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.accounts-content {
  --background: var(--ledger-canvas);
  --color: var(--ledger-ink);
}

.add-account {
  --padding-end: 12px;
  --padding-start: 10px;
}

.subheading {
  color: var(--ledger-muted);
  line-height: 1.5;
  margin: 8px 0 0;
}

.subheading time {
  color: var(--ledger-ink);
  font-weight: 700;
}

.balance-comparison {
  align-items: baseline;
  background: var(--ledger-tint);
  border-radius: 14px;
  color: var(--ledger-ink);
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  justify-content: space-between;
  padding: 12px 14px;
}

.balance-comparison span {
  color: var(--ledger-muted);
  font-size: var(--ledger-text-small);
}

.balance-comparison strong {
  overflow-wrap: anywhere;
}

.comparison-result {
  color: var(--ledger-muted);
  font-size: var(--ledger-text-small);
  line-height: 1.45;
  margin: 0;
}

.account-grid {
  box-sizing: border-box;
  display: grid;
  gap: 12px;
  margin: 0 auto;
  max-width: var(--ledger-content-width);
  padding: 18px 16px 28px;
}

.account-card {
  --background: var(--ledger-surface);
  --color: var(--ledger-ink);
  margin: 0;
}

.account-card ion-card-content {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  font-size: var(--ledger-text-card);
  gap: 12px;
  height: 100%;
  line-height: 1.4;
  padding: 16px;
}

.account-topline {
  align-items: center;
  display: grid;
  gap: 10px;
  grid-template-columns: auto minmax(0, 1fr) auto;
}

.message-card,
.empty-state {
  grid-column: 1 / -1;
  margin: 0;
}

.form-heading,
.form-actions {
  align-items: center;
  display: flex;
  justify-content: space-between;
}

.account-topline h2 {
  color: var(--ledger-ink);
  font-size: var(--ledger-text-card);
  font-weight: 700;
  line-height: 1.3;
  margin: 0 0 2px;
}

.account-heading,
.account-details {
  overflow-wrap: anywhere;
}

.account-type,
.balance-label,
.account-details {
  color: var(--ledger-muted);
  margin: 0;
}

.account-balance {
  background: var(--ledger-tint);
  border-radius: 16px;
  padding: 13px 14px;
}

.account-type,
.balance-label {
  font-size: var(--ledger-text-small);
}

.balance-label {
  font-weight: 600;
}

.balance-value {
  color: var(--ledger-ink);
  font-size: 1.375rem;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.2;
  margin: 4px 0 0;
}

.balance-value.unknown {
  color: var(--ledger-muted);
  font-size: var(--ledger-text-card);
  letter-spacing: normal;
}

.reconciliation-status {
  align-items: center;
  align-self: start;
  background: var(--ledger-canvas);
  border: 1px solid var(--ledger-line);
  border-radius: 999px;
  box-sizing: border-box;
  color: var(--ledger-muted);
  display: inline-flex;
  flex-wrap: wrap;
  font-size: var(--ledger-text-small);
  gap: 5px;
  line-height: 1.3;
  margin: 0;
  max-width: 100%;
  padding: 7px 10px;
}

.reconciliation-status.pending {
  background: var(--ledger-warm-tint);
  color: var(--ledger-warm);
}

.reconciliation-status ion-icon {
  flex: none;
  font-size: 16px;
}

.reconciliation-status time {
  font-weight: 650;
}

.account-topline ion-button,
.reconcile-button {
  margin: 0;
  min-height: 44px;
}

.reconcile-button {
  --border-color: var(--ledger-line);
  --border-width: 1px;
  align-self: start;
  margin-block-start: auto;
}

.empty-state {
  color: var(--ledger-muted);
  display: grid;
  gap: 12px;
  justify-items: start;
  padding: 24px;
}

.empty-state p,
.empty-state h2 {
  margin: 0;
}

.empty-state h2 {
  color: var(--ledger-ink);
  font-size: var(--ledger-text-heading);
  font-weight: 700;
}

.form-backdrop {
  align-items: flex-end;
  background: #0b1e18a6;
  display: flex;
  inset: 0;
  position: fixed;
  z-index: 20;
}
.account-form {
  background: var(--ledger-surface);
  border-radius: 26px 26px 0 0;
  box-sizing: border-box;
  display: grid;
  gap: 14px;
  max-height: 100%;
  overflow: auto;
  padding: 24px 20px;
  width: 100%;
}
.form-heading h2 {
  color: var(--ledger-ink);
  font-size: var(--ledger-text-heading);
  font-weight: 700;
  margin: 0;
  overflow-wrap: anywhere;
}
.account-form label {
  color: var(--ledger-ink);
  display: grid;
  font-size: var(--ledger-text-small);
  font-weight: 650;
  gap: 6px;
}
.account-form ion-input,
.account-form ion-textarea {
  --background: var(--ledger-canvas);
  --padding-start: 12px;
  border: 1px solid var(--ledger-line);
  border-radius: 12px;
}
.form-error {
  color: var(--ledger-error);
  margin: 0;
}
@media (min-width: 680px) {
  .account-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .account-form {
    border-radius: 22px;
    margin: auto;
    max-width: 520px;
  }
  .form-backdrop {
    align-items: center;
    padding: 20px;
  }
}
</style>
