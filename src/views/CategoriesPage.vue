<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title role="heading" aria-level="1">Categories</ion-title>
        <ion-buttons slot="end">
          <ion-button :disabled="loading || formOpen" @click="startCreate">Add category</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="finance-content">
      <div class="categories">
        <form v-if="formOpen" class="category-form ledger-card" novalidate @submit.prevent="saveCategory">
          <h2>{{ editing ? 'Rename category' : 'Add category' }}</h2>
          <label for="category-name">Category name</label>
          <input
            id="category-name"
            ref="nameInput"
            v-model="name"
            :maxlength="CATEGORY_NAME_MAX_LENGTH"
            :disabled="saving"
            :aria-describedby="formError ? 'category-error' : undefined"
            :aria-invalid="!!formError"
            autocomplete="off"
            required
          />

          <template v-if="!editing">
            <label for="category-type">Type</label>
            <select id="category-type" v-model="type" :disabled="saving">
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </template>

          <p v-if="formError" id="category-error" role="alert">{{ formError }}</p>
          <div class="form-actions">
            <ion-button fill="clear" type="button" :disabled="saving" @click="formOpen = false"> Cancel </ion-button>
            <ion-button type="submit" :disabled="saving">Save category</ion-button>
          </div>
        </form>

        <p v-if="loading" role="status">Loading categories…</p>
        <div v-else-if="loadFailed">
          <p role="alert">Could not load categories.</p>
          <ion-button fill="outline" @click="loadCategories">Try again</ion-button>
        </div>
        <template v-else>
          <section v-for="section in sections" :key="section.title" class="category-section">
            <h2>{{ section.title }}</h2>
            <ul v-if="section.items.length" class="ledger-card">
              <li v-for="category in section.items" :key="category.id">
                <span>{{ category.name }}</span>
                <ion-button
                  fill="clear"
                  :disabled="formOpen"
                  :aria-label="`Rename ${category.name}`"
                  @click="startRename(category)"
                >
                  Rename
                </ion-button>
              </li>
            </ul>
            <p v-else>{{ section.emptyMessage }}</p>
          </section>
        </template>
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
} from '@ionic/vue';
import { computed, nextTick, ref } from 'vue';

import { CATEGORY_NAME_MAX_LENGTH, CategoryInputError, createCategoriesService } from '../services/categories';
import type { Category, CategoryType } from '../services/database/types';

const service = createCategoriesService();
const categories = ref<Category[]>([]);
const loading = ref(true);
const loadFailed = ref(false);
const formOpen = ref(false);
const editing = ref<Category | null>(null);
const name = ref('');
const type = ref<CategoryType>('expense');
const saving = ref(false);
const formError = ref('');
const nameInput = ref<HTMLInputElement | null>(null);

const sections = computed(() => {
  const items = categories.value;
  const groups = [
    {
      title: 'Expense categories',
      items: items.filter((category) => category.type === 'expense'),
      emptyMessage: 'No expense categories yet.',
    },
    {
      title: 'Income categories',
      items: items.filter((category) => category.type === 'income'),
      emptyMessage: 'No income categories yet.',
    },
  ];
  const other = items.filter((category) => category.type !== 'expense' && category.type !== 'income');
  if (other.length) groups.push({ title: 'Other categories', items: other, emptyMessage: '' });
  return groups;
});

async function loadCategories() {
  loading.value = true;
  loadFailed.value = false;
  try {
    categories.value = await service.list();
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}

onIonViewWillEnter(loadCategories);

async function openForm() {
  formError.value = '';
  formOpen.value = true;
  await nextTick();
  nameInput.value?.scrollIntoView({ block: 'nearest' });
  nameInput.value?.focus();
}

function startCreate() {
  editing.value = null;
  name.value = '';
  type.value = 'expense';
  void openForm();
}

function startRename(category: Category) {
  editing.value = category;
  name.value = category.name;
  void openForm();
}

async function saveCategory() {
  if (saving.value) return;
  saving.value = true;
  formError.value = '';
  try {
    if (editing.value) await service.rename(editing.value.id, name.value);
    else await service.create({ name: name.value, type: type.value });
    formOpen.value = false;
    await loadCategories();
  } catch (error) {
    formError.value = error instanceof CategoryInputError ? error.message : 'Could not save category.';
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.categories {
  box-sizing: border-box;
  margin: 0 auto;
  max-width: var(--ledger-content-width);
  padding: 18px 16px calc(28px + var(--ion-safe-area-bottom, 0px));
}

.category-section + .category-section,
.category-form + .category-section {
  margin-top: 24px;
}

h2 {
  font-size: var(--ledger-text-heading);
  font-weight: 700;
  margin: 0 0 12px;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0 16px;
}

li {
  align-items: center;
  display: flex;
  gap: 8px;
  justify-content: space-between;
  min-height: 52px;
}

li + li {
  border-top: 1px solid var(--ledger-line);
}

li span {
  min-width: 0;
  overflow-wrap: anywhere;
}

li ion-button {
  flex-shrink: 0;
}

.category-form {
  display: grid;
  gap: 8px;
  margin-bottom: 24px;
  padding: 16px;
}

.category-form input,
.category-form select {
  background: var(--ledger-canvas);
  border: 1px solid var(--ledger-line);
  border-radius: 12px;
  color: var(--ledger-ink);
  font: inherit;
  min-height: 44px;
  min-width: 0;
  padding: 8px 12px;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
}

#category-error {
  color: var(--ledger-error);
  margin: 0;
}
</style>
