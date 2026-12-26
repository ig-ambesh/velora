begin;
create table if not exists public.velora_titles (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]+$'),
  title_data jsonb not null check (jsonb_typeof(title_data)='object' and title_data ? 'id' and title_data->>'id'=id),
  revision uuid not null default gen_random_uuid(),
  position bigint generated always as identity
);
create unique index if not exists velora_tmdb_id on public.velora_titles
  ((title_data->>'type'), (title_data#>>'{tmdb,id}'))
  where title_data#>>'{tmdb,id}' is not null;
alter table public.velora_titles enable row level security;
revoke all on public.velora_titles from public, anon, authenticated;
grant select, insert, update, delete on public.velora_titles to service_role;
grant usage,select on sequence public.velora_titles_position_seq to service_role;
notify pgrst, 'reload schema';
commit;
