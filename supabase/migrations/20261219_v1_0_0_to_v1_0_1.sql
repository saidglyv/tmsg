-- Run as the schema owner on v1.0.0 or v1.0.1. All six tables already
-- call ensure_updated_at() BEFORE INSERT OR UPDATE. Upgrade clients together.
begin;

alter table public.tasks drop constraint if exists tasks_project_id_fkey;
alter table public.habit_logs drop constraint if exists habit_logs_habit_id_fkey;
alter table public.focus_sessions drop constraint if exists focus_sessions_task_id_fkey;

do $$
declare
  t text;
begin
  foreach t in array array['projects','tasks','habits','habit_logs','focus_sessions'] loop
    if exists (select 1 from pg_constraint
      where conrelid = format('public.%I',t)::regclass
        and contype = 'p' and cardinality(conkey) = 1) then
      execute format('alter table public.%I drop constraint %I, add primary key (user_id,id)',t,t || '_pkey');
    end if;
    execute format('drop index if exists public.%I','uq_' || t || '_user_id_id');
  end loop;
end;
$$;

alter table public.tasks
  drop constraint if exists tasks_user_id_project_id_fkey,
  add foreign key (user_id,project_id) references public.projects(user_id,id)
    on delete set null (project_id);
alter table public.habit_logs
  drop constraint if exists habit_logs_user_id_habit_id_fkey,
  add foreign key (user_id,habit_id) references public.habits(user_id,id) on delete cascade;
alter table public.focus_sessions
  drop constraint if exists focus_sessions_user_id_task_id_fkey,
  add foreign key (user_id,task_id) references public.tasks(user_id,id)
    on delete set null (task_id);

alter table public.tasks drop constraint if exists tasks_status_check;
update public.tasks set status = case when is_completed then 'done' else 'todo' end
  where status = 'backlog';
alter table public.tasks add constraint tasks_status_check
  check (status in ('todo','in_progress','done'));
alter table public.habits alter column unit set default 'times';

create or replace function public.ensure_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := coalesce(new.updated_at, now());
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then return null; end if;
    -- An explicit, later undo may restore a tombstone. A tie goes to deletion.
    if tg_table_name <> 'user_settings' and new.updated_at = old.updated_at then
      if old.deleted_at is not null and new.deleted_at is null then return null; end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on public.projects, public.tasks, public.habits, public.habit_logs,
  public.focus_sessions, public.user_settings from anon;
grant select, insert, update, delete on public.projects, public.tasks, public.habits,
  public.habit_logs, public.focus_sessions, public.user_settings to authenticated;
commit;
