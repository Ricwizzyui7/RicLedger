<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title role="heading" aria-level="1">More</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="finance-content">
      <div class="finance">
        <ion-list class="panel tools-list" aria-label="Finance tools">
          <ion-item
            v-for="(tool, index) in financeTools"
            :key="tool.path"
            class="menu-item"
            :router-link="tool.path"
            :lines="index === financeTools.length - 1 ? 'none' : 'full'"
            detail
          >
            <span slot="start" class="ledger-icon" :class="tool.tone" aria-hidden="true">
              <ion-icon :icon="tool.icon" />
            </span>
            {{ tool.label }}
          </ion-item>
        </ion-list>
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { IonContent, IonHeader, IonIcon, IonItem, IonList, IonPage, IonTitle, IonToolbar } from '@ionic/vue';
import {
  barChartOutline,
  calendarOutline,
  cloudDownloadOutline,
  lockClosedOutline,
  pieChartOutline,
  cashOutline,
  swapHorizontalOutline,
  walletOutline,
} from 'ionicons/icons';

const financeTools = [
  { label: 'Budgets', path: '/more/budgets', icon: pieChartOutline },
  { label: 'Salary allocation', path: '/more/salary-allocation', icon: cashOutline },
  { label: 'Savings', path: '/more/savings', icon: walletOutline },
  { label: 'Debts', path: '/more/debts', icon: swapHorizontalOutline, tone: 'warm' },
  { label: 'Reminders', path: '/more/reminders', icon: calendarOutline, tone: 'warm' },
  { label: 'Reports', path: '/more/reports', icon: barChartOutline, tone: 'cool' },
  { label: 'Privacy', path: '/more/privacy', icon: lockClosedOutline, tone: 'cool' },
  { label: 'Backup and restore', path: '/more/backup', icon: cloudDownloadOutline },
];
</script>

<style scoped>
.finance .tools-list {
  overflow: hidden;
  padding: 4px 0;
}

.finance .menu-item {
  --border-color: var(--ledger-line);
  --min-height: 62px;
  font-weight: 650;
}

.menu-item .ledger-icon {
  margin: 8px 12px 8px 0;
}
</style>
