// Store de dados: leitura reativa de lançamentos, categorias e contas
import Alpine from 'alpinejs';
import {
  bootstrap,
  mutate,
  mutateMany,
  pullAll,
  regenerateConta,
  generateLancamentos,
  uploadComprovante,
} from '../db/repository.js';
import { localdb } from '../db/localdb.js';
import { makeId } from '../db/seed.js';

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
      const categorias = await localdb.getAll('categorias');
      const lancamentos = await localdb.getAll('lancamentos');
      const contas = await localdb.getAll('contas_recorrentes');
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
    const row = {
      id: makeId(),
      ...l,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await mutate('lancamentos', row, 'insert');
    this.lancamentos = [row, ...this.lancamentos];
    this.bump();
    return row;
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
    const row = {
      id: makeId(),
      ...conta,
      created_at: now,
      updated_at: now,
    };
    // gera os lançamentos dos próximos meses
    const { rows, geradoAte } = generateLancamentos(row);
    await mutate('contas_recorrentes', row, 'insert');
    await mutateMany('lancamentos', rows);
    row.gerado_ate = geradoAte;
    await mutate('contas_recorrentes', row, 'update');
    this.contas = [...this.contas, row];
    await this.loadFromLocal();
    this.bump();
    return row;
  },

  async updateConta(id, patch) {
    const existing = this.contas.find((c) => c.id === id);
    if (!existing) return null;
    const row = { ...existing, ...patch };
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
