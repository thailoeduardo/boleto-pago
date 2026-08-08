// Store global de UI: rota, tema, toasts, diálogo de confirmação, conexão
import Alpine from 'alpinejs';
import { getSettings, saveSettings } from '../utils/settings.js';

const TOAST_TYPES = {
  success: { typeClass: 'alert-success', icon: 'CheckCircle2' },
  error: { typeClass: 'alert-error', icon: 'XCircle' },
  warning: { typeClass: 'alert-warning', icon: 'AlertTriangle' },
  info: { typeClass: 'alert-info', icon: 'Info' },
};

Alpine.store('ui', {
  online: navigator.onLine,
  quickOpen: false,
  toasts: [],

  // tema
  theme: 'auto',
  isDark: false,
  deferredPrompt: null,

  applyTheme() {
    const settings = getSettings();
    this.theme = settings.tema;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const resolved = this.theme === 'auto' ? (prefersDark ? 'dark' : 'light') : this.theme;
    document.documentElement.setAttribute('data-theme', resolved === 'dark' ? 'night' : 'emerald');
    this.isDark = resolved === 'dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', this.isDark ? '#0f172a' : '#10b981');
  },

  setTheme(t) {
    saveSettings({ tema: t });
    this.applyTheme();
  },

  toggleTheme() {
    this.setTheme(this.isDark ? 'light' : 'dark');
  },

  // mesmo cuidado do store auth: o Alpine invoca `init()` automaticamente no
  // registro; aqui usamos um nome explícito chamado pelo boot.
  setup() {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (this.theme === 'auto') this.applyTheme();
    });
  },

  // toasts
  pushToast(message, type = 'success') {
    const id = crypto.randomUUID();
    const cfg = TOAST_TYPES[type] || TOAST_TYPES.success;
    this.toasts.push({ id, message, typeClass: cfg.typeClass, icon: cfg.icon, visible: true });
    setTimeout(() => {
      const t = this.toasts.find((x) => x.id === id);
      if (t) t.visible = false;
    }, 2600);
    setTimeout(() => {
      this.toasts = this.toasts.filter((x) => x.id !== id);
    }, 3000);
  },

  // diálogo de confirmação (retorna Promise<boolean>)
  confirmState: null,
  confirmOpen: false,
  confirmResolve: null,
  confirm({ title, message, danger = false, confirmText = 'Confirmar' }) {
    return new Promise((resolve) => {
      this.confirmState = { title, message, danger, confirmText };
      this.confirmResolve = resolve;
      this.confirmOpen = true;
    });
  },
});
