// Gráficos com Chart.js
import Chart from 'chart.js/auto';
import { centsToBRL } from '../utils/money.js';

const registry = new Map();

export const CHART_COLORS = [
  '#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899',
  '#14b8a6', '#f97316', '#84cc16', '#64748b', '#0ea5e9', '#a855f7',
];

Chart.defaults.font.family = 'inherit';
Chart.defaults.plugins.legend.labels.color = '#94a3b8';

export function destroyAllCharts() {
  for (const chart of registry.values()) chart.destroy();
  registry.clear();
}

function destroyChart(el) {
  const prev = registry.get(el);
  if (prev) {
    prev.destroy();
    registry.delete(el);
  }
}

/** Cria um gráfico com segurança: destrói o anterior do mesmo canvas primeiro */
function createChart(el, config) {
  destroyChart(el);
  const chart = new Chart(el, config);
  registry.set(el, chart);
  return chart;
}

function tooltipBRL(label) {
  return (ctx) => ` ${ctx.label}: ${centsToBRL(ctx.raw)}`;
}

/** Gráfico de rosca (despesas por categoria) */
export function pieChart(el, labels, data, colors) {
  if (!el) return;
  createChart(el, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [
        {
          data,
          backgroundColor: colors.length ? colors : CHART_COLORS,
          borderWidth: 2,
          borderColor: getComputedStyle(el).backgroundColor || '#ffffff',
          hoverOffset: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 10, boxHeight: 10, padding: 12, font: { size: 11 } },
        },
        tooltip: { callbacks: { label: tooltipBRL() } },
      },
    },
  });
}

/** Gráfico de barras (receitas x despesas, últimos 6 meses) */
export function barChart(el, labels, receitas, despesas) {
  if (!el) return;
  createChart(el, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Receitas',
          data: receitas,
          backgroundColor: '#10b981',
          borderRadius: 6,
          maxBarThickness: 22,
        },
        {
          label: 'Despesas',
          data: despesas,
          backgroundColor: '#f43f5e',
          borderRadius: 6,
          maxBarThickness: 22,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, padding: 12, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${centsToBRL(ctx.raw)}`,
          },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          grid: { color: 'rgba(148, 163, 184, 0.12)' },
          ticks: {
            callback: (v) => `R$ ${Math.round(v / 100).toLocaleString('pt-BR')}`,
            maxTicksLimit: 5,
          },
        },
      },
    },
  });
}

/** Gráfico de área (evolução do saldo) */
export function areaChart(el, labels, data) {
  if (!el) return;
  const isDark = document.documentElement.getAttribute('data-theme') === 'night';
  const lineColor = isDark ? '#34d399' : '#059669';
  const fill = el.getContext('2d').createLinearGradient(0, 0, 0, el.clientHeight || 300);
  fill.addColorStop(0, isDark ? 'rgba(52, 211, 153, 0.35)' : 'rgba(5, 150, 105, 0.28)');
  fill.addColorStop(1, 'rgba(5, 150, 105, 0)');

  const chart = createChart(el, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Saldo',
          data,
          borderColor: lineColor,
          backgroundColor: fill,
          fill: true,
          tension: 0.35,
          borderWidth: 2.5,
          pointRadius: 2.5,
          pointHoverRadius: 5,
          pointBackgroundColor: lineColor,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (ctx) => ` Saldo: ${centsToBRL(ctx.raw)}` } },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          grid: { color: 'rgba(148, 163, 184, 0.12)' },
          ticks: { callback: (v) => `R$ ${Math.round(v / 100).toLocaleString('pt-BR')}` },
        },
      },
    },
  });
}
