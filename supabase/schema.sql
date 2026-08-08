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
-- FUNÇÃO AUXILIAR: Permissão de acesso ao Orçamento (Dono ou Participante)
-- ----------------------------------------------------------------------------
create or replace function public.has_budget_access(target_user_id uuid)
returns boolean as $$
begin
  -- 1. O próprio dono do orçamento
  if auth.uid() = target_user_id then
    return true;
  end if;

  -- 2. Participante convidado cadastrado na tabela de participantes
  return exists (
    select 1 from public.participantes
    where owner_id = target_user_id
      and (
        lower(email) = lower(auth.jwt()->>'email')
        or lower(email) = lower((select email from auth.users where id = auth.uid()))
      )
  );
end;
$$ language plpgsql security definer;

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY — acesso compartilhado para Dono e Participantes
-- ----------------------------------------------------------------------------
alter table public.categorias enable row level security;
alter table public.lancamentos enable row level security;
alter table public.contas_recorrentes enable row level security;

drop policy if exists "categorias: select own" on public.categorias;
drop policy if exists "categorias: insert own" on public.categorias;
drop policy if exists "categorias: update own" on public.categorias;
drop policy if exists "categorias: delete own" on public.categorias;
drop policy if exists "categorias: access shared" on public.categorias;

create policy "categorias: access shared" on public.categorias
  for all using (public.has_budget_access(user_id))
  with check (public.has_budget_access(user_id));

drop policy if exists "lancamentos: select own" on public.lancamentos;
drop policy if exists "lancamentos: insert own" on public.lancamentos;
drop policy if exists "lancamentos: update own" on public.lancamentos;
drop policy if exists "lancamentos: delete own" on public.lancamentos;
drop policy if exists "lancamentos: access shared" on public.lancamentos;

create policy "lancamentos: access shared" on public.lancamentos
  for all using (public.has_budget_access(user_id))
  with check (public.has_budget_access(user_id));

drop policy if exists "contas_recorrentes: select own" on public.contas_recorrentes;
drop policy if exists "contas_recorrentes: insert own" on public.contas_recorrentes;
drop policy if exists "contas_recorrentes: update own" on public.contas_recorrentes;
drop policy if exists "contas_recorrentes: delete own" on public.contas_recorrentes;
drop policy if exists "contas_recorrentes: access shared" on public.contas_recorrentes;

create policy "contas_recorrentes: access shared" on public.contas_recorrentes
  for all using (public.has_budget_access(user_id))
  with check (public.has_budget_access(user_id));

-- ----------------------------------------------------------------------------
-- PARTICIPANTES DO ORÇAMENTO
-- ----------------------------------------------------------------------------
create table if not exists public.participantes (
  id text primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  owner_email text,
  email text not null,
  senha text not null,
  status text not null default 'ativo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_participantes_owner on public.participantes (owner_id);
create index if not exists idx_participantes_email on public.participantes (email);

alter table public.participantes enable row level security;

drop policy if exists "participantes: select own" on public.participantes;
drop policy if exists "participantes: insert own" on public.participantes;
drop policy if exists "participantes: update own" on public.participantes;
drop policy if exists "participantes: delete own" on public.participantes;
drop policy if exists "participantes: access shared" on public.participantes;

create policy "participantes: access shared" on public.participantes
  for all using (public.has_budget_access(owner_id))
  with check (public.has_budget_access(owner_id));

drop trigger if exists trg_participantes_updated on public.participantes;
create trigger trg_participantes_updated
  before update on public.participantes
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- STORAGE — comprovantes de pagamento
-- Caminho dos arquivos: comprovantes/{user_id}/{arquivo}
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('comprovantes', 'comprovantes', true)
on conflict (id) do nothing;

drop policy if exists "comprovantes: access own" on storage.objects;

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
