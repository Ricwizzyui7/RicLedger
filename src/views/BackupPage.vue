<template>
  <feature-frame title="Backup and restore">
    <form class="panel fields" @submit.prevent="exportFile">
      <h2>Save an encrypted backup</h2>
      <p class="muted">Keep the passphrase somewhere safe. You’ll need it to open the file.</p>
      <label for="backup-passphrase">Backup passphrase (at least 12 characters)</label>
      <input id="backup-passphrase" v-model="secret" type="password" minlength="12" required />
      <label for="backup-confirm">Repeat backup passphrase</label>
      <input id="backup-confirm" v-model="confirmation" type="password" minlength="12" required />
      <ion-button type="submit" :disabled="busy">Save backup file</ion-button>
    </form>
    <form class="panel fields" @submit.prevent="restoreFile">
      <h2>Restore from a backup</h2>
      <p class="muted">Restore is available on an empty ledger. Existing records are protected.</p>
      <label for="backup-file">Backup file</label>
      <input id="backup-file" type="file" accept=".json,application/json" required @change="selectFile" />
      <label for="backup-restore-passphrase">Restore passphrase</label>
      <input id="backup-restore-passphrase" v-model="restoreSecret" type="password" required />
      <ion-button type="submit" :disabled="busy || !file">Review backup</ion-button>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="status" role="status">{{ status }}</p>
  </feature-frame>
</template>

<script setup lang="ts">
import { IonButton } from '@ionic/vue';
import { ref } from 'vue';

import { BACKUP_SIZE_LIMIT, createBackup, prepareBackup, restoreBackup, saveBackupFile } from '../services/backup';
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

function selectFile(event: Event) {
  if (event.target instanceof HTMLInputElement) file.value = event.target.files?.[0] ?? null;
}

async function run(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  status.value = '';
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
    status.value = saved ? 'Backup file saved.' : 'Backup canceled.';
  });
}

async function restoreFile() {
  const selected = file.value;
  if (!selected) return;
  await run(async () => {
    if (selected.size > BACKUP_SIZE_LIMIT) throw new BackupDataError('This backup file is too large.');
    const backup = await prepareBackup(await selected.text(), restoreSecret.value);
    const summary = `The backup has ${backup.accounts} accounts, ${backup.transactions} transactions and ${backup.transfers} transfers. It will replace the default categories on this empty ledger.`;
    if (!(await confirmAction('Restore this backup?', summary, 'Restore'))) return;
    await restoreBackup(backup);
    status.value = 'Backup restored.';
  });
}
</script>
