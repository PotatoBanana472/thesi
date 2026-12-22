-- Your spots page: the caller's own posts, newest first (hidden ones too, as get_spot does), and how
-- many different signed-in drivers have parked at them. Only the total is returned, never who.
create or replace function public.my_spots() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'drivers', (select count(distinct c.user_id) from public.check_ins c
                join public.spots s on s.id = c.spot_id
                where s.created_by = auth.uid() and c.user_id <> auth.uid()),
    'spots', coalesce((select jsonb_agg(private.spot_card(s) order by s.created_at desc, s.id desc)
                       from public.spots s where s.created_by = auth.uid()), '[]'::jsonb));
$$;
revoke execute on function public.my_spots from public, anon;
grant execute on function public.my_spots to authenticated;
