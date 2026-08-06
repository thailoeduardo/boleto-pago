// Helpers de data (pt-BR, dd/mm/aaaa)

/** Converte Date → 'YYYY-MM-DD' (local) */
export function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO() {
  return toISODate(new Date());
}

/** Converte 'YYYY-MM-DD' → Date local */
export function parseISO(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysISO(iso, days) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function formatDateBR(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateBRShort(iso) {
  if (!iso) return '—';
  const d = parseISO(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export function weekdayShort(iso) {
  return parseISO(iso)?.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
}

export function monthKeyOf(iso) {
  return iso ? iso.slice(0, 7) : todayISO().slice(0, 7);
}

export function currentMonthKey() {
  return todayISO().slice(0, 7);
}

/** 'YYYY-MM' → 'janeiro de 2026' */
export function formatMonthBR(key) {
  if (!key) return '';
  const [y, m] = key.split('-').map(Number);
  const label = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Últimos n meses ('YYYY-MM'), do mais antigo ao atual */
export function lastMonthsKeys(n) {
  const keys = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(toISODate(d).slice(0, 7));
  }
  return keys;
}

export function shiftMonthKey(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return toISODate(d).slice(0, 7);
}

/** Dias entre hoje e a data (negativo = passado) */
export function daysUntil(iso) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = parseISO(iso);
  return Math.round((d - today) / 86400000);
}

export function daysInMonth(y, m) {
  return new Date(y, m + 1, 0).getDate();
}

/** Converte 'YYYY-MM' + dia em 'YYYY-MM-DD', respeitando dias no mês */
export function isoFromMonthDay(monthKey, day) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = Math.min(Math.max(1, day), daysInMonth(y, m - 1));
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
