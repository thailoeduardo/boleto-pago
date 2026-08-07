// Repositório: camada de dados com cache local (IndexedDB),
// sincronização com o Supabase e fila de operações offline.
import { supabase, isSupabaseConfigured, STORAGE_BUCKET } from '../api/supabase.js';
import { localdb } from './localdb.js';
import { defaultCategories, buildDemoData, makeId } from './seed.js';
import { toISODate } from '../utils/date.js';

const TABLES = ['categorias', 'lancamentos', 'contas_recorrentes'];

let currentUserId = null;

export function getUserId() {
  return currentUserId;
}

/* ----------------------------- remoto ----------------------------- */

async function remoteOp(table, row, op) {
  if (!supabase) return;
  const q = supabase.from(table);
  let error = null;
  if (op === 'insert') ({ error } = await q.insert(row));
  else if (op === 'update') ({ error } = await q.update(row).eq('id', row.id));
  else if (op === 'delete') ({ error } = await q.delete().eq('id', row.id));
  if (error) {
    console.error(`[remoteOp ERROR] table=${table} op=${op}:`, error);
    throw error;
  }
}

async function queueOp(table, row, op) {
  await localdb.enqueue({ table, row, op, ts: Date.now() });
}

/* ------------------------- mutações (local 1º) ------------------------- */

export async function mutate(table, row, op = 'insert') {
  if (!currentUserId) throw new Error('Usuário não autenticado');
  row.user_id = currentUserId;
  if (op === 'insert' || op === 'update') {
    row.updated_at = new Date().toISOString();
    await localdb.put(table, row);
  } else {
    await localdb.delete(table, row.id);
  }
  // o usuário demo não sincroniza com a nuvem
  if (isSupabaseConfigured && currentUserId !== 'demo') {
    if (navigator.onLine) {
      try {
        await remoteOp(table, row, op);
      } catch {
        await queueOp(table, row, op);
      }
    } else {
      await queueOp(table, row, op);
    }
  }
}

export async function mutateMany(table, rows) {
  if (!currentUserId) throw new Error('Usuário não autenticado');
  if (!rows.length) return;
  const now = new Date().toISOString();
  for (const r of rows) {
    r.user_id = currentUserId;
    r.updated_at = now;
  }
  await localdb.bulkPut(table, rows);
  // o usuário demo não sincroniza com a nuvem
  if (isSupabaseConfigured && currentUserId !== 'demo') {
    if (navigator.onLine) {
      try {
        const { error } = await supabase.from(table).insert(rows);
        if (error) throw error;
      } catch {
        for (const r of rows) await queueOp(table, r, 'insert');
      }
    } else {
      for (const r of rows) await queueOp(table, r, 'insert');
    }
  }
}

/* ----------------------------- sincronização ----------------------------- */

/** Erros permanentes (4xx, violação de constraint/permissão) não melhoram com retry */
function isPermanentError(e) {
  const status = e?.status ?? e?.code;
  if (typeof status === 'number') return status >= 400 && status < 500 && status !== 429;
  if (typeof status === 'string' && /^2[2-4]/.test(status)) return true; // código SQL do Postgres
  return false;
}

export async function flushQueue() {
  // usuário demo nunca enfileira operações para a nuvem
  if (!isSupabaseConfigured || !navigator.onLine || currentUserId === 'demo') {
    const pending = (await localdb.getQueue()).length;
    return { flushed: 0, pending };
  }
  const queue = await localdb.getQueue();
  let flushed = 0;
  for (const item of queue) {
    try {
      await remoteOp(item.table, item.row, item.op);
      // devolve ao cache local o que foi sincronizado (consistência após pullAll)
      if (item.op === 'insert' || item.op === 'update') {
        await localdb.put(item.table, item.row);
      }
      await localdb.removeFromQueue(item.id);
      flushed++;
    } catch (e) {
      if (isPermanentError(e)) {
        console.warn('[flushQueue] descartando operação inválida', item.table, item.op, e.message);
        await localdb.removeFromQueue(item.id);
        flushed++;
        continue;
      }
      break; // sem conexão (ou erro transitório): para e tenta de novo no próximo ciclo
    }
  }
  return { flushed, pending: (await localdb.getQueue()).length };
}

export async function pullAll(userId) {
  if (!supabase) return;
  try {
    for (const table of TABLES) {
      const { data, error } = await supabase.from(table).select('*').eq('user_id', userId);
      if (error) throw error;
      const queue = await localdb.getQueue();
      const hasPendingOps = queue.some((q) => q.table === table);
      if (data?.length || !hasPendingOps) {
        await localdb.clear(table);
        if (data?.length) await localdb.bulkPut(table, data);
      }
    }
    await localdb.metaSet('lastSync', Date.now());
  } catch (e) {
    console.warn('[pullAll] sem conexão — mantendo dados locais', e.message);
  }
}

/* ----------------------------- geradores ----------------------------- */

/**
 * Prepara o repositório para um usuário.
 * A cache IndexedDB pertence ao usuário atual (meta `cache_user`) e só é
 * limpa quando o usuário muda — assim, dados locais sobrevivem a reloads
 * e ao uso offline.
 * - usuário novo (demo): semeia dados de demonstração
 * - usuário novo (supabase): garante categorias padrão e puxa da nuvem
 * - mesmo usuário: mantém a cache e puxa da nuvem em segundo plano
 */
export async function bootstrap(userId, { demo = false } = {}) {
  currentUserId = userId;
  const cacheUser = await localdb.metaGet('cache_user');

  if (cacheUser !== userId) {
    await localdb.clearAll();
    await localdb.metaSet('cache_user', userId);

    if (demo) {
      const { categorias, lancamentos, contas } = buildDemoData(userId);
      await localdb.bulkPut('categorias', categorias);
      await localdb.bulkPut('lancamentos', lancamentos);
      await localdb.bulkPut('contas_recorrentes', contas);
    } else {
      // categorias padrão (local + nuvem)
      const cats = defaultCategories(userId);
      await localdb.bulkPut('categorias', cats);
      for (const c of cats) {
        try {
          await remoteOp('categorias', c, 'insert');
        } catch {
          await queueOp('categorias', c, 'insert');
        }
      }
      await pullAll(userId);
    }
  } else {
    // mesmo usuário: mantém cache local.
    // 1º) sincroniza pendências (evita que o pullAll apague dados criados offline)
    // 2º) depois atualiza o cache a partir da nuvem
    await flushQueue();
    if (!demo) await pullAll(userId);
  }
  await flushQueue();
}

/** Limpa toda a cache local (usado ao sair da conta ou reiniciar a demo) */
export async function resetLocalCache() {
  await localdb.clearAll();
  await localdb.clearQueue();
  await localdb.metaSet('cache_user', null);
}

/* --------------------------- contas recorrentes --------------------------- */

function daysInMonth(y, m) {
  return new Date(y, m + 1, 0).getDate();
}

/**
 * Gera os lançamentos mensais de uma conta a partir do mês atual
 * até o limite (gerar_ate ou 12 meses à frente).
 */
export function generateLancamentos(conta) {
  const hoje = new Date();
  const rows = [];
  // Sempre inclui o mês atual
  const start = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  let ate;
  if (conta.gerar_ate) {
    const parts = String(conta.gerar_ate).split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10); // 1..12
    if (!isNaN(year) && !isNaN(month)) {
      // Fim do mês limite (último dia, 23:59:59)
      ate = new Date(year, month, 0, 23, 59, 59);
    } else {
      ate = new Date(conta.gerar_ate);
    }
  } else {
    // Padrão: 12 meses à frente a partir do mês atual (fim do 12º mês)
    ate = new Date(hoje.getFullYear(), hoje.getMonth() + 12, 0, 23, 59, 59);
  }

  const iter = new Date(start);
  let lastDateISO = null;
  while (iter <= ate) {
    const day = Math.min(conta.dia_vencimento, daysInMonth(iter.getFullYear(), iter.getMonth()));
    const data = toISODate(new Date(iter.getFullYear(), iter.getMonth(), day));
    rows.push({
      id: makeId(),
      user_id: conta.user_id || currentUserId,
      conta_id: conta.id,
      tipo: 'despesa',
      valor: conta.valor,
      descricao: conta.nome,
      categoria_id: conta.categoria_id,
      data,
      forma_pagamento: conta.forma_pagamento || 'Boleto',
      pago: false,
      data_pagamento: null,
      recorrencia: 'mensal',
      anexo_url: null,
      observacao: conta.observacao || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    lastDateISO = data;
    iter.setMonth(iter.getMonth() + 1);
  }
  return { rows, geradoAte: lastDateISO };
}

/** Recria e sincroniza os lançamentos de uma conta em todos os meses (ao editar nome/valor/dia/categoria) */
export async function regenerateConta(conta) {
  const mesAtual = toISODate(new Date()).slice(0, 7);
  const todos = await localdb.getAll('lancamentos');

  // Atualiza nome, categoria e forma de pagamento de lançamentos passados não pagos desta conta
  const passadosNaoPagos = todos.filter(
    (l) => l.conta_id === conta.id && !l.pago && l.data.slice(0, 7) < mesAtual,
  );
  for (const l of passadosNaoPagos) {
    await mutate(
      'lancamentos',
      {
        ...l,
        descricao: conta.nome,
        categoria_id: conta.categoria_id,
        forma_pagamento: conta.forma_pagamento || l.forma_pagamento,
        observacao: conta.observacao || l.observacao,
      },
      'update',
    );
  }

  // Remove os lançamentos não pagos a partir do mês atual para recriar com os novos dados
  const futuros = todos.filter(
    (l) => l.conta_id === conta.id && !l.pago && l.data.slice(0, 7) >= mesAtual,
  );
  for (const l of futuros) {
    await mutate('lancamentos', { id: l.id }, 'delete');
  }

  const { rows, geradoAte } = generateLancamentos(conta);
  await mutateMany('lancamentos', rows);
  return { rows, geradoAte };
}


/* -------------------------------- storage -------------------------------- */

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** Faz upload do comprovante. Sem Supabase, guarda como data URL (demo). */
export async function uploadComprovante(userId, file) {
  if (!supabase) return fileToDataURL(file);
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${userId}/${makeId()}.${ext}`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type || 'application/octet-stream',
  });
  if (error) throw error;
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
