-- Smart Shop Manager — Supabase Cloud Database Schema
-- Run this once in Supabase Dashboard -> SQL Editor -> New query -> Run

create table if not exists public.shop_states (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  shop_name text not null default 'My Shop',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security so each owner can ONLY access their own shop data
alter table public.shop_states enable row level security;

drop policy if exists "Users can read own shop state" on public.shop_states;
create policy "Users can read own shop state"
  on public.shop_states
  for select
  using (auth.uid() = owner_id);

drop policy if exists "Users can insert own shop state" on public.shop_states;
create policy "Users can insert own shop state"
  on public.shop_states
  for insert
  with check (auth.uid() = owner_id);

drop policy if exists "Users can update own shop state" on public.shop_states;
create policy "Users can update own shop state"
  on public.shop_states
  for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- Auto-update updated_at timestamp
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists set_shop_states_updated_at on public.shop_states;
create trigger set_shop_states_updated_at
  before update on public.shop_states
  for each row
  execute function public.handle_updated_at();
