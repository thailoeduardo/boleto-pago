// Autenticação: Supabase Auth (e-mail + senha) com fallback demo local
import Alpine from 'alpinejs';
import { supabase, isSupabaseConfigured } from '../api/supabase.js';
import { resetLocalCache } from '../db/repository.js';

const DEMO_KEY = 'bp_demo_user';
const PARTICIPANT_KEY = 'bp_participant_user';

import { findParticipanteByCredentials } from '../db/repository.js';

Alpine.store('auth', {
  user: null,
  loading: true,

  // o modo demo é definido pelo usuário ativo, não pela config do Supabase
  get demoMode() {
    return this.user?.id === 'demo';
  },

  async resolveBudgetScope(sessionUser) {
    if (!sessionUser || !sessionUser.email || sessionUser.id === 'demo') return sessionUser;
    
    // Se o metadata do Supabase Auth contiver o owner_id
    if (sessionUser.user_metadata?.owner_id) {
      return {
        ...sessionUser,
        id: sessionUser.user_metadata.owner_id,
        real_id: sessionUser.id,
        isParticipant: true,
        owner_email: sessionUser.user_metadata.owner_email || null,
      };
    }

    // Tenta buscar no Supabase se o e-mail pertence a um participante convidado
    if (supabase) {
      try {
        const { data } = await supabase
          .from('participantes')
          .select('owner_id, owner_email')
          .eq('email', sessionUser.email.trim().toLowerCase())
          .limit(1);
        if (data && data.length > 0 && data[0].owner_id) {
          return {
            ...sessionUser,
            id: data[0].owner_id,
            real_id: sessionUser.id,
            isParticipant: true,
            owner_email: data[0].owner_email || null,
          };
        }
      } catch (e) {
        console.warn('[resolveBudgetScope] Erro ao buscar escopo de participante no Supabase:', e.message);
      }
    }

    // Busca no repositório local IndexedDB
    try {
      const localParts = await localdb.getAll('participantes');
      const found = localParts.find(
        (p) => (p.email || '').trim().toLowerCase() === sessionUser.email.trim().toLowerCase()
      );
      if (found?.owner_id) {
        return {
          ...sessionUser,
          id: found.owner_id,
          real_id: sessionUser.id,
          isParticipant: true,
          owner_email: found.owner_email || null,
        };
      }
    } catch {
      // ignora
    }

    return sessionUser;
  },

  async initSession() {
    // 1º) sessão de participante convidado local
    const storedPart = localStorage.getItem(PARTICIPANT_KEY);
    if (storedPart) {
      try {
        this.user = JSON.parse(storedPart);
        await this.afterAuth(this.user);
        this.loading = false;
        return;
      } catch {
        localStorage.removeItem(PARTICIPANT_KEY);
      }
    }

    // 2º) sessão demo local (funciona mesmo com Supabase configurado)
    const stored = localStorage.getItem(DEMO_KEY);
    if (stored) {
      try {
        this.user = JSON.parse(stored);
        await this.afterAuth(this.user);
      } catch {
        localStorage.removeItem(DEMO_KEY);
      }
    } else if (supabase) {
      // 3º) sessão do Supabase
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        const activeUser = await this.resolveBudgetScope(data.session.user);
        this.user = activeUser;
        await this.afterAuth(activeUser);
      }
      supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
          if (session?.user) {
            const activeUser = await this.resolveBudgetScope(session.user);
            if (!this.user || this.user.id !== activeUser.id || this.user.email !== activeUser.email) {
              this.user = activeUser;
              await this.afterAuth(activeUser);
            }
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
      localStorage.removeItem(PARTICIPANT_KEY);
      this.user = data.session.user;
      await this.afterAuth(this.user);
    }
    return data;
  },

  async signIn(email, password) {
    // 1º: Verifica se é um participante do orçamento cadastrado no repositório
    const part = await findParticipanteByCredentials(email, password);
    if (part) {
      const partUser = {
        id: part.owner_id, // usa o id do dono do orçamento para compartilhar os mesmos dados
        email: part.email,
        isParticipant: true,
        participant_id: part.id,
        created_at: part.created_at,
      };
      localStorage.removeItem(DEMO_KEY);
      localStorage.setItem(PARTICIPANT_KEY, JSON.stringify(partUser));
      this.user = partUser;
      await this.afterAuth(partUser);
      return { user: partUser };
    }

    if (!supabase) throw new Error('Credenciais inválidas. Verifique o e-mail e senha.');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    // Se o usuário do Supabase Auth for um participante, conecta ao owner_id
    const activeUser = await this.resolveBudgetScope(data.session.user);

    localStorage.removeItem(DEMO_KEY);
    localStorage.removeItem(PARTICIPANT_KEY);
    this.user = activeUser;
    await this.afterAuth(activeUser);
    return data;
  },

  async demoSignIn() {
    const user = {
      id: 'demo',
      email: 'demo@boleto-pago.app',
      created_at: new Date().toISOString(),
    };
    localStorage.setItem(DEMO_KEY, JSON.stringify(user));
    localStorage.removeItem(PARTICIPANT_KEY);
    this.user = user;
    await this.afterAuth(user);
  },

  async signOut() {
    if (supabase) await supabase.auth.signOut();
    localStorage.removeItem(DEMO_KEY);
    localStorage.removeItem(PARTICIPANT_KEY);
    this.user = null;
    await this.afterSignOut();
  },
});
