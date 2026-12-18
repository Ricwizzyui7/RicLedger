<template>
  <feature-frame title="Salary allocation">
    <section class="panel fields">
      <label for="salary-month">Month</label>
      <input id="salary-month" v-model="month" type="month" :disabled="busy" />
      <p class="muted">This plan does not change account balances. Record account transfers separately.</p>
    </section>

    <p v-if="loading" role="status">Loading salary plan…</p>
    <template v-else>
      <form class="panel fields" @submit.prevent="savePlan">
        <h2>Monthly salary</h2>
        <label for="salary-amount">Salary amount (whole TZS)</label>
        <input id="salary-amount" v-model="salary" inputmode="numeric" :disabled="busy" required />
        <ion-button type="submit" :disabled="busy || !month">Save salary plan</ion-button>
      </form>

      <section v-if="plan" class="panel" aria-label="Allocation summary">
        <h2>Allocation summary</h2>
        <p>Salary: {{ formatTzs(plan.salary_minor) }}</p>
        <p>Allocated: {{ formatTzs(plan.allocatedMinor) }}</p>
        <p>Remaining to allocate: {{ formatTzs(plan.remainingMinor) }}</p>
      </section>

      <form v-if="plan && accounts.length" class="panel fields" @submit.prevent="saveAllocation">
        <h2>Allocate to account</h2>
        <label for="salary-account">Account</label>
        <select id="salary-account" v-model="accountId" :disabled="busy" required>
          <option :value="null" disabled>Choose an account</option>
          <option v-for="account in accounts" :key="account.id" :value="account.id">{{ account.name }}</option>
        </select>
        <label for="allocation-amount">Planned amount (whole TZS)</label>
        <input id="allocation-amount" v-model="allocationAmount" inputmode="numeric" :disabled="busy" required />
        <ion-button type="submit" :disabled="busy">Save allocation</ion-button>
      </form>
      <p v-else-if="plan">Add an account before assigning a planned amount.</p>

      <section v-if="plan" aria-labelledby="salary-allocations-title">
        <h2 id="salary-allocations-title">Account allocations</h2>
        <p v-if="!plan.allocations.length">No account allocations for this month.</p>
        <div v-else class="records">
          <article v-for="allocation in plan.allocations" :key="allocation.id" class="panel">
            <h3>{{ allocation.account_name }}</h3>
            <p>{{ formatTzs(allocation.amount_minor) }} planned</p>
            <div class="actions">
              <ion-button fill="clear" size="small" :disabled="busy" @click="editAllocation(allocation)"
                >Edit</ion-button
              >
              <ion-button
                fill="clear"
                size="small"
                color="danger"
                :disabled="busy"
                @click="removeAllocation(allocation.account_id)"
              >
                Remove
              </ion-button>
            </div>
          </article>
        </div>
        <ion-button fill="clear" color="danger" :disabled="busy" @click="removePlan">Remove monthly plan</ion-button>
      </section>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="status" role="status">{{ status }}</p>
  </feature-frame>
</template>

<script setup lang="ts">
import { IonButton, onIonViewWillEnter } from '@ionic/vue';
import { ref, watch } from 'vue';

import { createAccountsService, formatTzs } from '../services/accounts';
import type { Account } from '../services/database/types';
import type { SalaryAllocation } from '../services/database/repositories/salaryPlans';
import { LedgerInputError } from '../services/ledgerValidation';
import { localDateString } from '../services/localDate';
import { createSalaryPlansService } from '../services/salaryPlans';
import type { SalaryPlanSummary } from '../services/salaryPlans';
import { confirmAction } from './confirmAction';
import FeatureFrame from './FeatureFrame.vue';

const service = createSalaryPlansService();
const accountsService = createAccountsService();
const month = ref(localDateString().slice(0, 7));
const salary = ref('');
const accountId = ref<number | null>(null);
const allocationAmount = ref('');
const accounts = ref<Account[]>([]);
const plan = ref<SalaryPlanSummary | null>(null);
const loading = ref(true);
const busy = ref(false);
const error = ref('');
const status = ref('');

async function load() {
  const selected = month.value;
  loading.value = true;
  error.value = '';
  try {
    const [summary, accountRows] = await Promise.all([
      selected ? service.get(selected) : Promise.resolve(null),
      accountsService.list(),
    ]);
    if (selected !== month.value) return;
    plan.value = summary;
    salary.value = summary ? String(summary.salary_minor / 100) : '';
    accounts.value = accountRows;
    accountId.value = null;
    allocationAmount.value = '';
  } catch {
    error.value = 'Could not load the salary plan.';
  } finally {
    if (selected === month.value) loading.value = false;
  }
}

onIonViewWillEnter(load);
watch(month, () => {
  status.value = '';
  void load();
});

async function savePlan() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  status.value = '';
  try {
    await service.savePlan(month.value, salary.value);
    await load();
    status.value = 'Salary plan saved.';
  } catch (cause) {
    error.value = cause instanceof LedgerInputError ? cause.message : 'Could not save the salary plan.';
  } finally {
    busy.value = false;
  }
}

async function saveAllocation() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  status.value = '';
  try {
    await service.saveAllocation(month.value, accountId.value, allocationAmount.value);
    await load();
    status.value = 'Allocation saved.';
  } catch (cause) {
    error.value = cause instanceof LedgerInputError ? cause.message : 'Could not save the allocation.';
  } finally {
    busy.value = false;
  }
}

function editAllocation(allocation: SalaryAllocation) {
  accountId.value = allocation.account_id;
  allocationAmount.value = String(allocation.amount_minor / 100);
  document.getElementById('allocation-amount')?.focus();
}

async function removeAllocation(id: number) {
  if (busy.value) return;
  if (!(await confirmAction('Remove allocation?', 'This does not change account balances.', 'Remove'))) return;
  busy.value = true;
  error.value = '';
  status.value = '';
  try {
    await service.removeAllocation(month.value, id);
    await load();
    status.value = 'Allocation removed.';
  } catch {
    error.value = 'Could not remove the allocation.';
  } finally {
    busy.value = false;
  }
}

async function removePlan() {
  if (busy.value) return;
  if (!(await confirmAction('Remove salary plan?', 'This removes its planned allocations for this month.', 'Remove')))
    return;
  busy.value = true;
  error.value = '';
  status.value = '';
  try {
    await service.removePlan(month.value);
    await load();
    status.value = 'Salary plan removed.';
  } catch {
    error.value = 'Could not remove the salary plan.';
  } finally {
    busy.value = false;
  }
}
</script>
