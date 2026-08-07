// Autenticação: Supabase Auth (e-mail + senha) com fallback demo local
import Alpine from 'alpinejs';
import { supabase, isSupabaseConfigured } from '../api/supabase.js';
import { resetLocalCache } from '../db/repository.js';

const DEMO_KEY = 'bp_demo_user';

Alpine.store('auth', {
  user: null,
  loading: true,

  // o modo demo é definido pelo usuário ativo, não pela config do Supabase
  get demoMode() {
    return this.user?.id === 'demo';
  },

  // ATENÇÃO: o nome NÃO pode ser `init` — o Alpine chama `init()` de stores
  // automaticamente no momento do registro, quando a store `data` ainda não
  // existe. Por isso este método é chamado explicitamente pelo boot.
  async initSession() {
    // 1º) sessão demo local (funciona mesmo com Supabase configurado)
    const stored = localStorage.getItem(DEMO_KEY);
    if (stored) {
      try {
        this.user = JSON.parse(stored);
        await this.afterAuth(this.user);
      } catch {
        localStorage.removeItem(DEMO_KEY);
      }
    } else if (supabase) {
      // 2º) sessão do Supabase
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        this.user = data.session.user;
        await this.afterAuth(this.user);
      }
      supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
          if (session?.user && (!this.user || this.user.id !== session.user.id)) {
            this.user = session.user;
            await this.afterAuth(this.user);
          }
        } else if (event === 'SIGNED_OUT') {
          this.user = null;
          await this.afterSignOut();
        }
      });
    }
    this.loading = false;
  },

  async afterAuth(user) {
    const data = Alpine.store('data');
    await data.syncWithCloud(user.id, this.demoMode);
    // depois de autenticar, só sai do login (as demais páginas não são tocadas)
    if (location.pathname === '/login.html') location.href = '/';
  },

  async afterSignOut() {
    const data = Alpine.store('data');
    data.ready = false;
    data.lancamentos = [];
    data.categorias = [];
    data.contas = [];
    await resetLocalCache();
    if (location.pathname !== '/login.html') location.href = '/login.html';
  },

  async signUp(email, password) {
    if (!supabase) throw new Error('Configure o Supabase para criar contas.');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw error;
    if (data.session) {
      localStorage.removeItem(DEMO_KEY); // a conta real prevalece sobre a demo
      this.user = data.session.user;
      await this.afterAuth(this.user);
    }
    return data;
  },

  async signIn(email, password) {
    if (!supabase) throw new Error('Configure o Supabase para entrar.');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    localStorage.removeItem(DEMO_KEY); // a conta real prevalece sobre a demo
    this.user = data.session.user;
    await this.afterAuth(this.user);
    return data;
  },

  async demoSignIn() {
    const user = {
      id: 'demo',
      email: 'demo@boleto-pago.app',
      created_at: new Date().toISOString(),
    };
    localStorage.setItem(DEMO_KEY, JSON.stringify(user));
    this.user = user;
    await this.afterAuth(user);
  },

  async signOut() {
    if (supabase) await supabase.auth.signOut();
    localStorage.removeItem(DEMO_KEY);
    this.user = null;
    await this.afterSignOut();
  },
});
