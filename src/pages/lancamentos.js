// Página: Lançamentos (extrato)
import Alpine from 'alpinejs';
import { startApp } from './boot.js';
import { centsToBRL, parseBRLToCents, centsToBRPlain, formatCurrencyInput } from '../utils/money.js';
import {
  todayISO,
  currentMonthKey,
  monthKeyOf,
  formatDateBR,
  formatDateBRShort,
  shiftMonthKey,
  formatMonthBR,
} from '../utils/date.js';
import { FORMAS_PAGAMENTO, RECORRENCIAS } from '../utils/constants.js';

const emptyForm = () => ({
  id: null,
  tipo: 'despesa',
  valorStr: '',
  descricao: '',
  categoriaId: null,
  data: todayISO(),
  formaPagamento: '',
  recorrencia: '',
  pago: false,
  observacao: '',
  anexoUrl: null,
  anexoNome: null,
});

function lancamentosPage() {
  return {
    filtroMes: currentMonthKey(),
    filtroMesAtivo: true,
    filtroTipo: 'todos',
    filtroCategoria: 'todas',
    busca: '',
    menuAbertoId: null,

    formOpen: false,
    form: emptyForm(),
    formSalvando: false,
    anexoCarregando: false,
    formErro: '',

    get L() {
      return this.$store.data.lancamentos;
    },
    get categorias() {
      return this.$store.data.categorias;
    },
    get categoriasFiltro() {
      return this.categorias.filter((c) => c.tipo === 'despesa' || c.tipo === 'receita');
    },

    /* ----------------------------- filtros ----------------------------- */
    get filtrados() {
      let rows = this.L;
      const mes = this.filtroMesAtivo ? this.filtroMes : null;
      if (mes) rows = rows.filter((l) => monthKeyOf(l.data) === mes);
      if (this.filtroTipo !== 'todos') rows = rows.filter((l) => l.tipo === this.filtroTipo);
      if (this.filtroCategoria !== 'todas') {
        rows = rows.filter((l) => l.categoria_id === this.filtroCategoria);
      }
      if (this.busca.trim()) {
        const q = this.busca.trim().toLowerCase();
        rows = rows.filter(
          (l) =>
            l.descricao?.toLowerCase().includes(q) ||
            this.$store.data.catName(l.categoria_id).toLowerCase().includes(q),
        );
      }
      return rows.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
    },

    /** Lançamentos agrupados por data (para a lista) */
    get grupos() {
      const groups = [];
      const map = new Map();
      for (const l of this.filtrados) {
        if (!map.has(l.data)) {
          const g = { data: l.data, items: [], total: 0 };
          map.set(l.data, g);
          groups.push(g);
        }
        const g = map.get(l.data);
        g.items.push(l);
        g.total += l.tipo === 'receita' ? l.valor : -l.valor;
      }
      return groups;
    },

    get totalFiltrado() {
      return this.filtrados.reduce(
        (s, l) => s + (l.tipo === 'receita' ? l.valor : -l.valor),
        0,
      );
    },

    alternarMesAtivo() {
      this.filtroMesAtivo = !this.filtroMesAtivo;
    },

    mesAnterior() {
      this.filtroMes = shiftMonthKey(this.filtroMes, -1);
      this.filtroMesAtivo = true;
    },

    proximoMes() {
      this.filtroMes = shiftMonthKey(this.filtroMes, 1);
      this.filtroMesAtivo = true;
    },

    get mesFormatado() {
      return formatMonthBR(this.filtroMes);
    },

    get eMesAtual() {
      return this.filtroMes === currentMonthKey();
    },

    get temFiltroAtivo() {
      return (
        this.filtroTipo !== 'todos' ||
        this.filtroCategoria !== 'todas' ||
        this.busca.trim() !== '' ||
        !this.filtroMesAtivo
      );
    },

    limparFiltros() {
      this.filtroTipo = 'todos';
      this.filtroCategoria = 'todas';
      this.busca = '';
      this.filtroMesAtivo = true;
      this.filtroMes = currentMonthKey();
    },

    irParaMesAtual() {
      this.filtroMes = currentMonthKey();
      this.filtroMesAtivo = true;
    },

    abrirSeletorMes(e) {
      const parent = e?.currentTarget?.closest('.join') || e?.currentTarget?.parentElement;
      const input = parent?.querySelector('input[type="month"]');
      if (input) {
        if (typeof input.showPicker === 'function') {
          try {
            input.showPicker();
          } catch {
            input.focus();
            input.click();
          }
        } else {
          input.focus();
          input.click();
        }
      }
    },

    get totalReceitasFiltrado() {
      return this.filtrados
        .filter((l) => l.tipo === 'receita')
        .reduce((s, l) => s + l.valor, 0);
    },

    get totalDespesasFiltrado() {
      return this.filtrados
        .filter((l) => l.tipo === 'despesa')
        .reduce((s, l) => s + l.valor, 0);
    },

    /* ------------------------------ helpers ------------------------------ */
    brl(v) {
      return centsToBRL(v);
    },
    formatGroupHeader(iso) {
      if (!iso) return '—';
      try {
        const cleanIso = String(iso).slice(0, 10);
        const parts = cleanIso.split('-').map(Number);
        if (parts.length !== 3 || parts.some(isNaN)) return String(iso);
        const [y, m, d] = parts;
        const dateBR = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;

        if (cleanIso === todayISO()) {
          return `Hoje, ${dateBR}`;
        }

        const dateObj = new Date(`${cleanIso}T12:00:00`);
        const rawWeekday = dateObj.toLocaleDateString('pt-BR', { weekday: 'long' });
        const capitalizedWeekday = rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1);

        return `${capitalizedWeekday}, ${dateBR}`;
      } catch (err) {
        console.error('Erro ao formatar data do grupo:', err);
        return String(iso);
      }
    },
    catName(id) {
      return this.$store.data.catName(id);
    },
    catIcon(id) {
      return this.$store.data.catIcon(id);
    },
    catColor(id) {
      return this.$store.data.catColor(id);
    },
    FORMAS: FORMAS_PAGAMENTO,
    RECORRENCIAS,

    /* ------------------------------- ações ------------------------------- */
    toggleMenu(id) {
      this.menuAbertoId = this.menuAbertoId === id ? null : id;
    },

    async togglePago(l) {
      await this.$store.data.togglePago(l);
      const pago = !l.pago;
      this.$store.ui.pushToast(
        pago
          ? `${l.tipo === 'receita' ? 'Recebido' : 'Pago'} ✓`
          : 'Marcado como pendente',
        'success',
      );
    },

    async excluir(l) {
      const ok = await this.$store.ui.confirm({
        title: 'Excluir lançamento?',
        message: `"${l.descricao || 'Lançamento'}" de ${this.brl(l.valor)} será removido permanentemente.`,
        confirmText: 'Excluir',
        danger: true,
      });
      if (!ok) return;
      await this.$store.data.removeLancamento(l.id);
      this.$store.ui.pushToast('Lançamento excluído', 'info');
    },

    async duplicar(l) {
      const copia = await this.$store.data.addLancamento({
        tipo: l.tipo,
        valor: l.valor,
        descricao: l.descricao,
        categoria_id: l.categoria_id,
        data: todayISO(),
        forma_pagamento: l.forma_pagamento,
        pago: false,
        data_pagamento: null,
        recorrencia: l.recorrencia,
        anexo_url: null,
        observacao: l.observacao,
      });
      this.$store.ui.pushToast('Lançamento duplicado', 'success');
      this.openForm(copia);
    },

    /* ------------------------------- formulário ------------------------------- */
    novo() {
      this.form = emptyForm();
      this.form.categoriaId = this.$store.data.catByTipo('despesa')[0]?.id ?? null;
      this.formOpen = true;
    },

    openForm(l) {
      this.form = {
        id: l.id,
        tipo: l.tipo,
        valorStr: centsToBRPlain(l.valor),
        descricao: l.descricao || '',
        categoriaId: l.categoria_id || null,
        data: l.data,
        formaPagamento: l.forma_pagamento || '',
        recorrencia: l.recorrencia || '',
        pago: l.pago,
        observacao: l.observacao || '',
        anexoUrl: l.anexo_url || null,
        anexoNome: null,
      };
      if (!this.form.categoriaId) {
        this.form.categoriaId = this.$store.data.catByTipo(l.tipo)[0]?.id ?? null;
      }
      this.formOpen = true;
    },

    formatValorInput(e) {
      this.form.valorStr = formatCurrencyInput(e.target.value);
    },

    fecharForm() {
      this.formOpen = false;
      this.formErro = '';
      this.form.anexoNome = null;
    },

    get formTitulo() {
      return this.form.id ? 'Editar lançamento' : 'Novo lançamento';
    },
    get formValorDisplay() {
      const cents = parseBRLToCents(this.form.valorStr);
      return cents ? centsToBRL(cents) : 'R$ 0,00';
    },
    get categoriasForm() {
      return this.$store.data.catByTipo(this.form.tipo);
    },
    mudaTipoForm() {
      const list = this.categoriasForm;
      if (!list.some((c) => c.id === this.form.categoriaId)) {
        this.form.categoriaId = list[0]?.id ?? null;
      }
    },
    get podeSalvar() {
      return parseBRLToCents(this.form.valorStr) > 0 && this.form.categoriaId && !this.formSalvando;
    },

    mudaTipoForm() {
      const list = this.categoriasForm;
      if (!list.some((c) => c.id === this.form.categoriaId)) {
        this.form.categoriaId = list[0]?.id ?? null;
      }
    },

    async onAnexoSelecionado(e) {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) {
        this.$store.ui.pushToast('Arquivo muito grande (máx. 4 MB)', 'error');
        e.target.value = '';
        return;
      }
      this.anexoCarregando = true;
      try {
        this.form.anexoUrl = await this.$store.data.uploadAnexo(file);
        this.form.anexoNome = file.name;
        this.$store.ui.pushToast('Comprovante anexado', 'success');
      } catch (err) {
        console.error(err);
        this.$store.ui.pushToast('Falha ao enviar o comprovante', 'error');
      } finally {
        this.anexoCarregando = false;
        e.target.value = '';
      }
    },

    removerAnexo() {
      this.form.anexoUrl = null;
      this.form.anexoNome = null;
    },

    async salvarForm() {
      if (!this.podeSalvar) return;
      this.formSalvando = true;
      this.formErro = '';
      try {
        const payload = {
          tipo: this.form.tipo,
          valor: parseBRLToCents(this.form.valorStr),
          descricao: this.form.descricao.trim(),
          categoria_id: this.form.categoriaId,
          data: this.form.data,
          forma_pagamento: this.form.formaPagamento || null,
          pago: this.form.pago,
          data_pagamento: this.form.pago ? this.form.data : null,
          recorrencia: this.form.recorrencia,
          anexo_url: this.form.anexoUrl,
          observacao: this.form.observacao.trim() || null,
        };
        if (this.form.id) {
          await this.$store.data.updateLancamento(this.form.id, payload);
          this.$store.ui.pushToast('Lançamento atualizado', 'success');
        } else {
          await this.$store.data.addLancamento(payload);
          this.$store.ui.pushToast('Lançamento registrado', 'success');
        }
        this.fecharForm();
      } catch (err) {
        console.error(err);
        this.formErro = err.message || 'Não foi possível salvar.';
      } finally {
        this.formSalvando = false;
      }
    },

    /* ------------------------------ bootstrap ------------------------------ */
    init() {
      this.$store.data.ensureLoaded();
      this.$watch('formOpen', (v) => {
        const d = this.$el.querySelector('#modal-lancamento');
        if (!d) return;
        if (v) {
          if (typeof d.showModal === 'function') d.showModal();
        } else if (typeof d.close === 'function') {
          d.close();
        }
      });
    },
  };
}

Alpine.data('page', () => lancamentosPage());
startApp();
