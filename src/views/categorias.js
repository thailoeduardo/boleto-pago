// View: Categorias
import { centsToBRL, parseBRLToCents } from '../utils/money.js';
import { currentMonthKey, monthKeyOf } from '../utils/date.js';
import { ICON_OPTIONS } from '../utils/constants.js';
import { refreshIcons } from '../utils/icons.js';

const CORES = [
  '#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899',
  '#14b8a6', '#f97316', '#84cc16', '#64748b', '#0ea5e9', '#a855f7',
];

const emptyForm = () => ({
  id: null,
  nome: '',
  tipo: 'despesa',
  icone: 'Tag',
  cor: '#10b981',
  orcamentoStr: '',
});

export function categoriasPage() {
  return {
    filtroTipo: 'todas',
    formOpen: false,
    form: emptyForm(),
    formSalvando: false,
    formErro: '',
    ICONES: ICON_OPTIONS,
    CORES,

    get categorias() {
      return this.$store.data.categorias;
    },
    get visiveis() {
      if (this.filtroTipo === 'todas') return this.categorias;
      return this.categorias.filter((c) => c.tipo === this.filtroTipo);
    },
    get totalOrcado() {
      return this.categorias
        .filter((c) => c.orcamento_mensal)
        .reduce((s, c) => s + c.orcamento_mensal, 0);
    },
    get totalGasto() {
      const mes = currentMonthKey();
      return this.$store.data.lancamentos
        .filter((l) => l.tipo === 'despesa' && monthKeyOf(l.data) === mes)
        .reduce((s, l) => s + l.valor, 0);
    },

    brl(v) {
      return centsToBRL(v);
    },

    /** Gasto do mês na categoria */
    gastoMes(c) {
      const mes = currentMonthKey();
      return this.$store.data.lancamentos
        .filter((l) => l.categoria_id === c.id && monthKeyOf(l.data) === mes)
        .reduce((s, l) => s + l.valor, 0);
    },
    pctOrcamento(c) {
      if (!c.orcamento_mensal) return 0;
      return Math.min(100, Math.round((this.gastoMes(c) / c.orcamento_mensal) * 100));
    },
    barraCls(c) {
      if (!c.orcamento_mensal) return 'progress-primary';
      const p = this.pctOrcamento(c);
      if (p >= 100) return 'progress-error';
      if (p >= 80) return 'progress-warning';
      return 'progress-primary';
    },
    barraMsg(c) {
      if (!c.orcamento_mensal) return '';
      const p = this.pctOrcamento(c);
      const restante = c.orcamento_mensal - this.gastoMes(c);
      if (p >= 100) return `Orçamento estourado em ${this.brl(Math.abs(restante))}`;
      if (p >= 80) return `Atenção: restam ${this.brl(restante)}`;
      return `Restam ${this.brl(Math.max(0, restante))}`;
    },

    /* ----------------------------- formulário ----------------------------- */
    novo() {
      this.form = emptyForm();
      this.formOpen = true;
    },
    abrir(c) {
      this.form = {
        id: c.id,
        nome: c.nome,
        tipo: c.tipo,
        icone: c.icone || 'Tag',
        cor: c.cor || '#10b981',
        orcamentoStr: c.orcamento_mensal
          ? (c.orcamento_mensal / 100).toFixed(2).replace('.', ',')
          : '',
      };
      this.formOpen = true;
    },
    fechar() {
      this.formOpen = false;
      this.formErro = '';
    },
    get formTitulo() {
      return this.form.id ? 'Editar categoria' : 'Nova categoria';
    },
    get podeSalvar() {
      return this.form.nome.trim().length > 0 && !this.formSalvando;
    },

    async salvar() {
      if (!this.podeSalvar) return;
      this.formSalvando = true;
      this.formErro = '';
      try {
        const payload = {
          nome: this.form.nome.trim(),
          tipo: this.form.tipo,
          icone: this.form.icone,
          cor: this.form.cor,
          orcamento_mensal: parseBRLToCents(this.form.orcamentoStr) || null,
        };
        if (this.form.id) {
          await this.$store.data.updateCategoria(this.form.id, payload);
          this.$store.ui.pushToast('Categoria atualizada', 'success');
        } else {
          await this.$store.data.addCategoria(payload);
          this.$store.ui.pushToast('Categoria criada', 'success');
        }
        this.fechar();
      } catch (e) {
        console.error(e);
        this.formErro = e.message || 'Não foi possível salvar.';
      } finally {
        this.formSalvando = false;
      }
    },

    async excluir(c) {
      const usos = this.$store.data.lancamentos.filter((l) => l.categoria_id === c.id).length;
      const ok = await this.$store.ui.confirm({
        title: 'Excluir categoria?',
        message:
          usos > 0
            ? `A categoria "${c.nome}" está em uso por ${usos} lançamento${usos > 1 ? 's' : ''} (eles ficarão sem categoria).`
            : `A categoria "${c.nome}" será excluída.`,
        confirmText: 'Excluir',
        danger: true,
      });
      if (!ok) return;
      await this.$store.data.removeCategoria(c.id);
      this.$store.ui.pushToast('Categoria excluída', 'info');
    },

    init() {
      this.$store.data.ensureLoaded();
      this.$watch('formOpen', (v) => {
        const d = this.$el.querySelector('#modal-categoria');
        if (!d) return;
        if (v) {
          if (typeof d.showModal === 'function') d.showModal();
          this.$nextTick(refreshIcons);
        } else if (typeof d.close === 'function') {
          d.close();
        }
      });
      this.$watch('categorias.length', () => this.$nextTick(refreshIcons));
    },
  };
}
