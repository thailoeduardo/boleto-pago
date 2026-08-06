// Autenticação: Supabase Auth (e-mail + senha) com fallback demo local
import Alpine from 'alpinejs';
import { supabase, isSupabaseConfigured } from '../api/supabase.js';
import { resetLocalCache } from '../db/repository.js';
import { checkReminders } from '../utils/notifications.js';
import { getSettings } from '../utils/settings.js';

const DEMO_KEY = 'bp_demo_user';

Alpine.store('auth', {
  user: null,
  loading: true,
  demoMode: !isSupabaseConfigured,

  async init() {
    if (supabase) {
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
    } else {
      const stored = localStorage.getItem(DEMO_KEY);
      if (stored) {
        try {
          this.user = JSON.parse(stored);
          await this.afterAuth(this.user);
        } catch {
          localStorage.removeItem(DEMO_KEY);
        }
      }
    }
    this.loading = false;
  },

  async afterAuth(user) {
    const data = Alpine.store('data');
    await data.syncWithCloud(user.id, this.demoMode);
    const hash = location.hash || '';
    if (hash === '#/login' || !hash) location.hash = '/dashboard';
    // lembretes ao entrar
    const settings = getSettings();
    if (settings.lembretes) {
      checkReminders(Alpine.store('data').lancamentos, settings);
    }
  },

  async afterSignOut() {
    const data = Alpine.store('data');
    data.ready = false;
    data.lancamentos = [];
    data.categorias = [];
    data.contas = [];
    await resetLocalCache();
    if (location.hash !== '#/login') location.hash = '/login';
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
      this.user = data.session.user;
      await this.afterAuth(this.user);
    }
    return data;
  },

  async signIn(email, password) {
    if (!supabase) throw new Error('Configure o Supabase para entrar.');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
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
