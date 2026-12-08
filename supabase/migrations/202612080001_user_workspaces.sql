-- SOVA cloud workspace storage
-- Run this once in Supabase SQL Editor after the initial schema.
create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_workspaces enable row level security;

drop policy if exists "Users can read their own workspace" on public.user_workspaces;
create policy "Users can read their own workspace"
on public.user_workspaces for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can create their own workspace" on public.user_workspaces;
create policy "Users can create their own workspace"
on public.user_workspaces for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "Users can update their own workspace" on public.user_workspaces;
create policy "Users can update their own workspace"
on public.user_workspaces for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());
