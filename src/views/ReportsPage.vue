<template>
  <feature-frame title="Reports">
    <section class="panel fields">
      <label for="report-period">Period</label>
      <select id="report-period" v-model="period">
        <option value="daily">Daily</option>
        <option value="weekly">Weekly</option>
        <option value="monthly">Monthly</option>
      </select>
      <label for="report-date">Date in period</label>
      <input id="report-date" v-model="date" type="date" :max="today" />
    </section>
    <p v-if="loading" role="status">Loading report…</p>
    <p v-else-if="error" class="error" role="alert">{{ error }}</p>
    <template v-else-if="report">
      <section class="panel">
        <h2>Income and expenses</h2>
        <p class="muted">{{ report.range.from }} to {{ report.range.through }}</p>
        <dl class="summary">
          <div>
            <dt>Income</dt>
            <dd>{{ formatTzs(report.totals.income) }}</dd>
          </div>
          <div>
            <dt>Expenses</dt>
            <dd>{{ formatTzs(report.totals.expenses) }}</dd>
          </div>
          <div>
            <dt>Net</dt>
            <dd>{{ formatTzs(report.totals.income - report.totals.expenses) }}</dd>
          </div>
          <div>
            <dt>Previous period net</dt>
            <dd>{{ formatTzs(report.previous.income - report.previous.expenses) }}</dd>
          </div>
        </dl>
      </section>
      <section class="panel">
        <h2>Expenses by category</h2>
        <p v-if="!report.categories.length">No expenses in this period.</p>
        <ul v-else class="record-list">
          <li v-for="category in report.categories" :key="category.id ?? 'none'">
            <div class="row">
              <span>{{ category.name }}</span><strong>{{ formatTzs(category.amount) }}</strong>
            </div>
            <progress
              :value="ratioPercent(category.amount, report.totals.expenses)"
              max="100"
              :aria-label="`${category.name} share of expenses`"
            />
          </li>
        </ul>
        <p v-if="report.betting > 0">Betting expenditure {{ formatTzs(report.betting) }}</p>
      </section>
      <section class="panel">
        <h2>Six month trend</h2>
        <ul class="record-list">
          <li v-for="month in report.trends" :key="month.month">
            <strong>{{ month.month }}</strong>
            <div class="row">
              <span>Income</span><span>{{ formatTzs(month.income) }}</span>
            </div>
            <progress :value="ratioPercent(month.income, maxTrend)" max="100" :aria-label="`${month.month} income`" />
            <div class="row">
              <span>Expenses</span><span>{{ formatTzs(month.expenses) }}</span>
            </div>
            <progress
              class="expense-bar"
              :value="ratioPercent(month.expenses, maxTrend)"
              max="100"
              :aria-label="`${month.month} expenses`"
            />
          </li>
        </ul>
      </section>
      <section class="panel">
        <h2>Current account balances</h2>
        <p v-if="!accounts.length">No accounts yet.</p>
        <template v-else>
          <p>
            {{ unknown ? 'Known balances' : 'Total balance' }} <strong>{{ formatTzs(combined) }}</strong>
          </p>
          <ul class="record-list">
            <li v-for="account in accounts" :key="account.id" class="row">
              <span>{{ account.name }}</span><strong>{{ formatTzs(account.balanceMinor) }}</strong>
            </li>
          </ul>
        </template>
      </section>
      <section class="panel">
        <h2>Current savings and debts</h2>
        <dl class="summary">
          <div>
            <dt>Tracked savings</dt>
            <dd>{{ formatTzs(trackedSavings) }}</dd>
          </div>
          <div>
            <dt>You owe</dt>
            <dd>{{ formatTzs(payable) }}</dd>
          </div>
          <div>
            <dt>Owed to you</dt>
            <dd>{{ formatTzs(receivable) }}</dd>
          </div>
        </dl>
        <div class="actions">
          <ion-button fill="clear" router-link="/more/savings">Savings goals</ion-button>
          <ion-button fill="clear" router-link="/more/debts">Debt details</ion-button>
        </div>
      </section>
    </template>
  </feature-frame>
</template>

<script setup lang="ts">
import { IonButton, onIonViewWillEnter } from '@ionic/vue';
import { computed, ref, watch } from 'vue';

import { createAccountsService, formatTzs } from '../services/accounts';
import type { AccountWithBalance } from '../services/accounts';
import { localDateString } from '../services/localDate';
import { loadReport, ratioPercent } from '../services/reports';
import type { LedgerReport, ReportPeriod } from '../services/reports';
import { createTrackersService } from '../services/trackers';
import type { TrackerSummary } from '../services/trackers';
import FeatureFrame from './FeatureFrame.vue';

const accountService = createAccountsService();
const savingsService = createTrackersService('savings');
const debtService = createTrackersService('debt');
const zero = BigInt(0);
const today = ref(localDateString());
const date = ref(today.value);
const period = ref<ReportPeriod>('weekly');
const report = ref<LedgerReport | null>(null);
const accounts = ref<AccountWithBalance[]>([]);
const savings = ref<TrackerSummary[]>([]);
const debts = ref<TrackerSummary[]>([]);
const loading = ref(true);
const error = ref('');
let loadSequence = 0;

const maxTrend = computed(() =>
  (report.value?.trends ?? []).reduce((max, month) => {
    const highest = month.income > month.expenses ? month.income : month.expenses;
    return highest > max ? highest : max;
  }, zero),
);
const unknown = computed(() => accounts.value.some((row) => row.balanceMinor === null));
const combined = computed(() =>
  accounts.value.reduce<bigint | null>(
    (sum, row) => (row.balanceMinor === null ? sum : (sum ?? zero) + row.balanceMinor),
    null,
  ),
);
const trackedSavings = computed(() => savings.value.reduce((sum, row) => sum + row.totalMinor, zero));
const outstanding = (direction: 'payable' | 'receivable') =>
  debts.value
    .filter((row) => row.direction === direction)
    .reduce((sum, row) => sum + BigInt(row.target_minor ?? 0) - row.totalMinor, zero);
const payable = computed(() => outstanding('payable'));
const receivable = computed(() => outstanding('receivable'));

async function load() {
  const sequence = ++loadSequence;
  loading.value = true;
  error.value = '';
  today.value = localDateString();
  try {
    if (!date.value || date.value > today.value) {
      error.value = 'Choose today or an earlier date.';
      return;
    }
    const result = await Promise.all([
      loadReport(period.value, date.value, today.value),
      accountService.listWithBalances(),
      savingsService.list(),
      debtService.list(),
    ]);
    if (sequence === loadSequence) [report.value, accounts.value, savings.value, debts.value] = result;
  } catch {
    if (sequence === loadSequence) error.value = 'Could not load this report.';
  } finally {
    if (sequence === loadSequence) loading.value = false;
  }
}

onIonViewWillEnter(load);
watch([period, date], load);
</script>

<style scoped>
.summary {
  display: grid;
  gap: 12px;
}
.summary div,
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  justify-content: space-between;
}
dd {
  font-weight: 700;
  margin: 0;
}
.expense-bar {
  accent-color: var(--ledger-error);
}
</style>
