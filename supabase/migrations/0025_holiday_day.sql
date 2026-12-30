-- days may include 8 = "also on public holidays" ("SAT, SUN & PUBLIC HOLS" signs). See RuleSchema in src/rules.ts.
-- Older app builds reject day 8, so ship the app before importing rules that use it.
alter table public.spot_rules drop constraint spot_rules_days_check;
alter table public.spot_rules add constraint spot_rules_days_check
  check (cardinality(days) between 1 and 8 and days <@ '{1,2,3,4,5,6,7,8}');
