<template>
  <ion-page>
    <ion-tabs>
      <ion-router-outlet />
      <ion-tab-bar slot="bottom" aria-label="Main navigation">
        <ion-tab-button tab="dashboard" href="/dashboard">
          <ion-icon :icon="gridOutline" aria-hidden="true" />
          <ion-label>Dashboard</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="accounts" href="/accounts">
          <ion-icon :icon="walletOutline" aria-hidden="true" />
          <ion-label>Accounts</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="transactions" href="/transactions">
          <ion-icon :icon="receiptOutline" aria-hidden="true" />
          <ion-label>Transactions</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="categories" href="/categories">
          <ion-icon :icon="pricetagsOutline" aria-hidden="true" />
          <ion-label>Categories</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="more" href="/more">
          <ion-icon :icon="ellipsisHorizontalOutline" aria-hidden="true" />
          <ion-label>More</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  </ion-page>
</template>

<script setup lang="ts">
import { IonIcon, IonLabel, IonPage, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/vue';
import {
  ellipsisHorizontalOutline,
  gridOutline,
  pricetagsOutline,
  receiptOutline,
  walletOutline,
} from 'ionicons/icons';
</script>

<style scoped>
ion-tab-bar {
  --background: var(--ledger-surface);
  --border: 1px solid var(--ledger-line);
  --color: var(--ledger-muted);
}

ion-tab-button {
  --background-focused: var(--ledger-tint);
  --color: var(--ledger-muted);
  --color-selected: var(--ledger-accent);
  --padding-end: 0;
  --padding-start: 0;
  font-size: 0.67rem;
  font-weight: 650;
  letter-spacing: normal;
  min-height: 64px;
  min-width: 0;
}

ion-tab-button ion-icon {
  border-radius: 14px;
  box-sizing: content-box;
  font-size: 20px;
  margin: 0 0 2px;
  padding: 4px 10px;
}

ion-tab-button.tab-selected ion-icon {
  background: var(--ledger-tint);
}

@media (max-width: 350px) {
  ion-tab-button {
    font-size: 0.625rem;
  }

  ion-tab-button[tab='transactions'] {
    flex-grow: 1.2;
  }
}
</style>
