-- SOVA initial cloud schema
-- Safe starting point: private records belong to an authenticated user.
-- Household sharing is supported by household_id + membership policies.
-- Never place Supabase secret/service-role keys in browser code.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  invite_code text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  unique (household_id, user_id)
);

create or replace function public.is_household_member(target_household uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.household_members hm
    where hm.household_id = target_household
      and hm.user_id = auth.uid()
  ) or exists (
    select 1 from public.households h
    where h.id = target_household and h.owner_id = auth.uid()
  );
$$;

create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  name text not null,
  space_type text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  name text not null,
  category text,
  quantity numeric not null default 1,
  status text,
  location text,
  expiry_date date,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.planner_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  title text not null,
  event_type text,
  event_date date,
  currency text,
  budget numeric,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.planner_tasks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.planner_events(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  due_date date,
  is_complete boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.planner_expenses (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.planner_events(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  amount numeric not null default 0,
  currency text,
  is_paid boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.planner_guests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.planner_events(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  contact text,
  rsvp_status text not null default 'pending'
    check (rsvp_status in ('pending','invited','confirmed','declined')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists spaces_owner_idx on public.spaces(owner_id);
create index if not exists spaces_household_idx on public.spaces(household_id);
create index if not exists inventory_owner_idx on public.inventory_items(owner_id);
create index if not exists inventory_household_idx on public.inventory_items(household_id);
create index if not exists planner_events_owner_idx on public.planner_events(owner_id);
create index if not exists planner_events_date_idx on public.planner_events(event_date);
create index if not exists planner_tasks_event_idx on public.planner_tasks(event_id);
create index if not exists planner_expenses_event_idx on public.planner_expenses(event_id);
create index if not exists planner_guests_event_idx on public.planner_guests(event_id);

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.spaces enable row level security;
alter table public.inventory_items enable row level security;
alter table public.planner_events enable row level security;
alter table public.planner_tasks enable row level security;
alter table public.planner_expenses enable row level security;
alter table public.planner_guests enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
for select to authenticated using (id = auth.uid());
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles
for insert to authenticated with check (id = auth.uid());
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "Users can read accessible households" on public.households;
create policy "Users can read accessible households" on public.households
for select to authenticated using (owner_id = auth.uid() or public.is_household_member(id));
drop policy if exists "Users can create own households" on public.households;
create policy "Users can create own households" on public.households
for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "Owners can update households" on public.households;
create policy "Owners can update households" on public.households
for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "Owners can delete households" on public.households;
create policy "Owners can delete households" on public.households
for delete to authenticated using (owner_id = auth.uid());

drop policy if exists "Members can read own membership" on public.household_members;
create policy "Members can read own membership" on public.household_members
for select to authenticated using (
  user_id = auth.uid() or exists (
    select 1 from public.households h where h.id = household_id and h.owner_id = auth.uid()
  )
);
drop policy if exists "Household owners can add members" on public.household_members;
create policy "Household owners can add members" on public.household_members
for insert to authenticated with check (
  exists (select 1 from public.households h where h.id = household_id and h.owner_id = auth.uid())
);
drop policy if exists "Household owners can remove members" on public.household_members;
create policy "Household owners can remove members" on public.household_members
for delete to authenticated using (
  exists (select 1 from public.households h where h.id = household_id and h.owner_id = auth.uid())
);

do $$
declare t text;
begin
  foreach t in array array['spaces','inventory_items','planner_events'] loop
    execute format('drop policy if exists "Users can access own or household %I" on public.%I', t, t);
    execute format(
      'create policy "Users can access own or household %I" on public.%I for all to authenticated using (owner_id = auth.uid() or public.is_household_member(household_id)) with check (owner_id = auth.uid() or public.is_household_member(household_id))',
      t, t
    );
  end loop;
end $$;

drop policy if exists "Users can access tasks for their events" on public.planner_tasks;
create policy "Users can access tasks for their events" on public.planner_tasks
for all to authenticated using (
  owner_id = auth.uid() or exists (
    select 1 from public.planner_events e
    where e.id = event_id and (e.owner_id = auth.uid() or public.is_household_member(e.household_id))
  )
) with check (
  owner_id = auth.uid() or exists (
    select 1 from public.planner_events e
    where e.id = event_id and (e.owner_id = auth.uid() or public.is_household_member(e.household_id))
  )
);

drop policy if exists "Users can access expenses for their events" on public.planner_expenses;
create policy "Users can access expenses for their events" on public.planner_expenses
for all to authenticated using (
  owner_id = auth.uid() or exists (
    select 1 from public.planner_events e
    where e.id = event_id and (e.owner_id = auth.uid() or public.is_household_member(e.household_id))
  )
) with check (
  owner_id = auth.uid() or exists (
    select 1 from public.planner_events e
    where e.id = event_id and (e.owner_id = auth.uid() or public.is_household_member(e.household_id))
  )
);

drop policy if exists "Users can access guests for their events" on public.planner_guests;
create policy "Users can access guests for their events" on public.planner_guests
for all to authenticated using (
  owner_id = auth.uid() or exists (
    select 1 from public.planner_events e
    where e.id = event_id and (e.owner_id = auth.uid() or public.is_household_member(e.household_id))
  )
) with check (
  owner_id = auth.uid() or exists (
    select 1 from public.planner_events e
    where e.id = event_id and (e.owner_id = auth.uid() or public.is_household_member(e.household_id))
  )
);
