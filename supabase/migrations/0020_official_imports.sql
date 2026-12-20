-- APPLIED to prod 2026-12-20.
-- When each official source was last imported, so the app can say "City data from <date>" when it goes stale.
-- The import scripts upsert their row after a successful import_official call.
create table if not exists official_imports (
  source text primary key,
  imported_at timestamptz not null default now()
);
alter table official_imports enable row level security;
create policy "anyone can read import dates" on official_imports for select using (true);
grant select on public.official_imports to anon, authenticated;
grant all on public.official_imports to service_role;
-- Writes only via the service role (import scripts), which bypasses RLS.

-- Seed with the import already in the database, so the first label is honest.
insert into official_imports (source, imported_at)
select split_part(official_ref, ':', 1), max(created_at) from spots
where official_ref is not null
group by 1
on conflict (source) do nothing;
