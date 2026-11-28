-- Official spots imported from City of Melbourne open data (scripts/import-com.ts).
-- They have no owner; official_ref ('com:<zone>:<segment>') is the upsert key.

alter table public.spots alter column created_by drop not null;
alter table public.spots add column official_ref text unique;
alter table public.spots add constraint spots_owner_or_official
  check (created_by is not null or official_ref is not null);

create or replace function private.spot_card(s public.spots) returns jsonb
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
    'official', s.official_ref is not null,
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

-- Full sync in one transaction: upsert every spot, replace its rules, mark official spots
-- missing from the feed 'removed' (not deleted, so saves and check-ins survive).
-- Spots hidden by votes/reports stay hidden; a removed spot that reappears comes back.
-- p_spots: [{ref, label, lat, lng, approx_bays, rules: [rule as in create_spot]}]
create function public.import_official(p_spots jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n_removed int;
begin
  insert into public.spots (created_by, official_ref, label, location, approx_bays)
  select null, x.ref, x.label, extensions.st_point(x.lng, x.lat, 4326)::extensions.geography, x.approx_bays
  from jsonb_to_recordset(p_spots) as x(ref text, label text, lat float8, lng float8, approx_bays smallint)
  on conflict (official_ref) do update set
    label = excluded.label, location = excluded.location, approx_bays = excluded.approx_bays,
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

revoke execute on function public.import_official from public, anon, authenticated;
grant execute on function public.import_official to service_role;
