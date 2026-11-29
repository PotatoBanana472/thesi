-- Blocking promised "You won't see spots they post", but only the map query checked blocks:
-- a shared link or a saved spot still opened the blocked poster's spot. Own spots stay visible.
create or replace function public.get_spot(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.spot_card(s) from public.spots s
  where s.id = p_id and (s.status = 'active' or s.created_by = auth.uid())
    and not exists (select 1 from public.blocks b
                    where b.blocker_id = auth.uid() and b.blocked_id = s.created_by)
$$;
