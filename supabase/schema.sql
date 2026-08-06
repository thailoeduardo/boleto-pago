-- ============================================================================
-- Boleto Pago — Schema do Supabase (Postgres)
-- Execute este script no SQL Editor do seu projeto Supabase
-- (Dashboard → SQL Editor → New query → Run).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- TABELAS
-- ----------------------------------------------------------------------------

create table if not exists public.categorias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nome text not null,
  icone text not null default 'Tag',
  cor text not null default '#10b981',
  tipo text not null default 'despesa' check (tipo in ('receita', 'despesa')),
  orcamento_mensal integer check (orcamento_mensal is null or orcamento_mensal >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.contas_recorrentes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nome text not null,
  valor integer not null check (valor >= 0),
  dia_vencimento integer not null check (dia_vencimento between 1 and 31),
  categoria_id uuid references public.categorias (id) on delete set null,
  forma_pagamento text,
  linha_digitavel text,
  ativa boolean not null default true,
  gerar_ate date,
  gerado_ate date,
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conta_id uuid references public.contas_recorrentes (id) on delete set null,
  categoria_id uuid references public.categorias (id) on delete set null,
  tipo text not null default 'despesa' check (tipo in ('receita', 'despesa')),
  valor integer not null check (valor >= 0), -- valor em centavos
  descricao text not null default '',
  data date not null,
  forma_pagamento text,
  pago boolean not null default false,
  data_pagamento date,
  recorrencia text not null default '',
  anexo_url text,
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lancamentos_user_data
  on public.lancamentos (user_id, data desc);
create index if not exists idx_lancamentos_user_categoria
  on public.lancamentos (user_id, categoria_id);
create index if not exists idx_contas_recorrentes_user
  on public.contas_recorrentes (user_id);

-- ----------------------------------------------------------------------------
-- TRIGGER updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_categorias_updated on public.categorias;
create trigger trg_categorias_updated
  before update on public.categorias
  for each row execute function public.set_updated_at();

drop trigger if exists trg_lancamentos_updated on public.lancamentos;
create trigger trg_lancamentos_updated
  before update on public.lancamentos
  for each row execute function public.set_updated_at();

drop trigger if exists trg_contas_recorrentes_updated on public.contas_recorrentes;
create trigger trg_contas_recorrentes_updated
  before update on public.contas_recorrentes
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY — cada usuário vê apenas os próprios dados
-- ----------------------------------------------------------------------------
alter table public.categorias enable row level security;
alter table public.lancamentos enable row level security;
alter table public.contas_recorrentes enable row level security;

create policy "categorias: select own" on public.categorias
  for select using (auth.uid() = user_id);
create policy "categorias: insert own" on public.categorias
  for insert with check (auth.uid() = user_id);
create policy "categorias: update own" on public.categorias
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "categorias: delete own" on public.categorias
  for delete using (auth.uid() = user_id);

create policy "lancamentos: select own" on public.lancamentos
  for select using (auth.uid() = user_id);
create policy "lancamentos: insert own" on public.lancamentos
  for insert with check (auth.uid() = user_id);
create policy "lancamentos: update own" on public.lancamentos
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "lancamentos: delete own" on public.lancamentos
  for delete using (auth.uid() = user_id);

create policy "contas_recorrentes: select own" on public.contas_recorrentes
  for select using (auth.uid() = user_id);
create policy "contas_recorrentes: insert own" on public.contas_recorrentes
  for insert with check (auth.uid() = user_id);
create policy "contas_recorrentes: update own" on public.contas_recorrentes
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "contas_recorrentes: delete own" on public.contas_recorrentes
  for delete using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- STORAGE — comprovantes de pagamento
-- Caminho dos arquivos: comprovantes/{user_id}/{arquivo}
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('comprovantes', 'comprovantes', true)
on conflict (id) do nothing;

create policy "comprovantes: access own"
  on storage.objects
  for all
  using (
    bucket_id = 'comprovantes'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'comprovantes'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
