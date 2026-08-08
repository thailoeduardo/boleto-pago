// Página: Configurações
import Alpine from 'alpinejs';
import { startApp } from './boot.js';
import { getSettings, saveSettings } from '../utils/settings.js';
import { localdb } from '../db/localdb.js';
import { resetLocalCache, addParticipante, getParticipantes, updateSenhaParticipante, removeParticipante } from '../db/repository.js';
import { generateSecurePassword } from '../utils/password.js';

function configuracoesPage() {
  return {
    settings: { ...getSettings() },
    pending: 0,
    sincronizando: false,

    // ---- Estado dos Participantes ----
    participantes: [],
    novoEmail: '',
    adicionandoPart: false,
    partRecemCriado: null,
    mostrarSenhaBanner: false,

    // Modal alterar senha
    partEditandoSenha: null,
    novaSenha: '',
    confirmaNovaSenha: '',
    mostrarNovaSenha: false,
    salvandoSenha: false,
    erroSenha: '',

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
      this.$watch('user', () => this.carregarParticipantes());
      await this.carregarParticipantes();
    },

    get isParticipantSession() {
      return Boolean(this.user?.isParticipant || (this.user?.real_id && this.user.real_id !== this.user.id));
    },

    get todosOsMembros() {
      const lista = [];
      let emailDono = '';

      if (!this.isParticipantSession) {
        // Dono logado
        emailDono = this.user?.email || '';
      } else {
        // Participante (convidado) logado
        emailDono =
          this.user?.owner_email ||
          this.participantes.find((p) => p.owner_email)?.owner_email ||
          '';
      }

      if (emailDono) {
        lista.push({
          id: 'owner-row',
          email: emailDono,
          isOwner: true,
          status: 'Admin',
        });
      }

      for (const p of this.participantes) {
        lista.push({
          ...p,
          isOwner: false,
        });
      }

      return lista;
    },

    async carregarParticipantes() {
      if (!this.user?.id) return;
      try {
        this.participantes = await getParticipantes(this.user.id);
      } catch (e) {
        console.error('Erro ao carregar participantes:', e);
      }
    },

    async adicionarParticipante() {
      if (!this.novoEmail || this.adicionandoPart) return;
      this.adicionandoPart = true;
      try {
        const senha = generateSecurePassword(12);
        const novo = await addParticipante({
          email: this.novoEmail,
          senha,
          ownerId: this.user.id,
          ownerEmail: this.user?.email || '',
        });
        this.partRecemCriado = { email: novo.email, senha };
        this.mostrarSenhaBanner = false;
        this.novoEmail = '';
        await this.carregarParticipantes();
        this.$store.ui.pushToast('Participante adicionado com sucesso!', 'success');
      } catch (e) {
        console.error(e);
        this.$store.ui.pushToast(e.message || 'Erro ao adicionar participante', 'error');
      } finally {
        this.adicionandoPart = false;
      }
    },

    async copiarCredenciais(part) {
      if (!part) return;
      const texto = `📧 E-mail: ${part.email}\n🔑 Senha: ${part.senha}\n🌐 Acesse: ${window.location.origin}/login.html`;
      try {
        await navigator.clipboard.writeText(texto);
        this.$store.ui.pushToast('Credenciais copiadas!', 'success');
      } catch {
        this.$store.ui.pushToast('Não foi possível copiar automaticamente', 'warning');
      }
    },

    formatDataPart(iso) {
      if (!iso) return '';
      try {
        return new Date(iso).toLocaleDateString('pt-BR');
      } catch {
        return '';
      }
    },

    abrirAlterarSenha(part) {
      this.partEditandoSenha = part;
      this.novaSenha = '';
      this.confirmaNovaSenha = '';
      this.erroSenha = '';
      const dialog = document.querySelector('#modal-senha-part');
      if (dialog && typeof dialog.showModal === 'function') dialog.showModal();
    },

    fecharAlterarSenha() {
      this.partEditandoSenha = null;
      this.erroSenha = '';
      const dialog = document.querySelector('#modal-senha-part');
      if (dialog && typeof dialog.close === 'function') dialog.close();
    },

    async salvarNovaSenha() {
      if (!this.partEditandoSenha || this.salvandoSenha) return;
      if (this.novaSenha !== this.confirmaNovaSenha) {
        this.erroSenha = 'As senhas não coincidem. Digite novamente.';
        return;
      }
      if (this.novaSenha.length < 6) {
        this.erroSenha = 'A senha deve ter pelo menos 6 caracteres.';
        return;
      }

      this.salvandoSenha = true;
      this.erroSenha = '';
      try {
        await updateSenhaParticipante(this.partEditandoSenha.id, this.novaSenha);
        await this.carregarParticipantes();
        this.$store.ui.pushToast('Senha alterada com sucesso!', 'success');
        this.fecharAlterarSenha();
      } catch (e) {
        this.erroSenha = e.message || 'Erro ao alterar senha.';
      } finally {
        this.salvandoSenha = false;
      }
    },

    async excluirParticipante(part) {
      const ok = await this.$store.ui.confirm({
        title: 'Remover participante?',
        message: `O acesso de "${part.email}" a este orçamento será revogado imediamente.`,
        confirmText: 'Remover',
        danger: true,
      });
      if (!ok) return;
      try {
        await removeParticipante(part.id);
        await this.carregarParticipantes();
        this.$store.ui.pushToast('Participante removido', 'info');
      } catch (e) {
        this.$store.ui.pushToast('Erro ao remover participante', 'error');
      }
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
