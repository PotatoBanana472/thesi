-- Posted kerb spots can carry the stretch the driver tapped (two taps in Post a spot), in the same shape as official
-- kerb lines (0010): [[[lat, lng], [lat, lng]]]. Optional: null keeps the pin. With a line, the spot's point is the
-- line's midpoint, set here, not by the client.

drop function public.create_spot(text, float8, float8, smallint, text, jsonb, text);
create function public.create_spot(
  p_label text, p_lat float8, p_lng float8, p_approx_bays smallint, p_sign_photo_path text, p_rules jsonb,
  p_kind text default 'kerb', p_kerb jsonb default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare new_id bigint; a extensions.geography; b extensions.geography; loc extensions.geography;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_rules) <> 'array' or jsonb_array_length(p_rules) not between 1 and 10 then
    raise exception 'between 1 and 10 rules' using errcode = '22023';
  end if;

  loc := extensions.st_point(p_lng, p_lat, 4326)::extensions.geography;
  if p_kerb is not null then
    if p_kind <> 'kerb' or jsonb_typeof(p_kerb) <> 'array' or jsonb_array_length(p_kerb) <> 1
       or jsonb_array_length(p_kerb->0) <> 2 then
      raise exception 'a kerb line is one line of two points' using errcode = '22023';
    end if;
    a := extensions.st_point((p_kerb->0->0->>1)::float8, (p_kerb->0->0->>0)::float8, 4326)::extensions.geography;
    b := extensions.st_point((p_kerb->0->1->>1)::float8, (p_kerb->0->1->>0)::float8, 4326)::extensions.geography;
    if extensions.st_distance(a, b) not between 5 and 300 then
      raise exception 'a kerb line is 5 to 300 m long' using errcode = '22023';
    end if;
    loc := extensions.st_centroid(extensions.st_makeline(a::extensions.geometry, b::extensions.geometry))::extensions.geography;
  end if;

  insert into public.spots (created_by, label, location, approx_bays, sign_photo_path, kind, kerb)
  values (auth.uid(), p_label, loc, p_approx_bays, p_sign_photo_path, p_kind, p_kerb)
  returning id into new_id;

  insert into public.spot_rules (spot_id, type, days, start_time, end_time, max_stay_min, public_holidays_excepted)
  select new_id, r.type, r.days, r.start_time, r.end_time, r.max_stay_min, coalesce(r.public_holidays_excepted, false)
  from jsonb_to_recordset(p_rules) as r(
    type public.rule_type, days smallint[], start_time time, end_time time,
    max_stay_min smallint, public_holidays_excepted boolean);

  return new_id;
end $$;

revoke execute on function public.create_spot from public, anon;
grant execute on function public.create_spot to authenticated;
