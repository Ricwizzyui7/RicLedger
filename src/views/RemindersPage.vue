<template>
  <feature-frame title="Reminders">
    <div v-if="!editor">
      <ion-button @click="edit(null)">Add reminder</ion-button>
    </div>
    <form v-if="editor" class="panel fields" @submit.prevent="save">
      <h2>{{ editor.id === null ? 'New reminder' : 'Edit reminder' }}</h2>
      <label for="reminder-title">Title</label>
      <input id="reminder-title" v-model="editor.title" maxlength="80" placeholder="e.g. Monthly salary" required />
      <label for="reminder-kind">Type</label>
      <select id="reminder-kind" v-model="editor.kind">
        <option value="income">Income</option>
        <option value="expense">Expense</option>
      </select>
      <label for="reminder-date">Next date</label>
      <input id="reminder-date" v-model="editor.nextOn" type="date" required />
      <label for="reminder-frequency">Repeat</label>
      <select id="reminder-frequency" v-model="editor.frequency">
        <option value="once">Once</option>
        <option value="weekly">Weekly</option>
        <option value="monthly">Monthly</option>
      </select>
      <label for="reminder-amount">Amount (TZS, optional)</label>
      <input id="reminder-amount" v-model="editor.amountTzs" inputmode="numeric" />
      <div class="actions">
        <ion-button type="submit" :disabled="busy">Save reminder</ion-button>
        <ion-button type="button" fill="clear" :disabled="busy" @click="editor = null">Cancel</ion-button>
      </div>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="loading" role="status">Loading reminders…</p>
    <div v-else-if="loadFailed" class="panel fields">
      <p role="alert">Could not load reminders.</p>
      <ion-button fill="outline" @click="load">Try again</ion-button>
    </div>
    <template v-else>
      <p v-if="!reminders.length && !dueDebts.length">
        Set a reminder for salary or bills. Debt due dates appear here when a balance is outstanding.
      </p>
      <section v-if="dueDebts.length" class="panel">
        <h2>Debt reminders</h2>
        <ul class="record-list">
          <li v-for="debt in dueDebts" :key="debt.id">
            <strong>{{ debt.name }}</strong>
            <p>
              {{ debt.direction === 'payable' ? 'You owe' : 'Owed to you' }}
              {{ formatTzs(BigInt(debt.target_minor ?? 0) - debt.totalMinor) }} · Due {{ debt.due_on }}
            </p>
          </li>
        </ul>
        <ion-button fill="clear" router-link="/more/debts">Review debts</ion-button>
      </section>
      <section v-if="reminders.length" class="records" aria-labelledby="schedules-title">
        <h2 id="schedules-title">Your reminders</h2>
        <article v-for="reminder in reminders" :key="reminder.id" class="panel">
          <h3>{{ reminder.title }}</h3>
          <p>
            {{ reminder.kind === 'income' ? 'Income' : 'Expense' }} · {{ reminder.frequency }}
            <template v-if="reminder.amount_minor !== null"> · {{ formatTzs(reminder.amount_minor) }}</template>
          </p>
          <p v-if="reminder.completed">Completed</p>
          <p v-else :class="{ error: reminder.next_on <= today }">
            {{ reminder.next_on <= today ? 'Due' : 'Next' }} {{ reminder.next_on }}
          </p>
          <div class="actions">
            <template v-if="!reminder.completed && reminder.next_on <= today">
              <ion-button size="small" :disabled="busy" @click="record(reminder)">
                Record {{ reminder.kind }}
              </ion-button>
              <ion-button size="small" fill="outline" :disabled="busy" @click="complete(reminder.id)">
                Mark done
              </ion-button>
            </template>
            <ion-button size="small" fill="clear" :disabled="busy" @click="edit(reminder)">Edit</ion-button>
            <ion-button size="small" fill="clear" color="danger" :disabled="busy" @click="remove(reminder.id)"
              >Remove</ion-button
            >
          </div>
        </article>
      </section>
    </template>
  </feature-frame>
</template>

<script setup lang="ts">
import { IonButton, onIonViewWillEnter, useIonRouter } from '@ionic/vue';
import { computed, ref } from 'vue';

import { formatTzs } from '../services/accounts';
import type { Reminder } from '../services/database/repositories/reminders';
import { LedgerInputError } from '../services/ledgerValidation';
import { localDateString } from '../services/localDate';
import { createRemindersService } from '../services/reminders';
import type { ReminderInput } from '../services/reminders';
import { createTrackersService } from '../services/trackers';
import type { TrackerSummary } from '../services/trackers';
import { confirmAction } from './confirmAction';
import FeatureFrame from './FeatureFrame.vue';
import { requestTransactionEntry } from './transactionShortcut';

const service = createRemindersService();
const debtService = createTrackersService('debt');
const router = useIonRouter();
const today = ref(localDateString());
const reminders = ref<Reminder[]>([]);
const debts = ref<TrackerSummary[]>([]);
const editor = ref<(ReminderInput & { id: number | null }) | null>(null);
const loading = ref(true);
const loadFailed = ref(false);
const error = ref('');
const busy = ref(false);
let latestLoad = 0;
const dueDebts = computed(() =>
  debts.value.filter(
    (debt) => debt.due_on && debt.due_on <= today.value && debt.totalMinor < BigInt(debt.target_minor ?? 0),
  ),
);

async function load() {
  const request = ++latestLoad;
  loading.value = true;
  loadFailed.value = false;
  error.value = '';
  today.value = localDateString();
  try {
    const [schedules, debtRows] = await Promise.all([service.list(), debtService.list()]);
    if (request !== latestLoad) return;
    reminders.value = schedules;
    debts.value = debtRows;
  } catch {
    if (request === latestLoad) loadFailed.value = true;
  } finally {
    if (request === latestLoad) loading.value = false;
  }
}

onIonViewWillEnter(load);

function edit(reminder: Reminder | null) {
  error.value = '';
  editor.value = {
    id: reminder?.id ?? null,
    title: reminder?.title ?? '',
    kind: reminder?.kind ?? 'expense',
    frequency: reminder?.frequency ?? 'once',
    nextOn: reminder?.next_on ?? localDateString(),
    amountTzs: reminder?.amount_minor ? String(reminder.amount_minor / 100) : '',
  };
}

function record(reminder: Reminder) {
  requestTransactionEntry(reminder.kind, {
    amountTzs: reminder.amount_minor ? String(reminder.amount_minor / 100) : '',
    note: reminder.title,
  });
  router.push('/transactions');
}

async function change(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await action();
    await load();
  } catch (cause) {
    error.value = cause instanceof LedgerInputError ? cause.message : 'Could not save change.';
  } finally {
    busy.value = false;
  }
}

async function save() {
  const details = editor.value;
  if (!details) return;
  await change(async () => {
    await service.save(details.id, details);
    editor.value = null;
  });
}

async function complete(id: number) {
  await change(() => service.complete(id));
}

async function remove(id: number) {
  await change(async () => {
    if (await confirmAction('Remove reminder?', 'This removes the selected schedule.', 'Remove')) {
      await service.remove(id);
    }
  });
}
</script>
