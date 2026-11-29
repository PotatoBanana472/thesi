-- The 300 cap had no ORDER BY, so a dense viewport (the CBD) got an arbitrary 300, mostly off-screen.
-- Keep the 300 nearest the viewport centre instead.
create or replace function public.spots_in_bbox(min_lng float8, min_lat float8, max_lng float8, max_lat float8)
returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select private.spot_card(s)
  from public.spots s
  where s.status = 'active'
    and s.location operator(extensions.&&)
        extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
    and not exists (select 1 from public.blocks b
                    where b.blocker_id = auth.uid() and b.blocked_id = s.created_by)
  order by s.location operator(extensions.<->)
           extensions.st_setsrid(extensions.st_makepoint((min_lng + max_lng) / 2, (min_lat + max_lat) / 2), 4326)::extensions.geography
  limit 300 -- ponytail: hard cap per viewport; add clustering when the CBD fills up
$$;
