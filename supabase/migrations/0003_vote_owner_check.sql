-- "change vote" checked the new row only for is_active_user(), so an UPDATE with no WHERE
-- (SELECT policies don't apply then) could move your vote to another user's id and vote again:
-- one account could stuff outdated votes until any spot auto-hid.
drop policy "change vote" on public.spot_votes;
create policy "change vote" on public.spot_votes for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select public.is_active_user()));
