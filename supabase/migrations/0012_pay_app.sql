-- Which app pays the meter (PayStay, EasyPark, ...), reported with the price. Null = coins/card at the meter.
alter table public.spots add column pay_app text check (char_length(pay_app) between 1 and 30);

-- Same as 0010 plus pay_app.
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
    'pay_app', s.pay_app,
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

-- report_price gains an optional app. Old clients call it with 2 args and keep working.
-- p_cents null = report the app only. p_app '' = paid at the meter (clears the app).
drop function public.report_price(bigint, smallint);
create function public.report_price(p_spot_id bigint, p_cents smallint, p_app text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.spots s set
    price_cents_per_hour = coalesce(p_cents, s.price_cents_per_hour),
    price_reported_at = case when p_cents is null then s.price_reported_at else now() end,
    pay_app = case when p_app is null then s.pay_app else nullif(p_app, '') end
  where s.id = p_spot_id and s.status = 'active'
    and exists (select 1 from public.spot_rules r where r.spot_id = s.id and r.type = 'metered')
    and not exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = s.created_by);
  if not found then raise exception 'no metered spot %', p_spot_id using errcode = 'P0002'; end if;
end $$;

revoke execute on function public.report_price from public, anon;
grant execute on function public.report_price to authenticated;
