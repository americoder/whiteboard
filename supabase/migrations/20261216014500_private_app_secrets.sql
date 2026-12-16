-- Server-only secrets for the ai-command Edge Function.
-- public.get_xai_key() reads the XAI_API_KEY row when the function secret is unset.
-- Do not put a key value in this file.

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_secrets (
  name text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

comment on table private.app_secrets is
  'Server-only secrets. The AI function reads the XAI_API_KEY row through public.get_xai_key().';

-- No policies: with RLS on, anon and authenticated cannot read or write rows.
alter table private.app_secrets enable row level security;

revoke all on table private.app_secrets from public, anon, authenticated;

create or replace function public.get_xai_key()
returns text
language sql
security definer
set search_path = private, pg_temp
as $$
  select value from private.app_secrets where name = 'XAI_API_KEY';
$$;

revoke all on function public.get_xai_key() from public, anon, authenticated;
grant execute on function public.get_xai_key() to service_role;

notify pgrst, 'reload schema';
