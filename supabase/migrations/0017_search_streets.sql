-- Search-as-you-type: streets that have spots, matched at the start of any word ("col" -> Collins Street, Little Collins Street).
-- One row per street name, placed at its spot nearest the map centre (so "High Street" lands on the nearby one), nearest first.
-- ponytail: seq scan over active spots per keystroke (debounced); add a pg_trgm index if spots grow past ~100k.
create or replace function public.search_streets(q text, p_lat float8, p_lng float8)
returns table (street text, lat float8, lng float8)
language sql stable security definer set search_path = '' as $$
  with m as (
    select split_part(s.label, ' between ', 1) street, s.location
    from public.spots s
    where s.status = 'active' and char_length(trim(q)) >= 2
      and (' ' || split_part(s.label, ' between ', 1)) ilike
          '% ' || replace(replace(replace(trim(q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  ), nearest as (
    select distinct on (lower(m.street)) m.street, m.location,
      extensions.st_distance(m.location, extensions.st_point(p_lng, p_lat, 4326)::extensions.geography) d
    from m order by lower(m.street), d
  )
  select n.street, extensions.st_y(n.location::extensions.geometry), extensions.st_x(n.location::extensions.geometry)
  from nearest n order by n.d limit 5
$$;
grant execute on function public.search_streets to anon, authenticated;
