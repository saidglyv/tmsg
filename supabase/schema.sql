-- ============================================================================
-- tmsg — Supabase PostgreSQL Schema, RLS Policies & Realtime
-- ============================================================================
-- Tables:
--   1. public.projects
--   2. public.tasks
--   3. public.habits
--   4. public.habit_logs
--   5. public.focus_sessions
--   6. public.user_settings
--
-- Features:
--   - Tenant-isolated composite primary keys (user_id, id) + unique indexes
--   - Offline-first conflict resolution via updated_at
--   - Soft deletes via deleted_at
--   - Strict Row Level Security (RLS) scoped to authenticated users
--     with (select auth.uid()) initPlan optimization and anon privileges revoked
--   - Supabase Realtime publication enabled for all tables
-- ============================================================================

create or replace function public.ensure_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at is null then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- ============================================================================
-- 1. PROJECTS
-- ============================================================================
create table if not exists public.projects (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#5e7bff',
  icon text not null default 'folder',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

create unique index if not exists uq_projects_user_id_id on public.projects (user_id, id);
create index if not exists idx_projects_user_updated on public.projects (user_id, updated_at desc);

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before insert or update on public.projects
  for each row execute function public.ensure_updated_at();

-- ============================================================================
-- 2. TASKS
-- ============================================================================
create table if not exists public.tasks (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id text,
  title text not null,
  description_md text not null default '',
  due_date date,
  due_time text,
  duration_min integer,
  priority smallint not null default 0 check (priority between 0 and 3),
  status text not null default 'todo' check (status in ('backlog', 'todo', 'in_progress', 'done')),
  tags text[] not null default '{}',
  is_completed boolean not null default false,
  completed_at timestamptz,
  recurrence text check (recurrence in ('daily', 'weekdays', 'weekly', 'monthly', 'yearly')),
  subtasks jsonb not null default '[]'::jsonb,
  focused_minutes integer not null default 0 check (focused_minutes >= 0),
  pomodoro_sessions integer not null default 0 check (pomodoro_sessions >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  foreign key (user_id, project_id) references public.projects (user_id, id) on delete set null (project_id)
);

alter table public.tasks
  add column if not exists status text not null default 'todo',
  add column if not exists focused_minutes integer not null default 0,
  add column if not exists pomodoro_sessions integer not null default 0,
  add column if not exists subtasks jsonb not null default '[]'::jsonb,
  add column if not exists recurrence text;

create unique index if not exists uq_tasks_user_id_id on public.tasks (user_id, id);
create index if not exists idx_tasks_user_updated on public.tasks (user_id, updated_at desc);
create index if not exists idx_tasks_user_project on public.tasks (user_id, project_id);

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before insert or update on public.tasks
  for each row execute function public.ensure_updated_at();

-- ============================================================================
-- 3. HABITS
-- ============================================================================
create table if not exists public.habits (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon text not null default 'flame',
  color text not null default '#06b6d4',
  daily_goal integer not null default 1 check (daily_goal >= 1),
  unit text not null default 'times',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

alter table public.habits alter column unit set default 'times';

create unique index if not exists uq_habits_user_id_id on public.habits (user_id, id);
create index if not exists idx_habits_user_updated on public.habits (user_id, updated_at desc);

drop trigger if exists trg_habits_updated_at on public.habits;
create trigger trg_habits_updated_at
  before insert or update on public.habits
  for each row execute function public.ensure_updated_at();

-- ============================================================================
-- 4. HABIT LOGS
-- ============================================================================
create table if not exists public.habit_logs (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id text not null,
  log_date date not null,
  count integer not null default 0 check (count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  unique (user_id, habit_id, log_date),
  foreign key (user_id, habit_id) references public.habits (user_id, id) on delete cascade
);

create unique index if not exists uq_habit_logs_user_id_id on public.habit_logs (user_id, id);
create index if not exists idx_habit_logs_user_updated on public.habit_logs (user_id, updated_at desc);
create index if not exists idx_habit_logs_user_habit on public.habit_logs (user_id, habit_id);

drop trigger if exists trg_habit_logs_updated_at on public.habit_logs;
create trigger trg_habit_logs_updated_at
  before insert or update on public.habit_logs
  for each row execute function public.ensure_updated_at();

-- ============================================================================
-- 5. FOCUS SESSIONS (Pomodoro)
-- ============================================================================
create table if not exists public.focus_sessions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id text,
  task_title text,
  mode text not null default 'focus' check (mode in ('focus', 'short_break', 'long_break')),
  duration_min integer not null check (duration_min > 0),
  started_at timestamptz not null,
  completed_at timestamptz not null,
  session_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  foreign key (user_id, task_id) references public.tasks (user_id, id) on delete set null (task_id)
);

create unique index if not exists uq_focus_sessions_user_id_id on public.focus_sessions (user_id, id);
create index if not exists idx_focus_sessions_user_updated on public.focus_sessions (user_id, updated_at desc);
create index if not exists idx_focus_sessions_user_task on public.focus_sessions (user_id, task_id);

drop trigger if exists trg_focus_sessions_updated_at on public.focus_sessions;
create trigger trg_focus_sessions_updated_at
  before insert or update on public.focus_sessions
  for each row execute function public.ensure_updated_at();

-- ============================================================================
-- 6. USER SETTINGS (Cross-platform cloud preferences)
-- ============================================================================
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
  before insert or update on public.user_settings
  for each row execute function public.ensure_updated_at();

-- ============================================================================
-- DATA API PRIVILEGES & ROW LEVEL SECURITY (RLS)
-- ============================================================================
revoke all on table
  public.projects,
  public.tasks,
  public.habits,
  public.habit_logs,
  public.focus_sessions,
  public.user_settings
from anon;

grant select, insert, update, delete on table
  public.projects,
  public.tasks,
  public.habits,
  public.habit_logs,
  public.focus_sessions,
  public.user_settings
to authenticated;

do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rls_auto_enable'
  ) then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end
$$;

-- Projects RLS
alter table public.projects enable row level security;

drop policy if exists "projects_select_own" on public.projects;
create policy "projects_select_own" on public.projects
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own" on public.projects
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own" on public.projects
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own" on public.projects
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Tasks RLS
alter table public.tasks enable row level security;

drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own" on public.tasks
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "tasks_insert_own" on public.tasks;
create policy "tasks_insert_own" on public.tasks
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "tasks_update_own" on public.tasks;
create policy "tasks_update_own" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "tasks_delete_own" on public.tasks;
create policy "tasks_delete_own" on public.tasks
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Habits RLS
alter table public.habits enable row level security;

drop policy if exists "habits_select_own" on public.habits;
create policy "habits_select_own" on public.habits
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "habits_insert_own" on public.habits;
create policy "habits_insert_own" on public.habits
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "habits_update_own" on public.habits;
create policy "habits_update_own" on public.habits
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "habits_delete_own" on public.habits;
create policy "habits_delete_own" on public.habits
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Habit Logs RLS
alter table public.habit_logs enable row level security;

drop policy if exists "habit_logs_select_own" on public.habit_logs;
create policy "habit_logs_select_own" on public.habit_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "habit_logs_insert_own" on public.habit_logs;
create policy "habit_logs_insert_own" on public.habit_logs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "habit_logs_update_own" on public.habit_logs;
create policy "habit_logs_update_own" on public.habit_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "habit_logs_delete_own" on public.habit_logs;
create policy "habit_logs_delete_own" on public.habit_logs
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Focus Sessions RLS
alter table public.focus_sessions enable row level security;

drop policy if exists "focus_sessions_select_own" on public.focus_sessions;
create policy "focus_sessions_select_own" on public.focus_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "focus_sessions_insert_own" on public.focus_sessions;
create policy "focus_sessions_insert_own" on public.focus_sessions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "focus_sessions_update_own" on public.focus_sessions;
create policy "focus_sessions_update_own" on public.focus_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "focus_sessions_delete_own" on public.focus_sessions;
create policy "focus_sessions_delete_own" on public.focus_sessions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- User Settings RLS
alter table public.user_settings enable row level security;

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own" on public.user_settings
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own" on public.user_settings
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own" on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own" on public.user_settings
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- SUPABASE REALTIME
-- ============================================================================
alter table public.projects replica identity full;
alter table public.tasks replica identity full;
alter table public.habits replica identity full;
alter table public.habit_logs replica identity full;
alter table public.focus_sessions replica identity full;
alter table public.user_settings replica identity full;

do $$
declare
  tbl text;
  tables text[] := array['projects', 'tasks', 'habits', 'habit_logs', 'focus_sessions', 'user_settings'];
begin
  foreach tbl in array tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end
$$;
