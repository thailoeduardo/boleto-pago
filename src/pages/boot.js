// Bootstrap compartilhado por todas as páginas (MPA).
// Importa o CSS, registra stores e componentes globais, cuida do PWA,
// dos listeners de conexão e do guarda de autenticação.
import '../styles.css';
// Font Awesome (webfont) — estilo base + ícones sólidos
import '@fortawesome/fontawesome-free/css/fontawesome.min.css';
import '@fortawesome/fontawesome-free/css/solid.min.css';
import Alpine from 'alpinejs';
window.Alpine = Alpine;

import '../stores/ui.js';
import '../stores/auth.js';
import '../stores/data.js';
import '../components/shell.js';
import '../components/quick-entry.js';
import '../components/confirm-box.js';

import { registerSW } from 'virtual:pwa-register';
// registra window.fa (tradução de ícones para Font Awesome) — usado nos templates
import '../utils/icons.js';

/**
 * Inicia a página atual.
 * @param {{ requireAuth?: boolean }} opts requireAuth=false para a tela de login.
 */
export function startApp({ requireAuth = true } = {}) {
  const ui = Alpine.store('ui');
  ui.setup();
  ui.applyTheme();

  // PWA: service worker + instalabilidade
  if (!import.meta.env.DEV) {
    registerSW({
      immediate: true,
      onOfflineReady() {
        ui.pushToast('App pronto para uso offline', 'info');
      },
    });
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const r of registrations) {
        r.unregister();
      }
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.deferredPrompt = e;
  });

  const updateOnline = () => {
    ui.online = navigator.onLine;
  };
  window.addEventListener('online', async () => {
    updateOnline();
    const auth = Alpine.store('auth');
    if (auth.user) {
      await Alpine.store('data').syncWithCloud(auth.user.id, auth.demoMode);
      ui.pushToast('Dados sincronizados', 'success');
    }
  });
  window.addEventListener('offline', () => {
    updateOnline();
    ui.pushToast('Você está offline — as alterações serão sincronizadas depois', 'warning');
  });

  Alpine.start();

  boot(requireAuth);
}

async function boot(requireAuth) {
  const auth = Alpine.store('auth');
  await auth.initSession();

  // guarda de autenticação
  if (requireAuth && !auth.user) {
    location.replace('/login.html');
    return;
  }
  if (!requireAuth && auth.user) {
    location.replace('/');
    return;
  }

  // sincronização periódica em segundo plano
  setInterval(async () => {
    const a = Alpine.store('auth');
    if (!a.user) return;
    try {
      await Alpine.store('data').syncWithCloud(a.user.id, a.demoMode);
    } catch {
      /* offline */
    }
  }, 30 * 60 * 1000);
}
