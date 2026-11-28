-- Parking app v1 schema. Apply with: npx supabase db push
-- Reads that need data the caller can't see directly (check-in counts) go through
-- SECURITY DEFINER functions with search_path = '' and fully qualified names.

create extension if not exists postgis with schema extensions;
create schema if not exists private; -- not exposed through the API

create type public.rule_type as enum
  ('timed', 'metered', 'permit', 'loading', 'disabled', 'no_parking', 'no_stopping', 'clearway');
create type public.spot_status as enum ('active', 'hidden', 'removed');
create type public.vote_kind as enum ('accurate', 'outdated');
create type public.report_reason as enum
  ('wrong_rules', 'wrong_location', 'not_a_spot', 'offensive', 'spam', 'other');

-- ---------- tables ----------

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  banned boolean not null default false, -- set by hand in the dashboard
  created_at timestamptz not null default now()
);

create table public.spots (
  id bigint generated always as identity primary key,
  created_by uuid not null default auth.uid() references public.profiles on delete cascade,
  label text not null check (char_length(label) between 3 and 120),
  location extensions.geography(point, 4326) not null,
  approx_bays smallint not null check (approx_bays between 1 and 50),
  sign_photo_path text check (sign_photo_path ~ '^[0-9a-f-]{36}/[0-9a-zA-Z_-]+\.jpg$'),
  status public.spot_status not null default 'active',
  created_at timestamptz not null default now(),
  check (sign_photo_path is null or split_part(sign_photo_path, '/', 1) = created_by::text)
);
create index spots_location_idx on public.spots using gist (location);
create index spots_created_by_idx on public.spots (created_by);

create table public.spot_rules (
  id bigint generated always as identity primary key,
  spot_id bigint not null references public.spots on delete cascade,
  type public.rule_type not null,
  days smallint[] not null check (cardinality(days) between 1 and 7 and days <@ '{1,2,3,4,5,6,7}'),
  start_time time not null,
  end_time time not null, -- <= start_time: runs past midnight; equal: all day
  max_stay_min smallint check (max_stay_min between 1 and 1440),
  public_holidays_excepted boolean not null default false,
  check (type <> 'timed' or max_stay_min is not null),
  check (type in ('timed', 'metered') or max_stay_min is null)
);
create index spot_rules_spot_id_idx on public.spot_rules (spot_id);

create table public.check_ins (
  id bigint generated always as identity primary key,
  spot_id bigint not null references public.spots on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '4 hours', -- auto-release
  ended_at timestamptz,
  check (ended_at is null or ended_at >= started_at)
);
create unique index check_ins_one_open_per_user on public.check_ins (user_id) where ended_at is null;
-- now() can't go in an index predicate, so expires_at is a key column instead.
create index check_ins_open_by_spot on public.check_ins (spot_id, expires_at) where ended_at is null;

create table public.spot_votes (
  spot_id bigint not null references public.spots on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  vote public.vote_kind not null,
  created_at timestamptz not null default now(),
  primary key (spot_id, user_id)
);
create index spot_votes_user_id_idx on public.spot_votes (user_id);

create table public.saved_spots (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  spot_id bigint not null references public.spots on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, spot_id)
);
create index saved_spots_spot_id_idx on public.saved_spots (spot_id);

create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null default auth.uid() references public.profiles on delete cascade,
  spot_id bigint references public.spots on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  reason public.report_reason not null,
  details text check (char_length(details) <= 500),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (num_nonnulls(spot_id, user_id) = 1),
  unique (reporter_id, spot_id), -- one report per person per target, so counts mean something
  unique (reporter_id, user_id)
);
create index reports_spot_id_idx on public.reports (spot_id) where resolved_at is null;
create index reports_user_id_idx on public.reports (user_id);

create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles on delete cascade,
  blocked_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_id_idx on public.blocks (blocked_id);

-- ---------- helpers ----------

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Used inside RLS policies, so it lives in public. Signed in and not banned.
create function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not banned)
$$;

-- ---------- row level security ----------

alter table public.profiles enable row level security;
alter table public.spots enable row level security;
alter table public.spot_rules enable row level security;
alter table public.check_ins enable row level security;
alter table public.spot_votes enable row level security;
alter table public.saved_spots enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;

create policy "own profile" on public.profiles for select using (id = (select auth.uid()));

-- Spots and rules are created through create_spot(); map reads go through spots_in_bbox().
-- No update policy: v1 has no editing, outdated spots get flagged instead.
create policy "visible spots" on public.spots for select using (
  status = 'active' or created_by = (select auth.uid())
);
create policy "delete own spot" on public.spots for delete using (created_by = (select auth.uid()));

create policy "rules of visible spots" on public.spot_rules for select using (
  exists (select 1 from public.spots s where s.id = spot_id)
);

-- Writes only via check_in()/check_out(). Nobody can see who else checked in.
create policy "own check-ins" on public.check_ins for select using (user_id = (select auth.uid()));

create policy "own votes" on public.spot_votes for select using (user_id = (select auth.uid()));
create policy "cast vote" on public.spot_votes for insert
  with check (user_id = (select auth.uid()) and (select public.is_active_user()));
create policy "change vote" on public.spot_votes for update
  using (user_id = (select auth.uid())) with check ((select public.is_active_user()));

create policy "own saved" on public.saved_spots for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "file report" on public.reports for insert
  with check (reporter_id = (select auth.uid()) and (select public.is_active_user()));

create policy "own blocks" on public.blocks for all
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

-- ---------- spot cards (what the app and share page read) ----------

create function private.spot_card(s public.spots) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id,
    'label', s.label,
    'lat', extensions.st_y(s.location::extensions.geometry),
    'lng', extensions.st_x(s.location::extensions.geometry),
    'approx_bays', s.approx_bays,
    'sign_photo_path', s.sign_photo_path,
    'created_by', s.created_by,
    'created_at', s.created_at,
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', r.type, 'days', r.days, 'start_time', r.start_time, 'end_time', r.end_time,
        'max_stay_min', r.max_stay_min, 'public_holidays_excepted', r.public_holidays_excepted
      ) order by r.id)
      from public.spot_rules r where r.spot_id = s.id), '[]'::jsonb),
    'occupied', (select count(*) from public.check_ins c
                 where c.spot_id = s.id and c.ended_at is null and c.expires_at > now()),
    'accurate', (select count(*) from public.spot_votes v where v.spot_id = s.id and v.vote = 'accurate'),
    'outdated', (select count(*) from public.spot_votes v where v.spot_id = s.id and v.vote = 'outdated'),
    'last_confirmed_at', (select max(v.created_at) from public.spot_votes v
                          where v.spot_id = s.id and v.vote = 'accurate')
  )
$$;

create function public.spots_in_bbox(min_lng float8, min_lat float8, max_lng float8, max_lat float8)
returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select private.spot_card(s)
  from public.spots s
  where s.status = 'active'
    and s.location operator(extensions.&&)
        extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
    and not exists (select 1 from public.blocks b
                    where b.blocker_id = auth.uid() and b.blocked_id = s.created_by)
  limit 300 -- ponytail: hard cap per viewport; add clustering when the CBD fills up
$$;

create function public.get_spot(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.spot_card(s) from public.spots s
  where s.id = p_id and (s.status = 'active' or s.created_by = auth.uid())
$$;

-- ---------- writes ----------

create function public.create_spot(
  p_label text, p_lat float8, p_lng float8, p_approx_bays smallint, p_sign_photo_path text, p_rules jsonb
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare new_id bigint;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_rules) <> 'array' or jsonb_array_length(p_rules) not between 1 and 10 then
    raise exception 'between 1 and 10 rules' using errcode = '22023';
  end if;

  insert into public.spots (created_by, label, location, approx_bays, sign_photo_path)
  values (auth.uid(), p_label, extensions.st_point(p_lng, p_lat, 4326)::extensions.geography,
          p_approx_bays, p_sign_photo_path)
  returning id into new_id;

  insert into public.spot_rules (spot_id, type, days, start_time, end_time, max_stay_min, public_holidays_excepted)
  select new_id, r.type, r.days, r.start_time, r.end_time, r.max_stay_min, coalesce(r.public_holidays_excepted, false)
  from jsonb_to_recordset(p_rules) as r(
    type public.rule_type, days smallint[], start_time time, end_time time,
    max_stay_min smallint, public_holidays_excepted boolean);

  return new_id;
end $$;

create function public.check_in(p_spot_id bigint, p_lat float8, p_lng float8)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare row public.check_ins;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.spots
    where id = p_spot_id and status = 'active'
      and extensions.st_dwithin(location, extensions.st_point(p_lng, p_lat, 4326)::extensions.geography, 150)
  ) then
    raise exception 'You can check in within 150 m of the spot' using errcode = 'P0001';
  end if;

  -- Close any earlier check-in (expired or elsewhere) so the one-open-per-user index holds.
  update public.check_ins set ended_at = least(now(), expires_at)
  where user_id = auth.uid() and ended_at is null;

  insert into public.check_ins (spot_id, user_id) values (p_spot_id, auth.uid()) returning * into row;
  return row;
end $$;

create function public.check_out() returns void
language sql security definer set search_path = '' as $$
  update public.check_ins set ended_at = least(now(), expires_at)
  where user_id = auth.uid() and ended_at is null
$$;

-- Client deletes its storage photos first (storage objects can't be deleted from SQL).
create function public.delete_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid()
$$;

-- Functions are executable by PUBLIC by default, so revoking from anon alone does nothing.
revoke execute on function public.create_spot, public.check_in, public.check_out, public.delete_account from public, anon;
grant execute on function public.create_spot, public.check_in, public.check_out, public.delete_account to authenticated;

-- ---------- auto-hide ----------
-- 3+ open reports, or outdated votes beating accurate ones by 3+, hides the spot until reviewed.

create function private.maybe_hide(p_spot_id bigint) returns void
language sql security definer set search_path = '' as $$
  update public.spots set status = 'hidden'
  where id = p_spot_id and status = 'active'
    and (
      (select count(*) from public.reports where spot_id = p_spot_id and resolved_at is null) >= 3
      or (select count(*) filter (where vote = 'outdated') - count(*) filter (where vote = 'accurate')
          from public.spot_votes where spot_id = p_spot_id) >= 3
    )
$$;

create function private.on_report_or_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.spot_id is not null then perform private.maybe_hide(new.spot_id); end if;
  return null;
end $$;

create trigger reports_maybe_hide after insert on public.reports
  for each row execute function private.on_report_or_vote();
create trigger votes_maybe_hide after insert or update on public.spot_votes
  for each row execute function private.on_report_or_vote();

-- ---------- storage: sign photos ----------
-- Public read (the share page shows them). Upload only into your own folder: {user_id}/{name}.jpg

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sign-photos', 'sign-photos', true, 2097152, array['image/jpeg']);

create policy "upload own sign photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'sign-photos'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.is_active_user()));
create policy "delete own sign photos" on storage.objects for delete to authenticated
  using (bucket_id = 'sign-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
