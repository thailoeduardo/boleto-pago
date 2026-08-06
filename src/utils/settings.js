// Configurações locais do usuário (tema, lembretes)
import { todayISO } from './date.js';

const KEY = 'bp_settings';

export const DEFAULT_SETTINGS = {
  tema: 'auto', // auto | light | dark
  lembretes: true,
  diasAntes: 1, // 0 = no dia, 1 = 1 dia antes...
  hora: '09:00',
};

export function getSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(KEY) || '{}')) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

/** Marca os lembretes já notificados no dia (evita spam) */
export function notifiedToday() {
  const key = `bp_notified_${todayISO()}`;
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : [];
}

export function markNotified(ids) {
  const key = `bp_notified_${todayISO()}`;
  const current = notifiedToday();
  localStorage.setItem(key, JSON.stringify([...new Set([...current, ...ids])]));
}
