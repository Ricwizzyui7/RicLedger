<template>
  <feature-frame :title="debt ? 'Debts' : 'Savings'">
    <p class="muted">This tracker is separate from account balances. Record any money movement in Transactions.</p>
    <div v-if="!editor && !entryFor">
      <ion-button @click="startEdit(null)">{{ debt ? 'Add debt' : 'Add savings goal' }}</ion-button>
    </div>
    <form v-if="editor" class="panel fields" @submit.prevent="saveTracker">
      <h2>{{ editor.id === null ? (debt ? 'New debt' : 'New savings goal') : 'Edit details' }}</h2>
      <label for="tracker-name">{{ debt ? 'Person or debt name' : 'Goal name' }}</label>
      <input id="tracker-name" v-model="editor.name" maxlength="80" required />
      <template v-if="debt">
        <label for="tracker-direction">Who owes this balance?</label>
        <select id="tracker-direction" v-model="editor.direction">
          <option value="payable">I owe</option>
          <option value="receivable">Owed to me</option>
        </select>
      </template>
      <label for="tracker-target">{{ debt ? 'Original amount (TZS)' : 'Target amount (TZS, optional)' }}</label>
      <input id="tracker-target" v-model="editor.targetTzs" inputmode="numeric" :required="debt" />
      <template v-if="debt">
        <label for="tracker-due">Due date (optional)</label>
        <input id="tracker-due" v-model="editor.dueOn" type="date" />
      </template>
      <div class="actions">
        <ion-button type="submit" :disabled="busy">Save details</ion-button>
        <ion-button fill="clear" type="button" :disabled="busy" @click="editor = null">Cancel</ion-button>
      </div>
    </form>
    <form v-if="entryFor" class="panel fields" @submit.prevent="saveEntry">
      <h2>{{ debt ? 'Record repayment' : 'Record savings activity' }}</h2>
      <p>{{ entryFor.name }}</p>
      <template v-if="!debt">
        <label for="tracker-action">Activity</label>
        <select id="tracker-action" v-model="withdraw">
          <option :value="false">Contribution</option>
          <option :value="true">Withdrawal</option>
        </select>
      </template>
      <label for="tracker-entry-amount">Amount (whole TZS)</label>
      <input id="tracker-entry-amount" v-model="entry.amountTzs" inputmode="numeric" required />
      <label for="tracker-entry-date">Date</label>
      <input id="tracker-entry-date" v-model="entry.date" type="date" required />
      <label for="tracker-entry-note">Note (optional)</label>
      <textarea id="tracker-entry-note" v-model="entry.note" maxlength="240" rows="2" />
      <div class="actions">
        <ion-button type="submit" :disabled="busy">Save entry</ion-button>
        <ion-button fill="clear" type="button" :disabled="busy" @click="entryFor = null">Cancel</ion-button>
      </div>
    </form>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="loading" role="status">Loading records…</p>
    <div v-else-if="loadFailed" class="panel fields">
      <p role="alert">Could not load {{ debt ? 'debts' : 'savings' }}.</p>
      <ion-button fill="outline" @click="load">Try again</ion-button>
    </div>
    <p v-else-if="!records.length">{{ debt ? 'No debts recorded.' : 'No savings goals yet.' }}</p>
    <div v-else class="records">
      <article v-for="record in records" :key="record.id" class="panel">
        <h2>{{ record.name }}</h2>
        <p v-if="debt">
          {{ record.direction === 'payable' ? 'I owe' : 'Owed to me' }}
          · <strong>{{ formatTzs(outstanding(record)) }} outstanding</strong>
        </p>
        <p v-else>
          <strong>{{ formatTzs(record.totalMinor) }} saved</strong>
        </p>
        <p v-if="record.target_minor !== null" class="muted">
          {{ debt ? 'Original amount' : 'Target' }} {{ formatTzs(record.target_minor) }}
        </p>
        <progress
          v-if="record.target_minor"
          :value="completion(record)"
          max="100"
          :aria-label="debt ? 'Repayment progress' : 'Savings progress'"
        />
        <p v-if="record.due_on && outstanding(record) > 0" :class="{ error: record.due_on < today }">
          {{ record.due_on < today ? 'Overdue since' : 'Due' }} {{ record.due_on }}
        </p>
        <p v-if="debt && outstanding(record) === BigInt(0)">Settled</p>
        <div class="actions">
          <ion-button
            size="small"
            :disabled="busy || !!editor || !!entryFor || (debt && outstanding(record) === BigInt(0))"
            @click="startEntry(record)"
          >
            {{ debt ? 'Record repayment' : 'Record activity' }}
          </ion-button>
          <ion-button size="small" fill="clear" :disabled="busy || !!editor || !!entryFor" @click="startEdit(record)"
            >Edit</ion-button
          >
          <ion-button
            v-if="!record.entries.length"
            size="small"
            fill="clear"
            color="danger"
            :disabled="busy"
            @click="removeTracker(record)"
          >
            Remove
          </ion-button>
        </div>
        <details v-if="record.entries.length">
          <summary>Entry history ({{ record.entries.length }})</summary>
          <ul class="record-list">
            <li v-for="item in record.entries" :key="item.id">
              <p>
                {{ debt ? 'Repayment' : item.delta_minor < 0 ? 'Withdrawal' : 'Contribution' }}
                · {{ formatTzs(Math.abs(item.delta_minor)) }}
              </p>
              <p class="muted">
                {{ item.entry_date }}<template v-if="item.note"> · {{ item.note }}</template>
              </p>
              <ion-button
                size="small"
                fill="clear"
                color="danger"
                :disabled="busy"
                @click="removeEntry(record.id, item.id)"
              >
                Remove entry
              </ion-button>
            </li>
          </ul>
        </details>
      </article>
    </div>
  </feature-frame>
</template>

<script setup lang="ts">
import { IonButton, onIonViewWillEnter } from '@ionic/vue';
import { reactive, ref } from 'vue';

import { formatTzs } from '../services/accounts';
import type { TrackerKind } from '../services/database/repositories/trackers';
import { LedgerInputError } from '../services/ledgerValidation';
import { localDateString } from '../services/localDate';
import { createTrackersService } from '../services/trackers';
import type { TrackerInput, TrackerSummary } from '../services/trackers';
import { confirmAction } from './confirmAction';
import FeatureFrame from './FeatureFrame.vue';

const props = defineProps<{ kind: TrackerKind }>();
const debt = props.kind === 'debt';
const service = createTrackersService(props.kind);
const records = ref<TrackerSummary[]>([]);
const editor = ref<(TrackerInput & { id: number | null }) | null>(null);
const entryFor = ref<TrackerSummary | null>(null);
const today = ref(localDateString());
const entry = reactive({ amountTzs: '', date: '', note: '' });
const withdraw = ref(false);
const error = ref('');
const busy = ref(false);
const loading = ref(true);
const loadFailed = ref(false);
let latestLoad = 0;

function outstanding(row: TrackerSummary) {
  return BigInt(row.target_minor ?? 0) - row.totalMinor;
}

function completion(row: TrackerSummary) {
  if (!row.target_minor) return 0;
  const percent = (row.totalMinor * BigInt(100)) / BigInt(row.target_minor);
  return percent > BigInt(100) ? 100 : Number(percent);
}

async function load() {
  const request = ++latestLoad;
  loading.value = true;
  loadFailed.value = false;
  error.value = '';
  today.value = localDateString();
  try {
    const rows = await service.list();
    if (request !== latestLoad) return;
    records.value = rows;
  } catch {
    if (request === latestLoad) loadFailed.value = true;
  } finally {
    if (request === latestLoad) loading.value = false;
  }
}

onIonViewWillEnter(load);

function startEdit(record: TrackerSummary | null) {
  error.value = '';
  editor.value = {
    id: record?.id ?? null,
    name: record?.name ?? '',
    direction: record?.direction ?? 'payable',
    dueOn: record?.due_on ?? '',
    targetTzs: record?.target_minor ? String(record.target_minor / 100) : '',
  };
}

function startEntry(record: TrackerSummary) {
  error.value = '';
  entryFor.value = record;
  Object.assign(entry, { amountTzs: '', date: localDateString(), note: '' });
  withdraw.value = false;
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

async function saveTracker() {
  const details = editor.value;
  if (!details) return;
  await change(async () => {
    await service.save(details.id, details);
    editor.value = null;
  });
}

async function saveEntry() {
  const record = entryFor.value;
  if (!record) return;
  await change(async () => {
    await service.add(record.id, entry, withdraw.value);
    entryFor.value = null;
  });
}

async function removeTracker(record: TrackerSummary) {
  await change(async () => {
    if (await confirmAction('Remove this tracker?', 'This removes the selected tracker.', 'Remove')) {
      await service.remove(record.id);
    }
  });
}

async function removeEntry(id: number, entryId: number) {
  await change(async () => {
    if (await confirmAction('Remove this entry?', 'The tracker balance will be recalculated.', 'Remove')) {
      await service.removeEntry(id, entryId);
    }
  });
}
</script>
