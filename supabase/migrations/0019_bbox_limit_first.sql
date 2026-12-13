-- NOT APPLIED: for review. Same output as 0016/0004 (no client change), less work per map fetch.
-- 1. spots_in_bbox: pick the 300 nearest ids first, then build cards for those only. 0004 put spot_card() in the
--    select list next to ORDER BY ... LIMIT; Postgres usually postpones costly select-list functions past the limit,
--    but that's a planner choice. A dense CBD bbox can hold well over 300 active spots, and each card is ~11 index lookups.
-- 2. spot_card: the three spot_votes subqueries (accurate, outdated, last_confirmed_at) become one scan.

create or replace function public.spots_in_bbox(min_lng float8, min_lat float8, max_lng float8, max_lat float8)
returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select private.spot_card(sp)
  from (
    select s.id, s.location operator(extensions.<->)
             extensions.st_setsrid(extensions.st_makepoint((min_lng + max_lng) / 2, (min_lat + max_lat) / 2), 4326)::extensions.geography d
    from public.spots s
    where s.status = 'active'
      and s.location operator(extensions.&&)
          extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
      and not exists (select 1 from public.blocks b
                      where b.blocker_id = auth.uid() and b.blocked_id = s.created_by)
    order by d
    limit 300 -- ponytail: hard cap per viewport; add clustering when the CBD fills up
  ) near
  join public.spots sp on sp.id = near.id
  order by near.d
$$;

create or replace function private.spot_card(s public.spots) returns jsonb
language sql stable security definer set search_path = '' as $$
  with stays as (
    select count(*) n, min(c.expires_at) first_end from public.check_ins c
    where c.spot_id = s.id and c.ended_at is null and c.expires_at > now()
  ), fullness as (
    select f.level, f.created_at from public.fullness_reports f
    where f.spot_id = s.id and f.created_at > now() - private.fullness_window(s.kind)
    order by f.created_at desc, f.id desc limit 1
  ), agree as (
    select count(distinct g.user_id) n from public.fullness_reports g, fullness l
    where g.spot_id = s.id and g.level = l.level
      and g.created_at > greatest(now() - private.fullness_window(s.kind), coalesce(
        (select max(o.created_at) from public.fullness_reports o where o.spot_id = s.id and o.level <> l.level), '-infinity'))
  ), votes as (
    select count(*) filter (where v.vote = 'accurate') accurate,
           count(*) filter (where v.vote = 'outdated') outdated,
           max(v.created_at) filter (where v.vote = 'accurate') last_confirmed_at
    from public.spot_votes v where v.spot_id = s.id
  )
  select jsonb_build_object(
    'id', s.id,
    'label', s.label,
    'kind', s.kind,
    'lat', extensions.st_y(s.location::extensions.geometry),
    'lng', extensions.st_x(s.location::extensions.geometry),
    'kerb', s.kerb,
    'approx_bays', (select round(percentile_cont(0.5) within group (order by b))::int from (
                      select s.approx_bays::int b
                      union all select e.bays from public.capacity_estimates e where e.spot_id = s.id) x),
    'sign_photo_path', s.sign_photo_path,
    'mine', coalesce(s.created_by = auth.uid(), false),
    'created_at', s.created_at,
    'official', s.official_ref is not null,
    'price_cents_per_hour', s.price_cents_per_hour,
    'price_reported_at', s.price_reported_at,
    -- City of Melbourne meters take EasyPark, and its zone codes are the council's parking zones (com:<zone>:<segment>).
    'pay_app', coalesce(s.pay_app, case when s.official_ref like 'com:%' then 'EasyPark' end),
    'pay_zone', case when s.official_ref like 'com:%' then split_part(s.official_ref, ':', 2) end,
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', r.type, 'days', r.days, 'start_time', r.start_time, 'end_time', r.end_time,
        'max_stay_min', r.max_stay_min, 'public_holidays_excepted', r.public_holidays_excepted
      ) order by r.id)
      from public.spot_rules r where r.spot_id = s.id), '[]'::jsonb),
    'occupied', (select n from stays),
    'next_free_at', (select case when n >= 2 then to_timestamp(ceil(extract(epoch from first_end) / 900) * 900) end from stays),
    'fullness', (select jsonb_build_object('level', level, 'at', created_at, 'n', (select n from agree)) from fullness),
    'accurate', (select accurate from votes),
    'outdated', (select outdated from votes),
    'last_confirmed_at', (select last_confirmed_at from votes),
    'sensors', (select jsonb_build_object('free', count(*) filter (where not o.occupied), 'total', count(*), 'at', max(o.updated_at))
                from public.official_sensors o
                where o.spot_id = s.id and o.updated_at > now() - interval '45 minutes'
                having count(*) > 0)
  )
$$;
