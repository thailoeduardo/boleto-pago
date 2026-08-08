// Página: Dashboard
import Alpine from 'alpinejs';
import { startApp } from './boot.js';
import { centsToBRL, formatCompact } from '../utils/money.js';
import {
  todayISO,
  monthKeyOf,
  formatMonthBR,
  daysUntil,
  lastMonthsKeys,
  formatDateBR,
  formatDateBRShort,
} from '../utils/date.js';
import { pieChart, barChart } from '../components/charts.js';

function sumByMonth(lancamentos, monthKey, tipo) {
  return lancamentos
    .filter((l) => l.tipo === tipo && monthKeyOf(l.data) === monthKey)
    .reduce((s, l) => s + l.valor, 0);
}

function pctDelta(atual, anterior) {
  if (!anterior) return null;
  return Math.round(((atual - anterior) / Math.abs(anterior)) * 100);
}

function dashboardPage() {
  return {
    menuAbertoId: null,

    get L() {
      return this.$store.data.lancamentos;
    },

    toggleMenu(id) {
      this.menuAbertoId = this.menuAbertoId === id ? null : id;
    },

    async togglePago(l) {
      await this.$store.data.togglePago(l);
      this.$store.ui.pushToast(
        l.pago ? 'Marcado como pago ✓' : 'Marcado como pendente',
        'success',
      );
    },

    async excluir(l) {
      const ok = await this.$store.ui.confirm({
        title: 'Excluir lançamento?',
        message: `"${l.descricao || 'Lançamento'}" será removido permanentemente.`,
        confirmText: 'Excluir',
        danger: true,
      });
      if (!ok) return;
      await this.$store.data.removeLancamento(l.id);
      this.$store.ui.pushToast('Lançamento excluído', 'info');
    },

    // --- saldo ---
    get saldo() {
      return this.L.reduce((s, l) => s + (l.tipo === 'receita' ? l.valor : -l.valor), 0);
    },
    get saldoBRL() {
      return formatCompact(this.saldo);
    },
    get saldoHint() {
      return this.saldo >= 0
        ? 'Você está no azul 💚'
        : 'Atenção: suas despesas superam as receitas';
    },

    // --- mês atual x anterior ---
    get mes() {
      return monthKeyOf(todayISO());
    },
    get mesAnteriorKey() {
      const [y, m] = this.mes.split('-').map(Number);
      const d = new Date(y, m - 2, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    },
    get receitasMes() {
      return sumByMonth(this.L, this.mes, 'receita');
    },
    get despesasMes() {
      return sumByMonth(this.L, this.mes, 'despesa');
    },
    get receitasAnterior() {
      return sumByMonth(this.L, this.mesAnteriorKey, 'receita');
    },
    get despesasAnterior() {
      return sumByMonth(this.L, this.mesAnteriorKey, 'despesa');
    },
    get receitasMesBRL() {
      return formatCompact(this.receitasMes);
    },
    get despesasMesBRL() {
      return formatCompact(this.despesasMes);
    },
    get receitasDelta() {
      return pctDelta(this.receitasMes, this.receitasAnterior);
    },
    get despesasDelta() {
      return pctDelta(this.despesasMes, this.despesasAnterior);
    },
    deltaTexto(atual, anterior, delta) {
      if (delta === null) return 'Sem dados no mês anterior';
      const dir = delta > 0 ? '▲' : delta < 0 ? '▼' : '•';
      return `${dir} ${Math.abs(delta)}% vs. ${formatMonthBR(this.mesAnteriorKey)}`;
    },
    formatMonthBR(k) {
      return formatMonthBR(k);
    },

    // --- contas ---
    get vencidas() {
      return this.L
        .filter((l) => !l.pago && l.tipo === 'despesa' && l.data < todayISO())
        .sort((a, b) => (a.data < b.data ? -1 : 1))
        .slice(0, 5);
    },
    get aVencer() {
      return this.L
        .filter(
          (l) => !l.pago && l.tipo === 'despesa' && l.data >= todayISO() && daysUntil(l.data) <= 30,
        )
        .sort((a, b) => (a.data < b.data ? -1 : 1))
        .slice(0, 8);
    },

    urgency(l) {
      const d = daysUntil(l.data);
      if (d < 0) return { label: 'Vencida', cls: 'badge-error' };
      if (d <= 3) return { label: d === 0 ? 'Vence hoje' : `Vence em ${d}d`, cls: 'badge-error' };
      if (d <= 7) return { label: `Em ${d}d`, cls: 'badge-warning' };
      return { label: `Em ${d}d`, cls: 'badge-info' };
    },

    // --- formatação de itens ---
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
    shortDate(iso) {
      return formatDateBRShort(iso);
    },
    fullDate(iso) {
      return formatDateBR(iso);
    },

    /* ------------------------------ gráficos ------------------------------ */
    _chartTimer: null,

    init() {
      this.$store.data.ensureLoaded().then(() => this.renderCharts());
      this.$watch('$store.data.version', () => {
        this.$nextTick(() => this.renderCharts());
      });
    },

    renderCharts() {
      const pieEl = document.getElementById('chart-pie');
      const barEl = document.getElementById('chart-bars');
      if (!pieEl || !barEl) {
        if (this.$store.data.ready) {
          clearTimeout(this._chartTimer);
          this._chartTimer = setTimeout(() => this.renderCharts(), 120);
        }
        return;
      }
      const $ = this.$store.data;

      // rosca: despesas por categoria no mês
      const totals = new Map();
      for (const l of this.L) {
        if (l.tipo !== 'despesa' || monthKeyOf(l.data) !== this.mes) continue;
        const key = l.categoria_id || 'sem';
        const nome = key === 'sem' ? 'Sem categoria' : $.catName(key);
        const cor = key === 'sem' ? '#94a3b8' : $.catColor(key);
        const cur = totals.get(key) || { valor: 0, nome, cor };
        cur.valor += l.valor;
        totals.set(key, cur);
      }
      const entries = [...totals.entries()]
        .map(([, v]) => v)
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 7);
      const labels = entries.map((e) => e.nome);
      const values = entries.map((e) => e.valor);
      const colors = entries.map((e) => e.cor);
      if (!values.length) {
        labels.push('Sem despesas no mês');
        values.push(1);
        colors.push('#e5e7eb');
      }
      pieChart(pieEl, labels, values, colors);

      // barras: últimos 6 meses
      const keys = lastMonthsKeys(6);
      const shortLabels = keys.map((k) => {
        const [y, m] = k.split('-').map(Number);
        return new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short' });
      });
      const receitas = keys.map((k) => sumByMonth(this.L, k, 'receita'));
      const despesas = keys.map((k) => sumByMonth(this.L, k, 'despesa'));
      barChart(barEl, shortLabels, receitas, despesas);
    },
  };
}

Alpine.data('page', () => dashboardPage());
startApp();
