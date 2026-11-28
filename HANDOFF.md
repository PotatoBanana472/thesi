# Handoff (2026-11-28)

## Goal
Melbourne short-stay street parking app (Expo SDK 58 + TS + Supabase). Spot = street segment (pin + label + approx_bays + rules). Browse signed out; sign in to post / check in / vote / save / report. Name: **Ticked** (store: "Ticked: Melbourne Parking"; scheme `ticked://`). Picked 2026-11-28 after web checks: Kerb = existing AU parking app, Parkify taken in IN/CA, Until too bland. No formal trademark/domain check yet.

## Done
- Data/logic layer + all v1 screens (`src/app/`) + Vercel share page `web/api/s.js` (10db03c, 072f692). Design canvas: https://claude.ai/artifact/XrQZXs3u3FAK4uP9asxEP3
- 164b36c City of Melbourne open-data import:
  - `supabase/migrations/0002_official_spots.sql`: `created_by` nullable, `official_ref` unique (`com:<zone>:<segment>`), `official` in spot_card, `import_official(jsonb)` RPC (service_role only; upsert, replace rules, missing → 'removed', hidden stays hidden).
  - `scripts/import-com.ts`: fetches 4 CoM datasets, one spot per (zone, segment). Live dry run: 663 spots, 1,893 rules, 16 skipped.
  - CC BY attribution: settings, spot screen (official disclaimer), share page footer.

## State
- `npm test` 27/27; DB check passes on both migrations; tsc clean; lint 0 errors (3 known no-redeclare warnings).
- Import never run against a real DB (no Supabase project yet). App never run on a device. Share page not deployed. No git remote.

## Next
1. ~~Accounts~~ done 2026-11-28: Supabase project (Sydney), 0001 + 0002 applied, `.env.local` filled (URL, publishable, secret, Maps key; share URL still empty).
2. ~~Import~~ done 2026-11-28: 663 upserted, 0 removed; anon `spots_in_bbox` over CBD returns rows. Still to do: weekly schedule (GitHub Actions cron once a remote exists).
3. ~~Generate `.expo/types`~~ done 2026-11-28: tsc clean with typed routes.
4. EAS dev build; walk every screen on a phone (map pins, check in → reminder, post with photo, report/block, sign-in).
5. Deploy `web/` to Vercel (root `web`; env `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`), set `EXPO_PUBLIC_SHARE_BASE_URL`.
6. Later: decode QP/FP15/FP1P/FP2P/SP from a real sign (13 zones skipped); import `sign-panels-non-parking` (no stopping/clearway); live sensor "N of M free"; offset overlapping pins.
7. Name: IP Australia class 9 search for "Ticked" + domain. Bundle id/package = `com.pascal.ticked` (public, permanent once published).

## Gotchas
- GateGuard hook blocks each first Write/Edit/Bash per file until you state facts (callers, no duplicate, data schema, user's verbatim instruction); then retry. Bash heredocs blocked; use Write/Edit.
- DB check: `node supabase/check.mjs supabase/migrations/0001_init.sql supabase/migrations/0002_official_spots.sql`; needs `npm i --no-save --legacy-peer-deps @electric-sql/pglite @electric-sql/pglite-postgis` (not a dependency).
- CoM data: `MP2P` = meter + 2P (regex `^(MP)?(\d+)P$`); bays' `kerbsideid` is a string, sensors' a number. Public holidays assumed to apply. Import refuses < 500 spots (broken-feed guard).
- Service key only in a non-`EXPO_PUBLIC_` env var, never in the app.
- Fetch docs.expo.dev/versions/v58.0.0 before new Expo APIs. expo-maps: AppleMaps iOS 17, `onAnnotationClick` iOS 18, Google markers can't be coloured without an icon. `npx expo install` ERESOLVEs if react-dom drifts from react 19.3.0.
- `queries.ts` imports supabase → can't run under `node --test`; add new tests to the `test` script explicitly.
- Evaluate verdict at check-in time. Never touch `ios/`/`android/`. Revoke function execution from `public, anon`. eslint `import/namespace` false positive disabled inline.
- Design rules: no emoji/gradients/celebrations; 8 pt grid; 4 font sizes, 2 weights; tabular digits; red only for can't-park; 44 pt+ targets.

## Key files
`scripts/import-com.ts`, `supabase/migrations/*.sql`, `supabase/check.mjs`, `src/rules.ts`, `src/queries.ts`, `src/app/*`, `web/api/s.js`
