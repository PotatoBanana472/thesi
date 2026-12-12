-- Pay with EasyPark opens EasyPark with the zone filled in (easypark://action/parking/init?areaNo=<zone>).
-- Checked on a phone 2026-12-12: zone 7770 (Lonsdale St) opened as City of Melbourne zone 7770.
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
    'accurate', (select count(*) from public.spot_votes v where v.spot_id = s.id and v.vote = 'accurate'),
    'outdated', (select count(*) from public.spot_votes v where v.spot_id = s.id and v.vote = 'outdated'),
    'last_confirmed_at', (select max(v.created_at) from public.spot_votes v
                          where v.spot_id = s.id and v.vote = 'accurate'),
    'sensors', (select jsonb_build_object('free', count(*) filter (where not o.occupied), 'total', count(*), 'at', max(o.updated_at))
                from public.official_sensors o
                where o.spot_id = s.id and o.updated_at > now() - interval '45 minutes'
                having count(*) > 0)
  )
$$;
