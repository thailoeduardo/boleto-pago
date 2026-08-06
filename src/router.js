// Router simples baseado em hash. As views são arquivos HTML importados como raw.
import Alpine from 'alpinejs';
import { destroyAllCharts } from './components/charts.js';
import { refreshIcons } from './utils/icons.js';

const viewModules = import.meta.glob('./views/*.html', { query: '?raw', import: 'default' });

const ROUTES = {
  '/dashboard': { file: './views/dashboard.html', page: 'dashboard', title: 'Dashboard' },
  '/lancamentos': { file: './views/lancamentos.html', page: 'lancamentos', title: 'Lançamentos' },
  '/categorias': { file: './views/categorias.html', page: 'categorias', title: 'Categorias' },
  '/contas': { file: './views/contas.html', page: 'contas', title: 'Contas e Boletos' },
  '/relatorios': { file: './views/relatorios.html', page: 'relatorios', title: 'Relatórios' },
  '/configuracoes': { file: './views/configuracoes.html', page: 'configuracoes', title: 'Configurações' },
  '/login': { file: './views/login.html', page: 'login', title: 'Entrar', public: true },
};

export function navigate(path) {
  if (location.hash === `#${path}`) render();
  else location.hash = path;
}

export function currentPath() {
  let p = location.hash.replace(/^#/, '');
  if (!p) p = '/dashboard';
  return p;
}

let navToken = 0;

export async function render() {
  const token = ++navToken;
  const auth = Alpine.store('auth');
  const ui = Alpine.store('ui');

  let path = currentPath();
  const route = ROUTES[path] || ROUTES['/dashboard'];
  const authed = !!auth.user;

  if (!route.public && !authed) {
    ui.route = '/login';
    location.hash = '/login';
    return;
  }
  if (route.public && authed) {
    ui.route = '/dashboard';
    location.hash = '/dashboard';
    return;
  }

  const viewEl = document.getElementById('view');
  if (!viewEl) return;

  const loader = viewModules[route.file];
  if (!loader) {
    viewEl.innerHTML = '<div class="p-8 text-center opacity-60">Página não encontrada.</div>';
    return;
  }

  const html = await loader();
  if (token !== navToken) return; // navegação mais recente já ocorreu
  destroyAllCharts();
  viewEl.innerHTML = html;
  ui.route = path;
  document.title = `${route.title} · Boleto Pago`;
  window.scrollTo(0, 0);
  Alpine.initTree(viewEl);
  await Alpine.nextTick();
  refreshIcons();
}

export function initRouter() {
  window.addEventListener('hashchange', render);
}
