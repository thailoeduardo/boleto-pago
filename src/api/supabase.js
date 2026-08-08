// Cliente Supabase — configuração via variáveis de ambiente
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL || '';
// O painel do Supabase hoje chama a chave de "publishable key";
// aceitamos também o nome antigo (anon key) por compatibilidade.
const anonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  '';

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const SUPABASE_URL = url;
export const SUPABASE_ANON_KEY = anonKey;

export const STORAGE_BUCKET = 'comprovantes';
