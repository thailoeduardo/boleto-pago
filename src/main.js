// Entry point
import './styles.css';
import Alpine from 'alpinejs';
import { registerSW } from 'virtual:pwa-register';

window.Alpine = Alpine;

// stores
import './stores/ui.js';
import './stores/auth.js';
import './stores/data.js';

// componentes
import './components/shell.js';
import './components/quick-entry.js';
import './components/confirm-box.js';
import './components/toast-host.js';
import './views/page.js';

import { initRouter, render } from './router.js';
import { refreshIcons } from './utils/icons.js';
import { checkReminders, ensureNotificationPermission } from './utils/notifications.js';
import { getSettings } from './utils/settings.js';

Alpine.start();

async function boot() {
  const auth = Alpine.store('auth');
  const ui = Alpine.store('ui');

  ui.init();
  ui.applyTheme();

  // PWA: service worker + instalabilidade
  registerSW({
    immediate: true,
    onOfflineReady() {
      ui.pushToast('App pronto para uso offline', 'info');
    },
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.deferredPrompt = e;
  });

  // conexão
  const updateOnline = () => {
    ui.online = navigator.onLine;
  };
  window.addEventListener('online', async () => {
    updateOnline();
    ui.pushToast('Conexão restaurada — sincronizando…', 'info');
    if (auth.user) {
      await Alpine.store('data').syncWithCloud(auth.user.id, auth.demoMode);
      ui.pushToast('Dados sincronizados', 'success');
    }
  });
  window.addEventListener('offline', () => {
    updateOnline();
    ui.pushToast('Você está offline — as alterações serão sincronizadas depois', 'warning');
  });

  // boot da sessão
  await auth.init();
  initRouter();
  await render();
  refreshIcons();

  // periodicamente: sincroniza, limpa a fila e verifica lembretes
  const settings = getSettings();
  if (auth.user && settings.lembretes) {
    const perm = await ensureNotificationPermission();
    if (perm === 'granted') {
      checkReminders(Alpine.store('data').lancamentos, settings);
    }
  }

  setInterval(async () => {
    if (auth.user) {
      const data = Alpine.store('data');
      try {
        await data.syncWithCloud(auth.user.id, auth.demoMode);
      } catch {
        /* offline */
      }
    }
    const s = getSettings();
    if (s.lembretes) checkReminders(Alpine.store('data').lancamentos, s);
  }, 30 * 60 * 1000);
}

boot();
