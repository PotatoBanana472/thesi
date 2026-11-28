# Handoff (2026-11-28)

## Goal
Melbourne short-stay street parking app (Expo SDK 58 + TS + Supabase). Spot = street segment (pin + label + approx_bays). Browse signed out; sign in to post / check in / vote / save / report. v1: map, post spot (sign photo + structured rules), check in/out (auto-release 4 h), move-car reminder, saved, where-I-parked (device only), share link (Vercel page), confirm/flag, disclaimer + report + block.

## Done
- Data/logic layer (git log up to 10db03c): `rules.ts`, `geo.ts`, `holidays.ts`, `queries.ts`, `parked.ts`, hooks, `features/actions.ts`, `features/Map.tsx`, `ui/index.tsx`, migration 0001.
- 072f692, all v1 screens in `src/app/`: `_layout`, `index` (map + `features/SpotSheet.tsx`), `spot/[id]`, `parked`, `post` (+ `features/RuleEditor.tsx`), `saved`, `settings`, `sign-in`, `report`.
- 072f692, `web/` Vercel share page: `api/s.js` server-renders `/s/:id` (rewrite in `vercel.json`) via the `get_spot` RPC. It has OG tags, rules, the sign photo, an "Open in the app" link (`parkingapp://spot/:id`) and Directions. It keeps its own copy of `formatRule`; `web/api/s.test.js` fails if that drifts from `src/rules.ts`.
- ESLint set up (`eslint.config.js`). Design canvas v7: https://claude.ai/artifact/XrQZXs3u3FAK4uP9asxEP3

## State
- `npm test` 24/24, `npx tsc --noEmit` clean, `npx expo lint` 0 errors. The 3 `no-redeclare` warnings come from the zod schema+type same-name pattern and are fine.
- App NEVER run on a device. Typed routes not generated. Share page not deployed.

## Next
1. Run `npx expo start` once to generate `.expo/types`, then fix any route typos tsc reports.
2. Make a dev build (`eas build --profile development`); expo-maps, notifications and Apple sign-in need native code. Walk every screen on a phone:
   - map pins
   - check in → parked → the reminder fires
   - post a spot with a photo
   - report and block
   - sign in both ways
3. Deploy `web/` to Vercel (root dir `web`; env `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). Then set `EXPO_PUBLIC_SHARE_BASE_URL=https://<domain>/s/`.

## Gotchas
- GateGuard hook blocks each first Write/Edit/Bash per file until you state importers, API, data schema, and the user's verbatim instruction; then retry. Send independent writes together, state facts once, resend.
- Bash heredocs blocked by a hook; use Write/Edit.
- Fetch docs.expo.dev/versions/v58.0.0 before new Expo APIs (AGENTS.md). expo-maps: AppleMaps needs iOS 17, `onAnnotationClick` iOS 18; Google markers can't be coloured without an icon.
- `npx expo install` ERESOLVEs if react-dom drifts from react 19.3.0. `queries.ts` imports supabase, so it can't run under `node --test`; keep pure logic separate. New tests go in the `test` script explicitly.
- Evaluate the verdict at check-in time (`checkInUntil`), not now, or the limit slides.
- eslint `import/namespace` gives a false positive on `Notifications.AndroidImportance` (re-exported via `export *`); it's disabled inline.
- Never touch `ios/`/`android/`; use EAS. Postgres: revoke function execution from `public, anon`. DB check: `node supabase/check.mjs supabase/migrations/0001_init.sql`.
- Design rules: no emoji, gradients or celebrations; 8 pt grid; 4 font sizes, 2 weights; tabular digits; red only for no stopping/clearway/can't-park; 44 pt+ targets; thumb-zone actions; loading/error/empty states.

## Key files
`src/app/*`, `src/features/actions.ts`, `src/features/Map.tsx`, `src/ui/index.tsx`, `src/queries.ts`, `src/rules.ts`, `web/api/s.js`
