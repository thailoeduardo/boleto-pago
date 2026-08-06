// Camada de persistência local (IndexedDB) — cache offline + fila de sincronização
const DB_NAME = 'boleto-pago';
const DB_VERSION = 1;
const TABLES = ['categorias', 'lancamentos', 'contas_recorrentes'];

let dbPromise = null;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      for (const t of TABLES) {
        if (!db.objectStoreNames.contains(t)) db.createObjectStore(t, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('queue')) {
        db.createObjectStore('queue', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB bloqueado por outra aba'));
  });
}

async function db() {
  if (!dbPromise) {
    // se a abertura falhar (ex.: bloqueada por outra aba), permite nova tentativa
    dbPromise = openDB().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const localdb = {
  async getAll(store) {
    const d = await db();
    return request(d.transaction(store).objectStore(store).getAll());
  },

  async get(store, key) {
    const d = await db();
    return request(d.transaction(store).objectStore(store).get(key));
  },

  async put(store, row) {
    const d = await db();
    return request(d.transaction(store, 'readwrite').objectStore(store).put(row));
  },

  async bulkPut(store, rows) {
    if (!rows.length) return;
    const d = await db();
    const tx = d.transaction(store, 'readwrite');
    const s = tx.objectStore(store);
    for (const r of rows) s.put(r);
    return new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  },

  async delete(store, id) {
    const d = await db();
    return request(d.transaction(store, 'readwrite').objectStore(store).delete(id));
  },

  async clear(store) {
    const d = await db();
    return request(d.transaction(store, 'readwrite').objectStore(store).clear());
  },

  async clearAll() {
    for (const t of TABLES) await this.clear(t);
  },

  // ---- fila de sincronização
  async enqueue(item) {
    const d = await db();
    return request(d.transaction('queue', 'readwrite').objectStore('queue').add(item));
  },

  async getQueue() {
    const d = await db();
    return request(d.transaction('queue').objectStore('queue').getAll());
  },

  async removeFromQueue(id) {
    const d = await db();
    return request(d.transaction('queue', 'readwrite').objectStore('queue').delete(id));
  },

  async clearQueue() {
    const d = await db();
    return request(d.transaction('queue', 'readwrite').objectStore('queue').clear());
  },

  // ---- metadados (chave → valor)
  async metaGet(key) {
    const d = await db();
    return request(d.transaction('meta').objectStore('meta').get(key));
  },

  async metaSet(key, value) {
    const d = await db();
    return request(d.transaction('meta', 'readwrite').objectStore('meta').put(value, key));
  },
};
