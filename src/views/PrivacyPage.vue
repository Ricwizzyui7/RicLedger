<template>
  <feature-frame title="Privacy">
    <section class="panel">
      <h2>Amount visibility</h2>
      <ion-toggle :checked="amountsHidden" @ion-change="setAmountsHidden($event.detail.checked)">
        Hide amounts in summaries and history
      </ion-toggle>
    </section>
    <form class="panel fields" @submit.prevent="savePin">
      <h2>{{ hasPin ? 'Change PIN' : 'Set a PIN' }}</h2>
      <p class="muted">A PIN locks the app when it opens or goes into the background.</p>
      <template v-if="hasPin">
        <label for="pin-current">Current PIN</label>
        <input id="pin-current" v-model="current" type="password" inputmode="numeric" maxlength="6" required />
      </template>
      <label for="pin-new">New PIN (six digits)</label>
      <input id="pin-new" v-model="pin" type="password" inputmode="numeric" maxlength="6" required />
      <label for="pin-confirm">Confirm new PIN</label>
      <input id="pin-confirm" v-model="confirmation" type="password" inputmode="numeric" maxlength="6" required />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="status" role="status">{{ status }}</p>
      <div class="actions">
        <ion-button type="submit" :disabled="busy">Save PIN</ion-button>
        <ion-button v-if="hasPin" fill="outline" type="button" :disabled="busy" @click="lockNow">Lock now</ion-button>
        <ion-button v-if="hasPin" fill="clear" type="button" :disabled="busy" @click="clearPin">Remove PIN</ion-button>
      </div>
    </form>
  </feature-frame>
</template>

<script setup lang="ts">
import { IonButton, IonToggle } from '@ionic/vue';
import { ref } from 'vue';

import {
  amountsHidden,
  hasPin,
  lockApp,
  PrivacyInputError,
  removePin,
  setAmountsHidden,
  updatePin,
} from '../services/privacy';
import { confirmAction } from './confirmAction';
import FeatureFrame from './FeatureFrame.vue';

const current = ref('');
const pin = ref('');
const confirmation = ref('');
const error = ref('');
const status = ref('');
const busy = ref(false);

function clearFields() {
  current.value = '';
  pin.value = '';
  confirmation.value = '';
}

function lockNow() {
  clearFields();
  lockApp();
}

async function change(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  status.value = '';
  try {
    await action();
  } catch (cause) {
    error.value = cause instanceof PrivacyInputError ? cause.message : 'Could not update the PIN.';
  } finally {
    clearFields();
    busy.value = false;
  }
}

async function savePin() {
  await change(async () => {
    await updatePin(current.value, pin.value, confirmation.value);
    status.value = 'PIN saved.';
  });
}

async function clearPin() {
  await change(async () => {
    if (await confirmAction('Remove the PIN?', 'The app will open without asking for a PIN.', 'Remove')) {
      await removePin(current.value);
      status.value = 'PIN removed.';
    }
  });
}
</script>
