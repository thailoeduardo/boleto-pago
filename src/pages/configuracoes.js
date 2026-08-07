// Página: Configurações
import Alpine from 'alpinejs';
import { startApp } from './boot.js';
import { getSettings, saveSettings } from '../utils/settings.js';
import { localdb } from '../db/localdb.js';
import { resetLocalCache } from '../db/repository.js';

function configuracoesPage() {
  return {
    settings: { ...getSettings() },
    pending: 0,
    sincronizando: false,

    get user() {
      return this.$store.auth.user;
    },
    get demoMode() {
      return this.$store.auth.demoMode;
    },
    get online() {
      return this.$store.ui.online;
    },
    get instalavel() {
      return Boolean(this.$store.ui.deferredPrompt);
    },
    get ehIos() {
      return /iphone|ipad|ipod/i.test(navigator.userAgent);
    },
    get instalado() {
      return window.matchMedia('(display-mode: standalone)').matches;
    },

    async init() {
      this.$store.data.ensureLoaded();
      this.pending = (await localdb.getQueue()).length;
    },

    setTema(t) {
      this.$store.ui.setTheme(t);
      this.settings.tema = t;
      saveSettings({ tema: t });
    },

    async instalar() {
      const prompt = this.$store.ui.deferredPrompt;
      if (!prompt) {
        if (this.ehIos) {
          this.$store.ui.pushToast('No Safari (iOS): toque no botão Compartilhar (⬆️) e Adicionar à Tela de Início', 'info');
        } else {
          this.$store.ui.pushToast('Abra o menu do navegador (⋮) e selecione "Instalar aplicativo"', 'info');
        }
        return;
      }
      prompt.prompt();
      await prompt.userChoice;
      this.$store.ui.deferredPrompt = null;
    },

    async sincronizarAgora() {
      this.sincronizando = true;
      try {
        const auth = this.$store.auth;
        await this.$store.data.syncWithCloud(auth.user.id, auth.demoMode);
        this.pending = (await localdb.getQueue()).length;
        this.$store.ui.pushToast(this.pending ? `${this.pending} operações pendentes` : 'Tudo sincronizado', this.pending ? 'warning' : 'success');
      } catch (e) {
        this.$store.ui.pushToast('Falha ao sincronizar', 'error');
      } finally {
        this.sincronizando = false;
      }
    },

    async sair() {
      const ok = await this.$store.ui.confirm({
        title: 'Sair da conta',
        message: 'Seus dados locais serão limpos deste dispositivo.',
        confirmText: 'Sair',
        danger: true,
      });
      if (ok) await this.$store.auth.signOut();
    },

    async limparDemo() {
      const ok = await this.$store.ui.confirm({
        title: 'Reiniciar dados de demonstração?',
        message: 'Todos os dados locais de demonstração serão apagados e recriados.',
        confirmText: 'Reiniciar',
        danger: true,
      });
      if (!ok) return;
      await resetLocalCache();
      await this.$store.data.syncWithCloud(this.user.id, this.demoMode);
      this.$store.ui.pushToast('Dados de demonstração recriados', 'success');
    },

    async sairDemo() {
      await this.sair();
    },
  };
}

Alpine.data('page', () => configuracoesPage());
startApp();
