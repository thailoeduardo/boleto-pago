// Componente global do shell (nav, tema, sair, status online)
import Alpine from 'alpinejs';
import { navigate } from '../router.js';
import { NAV_ITEMS } from '../utils/constants.js';
import { localdb } from '../db/localdb.js';

Alpine.data('shell', () => ({
  navItems: NAV_ITEMS,

  get user() {
    return this.$store.auth.user;
  },
  get online() {
    return this.$store.ui.online;
  },
  get isDark() {
    return this.$store.ui.isDark;
  },
  get pendingSync() {
    return this._pending ?? 0;
  },
  _pending: 0,

  get viewClasses() {
    return this.$store.ui.route === '/login'
      ? 'min-h-screen'
      : 'mx-auto min-h-screen max-w-5xl px-4 pb-32 pt-4 lg:px-8 lg:pb-16 lg:pt-6';
  },
  get initials() {
    const email = this.user?.email || '?';
    return email.charAt(0).toUpperCase();
  },

  init() {
    // mantém o contador de operações pendentes de sincronização atualizado
    const refreshPending = async () => {
      const queue = await localdb.getQueue();
      this._pending = queue.length;
    };
    refreshPending();
    setInterval(refreshPending, 15000);
  },

  isActive(path) {
    return this.$store.ui.route === path;
  },

  navigate(path) {
    navigate(path);
  },

  toggleTheme() {
    this.$store.ui.toggleTheme();
  },

  async signOut() {
    const ok = await this.$store.ui.confirm({
      title: 'Sair da conta',
      message: 'Seus dados locais serão limpos deste dispositivo.',
      confirmText: 'Sair',
      danger: true,
    });
    if (!ok) return;
    await this.$store.auth.signOut();
  },
}));
