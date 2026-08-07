// Componente global do shell: injeta a "casca" (nav, FAB, modais, toasts)
// em todas as páginas autenticadas e mantém o status de conexão/pendências.
import Alpine from 'alpinejs';
import shellHtml from './shell.html?raw';
import { NAV_ITEMS } from '../utils/constants.js';
import { localdb } from '../db/localdb.js';

Alpine.data('shell', () => ({
  navItems: NAV_ITEMS,
  // bottom nav (mobile rodapé)
  navBottom: [
    { href: '/', label: 'Início', icon: 'LayoutDashboard' },
    { href: '/lancamentos.html', label: 'Lançamentos', icon: 'ArrowLeftRight' },
    { href: '/categorias.html', label: 'Categorias', icon: 'Tags' },
    { href: '/contas.html', label: 'Boletos', icon: 'Receipt' },
    { href: '/relatorios.html', label: 'Relatórios', icon: 'BarChart3' },
    { href: '/configuracoes.html', label: 'Ajustes', icon: 'Settings' },
  ],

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
  get initials() {
    const email = this.user?.email || '?';
    return email.charAt(0).toUpperCase();
  },

  init() {
    // injeta o markup do shell e inicializa o subárvore (modais, nav, toasts)
    this.$el.innerHTML = shellHtml;
    Alpine.initTree(this.$el);

    // contador de operações pendentes de sincronização
    const refreshPending = async () => {
      this._pending = (await localdb.getQueue()).length;
    };
    refreshPending();
    setInterval(refreshPending, 15000);
  },

  isActive(href) {
    return location.pathname === href;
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
