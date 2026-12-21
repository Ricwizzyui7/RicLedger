<template>
  <feature-frame title="Backup and restore">
    <form ref="saveForm" class="panel fields" @submit.prevent="exportFile">
      <h2>Save an encrypted backup</h2>
      <p class="muted">Keep the passphrase somewhere safe. You’ll need it to open the file.</p>
      <label for="backup-passphrase">Backup passphrase (at least 12 characters)</label>
      <input id="backup-passphrase" v-model="secret" type="password" minlength="12" required />
      <label for="backup-confirm">Repeat backup passphrase</label>
      <input id="backup-confirm" v-model="confirmation" type="password" minlength="12" required />
      <ion-button type="submit" :disabled="busy">Save backup file</ion-button>
    </form>
    <form ref="checkForm" class="panel fields" @submit.prevent="checkFile">
      <h2>Check or restore a backup</h2>
      <p class="muted">Checking opens the file without changing your ledger. Restoring requires an empty ledger.</p>
      <label for="backup-file">Backup file</label>
      <input id="backup-file" type="file" accept=".json,application/json" required @change="selectFile" />
      <label for="backup-restore-passphrase">Backup file passphrase</label>
      <input id="backup-restore-passphrase" v-model="restoreSecret" type="password" required />
      <div class="backup-actions">
        <ion-button type="submit" :disabled="busy || !file || !restoreSecret">Check backup file</ion-button>
        <ion-button type="button" fill="outline" :disabled="busy || !file || !restoreSecret" @click="restoreFile">
          Review for restore
        </ion-button>
      </div>
    </form>
    <section v-if="checkedBackup" class="panel backup-check-result" role="status" aria-labelledby="backup-check-title">
      <h2 id="backup-check-title">Backup file checked.</h2>
      <p>Readable RicLedger backup (ledger version {{ checkedBackup.schemaVersion }}).</p>
      <p>
        {{ checkedBackup.accounts }} {{ checkedBackup.accounts === 1 ? 'account' : 'accounts' }},
        {{ checkedBackup.transactions }} {{ checkedBackup.transactions === 1 ? 'transaction' : 'transactions' }} and
        {{ checkedBackup.transfers }} {{ checkedBackup.transfers === 1 ? 'transfer' : 'transfers' }}.
      </p>
      <p>No data was restored.</p>
      <p v-if="checkedBackup.checkedAt">
        Last checked on this device:
        <time :datetime="checkedBackup.checkedAt">{{ formatCheckedDate(checkedBackup.checkedAt) }}</time>.
      </p>
      <p v-else>The check date could not be saved on this device.</p>
    </section>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="status" role="status">{{ status }}</p>
  </feature-frame>
</template>

<script setup lang="ts">
import { Capacitor } from '@capacitor/core';
import { IonButton, onIonViewDidEnter } from '@ionic/vue';
import { nextTick, ref } from 'vue';
import { useRoute } from 'vue-router';

import { BACKUP_SIZE_LIMIT, createBackup, prepareBackup, restoreBackup, saveBackupFile } from '../services/backup';
import { recordBackupCheck } from '../services/backupCheckStatus';
import { BackupDataError } from '../services/database/repositories/backup';
import { confirmAction } from './confirmAction';
import FeatureFrame from './FeatureFrame.vue';

const secret = ref('');
const confirmation = ref('');
const restoreSecret = ref('');
const file = ref<File | null>(null);
const error = ref('');
const status = ref('');
const busy = ref(false);
const checkedBackup = ref<{
  schemaVersion: number;
  accounts: number;
  transactions: number;
  transfers: number;
  checkedAt: string | null;
} | null>(null);
const saveForm = ref<HTMLFormElement | null>(null);
const checkForm = ref<HTMLFormElement | null>(null);
const route = useRoute();

onIonViewDidEnter(() => {
  const target = route.query.action === 'save' ? saveForm : route.query.action === 'check' ? checkForm : null;
  if (target) void nextTick(() => target.value?.scrollIntoView({ block: 'start' }));
});

function formatCheckedDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
}

function selectFile(event: Event) {
  if (event.target instanceof HTMLInputElement) {
    file.value = event.target.files?.[0] ?? null;
    checkedBackup.value = null;
  }
}

async function run(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  status.value = '';
  checkedBackup.value = null;
  try {
    await action();
  } catch (cause) {
    error.value = cause instanceof BackupDataError ? cause.message : 'Could not complete the backup operation.';
  } finally {
    secret.value = '';
    confirmation.value = '';
    restoreSecret.value = '';
    busy.value = false;
  }
}

async function exportFile() {
  await run(async () => {
    if (secret.value !== confirmation.value) throw new BackupDataError('The passphrases do not match.');
    const saved = await saveBackupFile(await createBackup(secret.value));
    status.value = saved
      ? Capacitor.getPlatform() === 'android'
        ? 'Backup file saved. Keep another copy and check the file below.'
        : 'Backup download started. Check that the file was saved.'
      : 'Backup canceled.';
  });
}

async function readSelectedBackup() {
  const selected = file.value;
  if (!selected) throw new BackupDataError('Choose a backup file.');
  if (selected.size > BACKUP_SIZE_LIMIT) throw new BackupDataError('This backup file is too large.');
  return prepareBackup(await selected.text(), restoreSecret.value);
}

async function checkFile() {
  await run(async () => {
    const backup = await readSelectedBackup();
    const now = new Date();
    checkedBackup.value = {
      schemaVersion: backup.schemaVersion,
      accounts: backup.accounts,
      transactions: backup.transactions,
      transfers: backup.transfers,
      checkedAt: recordBackupCheck(now) ? now.toISOString() : null,
    };
  });
}

async function restoreFile() {
  await run(async () => {
    const backup = await readSelectedBackup();
    const summary = `The backup has ${backup.accounts} accounts, ${backup.transactions} transactions and ${backup.transfers} transfers. It will replace the default categories on this empty ledger.`;
    if (!(await confirmAction('Restore this backup?', summary, 'Restore'))) return;
    await restoreBackup(backup);
    status.value = 'Backup restored.';
  });
}
</script>

<style scoped>
.backup-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.backup-check-result {
  display: grid;
  gap: 8px;
}

.backup-check-result h2,
.backup-check-result p {
  margin: 0;
}
</style>
