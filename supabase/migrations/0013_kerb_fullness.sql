-- Fullness reports for kerbs too ("Spaces free" / "Full"), and agreement: drivers who tap the same answer after the latest
-- different one count as agreeing. Kerbs: within 200 m, lasts 30 min. Car parks: within 500 m, lasts 2 h.

create or replace function private.fullness_window(kind text) returns interval
language sql immutable as $$ select case when kind = 'kerb' then interval '30 minutes' else interval '2 hours' end $$;

create or replace function public.report_fullness(p_spot_id bigint, p_level smallint, p_lat float8, p_lng float8) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.spots
    where id = p_spot_id and status = 'active'
      and extensions.st_dwithin(location, extensions.st_point(p_lng, p_lat, 4326)::extensions.geography,
                                case when kind = 'kerb' then 200 else 500 end)
  ) then
    raise exception 'You need to be there to report it' using errcode = 'P0001';
  end if;
  insert into public.fullness_reports (spot_id, user_id, level) values (p_spot_id, auth.uid(), p_level);
end $$;

-- Same as 0012, plus kerb fullness and 'n' = drivers who agree with the latest report (the reporter included).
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
    'pay_app', s.pay_app,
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
                          where v.spot_id = s.id and v.vote = 'accurate')
  )
$$;
