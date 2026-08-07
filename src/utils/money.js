// Dinheiro: tudo em centavos (inteiro) internamente

export function centsToBRL(cents) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function centsToBRPlain(cents) {
  return (cents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Aceita "1.234,56", "1234.56", "1234,56", "1,50", "R$ 10" */
export function parseBRLToCents(str) {
  if (str === null || str === undefined) return 0;
  let s = String(str).trim().replace(/[R$\s]/g, '');
  if (!s) return 0;
  const hasComma = s.includes(',');
  const hasDot = s.includes('.');
  if (hasComma && hasDot) s = s.replace(/\./g, '').replace(',', '.');
  else if (hasComma) s = s.replace(',', '.');
  const n = parseFloat(s);
  if (Number.isNaN(n) || n < 0) return 0;
  return Math.round(n * 100);
}

/** Formata entrada do usuário ao digitar para moeda pt-BR (ex: "140086" → "1.400,86") */
export function formatCurrencyInput(raw) {
  if (raw === null || raw === undefined) return '0,00';
  const digits = String(raw).replace(/\D/g, '');
  if (!digits || digits === '0') return '0,00';
  const cents = parseInt(digits, 10);
  return centsToBRPlain(cents);
}

/** Formata compacto para números grandes: R$ 12,3 mil */
export function formatCompact(cents) {
  const v = cents / 100;
  if (Math.abs(v) >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (Math.abs(v) >= 1_000) return `R$ ${(v / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return centsToBRL(cents);
}
