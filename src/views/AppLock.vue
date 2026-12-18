<template>
  <ion-content class="finance-content">
    <div class="finance lock-screen">
      <form class="panel fields" @submit.prevent="unlock">
        <h1>Unlock RicLedger</h1>
        <label for="unlock-pin">PIN</label>
        <input id="unlock-pin" v-model="pin" type="password" inputmode="numeric" maxlength="6" required />
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <ion-button type="submit" :disabled="busy">Unlock</ion-button>
      </form>
    </div>
  </ion-content>
</template>

<script setup lang="ts">
import { IonButton, IonContent } from '@ionic/vue';
import { ref } from 'vue';

import { PrivacyInputError, unlockApp } from '../services/privacy';

const pin = ref('');
const error = ref('');
const busy = ref(false);

async function unlock() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await unlockApp(pin.value);
  } catch (cause) {
    error.value = cause instanceof PrivacyInputError ? cause.message : 'Could not unlock RicLedger.';
  } finally {
    pin.value = '';
    busy.value = false;
  }
}
</script>

<style scoped>
.lock-screen {
  align-content: center;
  min-height: 100%;
  max-width: 440px;
}
h1 {
  font-size: 1.5rem;
  margin: 0 0 12px;
}
</style>
