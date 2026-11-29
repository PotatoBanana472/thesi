-- Tables were created without API-role grants, so every direct table call from the app
-- ("permission denied for table check_ins") failed. Grant exactly what the RLS policies in 0001 allow.
grant select on public.check_ins to authenticated;
grant select, insert, update on public.spot_votes to authenticated;
grant select, insert, delete on public.saved_spots to authenticated;
grant insert on public.reports to authenticated;
grant select, insert, delete on public.blocks to authenticated;
-- Server-side scripts (import, admin probes). Bypasses RLS; never shipped in the app.
grant all on all tables in schema public to service_role;
