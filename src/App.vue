<template>
  <ion-app>
    <ion-router-outlet v-if="showLedger" v-show="!locked" :inert="locked" />
    <app-lock v-if="locked" />
  </ion-app>
</template>

<script setup lang="ts">
import { IonApp, IonRouterOutlet } from '@ionic/vue';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { onMounted, onUnmounted, ref, watch } from 'vue';

import { lockApp, locked } from './services/privacy';
import AppLock from './views/AppLock.vue';

const showLedger = ref(!locked.value);
let appListener: Promise<PluginListenerHandle> | undefined;

watch(locked, (value) => {
  if (!value) showLedger.value = true;
});

function lockWhenHidden() {
  if (document.hidden) lockApp();
}

onMounted(() => {
  if (Capacitor.isNativePlatform()) {
    appListener = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) lockApp();
    });
  } else {
    document.addEventListener('visibilitychange', lockWhenHidden);
  }
});

onUnmounted(() => {
  document.removeEventListener('visibilitychange', lockWhenHidden);
  void appListener?.then((handle) => handle.remove());
});
</script>
