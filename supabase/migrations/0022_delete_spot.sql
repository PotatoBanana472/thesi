-- Deleting your own spot. The app deleted from public.spots directly, but no migration gives authenticated any
-- privileges on that table (granting select would expose created_by again, see 0008), so deletes were refused.
-- Once 3 other drivers have voted "accurate", the poster can't delete it any more.
drop policy "delete own spot" on public.spots;

create function public.delete_spot(p_spot_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.spots where id = p_spot_id and created_by = auth.uid()) then
    raise exception 'You can only delete spots you posted.' using errcode = '42501';
  end if;
  if (select count(*) from public.spot_votes
      where spot_id = p_spot_id and vote = 'accurate' and user_id <> auth.uid()) >= 3 then
    raise exception 'Other drivers have confirmed this spot, so it can''t be deleted.';
  end if;
  delete from public.spots where id = p_spot_id;
end $$;
revoke execute on function public.delete_spot(bigint) from public, anon;
grant execute on function public.delete_spot(bigint) to authenticated;
