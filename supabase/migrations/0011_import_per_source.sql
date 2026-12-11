-- One import per council: p_source is the official_ref prefix ('com', 'gc'), and only that source's spots
-- missing from the feed are marked removed. Before this, importing one council removed every other council's spots.
-- Otherwise same as 0010.

drop function public.import_official(jsonb);

create function public.import_official(p_spots jsonb, p_source text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n_removed int;
begin
  if p_source !~ '^[a-z]+$' then raise exception 'bad source %', p_source; end if;
  if exists (select 1 from jsonb_array_elements(p_spots) e where e->>'ref' not like p_source || ':%') then
    raise exception 'every ref must start with %:', p_source;
  end if;

  insert into public.spots (created_by, official_ref, label, location, approx_bays, kerb)
  select null, x.ref, x.label, extensions.st_point(x.lng, x.lat, 4326)::extensions.geography, x.approx_bays, x.kerb
  from jsonb_to_recordset(p_spots) as x(ref text, label text, lat float8, lng float8, approx_bays smallint, kerb jsonb)
  on conflict (official_ref) do update set
    label = excluded.label, location = excluded.location, approx_bays = excluded.approx_bays, kerb = excluded.kerb,
    status = case when public.spots.status = 'removed' then 'active'::public.spot_status else public.spots.status end;

  update public.spots set status = 'removed'
  where official_ref like p_source || ':%' and status <> 'removed'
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
