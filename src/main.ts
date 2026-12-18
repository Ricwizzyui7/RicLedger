import { App as CapacitorApp } from '@capacitor/app';
import { IonicVue } from '@ionic/vue';
import { createApp } from 'vue';

import App from './App.vue';
import router from './router';
import { initializeDatabase } from './services/database';
import type { DatabaseOptions } from './services/database';

import '@ionic/vue/css/core.css';
import '@ionic/vue/css/normalize.css';
import '@ionic/vue/css/structure.css';
import '@ionic/vue/css/typography.css';
import '@ionic/vue/css/padding.css';
import '@ionic/vue/css/float-elements.css';
import '@ionic/vue/css/text-alignment.css';
import '@ionic/vue/css/text-transformation.css';
import '@ionic/vue/css/flex-utils.css';
import '@ionic/vue/css/display.css';
import '@ionic/vue/css/palettes/dark.system.css';

import './theme/variables.css';

const app = createApp(App).use(IonicVue).use(router);

async function startApp() {
  try {
    await initializeDatabase(await applicationDatabaseOptions());

    await router.isReady();

    app.mount('#app');
  } catch (error) {
    if (import.meta.env.DEV) console.error('RicLedger startup failed:', error);
    const status = document.getElementById('startup-status');
    if (status) {
      status.textContent = 'RicLedger could not open its local database.';
      status.setAttribute('role', 'alert');
    }
    const retry = document.getElementById('retry-startup');
    if (retry) {
      retry.hidden = false;
      retry.addEventListener('click', () => window.location.reload(), { once: true });
    }
  }
}

async function applicationDatabaseOptions(): Promise<DatabaseOptions> {
  if (import.meta.env.MODE === 'e2e') {
    return { name: getBrowserTestDatabaseName(), purpose: 'test' };
  }
  if (import.meta.env.MODE === 'android-qa') {
    const appInfo = await CapacitorApp.getInfo();
    if (!appInfo.id.endsWith('.qa')) throw new Error('Android QA requires a separate .qa application ID');
    return { name: 'ricledger_test_android', purpose: 'test' };
  }
  return {};
}

function getBrowserTestDatabaseName(): string {
  const key = 'ricledger_e2e_database_name';
  const storedName = sessionStorage.getItem(key);
  if (storedName && /^ricledger_test_app_[a-f0-9-]+$/.test(storedName)) return storedName;
  const name = `ricledger_test_app_${crypto.randomUUID()}`;
  sessionStorage.setItem(key, name);
  return name;
}

startApp();
