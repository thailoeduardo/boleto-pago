// View: Relatórios
import { centsToBRL } from '../utils/money.js';
import { currentMonthKey, shiftMonthKey, formatMonthBR, monthKeyOf, daysInMonth } from '../utils/date.js';
import { downloadFile, lancamentosToCSV, dumpJSON, parseJSONImport } from '../utils/export.js';
import { areaChart } from '../components/charts.js';
import { refreshIcons } from '../utils/icons.js';

export function relatoriosPage() {
  return {
    mes: currentMonthKey(),
    importando: false,

    get L() {
      return this.$store.data.lancamentos;
    },
    get mesLabel() {
      return formatMonthBR(this.mes);
    },
    get doMes() {
      return this.L.filter((l) => monthKeyOf(l.data) === this.mes);
    },
    get receitas() {
      return this.doMes.filter((l) => l.tipo === 'receita').reduce((s, l) => s + l.valor, 0);
    },
    get despesas() {
      return this.doMes.filter((l) => l.tipo === 'despesa').reduce((s, l) => s + l.valor, 0);
    },
    get saldoPeriodo() {
      return this.receitas - this.despesas;
    },
    get maioresDespesas() {
      return this.doMes
        .filter((l) => l.tipo === 'despesa')
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 5);
    },
    get maiorValor() {
      return this.maioresDespesas[0]?.valor || 1;
    },

    brl(v) {
      return centsToBRL(v);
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

    navMes(delta) {
      this.mes = shiftMonthKey(this.mes, delta);
    },

    /* ------------------------------ gráfico ------------------------------ */
    _mounted: true,
    _chartTimer: null,

    init() {
      this.$store.data.ensureLoaded().then(() => this.renderArea());
      this.$watch('$store.data.version', () => {
        this.$nextTick(() => {
          refreshIcons();
          this.renderArea();
        });
      });
      this.$watch('mes', () => this.$nextTick(() => this.renderArea()));
    },

    /** Hook do Alpine: limpa timers ao sair da view */
    destroy() {
      this._mounted = false;
      clearTimeout(this._chartTimer);
    },

    renderArea() {
      if (!this._mounted) return;
      const el = document.getElementById('chart-area');
      if (!el) {
        if (this.$store.data.ready) {
          clearTimeout(this._chartTimer);
          this._chartTimer = setTimeout(() => this.renderArea(), 120);
        }
        return;
      }
      const [y, m] = this.mes.split('-').map(Number);
      const totalDias = daysInMonth(y, m - 1);
      const labels = [];
      const data = [];
      let saldo = 0;
      for (let d = 1; d <= totalDias; d++) {
        const key = `${this.mes}-${String(d).padStart(2, '0')}`;
        saldo += this.L.filter((l) => l.data === key).reduce(
          (s, l) => s + (l.tipo === 'receita' ? l.valor : -l.valor),
          0,
        );
        labels.push(String(d));
        data.push(saldo);
      }
      areaChart(el, labels, data);
    },

    /* ----------------------------- exportação ----------------------------- */
    exportCSV() {
      const csv = lancamentosToCSV(this.doMes, this.$store.data.categorias);
      downloadFile(`lancamentos-${this.mes}.csv`, '\ufeff' + csv, 'text/csv;charset=utf-8');
      this.$store.ui.pushToast('CSV exportado', 'success');
    },

    exportJSON() {
      const json = dumpJSON({
        categorias: this.$store.data.categorias,
        lancamentos: this.$store.data.lancamentos,
        contas: this.$store.data.contas,
      });
      downloadFile(`boleto-pago-backup-${currentMonthKey()}.json`, json, 'application/json');
      this.$store.ui.pushToast('Backup JSON exportado', 'success');
    },

    async onImport(e) {
      const file = e.target.files?.[0];
      if (!file) return;
      this.importando = true;
      try {
        const text = await file.text();
        const data = parseJSONImport(text);
        const ok = await this.$store.ui.confirm({
          title: 'Importar dados?',
          message: `Serão importados ${data.lancamentos.length} lançamentos, ${data.categorias.length} categorias e ${data.contas.length} contas. Os dados atuais serão mantidos (pode haver duplicatas).`,
          confirmText: 'Importar',
        });
        if (!ok) return;
        await this.$store.data.bulkImport(data);
        this.$store.ui.pushToast('Dados importados com sucesso', 'success');
      } catch (err) {
        console.error(err);
        this.$store.ui.pushToast(err.message || 'Falha ao importar', 'error');
      } finally {
        this.importando = false;
        e.target.value = '';
      }
    },
  };
}
