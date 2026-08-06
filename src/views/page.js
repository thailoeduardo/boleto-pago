// Registra o componente `page('nome')` usado em cada view
import Alpine from 'alpinejs';
import { loginPage } from './login.js';
import { dashboardPage } from './dashboard.js';
import { lancamentosPage } from './lancamentos.js';
import { categoriasPage } from './categorias.js';
import { contasPage } from './contas.js';
import { relatoriosPage } from './relatorios.js';
import { configuracoesPage } from './configuracoes.js';

const factories = {
  login: loginPage,
  dashboard: dashboardPage,
  lancamentos: lancamentosPage,
  categorias: categoriasPage,
  contas: contasPage,
  relatorios: relatoriosPage,
  configuracoes: configuracoesPage,
};

Alpine.data('page', (name) => factories[name]?.() ?? {});
