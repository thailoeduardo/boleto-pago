import Alpine from 'alpinejs';
import {
  bootstrap,
  mutate,
  mutateMany,
  pullAll,
  regenerateConta,
  generateLancamentos,
  uploadComprovante,
  getUserId,
} from '../db/repository.js';
import { localdb } from '../db/localdb.js';
import { makeId } from '../db/seed.js';
import { parseISO, toISODate, daysInMonth } from '../utils/date.js';

Alpine.store('data', {
  lancamentos: [],
  categorias: [],
  contas: [],
  ready: false,
  loading: false,
  version: 0,

  bump() {
    this.version++;
  },

  async loadFromLocal() {
    this.loading = true;
    try {
      let categorias = await localdb.getAll('categorias');
      const lancamentos = await localdb.getAll('lancamentos');
      const contas = await localdb.getAll('contas_recorrentes');

      // Deduplica categorias por (nome + tipo) e purge duplicatas do IndexedDB
      const seen = new Set();
      const uniqueCats = [];
      const dupIdsToRemove = [];
      for (const c of categorias) {
        const key = `${(c.nome || '').trim().toLowerCase()}:${c.tipo}`;
        if (seen.has(key)) {
          dupIdsToRemove.push(c.id);
        } else {
          seen.add(key);
          uniqueCats.push(c);
        }
      }
      if (dupIdsToRemove.length) {
        for (const id of dupIdsToRemove) {
          await localdb.delete('categorias', id);
        }
      }
      categorias = uniqueCats;

      const firstLoad = !this.ready;
      const changed =
        categorias.length !== this.categorias.length ||
        lancamentos.length !== this.lancamentos.length ||
        contas.length !== this.contas.length;
      this.categorias = categorias;
      this.lancamentos = lancamentos;
      this.contas = contas;
      this.ready = true;
      // só dispara a re-renderização (gráficos etc.) quando algo mudou de verdade
      if (changed || firstLoad) this.bump();
    } finally {
      this.loading = false;
    }
  },

  async ensureLoaded() {
    if (this.ready) return;
    await this.loadFromLocal();
  },

  async syncWithCloud(userId, demo = false) {
    await bootstrap(userId, { demo });
    await this.loadFromLocal();
  },

  async refreshFromCloud() {
    const auth = Alpine.store('auth');
    if (auth.user && !auth.demoMode) {
      await pullAll(auth.user.id);
      await this.loadFromLocal();
    }
  },

  /* ----------------------------- helpers ----------------------------- */
  categoria(id) {
    return this.categorias.find((c) => c.id === id) || null;
  },
  catName(id) {
    return this.categoria(id)?.nome || 'Sem categoria';
  },
  catIcon(id) {
    return this.categoria(id)?.icone || 'Tag';
  },
  catColor(id) {
    return this.categoria(id)?.cor || '#94a3b8';
  },
  catByTipo(tipo) {
    return this.categorias.filter((c) => c.tipo === tipo);
  },

  /* --------------------------- lançamentos --------------------------- */
  async addLancamento(l) {
    const userId = getUserId();
    const baseRow = {
      id: makeId(),
      user_id: userId,
      ...l,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (l.recorrencia === 'mensal' || l.recorrencia === 'anual') {
      const rows = [baseRow];
      const count = l.recorrencia === 'mensal' ? 11 : 4; // gera +11 meses (total 12) ou +4 anos (total 5)
      const startDate = parseISO(l.data) || new Date();
      const baseDay = startDate.getDate();

      for (let i = 1; i <= count; i++) {
        let y, m, d;
        if (l.recorrencia === 'mensal') {
          y = startDate.getFullYear();
          m = startDate.getMonth() + i;
        } else {
          y = startDate.getFullYear() + i;
          m = startDate.getMonth();
        }
        const maxDay = daysInMonth(y, m);
        d = Math.min(baseDay, maxDay);
        const nextDate = toISODate(new Date(y, m, d));

        rows.push({
          ...baseRow,
          id: makeId(),
          data: nextDate,
          pago: false,
          data_pagamento: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }

      await mutateMany('lancamentos', rows);
      await this.loadFromLocal();
      this.bump();
      return baseRow;
    } else {
      await mutate('lancamentos', baseRow, 'insert');
      this.lancamentos = [baseRow, ...this.lancamentos];
      this.bump();
      return baseRow;
    }
  },

  async updateLancamento(id, patch) {
    const existing = this.lancamentos.find((l) => l.id === id);
    if (!existing) return null;
    const row = { ...existing, ...patch };
    await mutate('lancamentos', row, 'update');
    this.lancamentos = this.lancamentos.map((l) => (l.id === id ? row : l));
    this.bump();
    return row;
  },

  async removeLancamento(id) {
    await mutate('lancamentos', { id }, 'delete');
    this.lancamentos = this.lancamentos.filter((l) => l.id !== id);
    this.bump();
  },

  async togglePago(l) {
    const pago = !l.pago;
    return this.updateLancamento(l.id, {
      pago,
      data_pagamento: pago ? l.data : null,
    });
  },

  /* ---------------------------- categorias ---------------------------- */
  async addCategoria(c) {
    const row = {
      id: makeId(),
      ...c,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await mutate('categorias', row, 'insert');
    this.categorias = [...this.categorias, row];
    this.bump();
    return row;
  },

  async updateCategoria(id, patch) {
    const existing = this.categorias.find((c) => c.id === id);
    if (!existing) return null;
    const row = { ...existing, ...patch };
    await mutate('categorias', row, 'update');
    this.categorias = this.categorias.map((c) => (c.id === id ? row : c));
    this.bump();
    return row;
  },

  async removeCategoria(id) {
    await mutate('categorias', { id }, 'delete');
    this.categorias = this.categorias.filter((c) => c.id !== id);
    this.bump();
  },

  /* ------------------------- contas recorrentes ------------------------- */
  async addConta(conta) {
    const now = new Date().toISOString();
    const userId = getUserId();

    let gerarAte = conta.gerar_ate || null;
    if (gerarAte && gerarAte.length === 7) {
      const [y, m] = gerarAte.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      gerarAte = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    }

    const row = {
      id: makeId(),
      user_id: userId,
      ...conta,
      gerar_ate: gerarAte,
      forma_pagamento: conta.forma_pagamento || null,
      linha_digitavel: conta.linha_digitavel || null,
      observacao: conta.observacao || null,
      created_at: now,
      updated_at: now,
    };

    // gera os lançamentos a partir do mês atual
    const { rows, geradoAte } = generateLancamentos(row);
    row.gerado_ate = geradoAte;

    await mutate('contas_recorrentes', row, 'insert');
    if (rows.length) {
      await mutateMany('lancamentos', rows);
    }
    await this.loadFromLocal();
    this.bump();
    return row;
  },

  async updateConta(id, patch) {
    const existing = this.contas.find((c) => c.id === id);
    if (!existing) return null;
    const row = { ...existing, ...patch };

    if (row.gerar_ate && row.gerar_ate.length === 7) {
      const [y, m] = row.gerar_ate.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      row.gerar_ate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    } else if (!row.gerar_ate) {
      row.gerar_ate = null;
    }

    await mutate('contas_recorrentes', row, 'update');
    this.contas = this.contas.map((c) => (c.id === id ? row : c));
    this.bump();
    return row;
  },

  /** Recria os lançamentos futuros (valor/dia alterados ou botão "Gerar") */
  async regenerateConta(id) {
    const existing = this.contas.find((c) => c.id === id);
    if (!existing) return null;
    const { geradoAte } = await regenerateConta(existing);
    const row = { ...existing, gerado_ate: geradoAte };
    await mutate('contas_recorrentes', row, 'update');
    this.contas = this.contas.map((c) => (c.id === id ? row : c));
    await this.loadFromLocal();
    this.bump();
    return row;
  },

  async removeConta(id) {
    await mutate('contas_recorrentes', { id }, 'delete');
    this.contas = this.contas.filter((c) => c.id !== id);
    this.bump();
  },

  /* ------------------------------ outros ------------------------------ */
  async uploadAnexo(file) {
    const auth = Alpine.store('auth');
    if (!auth.user || !file) return null;
    return uploadComprovante(auth.user.id, file);
  },

  async bulkImport({ categorias = [], lancamentos = [], contas = [] }) {
    if (categorias.length) await mutateMany('categorias', categorias);
    if (lancamentos.length) await mutateMany('lancamentos', lancamentos);
    if (contas.length) await mutateMany('contas_recorrentes', contas);
    await this.loadFromLocal();
  },
});
