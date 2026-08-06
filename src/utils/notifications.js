// Notificações de vencimento (Notification API)
import { formatDateBR, daysUntil, todayISO } from './date.js';
import { centsToBRL } from './money.js';
import { notifiedToday, markNotified } from './settings.js';

export function notificationsSupported() {
  return 'Notification' in window;
}

export async function ensureNotificationPermission() {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.requestPermission();
}

/**
 * Verifica lançamentos a vencer e dispara notificações (uma vez por dia).
 * Chamado no carregamento e periodicamente.
 */
export function checkReminders(lancamentos, settings) {
  if (!settings?.lembretes) return;
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  if (document.hidden === false && !settings.force) {
    // Só notifica com o app em segundo plano para não interromper o uso
    if (!settings.force) return;
  }

  // respeita o horário configurado (ex.: só avisa a partir das 09:00)
  if (settings.hora) {
    const now = new Date();
    const [hh, mm] = settings.hora.split(':').map(Number);
    if (now.getHours() * 60 + now.getMinutes() < hh * 60 + (mm || 0)) return;
  }

  const dias = Math.max(0, Number(settings.diasAntes) || 1);
  const hoje = todayISO();
  const due = lancamentos.filter(
    (l) => !l.pago && l.tipo === 'despesa' && l.data >= hoje && daysUntil(l.data) <= dias,
  );
  if (!due.length) return;

  const already = notifiedToday();
  const toNotify = due.filter((l) => !already.includes(l.id)).slice(0, 5);

  for (const l of toNotify) {
    const when = dias === 0 ? 'vence hoje' : `vence em ${daysUntil(l.data)} dia${daysUntil(l.data) > 1 ? 's' : ''}`;
    try {
      new Notification('Boleto Pago — Conta a vencer', {
        body: `${l.descricao || 'Conta'} ${when} (${formatDateBR(l.data)}) — ${centsToBRL(l.valor)}`,
        icon: '/icons/pwa-192x192.png',
        badge: '/icons/pwa-192x192.png',
        tag: `vencimento-${l.id}`,
      });
    } catch {
      /* Safari antigo */
    }
  }
  if (toNotify.length) markNotified(toNotify.map((l) => l.id));
}
