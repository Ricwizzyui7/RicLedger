<template>
  <ion-page>
    <ion-header class="ion-no-border">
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
      <div class="account-grid">
        <p v-if="loading" class="message-card" role="status">Loading your accounts…</p>
        <section v-else-if="loadFailed" class="message-card ledger-card">
          <p role="alert">Could not load accounts.</p>
          <ion-button fill="outline" @click="refreshAccounts">Try again</ion-button>
        </section>
        <section v-else-if="accounts.length === 0" class="empty-state ledger-card">
          <account-icon type="Wallet" />
          <h2>Start with your first account</h2>
          <p>Add a wallet or cash account to begin tracking your money.</p>
          <ion-button @click="startCreate">Add account</ion-button>
        </section>

        <ion-card
          v-for="account in !loading && !loadFailed ? accounts : []"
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
            <p v-if="account.details" class="account-details">{{ account.details }}</p>
            <ion-button class="reconcile-button" fill="outline" @click="startReconcile(account)">
              <ion-icon slot="start" :icon="checkmarkCircleOutline" aria-hidden="true" />
              Reconcile balance
            </ion-button>
          </ion-card-content>
        </ion-card>
      </div>

      <div v-if="formOpen" class="form-backdrop">
        <form class="account-form" @submit.prevent="saveAccount">
          <div class="form-heading">
            <h2>{{ editing ? 'Edit account' : 'Add account' }}</h2>
            <ion-button fill="clear" type="button" @click="formOpen = false">Close</ion-button>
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
          <p v-if="formError" class="form-error">{{ formError }}</p>
          <div class="form-actions">
            <ion-button fill="clear" type="button" @click="formOpen = false">Cancel</ion-button>
            <ion-button type="submit" :disabled="saving">{{ saving ? 'Saving…' : 'Save account' }}</ion-button>
          </div>
        </form>
      </div>

      <div v-if="reconciling" class="form-backdrop">
        <form class="account-form" @submit.prevent="saveReconciliation">
          <div class="form-heading">
            <h2>Reconcile {{ reconciling.name }}</h2>
          </div>
          <p class="subheading">Enter the balance as of today. Only entries dated after today will change it.</p>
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
          <p v-if="formError" class="form-error">{{ formError }}</p>
          <div class="form-actions">
            <ion-button fill="clear" type="button" @click="reconciling = null">Cancel</ion-button>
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
import { addOutline, checkmarkCircleOutline } from 'ionicons/icons';
import { reactive, ref } from 'vue';

import {
  AccountInputError,
  createAccountsService,
  formatTzs,
  type AccountInput,
  type AccountWithBalance,
} from '../services/accounts';
import type { Account } from '../services/database/types';
import AccountIcon from './AccountIcon.vue';

const service = createAccountsService();
const accounts = ref<AccountWithBalance[]>([]);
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
const editing = ref<number | null>(null);
const reconciling = ref<Account | null>(null);
const reconcileAmount = ref('');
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

onIonViewWillEnter(refreshAccounts);

function startCreate() {
  editing.value = null;
  Object.assign(form, { name: '', type: '', details: '', openingBalanceTzs: '0' });
  formError.value = '';
  formOpen.value = true;
}

function startEdit(account: Account) {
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
    formOpen.value = false;
    await refreshAccounts();
  } catch (error) {
    formError.value = error instanceof AccountInputError ? error.message : 'Could not save account.';
  } finally {
    saving.value = false;
  }
}

function startReconcile(account: AccountWithBalance) {
  reconciling.value = account;
  const minor = account.balanceMinor === null ? NaN : Number(account.balanceMinor);
  reconcileAmount.value = Number.isSafeInteger(minor) && minor >= 0 ? String(Math.round(minor / 100)) : '';
  formError.value = '';
}

async function saveReconciliation() {
  if (!reconciling.value) return;
  saving.value = true;
  formError.value = '';
  try {
    const amount = parseWholeTzs(reconcileAmount.value, 'Observed balance is required');
    if (amount === null) throw new AccountInputError('Observed balance is required');
    await service.reconcile(reconciling.value.id, amount);
    reconciling.value = null;
    await refreshAccounts();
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
