// View: Contas e Boletos (contas recorrentes)
import { centsToBRL, parseBRLToCents } from '../utils/money.js';
import { todayISO, formatDateBR } from '../utils/date.js';
import { FORMAS_PAGAMENTO } from '../utils/constants.js';
import { refreshIcons } from '../utils/icons.js';

const emptyForm = () => ({
  id: null,
  nome: '',
  valorStr: '',
  diaVencimento: 5,
  categoriaId: null,
  formaPagamento: '',
  linhaDigitavel: '',
  gerarAte: '',
  ativa: true,
  observacao: '',
});

export function contasPage() {
  return {
    filtroAtivas: true,
    formOpen: false,
    form: emptyForm(),
    formSalvando: false,
    formErro: '',

    get contas() {
      return this.$store.data.contas;
    },
    get visiveis() {
      if (this.filtroAtivas) return this.contas.filter((c) => c.ativa);
      return this.contas;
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
    brl(v) {
      return centsToBRL(v);
    },
    formatDateBR(iso) {
      return formatDateBR(iso);
    },
    FORMAS: FORMAS_PAGAMENTO,

    /** Próximo lançamento não pago da conta (mais próximo) */
    proximoLancamento(c) {
      const hoje = todayISO();
      const futuros = this.$store.data.lancamentos
        .filter((l) => l.conta_id === c.id && !l.pago)
        .sort((a, b) => (a.data < b.data ? -1 : 1));
      return futuros.find((l) => l.data >= hoje) || futuros[0] || null;
    },
    diasAte(l) {
      if (!l) return null;
      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      const [y, m, d] = l.data.split('-').map(Number);
      const alvo = new Date(y, m - 1, d);
      return Math.round((alvo - hoje) / 86400000);
    },
    statusConta(c) {
      const l = this.proximoLancamento(c);
      if (!l) return { label: 'Sem lançamentos', cls: 'badge-ghost' };
      const dias = this.diasAte(l);
      if (dias < 0) return { label: 'Vencido', cls: 'badge-error' };
      if (dias <= 3) return { label: `Vence em ${dias}d`, cls: 'badge-warning' };
      return { label: `Vence ${formatDateBR(l.data)}`, cls: 'badge-info' };
    },
    geradosCount(c) {
      return this.$store.data.lancamentos.filter((l) => l.conta_id === c.id).length;
    },

    /* ----------------------------- formulário ----------------------------- */
    novo() {
      this.form = emptyForm();
      this.form.categoriaId =
        this.$store.data.catByTipo('despesa').find((c) => c.nome === 'Contas')?.id ||
        this.$store.data.catByTipo('despesa')[0]?.id ||
        null;
      this.formOpen = true;
    },
    abrir(c) {
      this.form = {
        id: c.id,
        nome: c.nome,
        valorStr: (c.valor / 100).toFixed(2).replace('.', ','),
        diaVencimento: c.dia_vencimento,
        categoriaId: c.categoria_id,
        formaPagamento: c.forma_pagamento || '',
        linhaDigitavel: c.linha_digitavel || '',
        gerarAte: c.gerar_ate || '',
        ativa: c.ativa,
        observacao: c.observacao || '',
      };
      this.formOpen = true;
    },
    fechar() {
      this.formOpen = false;
      this.formErro = '';
    },
    get formTitulo() {
      return this.form.id ? 'Editar conta' : 'Nova conta recorrente';
    },
    get categoriasDespesa() {
      return this.$store.data.catByTipo('despesa');
    },
    get podeSalvar() {
      return (
        this.form.nome.trim() &&
        parseBRLToCents(this.form.valorStr) > 0 &&
        this.form.categoriaId &&
        this.form.diaVencimento >= 1 &&
        this.form.diaVencimento <= 31 &&
        !this.formSalvando
      );
    },

    async salvar() {
      if (!this.podeSalvar) return;
      this.formSalvando = true;
      this.formErro = '';
      try {
        const payload = {
          nome: this.form.nome.trim(),
          valor: parseBRLToCents(this.form.valorStr),
          dia_vencimento: Number(this.form.diaVencimento),
          categoria_id: this.form.categoriaId,
          forma_pagamento: this.form.formaPagamento || null,
          linha_digitavel: this.form.linhaDigitavel.trim() || null,
          gerar_ate: this.form.gerarAte || null,
          ativa: this.form.ativa,
          observacao: this.form.observacao.trim() || null,
        };
        if (this.form.id) {
          const antiga = this.$store.data.contas.find((c) => c.id === this.form.id);
          await this.$store.data.updateConta(this.form.id, payload);
          // valor ou dia mudaram → recria lançamentos futuros
          if (antiga && (antiga.valor !== payload.valor || antiga.dia_vencimento !== payload.dia_vencimento)) {
            await this.$store.data.regenerateConta(this.form.id);
            this.$store.ui.pushToast('Conta atualizada e lançamentos futuros recriados', 'success');
          } else {
            this.$store.ui.pushToast('Conta atualizada', 'success');
          }
        } else {
          await this.$store.data.addConta(payload);
          this.$store.ui.pushToast('Conta criada — lançamentos dos próximos meses gerados', 'success');
        }
        this.fechar();
      } catch (e) {
        console.error(e);
        this.formErro = e.message || 'Não foi possível salvar.';
      } finally {
        this.formSalvando = false;
      }
    },

    async alternarAtiva(c) {
      const nova = await this.$store.data.updateConta(c.id, { ativa: !c.ativa });
      this.$store.ui.pushToast(nova.ativa ? 'Conta ativada' : 'Conta desativada', 'info');
    },

    async regenerar(c) {
      const ok = await this.$store.ui.confirm({
        title: 'Gerar lançamentos novamente?',
        message: `Os lançamentos futuros não pagos de "${c.nome}" serão recriados a partir de hoje.`,
        confirmText: 'Gerar',
      });
      if (!ok) return;
      await this.$store.data.regenerateConta(c.id);
      this.$store.ui.pushToast('Lançamentos recriados', 'success');
    },

    async excluir(c) {
      const ok = await this.$store.ui.confirm({
        title: 'Excluir conta?',
        message: `"${c.nome}" será excluída. Os lançamentos já gerados são mantidos.`,
        confirmText: 'Excluir',
        danger: true,
      });
      if (!ok) return;
      await this.$store.data.removeConta(c.id);
      this.$store.ui.pushToast('Conta excluída', 'info');
    },

    init() {
      this.$store.data.ensureLoaded();
      this.$watch('formOpen', (v) => {
        const d = this.$el.querySelector('#modal-conta');
        if (!d) return;
        if (v) {
          if (typeof d.showModal === 'function') d.showModal();
          this.$nextTick(refreshIcons);
        } else if (typeof d.close === 'function') {
          d.close();
        }
      });
      this.$watch('contas.length', () => this.$nextTick(refreshIcons));
    },
  };
}
