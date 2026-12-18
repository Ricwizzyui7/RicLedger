import { createRouter, createWebHistory } from '@ionic/vue-router';
import type { RouteRecordRaw } from 'vue-router';

import LedgerTabs from '../views/LedgerTabs.vue';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: LedgerTabs,
    children: [
      { path: '', redirect: { name: 'Dashboard' } },
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('../views/DashboardPage.vue'),
      },
      {
        path: 'accounts',
        name: 'Accounts',
        component: () => import('../views/HomePage.vue'),
      },
      {
        path: 'transactions',
        name: 'Transactions',
        component: () => import('../views/TransactionsPage.vue'),
      },
      {
        path: 'categories',
        name: 'Categories',
        component: () => import('../views/CategoriesPage.vue'),
      },
      { path: 'more', name: 'More', component: () => import('../views/MorePage.vue') },
      { path: 'more/budgets', name: 'Budgets', component: () => import('../views/BudgetsPage.vue') },
      {
        path: 'more/salary-allocation',
        name: 'SalaryAllocation',
        component: () => import('../views/SalaryAllocationPage.vue'),
      },
      {
        path: 'more/savings',
        name: 'Savings',
        component: () => import('../views/TrackersPage.vue'),
        props: { kind: 'savings' },
      },
      {
        path: 'more/debts',
        name: 'Debts',
        component: () => import('../views/TrackersPage.vue'),
        props: { kind: 'debt' },
      },
      { path: 'more/reminders', name: 'Reminders', component: () => import('../views/RemindersPage.vue') },
      { path: 'more/reports', name: 'Reports', component: () => import('../views/ReportsPage.vue') },
      { path: 'more/privacy', name: 'Privacy', component: () => import('../views/PrivacyPage.vue') },
      { path: 'more/backup', name: 'Backup', component: () => import('../views/BackupPage.vue') },
    ],
  },
  {
    path: '/home',
    name: 'Home',
    redirect: { name: 'Accounts' },
  },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
