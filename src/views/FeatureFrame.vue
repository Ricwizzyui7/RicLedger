<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/more" />
        </ion-buttons>
        <ion-title role="heading" aria-level="1">{{ title }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="finance-content">
      <div class="finance">
        <slot />
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/vue';

defineProps<{ title: string }>();
</script>
