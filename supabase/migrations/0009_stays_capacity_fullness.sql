-- Line Paint redesign (PRODUCT.md, 2026-12-11).
-- 1. Drivers say how long they'll stay: check_in takes p_minutes (sets expires_at), extend_stay adds time.
-- 2. A spot is a kerb stretch or a car park (spots.kind). Capacity is the poster's estimate, correctable by others:
--    cards carry the median of all estimates.
-- 3. Car parks take "how full is it?" reports (0 nearly empty .. 3 full); cards carry the latest within 2 hours.
-- Others only ever see totals. next_free_at shows only with 2+ open stays, rounded up to 15 min,
-- so it never reads off one person's return time.

alter table public.spots add column kind text not null default 'kerb' check (kind in ('kerb', 'car_park'));
alter table public.spots drop constraint spots_approx_bays_check;
alter table public.spots add constraint spots_approx_bays_check check (approx_bays between 1 and 2000);

-- ---------- stays ----------

drop function public.check_in(bigint, float8, float8);
create function public.check_in(p_spot_id bigint, p_lat float8, p_lng float8, p_minutes int default 240)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare row public.check_ins;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_minutes not between 15 and 1440 then raise exception 'stay between 15 min and 24 h' using errcode = '22023'; end if;
  if not exists (
    select 1 from public.spots
    where id = p_spot_id and status = 'active'
      and extensions.st_dwithin(location, extensions.st_point(p_lng, p_lat, 4326)::extensions.geography,
                                case when kind = 'car_park' then 500 else 150 end)
  ) then
    raise exception 'You can check in within 150 m of the spot' using errcode = 'P0001';
  end if;

  update public.check_ins set ended_at = least(now(), expires_at)
  where user_id = auth.uid() and ended_at is null;

  insert into public.check_ins (spot_id, user_id, expires_at)
  values (p_spot_id, auth.uid(), now() + make_interval(mins => p_minutes))
  returning * into row;
  return row;
end $$;

-- Adds time to the caller's open stay. The sign's limit is applied on the device (the rule engine lives there);
-- the server only caps a stay at 24 h from its start.
create function public.extend_stay(p_minutes int) returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare row public.check_ins;
begin
  if p_minutes not between 5 and 240 then raise exception 'extend by 5 min to 4 h' using errcode = '22023'; end if;
  update public.check_ins
  set expires_at = least(started_at + interval '24 hours', greatest(expires_at, now()) + make_interval(mins => p_minutes))
  where user_id = auth.uid() and ended_at is null and expires_at > now()
  returning * into row;
  if row.id is null then raise exception 'No stay to extend' using errcode = 'P0002'; end if;
  return row;
end $$;

-- ---------- capacity ----------

create table public.capacity_estimates (
  spot_id bigint not null references public.spots on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  bays smallint not null check (bays between 1 and 2000),
  created_at timestamptz not null default now(),
  primary key (spot_id, user_id)
);
alter table public.capacity_estimates enable row level security; -- RPC only

create function public.estimate_capacity(p_spot_id bigint, p_bays smallint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.spots where id = p_spot_id and status = 'active') then
    raise exception 'No such spot' using errcode = 'P0002';
  end if;
  insert into public.capacity_estimates (spot_id, user_id, bays) values (p_spot_id, auth.uid(), p_bays)
  on conflict (spot_id, user_id) do update set bays = excluded.bays, created_at = now();
end $$;

-- ---------- car-park fullness ----------

create table public.fullness_reports (
  id bigint generated always as identity primary key,
  spot_id bigint not null references public.spots on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  level smallint not null check (level between 0 and 3), -- 0 nearly empty, 1 about half, 2 nearly full, 3 full
  created_at timestamptz not null default now()
);
create index fullness_reports_spot_idx on public.fullness_reports (spot_id, created_at desc);
alter table public.fullness_reports enable row level security; -- RPC only

create function public.report_fullness(p_spot_id bigint, p_level smallint, p_lat float8, p_lng float8) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.spots
    where id = p_spot_id and status = 'active' and kind = 'car_park'
      and extensions.st_dwithin(location, extensions.st_point(p_lng, p_lat, 4326)::extensions.geography, 500)
  ) then
    raise exception 'You can report within 500 m of the car park' using errcode = 'P0001';
  end if;
  insert into public.fullness_reports (spot_id, user_id, level) values (p_spot_id, auth.uid(), p_level);
end $$;

-- ---------- create_spot takes a kind ----------

drop function public.create_spot(text, float8, float8, smallint, text, jsonb);
create function public.create_spot(
  p_label text, p_lat float8, p_lng float8, p_approx_bays smallint, p_sign_photo_path text, p_rules jsonb,
  p_kind text default 'kerb'
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare new_id bigint;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_rules) <> 'array' or jsonb_array_length(p_rules) not between 1 and 10 then
    raise exception 'between 1 and 10 rules' using errcode = '22023';
  end if;

  insert into public.spots (created_by, label, location, approx_bays, sign_photo_path, kind)
  values (auth.uid(), p_label, extensions.st_point(p_lng, p_lat, 4326)::extensions.geography,
          p_approx_bays, p_sign_photo_path, p_kind)
  returning id into new_id;

  insert into public.spot_rules (spot_id, type, days, start_time, end_time, max_stay_min, public_holidays_excepted)
  select new_id, r.type, r.days, r.start_time, r.end_time, r.max_stay_min, coalesce(r.public_holidays_excepted, false)
  from jsonb_to_recordset(p_rules) as r(
    type public.rule_type, days smallint[], start_time time, end_time time,
    max_stay_min smallint, public_holidays_excepted boolean);

  return new_id;
end $$;

revoke execute on function public.check_in, public.extend_stay, public.estimate_capacity,
  public.report_fullness, public.create_spot from public, anon;
grant execute on function public.check_in, public.extend_stay, public.estimate_capacity,
  public.report_fullness, public.create_spot to authenticated;

-- ---------- spot card ----------

create or replace function private.spot_card(s public.spots) returns jsonb
language sql stable security definer set search_path = '' as $$
  with stays as (
    select count(*) n, min(c.expires_at) first_end from public.check_ins c
    where c.spot_id = s.id and c.ended_at is null and c.expires_at > now()
  ), fullness as (
    select f.level, f.created_at from public.fullness_reports f
    where f.spot_id = s.id and f.created_at > now() - interval '2 hours'
    order by f.created_at desc, f.id desc limit 1
  )
  select jsonb_build_object(
    'id', s.id,
    'label', s.label,
    'kind', s.kind,
    'lat', extensions.st_y(s.location::extensions.geometry),
    'lng', extensions.st_x(s.location::extensions.geometry),
    'approx_bays', (select round(percentile_cont(0.5) within group (order by b))::int from (
                      select s.approx_bays::int b
                      union all select e.bays from public.capacity_estimates e where e.spot_id = s.id) x),
    'sign_photo_path', s.sign_photo_path,
    'mine', coalesce(s.created_by = auth.uid(), false),
    'created_at', s.created_at,
    'official', s.official_ref is not null,
    'price_cents_per_hour', s.price_cents_per_hour,
    'price_reported_at', s.price_reported_at,
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', r.type, 'days', r.days, 'start_time', r.start_time, 'end_time', r.end_time,
        'max_stay_min', r.max_stay_min, 'public_holidays_excepted', r.public_holidays_excepted
      ) order by r.id)
      from public.spot_rules r where r.spot_id = s.id), '[]'::jsonb),
    'occupied', (select n from stays),
    'next_free_at', (select case when n >= 2 then to_timestamp(ceil(extract(epoch from first_end) / 900) * 900) end from stays),
    'fullness', (select jsonb_build_object('level', level, 'at', created_at) from fullness),
    'accurate', (select count(*) from public.spot_votes v where v.spot_id = s.id and v.vote = 'accurate'),
    'outdated', (select count(*) from public.spot_votes v where v.spot_id = s.id and v.vote = 'outdated'),
    'last_confirmed_at', (select max(v.created_at) from public.spot_votes v
                          where v.spot_id = s.id and v.vote = 'accurate')
  )
$$;
