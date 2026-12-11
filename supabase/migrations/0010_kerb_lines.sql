-- Kerb lines: official spots carry the painted kerb they cover, so the map can paint streets instead of
-- stacking pins. kerb = [[[lat, lng], [lat, lng]], ...]: one straight line per kerb, from the bay points
-- (scripts/import-com.ts kerbLines). Null keeps the plate pin (posted spots, car parks, unclear bays).

alter table public.spots add column kerb jsonb;

-- Same as 0002 plus kerb.
create or replace function public.import_official(p_spots jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n_removed int;
begin
  insert into public.spots (created_by, official_ref, label, location, approx_bays, kerb)
  select null, x.ref, x.label, extensions.st_point(x.lng, x.lat, 4326)::extensions.geography, x.approx_bays, x.kerb
  from jsonb_to_recordset(p_spots) as x(ref text, label text, lat float8, lng float8, approx_bays smallint, kerb jsonb)
  on conflict (official_ref) do update set
    label = excluded.label, location = excluded.location, approx_bays = excluded.approx_bays, kerb = excluded.kerb,
    status = case when public.spots.status = 'removed' then 'active'::public.spot_status else public.spots.status end;

  update public.spots set status = 'removed'
  where official_ref is not null and status <> 'removed'
    and official_ref not in (select e->>'ref' from jsonb_array_elements(p_spots) e);
  get diagnostics n_removed = row_count;

  delete from public.spot_rules r using public.spots s
  where r.spot_id = s.id and s.official_ref in (select e->>'ref' from jsonb_array_elements(p_spots) e);

  insert into public.spot_rules (spot_id, type, days, start_time, end_time, max_stay_min, public_holidays_excepted)
  select s.id, r.type, r.days, r.start_time, r.end_time, r.max_stay_min, coalesce(r.public_holidays_excepted, false)
  from jsonb_array_elements(p_spots) e
  join public.spots s on s.official_ref = e->>'ref'
  cross join jsonb_to_recordset(e->'rules') as r(
    type public.rule_type, days smallint[], start_time time, end_time time,
    max_stay_min smallint, public_holidays_excepted boolean);

  return jsonb_build_object('upserted', jsonb_array_length(p_spots), 'removed', n_removed);
end $$;

-- Same as 0009 plus kerb.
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
