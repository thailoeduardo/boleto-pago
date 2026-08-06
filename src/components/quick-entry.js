// Entrada rápida de lançamento — poucos campos + teclado numérico (< 10s)
import Alpine from 'alpinejs';
import { centsToBRPlain } from '../utils/money.js';
import { todayISO } from '../utils/date.js';
import { refreshIcons } from '../utils/icons.js';

Alpine.data('quickEntry', () => ({
  tipo: 'despesa',
  cents: 0,
  descricao: '',
  categoriaId: null,
  saving: false,

  get open() {
    return this.$store.ui.quickOpen;
  },
  get displayValue() {
    return centsToBRPlain(this.cents);
  },
  get canSave() {
    return this.cents > 0 && this.categoriaId;
  },
  get categoriasByTipo() {
    return this.$store.data.catByTipo(this.tipo);
  },

  init() {
    this.$watch('$store.ui.quickOpen', (v) => {
      const d = this.$el;
      if (v) {
        this.reset();
        if (typeof d.showModal === 'function' && !d.open) d.showModal();
        this.$nextTick(refreshIcons);
      } else if (typeof d.close === 'function') {
        d.close();
      }
    });
    this.$watch('tipo', () => this.pickDefaultCategoria());
  },

  reset() {
    this.tipo = 'despesa';
    this.cents = 0;
    this.descricao = '';
    this.pickDefaultCategoria();
  },

  pickDefaultCategoria() {
    const list = this.categoriasByTipo;
    const current = this.categoriaId;
    if (!list.some((c) => c.id === current)) {
      this.categoriaId = list[0]?.id ?? null;
    }
  },

  press(key) {
    const max = 9999999999; // limite de ~R$ 100 milhões
    let next = this.cents;
    if (key === '00') next = this.cents * 100;
    else if (key === '0') next = this.cents * 10;
    else next = this.cents * 10 + Number(key);
    if (next <= max) this.cents = next;
  },

  backspace() {
    this.cents = Math.floor(this.cents / 10);
  },

  close() {
    this.$store.ui.quickOpen = false;
  },

  async save() {
    if (!this.canSave || this.saving) return;
    this.saving = true;
    try {
      await this.$store.data.addLancamento({
        tipo: this.tipo,
        valor: this.cents,
        descricao: this.descricao.trim(),
        categoria_id: this.categoriaId,
        data: todayISO(),
        forma_pagamento: null,
        pago: false,
        data_pagamento: null,
        recorrencia: '',
        anexo_url: null,
        observacao: null,
      });
      this.$store.ui.pushToast(
        `${this.tipo === 'despesa' ? 'Despesa' : 'Receita'} registrada com sucesso`,
        'success',
      );
      this.close();
    } catch (e) {
      console.error(e);
      this.$store.ui.pushToast('Não foi possível salvar', 'error');
    } finally {
      this.saving = false;
    }
  },
}));
