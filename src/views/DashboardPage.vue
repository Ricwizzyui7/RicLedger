<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title role="heading" aria-level="1">Dashboard</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content class="dashboard-content">
      <div class="dashboard">
        <p v-if="loading" role="status">Loading balances…</p>
        <section v-else-if="loadFailed" class="message ledger-card">
          <p role="alert">Could not load balances.</p>
          <ion-button fill="outline" @click="loadAccounts">Try again</ion-button>
        </section>
        <section v-else-if="!accounts.length" class="empty-state ledger-card" aria-labelledby="empty-title">
          <span class="ledger-icon"><ion-icon :icon="walletOutline" aria-hidden="true" /></span>
          <h2 id="empty-title">Set up your first account</h2>
          <p>Add a cash account or wallet to see its balance and start recording transactions.</p>
          <ion-button router-link="/accounts">Set up an account</ion-button>
        </section>
        <template v-else>
          <section class="balance-hero" aria-labelledby="balance-title">
            <span class="ledger-icon hero-icon"><ion-icon :icon="walletOutline" aria-hidden="true" /></span>
            <h2 id="balance-title">
              {{ balanceSummary.unknown ? 'Known balances' : 'Total balance' }}
            </h2>
            <p class="balance-total ledger-amount">{{ formatTzs(balanceSummary.total) }}</p>
            <p v-if="balanceSummary.unknown" class="balance-note">
              {{ balanceSummary.unknown }}
              {{ balanceSummary.unknown === 1 ? 'account needs' : 'accounts need' }}
              a confirmed balance.
            </p>
            <p v-else class="balance-note">
              Across {{ accounts.length }} {{ accounts.length === 1 ? 'account' : 'accounts' }}
            </p>
          </section>

          <div class="quick-actions" aria-label="Record a transaction" role="group">
            <button class="ledger-card" type="button" @click="openEntry('income')">
              <span class="ledger-icon"><ion-icon :icon="arrowDownOutline" aria-hidden="true" /></span>
              <span>Add income</span>
            </button>
            <button class="ledger-card" type="button" @click="openEntry('expense')">
              <span class="ledger-icon warm"><ion-icon :icon="arrowUpOutline" aria-hidden="true" /></span>
              <span>Add expense</span>
            </button>
          </div>

          <section aria-labelledby="accounts-title">
            <div class="section-header">
              <h2 id="accounts-title">Account balances</h2>
              <router-link :to="{ name: 'Accounts' }">Manage accounts</router-link>
            </div>
            <ul class="account-list">
              <li v-for="account in accounts" :key="account.id" class="ledger-card">
                <account-icon :type="account.type" />
                <div class="ledger-summary">
                  <div class="account-name ledger-summary-text">
                    <strong>{{ account.name }}</strong>
                    <span>{{ account.type }}</span>
                  </div>
                  <span class="ledger-amount" :class="{ unknown: account.balanceMinor === null }">
                    {{ formatTzs(account.balanceMinor) }}
                  </span>
                </div>
              </li>
            </ul>
          </section>

          <section class="balance-check-in ledger-card" aria-labelledby="balance-check-in-title">
            <span class="ledger-icon"><ion-icon :icon="checkmarkCircleOutline" aria-hidden="true" /></span>
            <div class="balance-check-in-copy">
              <h2 id="balance-check-in-title">Balance check-in</h2>
              <p>
                {{ checkInSummary.reconciled }} of {{ accounts.length }}
                {{ accounts.length === 1 ? 'account' : 'accounts' }} reconciled at least once.
              </p>
              <p v-if="checkInSummary.target">
                {{ checkInSummary.target.name }}: {{ reconciliationStatus(checkInSummary.target) }}.
              </p>
            </div>
            <router-link
              v-if="checkInSummary.target"
              class="balance-check-in-action"
              :to="{ name: 'Accounts', query: { reconcile: String(checkInSummary.target.id) } }"
            >
              Reconcile {{ checkInSummary.target.name }}
            </router-link>
          </section>
        </template>
        <section class="backup-safety ledger-card" aria-labelledby="backup-safety-title">
          <span class="ledger-icon"><ion-icon :icon="shieldOutline" aria-hidden="true" /></span>
          <div class="backup-safety-copy">
            <h2 id="backup-safety-title">Backup safety</h2>
            <template v-if="isAndroid">
              <p v-if="backupSavedDate">
                Last saved from this device:
                <time :datetime="backupSaveStatus.lastSavedAt || undefined">{{ backupSavedDate }}</time>. Check that you
                still have the file.
              </p>
              <p v-else>No backup save recorded on this device yet.</p>
              <p v-if="backupSaveStatus.reminderDue" class="backup-safety-reminder">
                Save a fresh backup and keep a copy outside this app.
              </p>
            </template>
            <p v-if="backupCheckedDate">
              Last checked on this device:
              <time :datetime="backupStatus.lastCheckedAt || undefined">{{ backupCheckedDate }}</time>.
            </p>
            <p v-else>No backup file checked on this device yet.</p>
            <p v-if="backupStatus.reminderDue" class="backup-safety-reminder">
              Check a file before relying on it for recovery.
            </p>
          </div>
          <div class="backup-safety-actions">
            <router-link class="backup-safety-primary" :to="{ name: 'Backup', query: { action: 'check' } }">
              Check backup file
            </router-link>
            <router-link class="backup-safety-secondary" :to="{ name: 'Backup', query: { action: 'save' } }">
              Save backup
            </router-link>
          </div>
        </section>
        <section
          v-if="alertsLoading || alertsFailed || budgetAlerts || dueReminders"
          class="dashboard-alerts ledger-card"
          aria-labelledby="alerts-title"
        >
          <h2 id="alerts-title">Needs attention</h2>
          <p v-if="alertsLoading" role="status">Checking alerts…</p>
          <template v-else-if="alertsFailed">
            <p role="alert">Some budget or reminder alerts could not be loaded.</p>
            <ion-button fill="outline" @click="loadAlerts">Try loading alerts again</ion-button>
          </template>
          <router-link v-if="budgetAlerts" :to="{ name: 'Budgets' }">
            {{ budgetAlerts }} {{ budgetAlerts === 1 ? 'budget is' : 'budgets are' }} near or at a spending limit
          </router-link>
          <router-link v-if="dueReminders" :to="{ name: 'Reminders' }">
            {{ dueReminders }} {{ dueReminders === 1 ? 'reminder is' : 'reminders are' }} due
          </router-link>
        </section>
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { Capacitor } from '@capacitor/core';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
  useIonRouter,
} from '@ionic/vue';
import { arrowDownOutline, arrowUpOutline, checkmarkCircleOutline, shieldOutline, walletOutline } from 'ionicons/icons';
import { computed, ref } from 'vue';

import { createAccountsService, formatReconciliationDay, formatTzs, reconciliationDay } from '../services/accounts';
import type { AccountWithBalance } from '../services/accounts';
import { getBackupCheckStatus } from '../services/backupCheckStatus';
import { getBackupSaveStatus } from '../services/backupSaveStatus';
import { createBudgetsService } from '../services/budgets';
import type { CategoryType } from '../services/database/types';
import { localDateString } from '../services/localDate';
import { createRemindersService } from '../services/reminders';
import { createTrackersService } from '../services/trackers';
import AccountIcon from './AccountIcon.vue';
import { requestTransactionEntry } from './transactionShortcut';

const service = createAccountsService();
const budgets = createBudgetsService();
const reminders = createRemindersService();
const debtTracker = createTrackersService('debt');
const router = useIonRouter();
const accounts = ref<AccountWithBalance[]>([]);
const loading = ref(true);
const loadFailed = ref(false);
const budgetAlerts = ref(0);
const dueReminders = ref(0);
const alertsLoading = ref(true);
const alertsFailed = ref(false);
let alertRequest = 0;
const isAndroid = Capacitor.getPlatform() === 'android';
const backupStatus = ref(getBackupCheckStatus());
const backupSaveStatus = ref(getBackupSaveStatus());

const backupDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const backupSavedDate = computed(() => {
  if (!backupSaveStatus.value.lastSavedAt) return null;
  return backupDateFormatter.format(new Date(backupSaveStatus.value.lastSavedAt));
});

const backupCheckedDate = computed(() => {
  if (!backupStatus.value.lastCheckedAt) return null;
  return backupDateFormatter.format(new Date(backupStatus.value.lastCheckedAt));
});

const balanceSummary = computed(() => {
  let total: bigint | null = null;
  let unknown = 0;
  for (const account of accounts.value) {
    if (account.balanceMinor === null) unknown++;
    else total = (total ?? BigInt(0)) + account.balanceMinor;
  }
  return { total, unknown };
});

const checkInSummary = computed(() => {
  const reconciled = accounts.value.filter((account) => account.reconciled_balance_minor !== null).length;
  const target =
    accounts.value.find((account) => account.reconciled_balance_minor === null) ??
    accounts.value.find((account) => reconciliationDay(account) === null) ??
    [...accounts.value].sort((left, right) => {
      const leftDay = reconciliationDay(left) ?? '';
      const rightDay = reconciliationDay(right) ?? '';
      return leftDay.localeCompare(rightDay);
    })[0];
  return { reconciled, target };
});

function reconciliationStatus(account: AccountWithBalance): string {
  if (account.reconciled_balance_minor === null) return 'Not reconciled yet';
  const day = reconciliationDay(account);
  if (day === null) return 'Reconciliation date unavailable';
  return `Last reconciled ${formatReconciliationDay(day)}`;
}

async function loadAccounts() {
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

async function loadAlerts() {
  const request = ++alertRequest;
  alertsLoading.value = true;
  alertsFailed.value = false;
  budgetAlerts.value = 0;
  dueReminders.value = 0;
  const today = localDateString();
  const [limits, schedules, debts] = await Promise.allSettled([
    budgets.list(today.slice(0, 7), today),
    reminders.list(),
    debtTracker.list(),
  ]);
  if (request !== alertRequest) return;
  budgetAlerts.value =
    limits.status === 'fulfilled' ? limits.value.filter((row) => row.status !== 'on-track').length : 0;
  const dueSchedules =
    schedules.status === 'fulfilled'
      ? schedules.value.filter((row) => !row.completed && row.next_on <= today).length
      : 0;
  const dueDebts =
    debts.status === 'fulfilled'
      ? debts.value.filter((row) => row.due_on && row.due_on <= today && row.totalMinor < BigInt(row.target_minor ?? 0))
          .length
      : 0;
  dueReminders.value = dueSchedules + dueDebts;
  alertsFailed.value = limits.status === 'rejected' || schedules.status === 'rejected' || debts.status === 'rejected';
  alertsLoading.value = false;
}

onIonViewWillEnter(() => {
  void loadAccounts();
  void loadAlerts();
  backupStatus.value = getBackupCheckStatus();
  if (isAndroid) backupSaveStatus.value = getBackupSaveStatus();
});

function openEntry(type: CategoryType) {
  requestTransactionEntry(type);
  router.push('/transactions');
}
</script>

<style scoped>
.dashboard-content {
  --background: var(--ledger-canvas);
  --color: var(--ledger-ink);
}

.dashboard {
  box-sizing: border-box;
  display: grid;
  gap: 24px;
  margin: 0 auto;
  max-width: var(--ledger-content-width);
  padding: 18px 16px 28px;
}

h2,
p {
  margin: 0;
}

.balance-hero {
  background: radial-gradient(ellipse at 100% 0%, #2b6852, #10362e 74%);
  border: 1px solid #45846b88;
  border-radius: 28px;
  box-shadow: 0 14px 28px -16px #103e30a6;
  color: #fbfff7;
  display: grid;
  gap: 8px;
  isolation: isolate;
  overflow: hidden;
  padding: clamp(22px, 6vw, 36px);
  position: relative;
}

.balance-hero::before {
  aspect-ratio: 1;
  background: repeating-radial-gradient(circle, transparent 0 23px, #cce8bb20 24px 25px);
  border-radius: 50%;
  content: '';
  inset: -86px -90px auto auto;
  pointer-events: none;
  position: absolute;
  width: 276px;
  z-index: -1;
}

.hero-icon {
  background: #e0f7cc1c;
  border: 1px solid #e0f7cc33;
  color: #def6ce;
  margin-bottom: 8px;
}

.balance-hero h2,
.balance-note {
  color: #c7e5d2;
  font-size: var(--ledger-text-small);
  line-height: 1.4;
}

.balance-hero h2 {
  font-weight: 650;
}

.balance-total {
  font-size: clamp(1.5rem, 1.25rem + 1.5vw, 1.875rem);
  letter-spacing: -0.035em;
  line-height: 1.2;
}

.quick-actions {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: -8px;
}

.quick-actions button {
  align-items: center;
  cursor: pointer;
  display: flex;
  font-family: inherit;
  font-size: 0.875rem;
  font-weight: 650;
  gap: 8px;
  min-height: 64px;
  padding: 8px 10px;
  text-align: start;
}

.quick-actions button:focus-visible {
  outline: 2px solid var(--ledger-accent);
  outline-offset: 2px;
}

.quick-actions button:active {
  background: var(--ledger-tint);
}

.quick-actions .ledger-icon {
  border-radius: 12px;
  height: 34px;
  width: 34px;
}

.section-header {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  justify-content: space-between;
  margin-bottom: 12px;
}

.section-header h2,
.empty-state h2,
.dashboard-alerts h2 {
  font-size: var(--ledger-text-heading);
  font-weight: 700;
}

.section-header a {
  align-items: center;
  color: var(--ledger-accent);
  display: inline-flex;
  font-size: var(--ledger-text-small);
  font-weight: 650;
  min-height: 44px;
}

.account-list {
  display: grid;
  gap: 10px;
  list-style: none;
  margin: 0;
  padding: 0;
}

.account-list li {
  align-items: center;
  display: grid;
  gap: 12px;
  grid-template-columns: auto minmax(0, 1fr);
  min-height: 72px;
  padding: 12px;
}

.account-name {
  display: grid;
  gap: 2px;
}

.account-name span,
.ledger-amount.unknown,
.empty-state p {
  color: var(--ledger-muted);
  font-size: var(--ledger-text-small);
}

.dashboard-alerts {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.balance-check-in {
  align-items: start;
  background: linear-gradient(135deg, var(--ledger-surface) 52%, var(--ledger-tint));
  display: grid;
  gap: 12px;
  grid-template-columns: auto minmax(0, 1fr);
  padding: 18px;
}

.balance-check-in-copy {
  display: grid;
  gap: 4px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.balance-check-in h2 {
  font-size: var(--ledger-text-heading);
  font-weight: 700;
}

.balance-check-in p {
  color: var(--ledger-muted);
  font-size: var(--ledger-text-small);
  line-height: 1.45;
}

.balance-check-in-action {
  align-items: center;
  background: var(--ledger-accent);
  border-radius: 12px;
  color: var(--ion-color-primary-contrast);
  display: inline-flex;
  font-size: var(--ledger-text-small);
  font-weight: 650;
  grid-column: 1 / -1;
  justify-content: center;
  min-height: 44px;
  overflow-wrap: anywhere;
  padding: 0 14px;
  text-align: center;
  text-decoration: none;
}

.balance-check-in-action:focus-visible {
  outline: 2px solid var(--ledger-accent);
  outline-offset: 2px;
}

.backup-safety {
  align-items: start;
  background: linear-gradient(135deg, var(--ledger-surface) 52%, var(--ledger-tint));
  display: grid;
  gap: 12px;
  grid-template-columns: auto minmax(0, 1fr);
  padding: 18px;
}

.backup-safety-copy {
  display: grid;
  gap: 4px;
}

.backup-safety h2 {
  font-size: var(--ledger-text-heading);
  font-weight: 700;
}

.backup-safety p {
  color: var(--ledger-muted);
  font-size: var(--ledger-text-small);
  line-height: 1.45;
}

.backup-safety .backup-safety-reminder {
  color: var(--ledger-ink);
  font-weight: 600;
}

.backup-safety-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  grid-column: 1 / -1;
}

.backup-safety-actions a {
  align-items: center;
  border-radius: 12px;
  display: inline-flex;
  font-size: var(--ledger-text-small);
  font-weight: 650;
  justify-content: center;
  min-height: 44px;
  padding: 0 14px;
  text-align: center;
  text-decoration: none;
}

.backup-safety-actions a:focus-visible {
  outline: 2px solid var(--ledger-accent);
  outline-offset: 2px;
}

.backup-safety-primary {
  background: var(--ledger-accent);
  color: var(--ion-color-primary-contrast);
}

.backup-safety-secondary {
  border: 1px solid var(--ledger-accent);
  color: var(--ledger-accent);
}

.dashboard-alerts a {
  color: var(--ledger-accent);
  font-weight: 650;
}

.empty-state,
.message {
  align-items: start;
  display: grid;
  gap: 12px;
  justify-items: start;
  padding: 24px;
}

.empty-state p {
  line-height: 1.5;
}

@media (min-width: 680px) {
  .account-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 350px) {
  .quick-actions button {
    font-size: var(--ledger-text-small);
    gap: 6px;
    padding-inline: 8px;
  }

  .quick-actions .ledger-icon {
    height: 28px;
    width: 28px;
  }

  .section-header {
    column-gap: 8px;
  }
}
</style>
