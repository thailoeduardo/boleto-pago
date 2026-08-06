// Exportação e importação de dados (CSV / JSON)
import { formatDateBR } from './date.js';
import { centsToBRPlain } from './money.js';

export function downloadFile(name, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function csvCell(value) {
  const s = String(value ?? '');
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Lançamentos → CSV (separador ; para Excel pt-BR) */
export function lancamentosToCSV(lancamentos, categorias) {
  const catName = (id) => categorias.find((c) => c.id === id)?.nome || '';
  const header = ['Data', 'Tipo', 'Descrição', 'Categoria', 'Valor (R$)', 'Forma de pagamento', 'Pago', 'Observação'];
  const rows = lancamentos.map((l) => [
    formatDateBR(l.data),
    l.tipo === 'receita' ? 'Receita' : 'Despesa',
    l.descricao,
    catName(l.categoria_id),
    centsToBRPlain(l.valor),
    l.forma_pagamento || '',
    l.pago ? 'Sim' : 'Não',
    l.observacao || '',
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}

/** Backup completo → JSON */
export function dumpJSON({ categorias, lancamentos, contas }) {
  return JSON.stringify(
    {
      app: 'boleto-pago',
      version: 1,
      exportedAt: new Date().toISOString(),
      categorias,
      lancamentos,
      contas,
    },
    null,
    2,
  );
}

export function parseJSONImport(text) {
  const data = JSON.parse(text);
  if (data?.app !== 'boleto-pago' && !Array.isArray(data?.lancamentos)) {
    throw new Error('Arquivo não reconhecido como backup do Boleto Pago.');
  }
  return {
    categorias: Array.isArray(data.categorias) ? data.categorias : [],
    lancamentos: Array.isArray(data.lancamentos) ? data.lancamentos : [],
    contas: Array.isArray(data.contas) ? data.contas : [],
  };
}
