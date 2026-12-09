-- 1. Spot cards carried created_by (the poster's user id) to everyone, signed-out callers included, so anyone
--    could group one person's spots and read off where they live or work. Cards now say only whether the
--    spot is the caller's own ('mine'); blocking a poster goes through block_spot_poster(spot id).
-- 2. Auto-hide let 3 throwaway accounts (email aliases are free) hide any spot, including the official
--    City of Melbourne ones. Official spots are now never auto-hidden; their reports still queue for review.

create or replace function private.spot_card(s public.spots) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id,
    'label', s.label,
    'lat', extensions.st_y(s.location::extensions.geometry),
    'lng', extensions.st_x(s.location::extensions.geometry),
    'approx_bays', s.approx_bays,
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
    'occupied', (select count(*) from public.check_ins c
                 where c.spot_id = s.id and c.ended_at is null and c.expires_at > now()),
    'accurate', (select count(*) from public.spot_votes v where v.spot_id = s.id and v.vote = 'accurate'),
    'outdated', (select count(*) from public.spot_votes v where v.spot_id = s.id and v.vote = 'outdated'),
    'last_confirmed_at', (select max(v.created_at) from public.spot_votes v
                          where v.spot_id = s.id and v.vote = 'accurate')
  )
$$;

-- Block whoever posted a spot without the client ever learning their id. Idempotent.
create function public.block_spot_poster(p_spot_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare poster uuid;
begin
  if auth.uid() is null then raise exception 'not allowed' using errcode = '42501'; end if;
  select s.created_by into poster from public.spots s
  where s.id = p_spot_id and (s.status = 'active' or s.created_by = auth.uid());
  if poster is null or poster = auth.uid() then
    raise exception 'This spot has no poster you can block' using errcode = 'P0002';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), poster) on conflict do nothing;
end $$;
revoke execute on function public.block_spot_poster from public, anon;
grant execute on function public.block_spot_poster to authenticated;

create or replace function private.maybe_hide(p_spot_id bigint) returns void
language sql security definer set search_path = '' as $$
  update public.spots set status = 'hidden'
  where id = p_spot_id and status = 'active'
    and official_ref is null
    and (
      (select count(*) from public.reports where spot_id = p_spot_id and resolved_at is null) >= 3
      or (select count(*) filter (where vote = 'outdated') - count(*) filter (where vote = 'accurate')
          from public.spot_votes where spot_id = p_spot_id) >= 3
    )
$$;
