// Camada de persistência local (localStorage) — cache offline + fila de sincronização.
// Substituiu o IndexedDB: mesma API, porém síncrona e sem versionamento.
const KEY = 'bp_local';
const TABLES = ['categorias', 'lancamentos', 'contas_recorrentes', 'participantes'];

const emptyState = () => ({
  categorias: [],
  lancamentos: [],
  contas_recorrentes: [],
  participantes: [],
  queue: [],
  meta: {},
});

function readState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    return { ...emptyState(), ...JSON.parse(raw) };
  } catch {
    return emptyState();
  }
}

function writeState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    // limite de ~5 MB (comprovantes em data URL podem estourar)
    console.warn('[localdb] localStorage cheio ou indisponível', e.message);
  }
}

let queueSeq = 0;

export const localdb = {
  async getAll(store) {
    return readState()[store] || [];
  },

  async get(store, key) {
    return (readState()[store] || []).find((r) => r.id === key) || null;
  },

  async put(store, row) {
    const s = readState();
    const rows = s[store];
    const i = rows.findIndex((r) => r.id === row.id);
    if (i >= 0) rows[i] = row;
    else rows.push(row);
    writeState(s);
  },

  async bulkPut(store, rows) {
    if (!rows.length) return;
    const s = readState();
    const map = new Map(s[store].map((r) => [r.id, r]));
    for (const r of rows) map.set(r.id, r);
    s[store] = [...map.values()];
    writeState(s);
  },

  async delete(store, id) {
    const s = readState();
    s[store] = s[store].filter((r) => r.id !== id);
    writeState(s);
  },

  async clear(store) {
    const s = readState();
    s[store] = [];
    writeState(s);
  },

  async clearAll() {
    const s = readState();
    for (const t of TABLES) s[t] = [];
    writeState(s);
  },

  // ---- fila de sincronização ----
  async enqueue(item) {
    const s = readState();
    s.queue.push({ id: `${Date.now()}-${++queueSeq}`, ...item });
    writeState(s);
  },

  async getQueue() {
    return readState().queue;
  },

  async removeFromQueue(id) {
    const s = readState();
    s.queue = s.queue.filter((q) => q.id !== id);
    writeState(s);
  },

  async clearQueue() {
    const s = readState();
    s.queue = [];
    writeState(s);
  },

  // ---- metadados (chave → valor) ----
  async metaGet(key) {
    return readState().meta[key] ?? null;
  },

  async metaSet(key, value) {
    const s = readState();
    s.meta[key] = value;
    writeState(s);
  },
};
