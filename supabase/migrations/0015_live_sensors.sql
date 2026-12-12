-- Live CBD availability from City of Melbourne bay sensors (open data, CC BY 4.0).
-- import-com fills official_sensors (sensor -> spot). Every 5 min pg_cron runs refresh_sensors(): it reads the
-- response to the previous fetch (pg_net is async) and fires the next one, so readings lag up to ~5 min behind the feed.
-- The feed itself can stall (council relay outages): spot_card only uses readings under 45 min old.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create table public.official_sensors (
  kerbsideid int primary key,
  spot_id bigint not null references public.spots on delete cascade,
  occupied boolean,
  updated_at timestamptz
);
create index official_sensors_spot_idx on public.official_sensors (spot_id);
alter table public.official_sensors enable row level security; -- no policies: read through spot_card only
grant select, insert, update on public.official_sensors to service_role; -- import-com writes the sensor -> spot map

create table private.sensor_fetch (id int primary key default 1 check (id = 1), request_id bigint);

create function private.refresh_sensors() returns void
language plpgsql security definer set search_path = '' as $$
declare
  rid bigint;
  body text;
begin
  select request_id into rid from private.sensor_fetch;
  select r.content into body from net._http_response r where r.id = rid and r.status_code = 200;
  if body is not null then
    update public.official_sensors o
    set occupied = x->>'status_description' = 'Present', updated_at = (x->>'lastupdated')::timestamptz
    from jsonb_array_elements(body::jsonb) x
    where o.kerbsideid = (x->>'kerbsideid')::int
      and o.updated_at is distinct from (x->>'lastupdated')::timestamptz;
  end if;
  insert into private.sensor_fetch (id, request_id)
  values (1, net.http_get(
    'https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/on-street-parking-bay-sensors/exports/json?select=kerbsideid,status_description,lastupdated',
    timeout_milliseconds := 60000))
  on conflict (id) do update set request_id = excluded.request_id;
end $$;
revoke execute on function private.refresh_sensors from public, anon, authenticated;

select cron.schedule('refresh-sensors', '*/5 * * * *', 'select private.refresh_sensors()');

-- Same as 0013 plus sensors.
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
                          where v.spot_id = s.id and v.vote = 'accurate'),
    'sensors', (select jsonb_build_object('free', count(*) filter (where not o.occupied), 'total', count(*), 'at', max(o.updated_at))
                from public.official_sensors o
                where o.spot_id = s.id and o.updated_at > now() - interval '45 minutes'
                having count(*) > 0)
  )
$$;
