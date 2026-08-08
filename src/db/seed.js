// Sementes: categorias padrão + dados de demonstração
import { DEFAULT_CATEGORIES } from '../utils/constants.js';
import { toISODate } from '../utils/date.js';

export function makeId() {
  return crypto.randomUUID();
}

export function defaultCategories(userId = null) {
  return DEFAULT_CATEGORIES.map((c) => {
    const slug = c.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
    return {
      id: `cat-${c.tipo}-${slug}`,
      user_id: userId,
      ...c,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  });
}

/**
 * Gera dados de demonstração para o modo demo:
 * 6 meses de lançamentos + 2 contas recorrentes.
 */
export function buildDemoData(userId) {
  const cats = defaultCategories(userId);
  const cat = (nome) => cats.find((c) => c.nome === nome);

  const now = new Date();
  const lancamentos = [];

  const mk = (y, m, d) => new Date(y, m, d);
  const iso = (d) => toISODate(d);
  const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();

  const push = ({ tipo, valor, descricao, categoria, data, form, pago = true, recorrencia = '', obs = null }) => {
    lancamentos.push({
      id: makeId(),
      user_id: userId,
      tipo,
      valor,
      descricao,
      categoria_id: categoria?.id ?? null,
      data,
      forma_pagamento: form ?? (tipo === 'receita' ? 'Pix' : 'Cartão de crédito'),
      pago,
      data_pagamento: pago ? data : null,
      recorrencia,
      anexo_url: null,
      observacao: obs,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    });
  };

  const today = new Date();
  const currentDay = today.getDate();
  const monthDay = (y, m, d) => iso(mk(y, m, Math.min(Math.max(1, d), lastDay(y, m))));

  // Meses anteriores (6 meses)
  for (let offset = 6; offset >= 1; offset--) {
    const base = mk(today.getFullYear(), today.getMonth() - offset, 1);
    const y = base.getFullYear();
    const m = base.getMonth();

    push({ tipo: 'receita', valor: 350000, descricao: 'Salário', categoria: cat('Salário'), data: monthDay(y, m, 5), form: 'Pix' });
    push({ tipo: 'despesa', valor: 120000, descricao: 'Aluguel', categoria: cat('Moradia'), data: monthDay(y, m, 10), form: 'Pix', recorrencia: 'mensal' });
    push({ tipo: 'despesa', valor: 9990, descricao: 'Internet fibra', categoria: cat('Contas'), data: monthDay(y, m, 15), form: 'Boleto', recorrencia: 'mensal' });
    push({ tipo: 'despesa', valor: 11800 + offset * 700, descricao: 'Conta de energia', categoria: cat('Contas'), data: monthDay(y, m, 20), form: 'Boleto' });
    push({ tipo: 'despesa', valor: 28750, descricao: 'Supermercado', categoria: cat('Alimentação'), data: monthDay(y, m, 4), form: 'Cartão de débito' });
    push({ tipo: 'despesa', valor: 18990, descricao: 'Restaurante', categoria: cat('Alimentação'), data: monthDay(y, m, 12), form: 'Cartão de crédito' });
    push({ tipo: 'despesa', valor: 16400, descricao: 'Combustível', categoria: cat('Transporte'), data: monthDay(y, m, 7), form: 'Pix' });
    push({ tipo: 'despesa', valor: 8900, descricao: 'Streaming + apps', categoria: cat('Lazer'), data: monthDay(y, m, 18), form: 'Cartão de crédito' });
    if (offset % 2 === 1) {
      push({ tipo: 'despesa', valor: 14500, descricao: 'Farmácia', categoria: cat('Saúde'), data: monthDay(y, m, 8), form: 'Cartão de débito' });
    }
  }

  // Mês atual — já pagos, um vencido e os próximos a vencer
  const cy = today.getFullYear();
  const cm = today.getMonth();

  push({ tipo: 'receita', valor: 350000, descricao: 'Salário', categoria: cat('Salário'), data: monthDay(cy, cm, 5), form: 'Pix' });
  push({ tipo: 'despesa', valor: 120000, descricao: 'Aluguel', categoria: cat('Moradia'), data: monthDay(cy, cm, 10), form: 'Pix', recorrencia: 'mensal' });
  push({ tipo: 'despesa', valor: 23500, descricao: 'Supermercado', categoria: cat('Alimentação'), data: monthDay(cy, cm, 3), form: 'Cartão de débito' });
  // vencida (não paga)
  push({
    tipo: 'despesa', valor: 12990, descricao: 'Internet fibra', categoria: cat('Contas'),
    data: monthDay(cy, cm, 15), form: 'Boleto', recorrencia: 'mensal', pago: false,
  });

  const upcoming = [
    { desc: 'Conta de energia', valor: 13200, dia: currentDay + 2, cat: 'Contas' },
    { desc: 'Plano de celular', valor: 4590, dia: currentDay + 4, cat: 'Contas' },
    { desc: 'Faculdade', valor: 38990, dia: currentDay + 9, cat: 'Educação' },
    { desc: 'Parcela do cartão', valor: 24560, dia: currentDay + 14, cat: 'Compras' },
  ];
  for (const u of upcoming) {
    push({
      tipo: 'despesa', valor: u.valor, descricao: u.desc, categoria: cat(u.cat),
      data: monthDay(cy, cm, u.dia), form: 'Boleto', recorrencia: 'mensal', pago: false,
    });
  }

  const geradoAte = monthDay(today.getFullYear(), today.getMonth() - 5, 1);
  const contas = [
    {
      id: makeId(),
      user_id: userId,
      nome: 'Aluguel',
      valor: 120000,
      dia_vencimento: 10,
      categoria_id: cat('Moradia')?.id ?? null,
      forma_pagamento: 'Pix',
      linha_digitavel: null,
      ativa: true,
      gerar_ate: null,
      gerado_ate: geradoAte,
      observacao: 'Apartamento 302',
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    },
    {
      id: makeId(),
      user_id: userId,
      nome: 'Internet fibra',
      valor: 9990,
      dia_vencimento: 15,
      categoria_id: cat('Contas')?.id ?? null,
      forma_pagamento: 'Boleto',
      linha_digitavel: '34191.79001 01043.510047 91020.150008 4 91810000009990',
      ativa: true,
      gerar_ate: null,
      gerado_ate: geradoAte,
      observacao: null,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    },
  ];

  return { categorias: cats, lancamentos, contas };
}
