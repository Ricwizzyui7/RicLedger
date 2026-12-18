<template>
  <span class="ledger-icon" :class="appearance.tone" aria-hidden="true">
    <ion-icon :icon="appearance.icon" />
  </span>
</template>

<script setup lang="ts">
import { IonIcon } from '@ionic/vue';
import { businessOutline, cashOutline, phonePortraitOutline, walletOutline } from 'ionicons/icons';
import { computed } from 'vue';

const props = defineProps<{ type: string }>();

const appearance = computed(() => {
  const type = props.type.toLowerCase();
  if (type.includes('bank')) return { icon: businessOutline, tone: 'cool' };
  if (type.includes('cash')) return { icon: cashOutline, tone: 'warm' };
  if (/mobile|phone/i.test(type)) return { icon: phonePortraitOutline, tone: '' };
  return { icon: walletOutline, tone: '' };
});
</script>
