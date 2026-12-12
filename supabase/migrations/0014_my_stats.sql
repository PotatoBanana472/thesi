-- Profile "rewards" line: what you've reported, and how often other drivers backed it up.
-- reports   = spots you posted + fullness reports + capacity estimates.
-- confirmed = "Still right" votes from others on your spots + other drivers' fullness reports that gave the same
--             answer on the same spot within the window after yours (same rule as spot_card's agreement count).
create index if not exists fullness_reports_user_idx on public.fullness_reports (user_id);

create or replace function public.my_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'reports',
      (select count(*) from public.spots where created_by = auth.uid())
      + (select count(*) from public.fullness_reports where user_id = auth.uid())
      + (select count(*) from public.capacity_estimates where user_id = auth.uid()),
    'confirmed',
      (select count(*) from public.spot_votes v join public.spots s on s.id = v.spot_id
       where s.created_by = auth.uid() and v.user_id <> auth.uid() and v.vote = 'accurate')
      + (select count(distinct o.id) from public.fullness_reports m
         join public.spots s on s.id = m.spot_id
         join public.fullness_reports o on o.spot_id = m.spot_id and o.user_id <> m.user_id and o.level = m.level
           and o.created_at > m.created_at and o.created_at <= m.created_at + private.fullness_window(s.kind)
         where m.user_id = auth.uid())
  )
$$;

revoke execute on function public.my_stats from public, anon;
grant execute on function public.my_stats to authenticated;
