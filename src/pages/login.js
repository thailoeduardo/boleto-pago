// Página: login / cadastro
import Alpine from 'alpinejs';
import { startApp } from './boot.js';

function loginPage() {
  return {
    mode: 'entrar', // 'entrar' | 'criar'
    email: '',
    senha: '',
    mostrarSenha: false,
    erro: '',
    loading: false,

    get botao() {
      return this.mode === 'entrar' ? 'Entrar' : 'Criar conta gratuita';
    },

    setMode(m) {
      this.mode = m;
      this.erro = '';
    },

    async submit() {
      this.erro = '';
      if (!this.email.includes('@') || this.senha.length < 6) {
        this.erro = 'Informe um e-mail válido e uma senha com pelo menos 6 caracteres.';
        return;
      }
      this.loading = true;
      try {
        const auth = this.$store.auth;
        if (this.mode === 'entrar') {
          await auth.signIn(this.email.trim(), this.senha);
        } else {
          await auth.signUp(this.email.trim(), this.senha);
        }
        // sucesso: o auth store navega sozinho para o dashboard
      } catch (e) {
        this.erro = e.message || 'Falha na autenticação. Tente novamente.';
        console.error(e);
      } finally {
        this.loading = false;
      }
    },

    async demo() {
      this.loading = true;
      try {
        await this.$store.auth.demoSignIn();
      } finally {
        this.loading = false;
      }
    },
  };
}

Alpine.data('page', () => loginPage());
startApp({ requireAuth: false });
