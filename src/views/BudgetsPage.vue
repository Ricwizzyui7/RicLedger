<template>
  <feature-frame title="Budgets">
    <section class="panel fields">
      <label for="budget-month">Month</label>
      <input id="budget-month" v-model="month" type="month" />
    </section>
    <form class="panel fields" @submit.prevent="saveBudget">
      <h2>Set a spending limit</h2>
      <label for="budget-category">Budget</label>
      <select id="budget-category" v-model="categoryId" :disabled="loading || loadFailed">
        <option :value="null">All expenses</option>
        <option v-for="category in categories" :key="category.id" :value="category.id">
          {{ category.name }}
        </option>
      </select>
      <label for="budget-limit">Limit (whole TZS)</label>
      <input id="budget-limit" v-model="limit" inputmode="numeric" required />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="saved" role="status">{{ saved }}</p>
      <ion-button type="submit" :disabled="busy || loading || loadFailed || !month">Save limit</ion-button>
    </form>
    <section aria-labelledby="budget-progress">
      <h2 id="budget-progress">Spending progress</h2>
      <p v-if="loading" role="status">Loading budgets…</p>
      <div v-else-if="loadFailed" class="panel fields">
        <p role="alert">Could not load budgets for this month.</p>
        <ion-button fill="outline" @click="load">Try again</ion-button>
      </div>
      <p v-else-if="!budgets.length">No limits for this month.</p>
      <div v-else class="records">
        <article v-for="budget in budgets" :key="budget.id" class="panel">
          <h3>{{ budget.category_name ?? 'All expenses' }}</h3>
          <p>{{ formatTzs(budget.spentMinor) }} spent of {{ formatTzs(budget.limit_minor) }}</p>
          <progress
            :value="budget.percent"
            max="100"
            :aria-label="`${budget.category_name ?? 'Overall'} spending progress`"
          />
          <p v-if="budget.remainingMinor < 0" class="error">Over limit by {{ formatTzs(-budget.remainingMinor) }}</p>
          <p v-else-if="budget.status === 'at-limit'" class="error">Limit reached</p>
          <p v-else>
            {{ formatTzs(budget.remainingMinor) }} left
            <span v-if="budget.status === 'near-limit'" class="error"> · Near limit</span>
          </p>
          <div class="actions">
            <ion-button fill="clear" size="small" @click="edit(budget)">Edit limit</ion-button>
            <ion-button fill="clear" size="small" color="danger" :disabled="busy" @click="remove(budget.id)">
              Remove limit
            </ion-button>
          </div>
        </article>
      </div>
    </section>
  </feature-frame>
</template>

<script setup lang="ts">
import { IonButton, onIonViewWillEnter } from '@ionic/vue';
import { ref, watch } from 'vue';

import { formatTzs } from '../services/accounts';
import { createBudgetsService } from '../services/budgets';
import type { BudgetProgress } from '../services/budgets';
import { createCategoriesService } from '../services/categories';
import type { Category } from '../services/database/types';
import { LedgerInputError } from '../services/ledgerValidation';
import { localDateString } from '../services/localDate';
import { confirmAction } from './confirmAction';
import FeatureFrame from './FeatureFrame.vue';

const service = createBudgetsService();
const categoryService = createCategoriesService();
const month = ref(localDateString().slice(0, 7));
const categoryId = ref<number | null>(null);
const limit = ref('');
const budgets = ref<BudgetProgress[]>([]);
const categories = ref<Category[]>([]);
const error = ref('');
const saved = ref('');
const busy = ref(false);
const loading = ref(true);
const loadFailed = ref(false);
let latestLoad = 0;

async function load() {
  const request = ++latestLoad;
  const selected = month.value;
  loading.value = true;
  loadFailed.value = false;
  error.value = '';
  try {
    const [limits, options] = await Promise.all([
      selected ? service.list(selected) : Promise.resolve([]),
      categoryService.list(),
    ]);
    if (request !== latestLoad) return;
    budgets.value = limits;
    categories.value = options.filter((category) => category.type === 'expense');
  } catch {
    if (request === latestLoad) loadFailed.value = true;
  } finally {
    if (request === latestLoad) loading.value = false;
  }
}

onIonViewWillEnter(load);
watch(month, () => {
  saved.value = '';
  void load();
});

function edit(budget: BudgetProgress) {
  categoryId.value = budget.category_id;
  limit.value = String(budget.limit_minor / 100);
  document.getElementById('budget-limit')?.focus();
}

async function saveBudget() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  saved.value = '';
  try {
    await service.save(month.value, categoryId.value, limit.value);
    limit.value = '';
    saved.value = 'Limit saved.';
    await load();
  } catch (cause) {
    error.value = cause instanceof LedgerInputError ? cause.message : 'Could not save the limit.';
  } finally {
    busy.value = false;
  }
}

async function remove(id: number) {
  if (busy.value) return;
  busy.value = true;
  try {
    if (!(await confirmAction('Remove budget limit?', 'The spending history will remain available.', 'Remove'))) return;
    await service.remove(id);
    saved.value = 'Limit removed.';
    await load();
  } catch {
    error.value = 'Could not remove the limit.';
  } finally {
    busy.value = false;
  }
}
</script>
