// Constantes globais do app

export const DEFAULT_CATEGORIES = [
  { nome: 'Alimentação', icone: 'Utensils', cor: '#f97316', tipo: 'despesa', orcamento_mensal: null },
  { nome: 'Transporte', icone: 'Car', cor: '#3b82f6', tipo: 'despesa', orcamento_mensal: null },
  { nome: 'Moradia', icone: 'Home', cor: '#8b5cf6', tipo: 'despesa', orcamento_mensal: null },
  { nome: 'Saúde', icone: 'HeartPulse', cor: '#ef4444', tipo: 'despesa', orcamento_mensal: null },
  { nome: 'Lazer', icone: 'Gamepad2', cor: '#ec4899', tipo: 'despesa', orcamento_mensal: null },
  { nome: 'Educação', icone: 'GraduationCap', cor: '#14b8a6', tipo: 'despesa', orcamento_mensal: null },
  { nome: 'Compras', icone: 'ShoppingBag', cor: '#f59e0b', tipo: 'despesa', orcamento_mensal: null },
  { nome: 'Contas', icone: 'Receipt', cor: '#64748b', tipo: 'despesa', orcamento_mensal: null },
  { nome: 'Outros', icone: 'Tag', cor: '#94a3b8', tipo: 'despesa', orcamento_mensal: null },
  { nome: 'Salário', icone: 'Wallet', cor: '#22c55e', tipo: 'receita', orcamento_mensal: null },
  { nome: 'Freelance', icone: 'Briefcase', cor: '#0ea5e9', tipo: 'receita', orcamento_mensal: null },
  { nome: 'Investimentos', icone: 'TrendingUp', cor: '#10b981', tipo: 'receita', orcamento_mensal: null },
  { nome: 'Outras Receitas', icone: 'Banknote', cor: '#84cc16', tipo: 'receita', orcamento_mensal: null },
];

// Ícones (Lucide) disponíveis para categorias personalizadas
export const ICON_OPTIONS = [
  'Utensils', 'Car', 'Home', 'HeartPulse', 'Gamepad2', 'GraduationCap', 'ShoppingBag',
  'Receipt', 'Tag', 'Wallet', 'Briefcase', 'TrendingUp', 'Banknote', 'Coffee', 'Plane',
  'ShoppingCart', 'Zap', 'Droplets', 'Wifi', 'Phone', 'Gift', 'PiggyBank', 'CreditCard',
  'Bus', 'Fuel', 'Scissors', 'PawPrint', 'Baby', 'Music', 'Clapperboard', 'Dumbbell',
  'BookOpen', 'Stethoscope', 'Bike', 'Tv', 'Newspaper', 'DollarSign', 'Coins',
  'Landmark', 'Building2', 'Pizza', 'Beer', 'Cake', 'Shirt', 'Flower2', 'Medal',
];

export const FORMAS_PAGAMENTO = [
  'Pix',
  'Cartão de crédito',
  'Cartão de débito',
  'Boleto',
  'Dinheiro',
  'Transferência',
  'Outro',
];

export const RECORRENCIAS = [
  { value: '', label: 'Não recorrente' },
  { value: 'mensal', label: 'Mensal' },
  { value: 'anual', label: 'Anual' },
];

// Navegação (MPA): cada item é uma página HTML real
export const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: 'LayoutDashboard' },
  { href: '/lancamentos.html', label: 'Lançamentos', icon: 'ArrowLeftRight' },
  { href: '/categorias.html', label: 'Categorias', icon: 'Tags' },
  { href: '/contas.html', label: 'Contas e Boletos', icon: 'Receipt' },
  { href: '/relatorios.html', label: 'Relatórios', icon: 'BarChart3' },
  { href: '/configuracoes.html', label: 'Configurações', icon: 'Settings' },
];

export const APP_NAME = 'Boleto Pago';
