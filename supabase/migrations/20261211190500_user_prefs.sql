-- Per-user whiteboard defaults. The app also caches these in localStorage and
-- keeps working if this table has not been created yet.
-- Owner-only: a signed-in user can read and write their own row, nobody else's.

create table public.user_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_prefs_prefs_object check (jsonb_typeof(prefs) = 'object')
);

comment on table public.user_prefs is
  'Per-user whiteboard defaults (fonts, colors, pen, and the background used for new boards).';

alter table public.user_prefs enable row level security;

create policy user_prefs_select_own
  on public.user_prefs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy user_prefs_insert_own
  on public.user_prefs
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy user_prefs_update_own
  on public.user_prefs
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy user_prefs_delete_own
  on public.user_prefs
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- New public tables inherit grants for anon. Defaults are private to the signed-in owner.
revoke all on table public.user_prefs from public, anon, authenticated;
grant select, insert, update, delete on table public.user_prefs to authenticated;
grant select, insert, update, delete on table public.user_prefs to service_role;

notify pgrst, 'reload schema';
