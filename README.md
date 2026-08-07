# 💰 Boleto Pago

**Webapp PWA de finanças pessoais** — registre receitas e despesas, acompanhe boletos e contas a pagar e visualize relatórios. Funciona **offline** e pode ser **instalado** no celular ou desktop como um app nativo.

> Foco: simplicidade e velocidade — registrar um gasto leva menos de 10 segundos.

---

## ✨ Funcionalidades

- **Dashboard** — saldo atual, receitas × despesas do mês (com comparação ao mês anterior), contas vencidas em destaque, contas a vencer nos próximos 30 dias (urgência colorida) e gráficos (despesas por categoria + últimos 6 meses).
- **Lançamentos** — entrada rápida com teclado numérico (FAB `+`), filtros por mês/tipo/categoria/busca, lista agrupada por dia, editar/duplicar/excluir, marcar como **Paguei!** / **Recebido** e anexar comprovante (foto).
- **Categorias** — padrão (Alimentação, Transporte, Moradia, Saúde…) e personalizadas, com ícone e cor; orçamento mensal com barra de progresso (alerta em 80% e 100%).
- **Contas e Boletos** — contas recorrentes (aluguel, internet, energia…) com dia de vencimento, **geração automática dos lançamentos dos próximos meses**, linha digitável/código de barras e status de vencimento.
- **Relatórios** — resumo mensal, maiores despesas, evolução do saldo (gráfico de área) e **exportação CSV/JSON** + importação de backup JSON.
- **PWA** — instalável, funciona offline, service worker com cache de assets.
- **Autenticação** — e-mail + senha (Supabase Auth) ou **modo demonstração** 100% local, com dados isolados por usuário (RLS).

---

## 🧱 Stack (fixa)

| Camada | Tecnologia |
|---|---|
| Bundler / dev server | **Vite** (build multi-página) |
| Marcação | **HTML semântico** (uma página por tela, sem router) |
| Estilo | **Tailwind CSS v4** + **DaisyUI 5** |
| Interatividade | **Alpine.js** (estado, render, transições) |
| Lógica | **JavaScript ES Modules** |
| Dados locais | **localStorage** (cache + fila offline) |
| Backend | **Supabase** (Postgres + Auth + Storage) |
| Ícones | **Font Awesome** (webfont, sólido) |
| Gráficos | **Chart.js** |
| PWA | **vite-plugin-pwa** (Workbox) |

---

## 🚀 Como executar

```bash
# 1) instalar dependências
npm install

# 2) modo desenvolvimento (com HMR)
npm run dev

# 3) build de produção (gera dist/ + service worker + manifest)
npm run build

# 4) pré-visualizar o build
npm run preview
```

> **Sem Supabase configurado, o app roda em modo demonstração**: todos os dados ficam locais (localStorage) e há um botão *"Explorar com dados de demonstração"* na tela de login — ideal para testar a interface.

---

## 🗄️ Configurando o Supabase (opcional — para dados na nuvem)

1. Crie um projeto em [supabase.com](https://supabase.com) (grátis).
2. Abra o **SQL Editor** e execute o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) — cria as tabelas `categorias`, `lancamentos` e `contas_recorrentes`, as políticas de **RLS** (cada usuário vê só os próprios dados), o trigger de `updated_at` e o bucket de storage `comprovantes`.
3. Copie `.env.example` para `.env` e preencha com as credenciais do seu projeto (Project Settings → API):

```bash
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_ANON_KEY
# ou, se o seu painel exibe o nome novo:
# VITE_SUPABASE_PUBLISHABLE_KEY=SUA_PUBLISHABLE_KEY
```

> A chave pode ser preenchida como `VITE_SUPABASE_ANON_KEY` **ou** `VITE_SUPABASE_PUBLISHABLE_KEY` (nome atual no painel do Supabase) — o app aceita os dois.

4. Reinicie o `npm run dev`. O login/cadastro passa a usar o Supabase Auth e tudo é sincronizado na nuvem.

> A chave `anon` é pública por design — a segurança fica por conta do **RLS** no banco. Nunca exponha a `service_role`.

---

## 📱 PWA (offline e instalável)

- **Manifest** gerado pelo `vite-plugin-pwa` (nome, ícones 192/512 + maskable, `display: standalone`, tema).
- **Service Worker** (Workbox): pré-cache de assets e das 7 páginas (navegação offline entre telas).
- **Cache de dados**: todas as tabelas ficam em **localStorage** (escrita local primeiro). Operações feitas offline são enfileiradas e **sincronizadas automaticamente** quando a conexão volta.
- **Instalação**: no Chrome/Edge (desktop/Android) aparece a opção *Instalar*; no iOS (Safari) use *Compartilhar → Adicionar à Tela de Início* (instruções na tela de Configurações).

---

## 🗂️ Estrutura do projeto

```
boleto-pago/
├── index.html                  # Página Dashboard (shell + conteúdo)
├── login.html                  # Página de login/cadastro
├── lancamentos.html            # Página do extrato
├── categorias.html             # Página de categorias
├── contas.html                 # Página de contas e boletos
├── relatorios.html             # Página de relatórios
├── configuracoes.html          # Página de configurações
├── vite.config.js              # Vite (MPA) + Tailwind + PWA
├── public/                     # favicon, apple-touch-icon e ícones PWA
├── supabase/
│   └── schema.sql              # Tabelas + RLS + storage
├── scripts/
│   └── generate-icons.mjs      # Gera os ícones PNG (sem dependências)
└── src/
    ├── pages/                  # Bootstrap + lógica de cada página (uma por tela)
    │   └── boot.js             # Bootstrap compartilhado (PWA, stores, auth guard)
    ├── components/
    │   ├── shell.html          # Markup compartilhado (sidebar, nav, FAB, modais)
    │   ├── shell.js            # Componente do shell (injeção + estado)
    │   ├── quick-entry.js      # Entrada rápida com teclado numérico
    │   ├── confirm-box.js      # Diálogo de confirmação
    │   └── charts.js           # Gráficos Chart.js
    ├── stores/                 # Stores Alpine: auth, data, ui
    ├── db/
    │   ├── localdb.js          # Persistência em localStorage (cache + fila)
    │   ├── repository.js       # Local 1º, sincronização e geração de contas
    │   └── seed.js             # Categorias padrão + dados demo
    ├── api/supabase.js         # Cliente Supabase (env vars)
    └── utils/                  # moeda, datas, exportação, ícones…
```

### Como funciona o sincronismo offline (local 1º)

1. Toda leitura vem do **localStorage** (rápido e funciona offline).
2. Toda escrita grava **primeiro no local** e depois tenta o Supabase.
3. Se não houver conexão, a operação entra numa **fila** (`queue` no localStorage).
4. Ao reconectar (evento `online` ou a cada ciclo), a fila é processada em ordem.
5. Erros permanentes (ex.: violação de constraint) são descartados com log; erros de rede são re-tentados.

---

## 📝 Notas do MVP

- Pagamento real de boletos (API bancária), OCR por câmera e categorização por IA **não estão** no escopo.
- No modo demo, os comprovantes anexados são guardados como data URL no navegador; com Supabase, vão para o bucket `comprovantes`.
- **Migração**: a camada local passou de IndexedDB para `localStorage` — dados gravados por versões antigas não são migrados (basta usar *Reiniciar demo* ou *Sair* e entrar de novo).
- Valores são sempre armazenados em **centavos** (inteiro) para evitar erros de ponto flutuante.

---

Feito com ❤️ e ☕ — Vite · Tailwind · DaisyUI · Alpine.js · Supabase · Chart.js · Font Awesome
