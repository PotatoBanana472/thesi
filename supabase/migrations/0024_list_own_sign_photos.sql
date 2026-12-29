-- APPLIED to prod 2026-12-29.
-- Deleting an account lists the user's sign photos through the Storage API, then removes them. Without a select policy
-- the list came back empty with no error, so the account went and its public photos stayed online.
-- Own folder only: the public URLs don't go through this policy.
create policy "list own sign photos" on storage.objects for select to authenticated
  using (bucket_id = 'sign-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
