-- Driver-reported meter price, per spot (not per rule: import_official rewrites official rules weekly,
-- and rules can't be edited after posting). Latest report wins; Still right/Outdated votes cover staleness.
alter table public.spots
  add column price_cents_per_hour smallint check (price_cents_per_hour between 0 and 2000),
  add column price_reported_at timestamptz;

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
    'price_cents_per_hour', s.price_cents_per_hour,
    'price_reported_at', s.price_reported_at,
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

-- Only active (not banned) users, only visible spots that have a meter rule. Range is checked by the column.
create function public.report_price(p_spot_id bigint, p_cents smallint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.spots s set price_cents_per_hour = p_cents, price_reported_at = now()
  where s.id = p_spot_id and s.status = 'active'
    and exists (select 1 from public.spot_rules r where r.spot_id = s.id and r.type = 'metered')
    and not exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = s.created_by);
  if not found then raise exception 'no metered spot %', p_spot_id using errcode = 'P0002'; end if;
end $$;

revoke execute on function public.report_price from public, anon;
grant execute on function public.report_price to authenticated;
