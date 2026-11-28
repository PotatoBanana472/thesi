# Handoff (2026-11-28)

## Goal
Melbourne short-stay street parking app (Expo SDK 58 + TS + Supabase). Spot = street segment (pin + label + approx_bays). Browse signed out; sign in to post / check in / vote / save / report. v1: map, post spot (sign photo + structured rules), check in/out (auto-release 4 h), move-car reminder, saved, where-I-parked (device only), share link (Vercel page), confirm/flag, disclaimer + report + block.

## Done
- 710dc78: `src/rules.ts` (zod RuleSchema, `evaluate()` in Melbourne time, tests), `src/holidays.ts`, `supabase/migrations/0001_init.sql` (PostGIS, RLS, RPCs), app config.
- ed387b3: `src/supabase.ts` (expo-sqlite localStorage session, AppState auto-refresh).
- 2b8abc0: `src/theme.ts` (colors, font 13/15/20/28, weights, `space(n)=n*8`, radius, `pinColor(minutes|null, full)`) + test.
- 99cbddd: `src/queries.ts`: zod `SpotCard`/`CheckIn`; `useSession`, `useSpots(bbox)` (keeps old pins while panning), `useSpot`, `useMyCheckIn`, `useMyVote`, `useSavedIds`/`useSavedSpots`; mutations `useCheckIn`, `useCheckOut`, `useCreateSpot`, `useVote`, `useToggleSave`, `useReport`, `useBlock`; `signPhotoUrl()`. No photo upload in it (post feature uploads to `sign-photos/{uid}/{name}.jpg`, then passes the path).
- Design canvas v7 APPROVED 2026-11-28: https://claude.ai/artifact/XrQZXs3u3FAK4uP9asxEP3
  - Map: sheet = selected spot, "Until 15:40" 20pt teal over street name; Rules (secondary) + Check in (primary, 2:1); Post spot pill + locate-me FAB above sheet.
  - Spot: 48x56 sign thumb in rules header with "Confirmed today 09:12"; Save beside Check in in bottom bar.
  - Checked in: tinted countdown hero; car photo + "Where I parked" in one card.
  - Where I parked = menu entry + "Parked · 1h52 left" map chip while checked in (chip opens `parked`). Chip not drawn in canvas; build it anyway.

- e5efe3e: `rules.ts` + `stayLabel`, `duration(until)` ("1h52"), `reminderAt(until)` (10 min early; tested). `src/ui/index.tsx`: `T` (only text comp: 4 sizes, tabular), `Button` (primary/secondary, loading), `SignGlyph` (40x48 plate, ring+slash for no_parking/no_stopping/clearway, no captions: row text names the type), `RuleRow` (`active` tint). `src/hooks/useLocation.ts`: `{coords, locate(), locating, error, granted}`. `src/hooks/useNotifications.ts`: `setupNotifications()`, `useNotificationTaps()` (data.url -> router.push), `scheduleMoveCarReminder(until, label)`, `cancelMoveCarReminder()`. `src/parked.ts`: localStorage `parked` + photo copied into `Paths.document`; `useParked`, `setParked`, `setParkedNote`, `setParkedPhoto`, `clearParked`.

## State
- `npm test` 17/17 pass, `npx tsc --noEmit` clean. `npx expo lint` never run.
- `src/app/`, `src/features/` EMPTY; app does not run yet. Step-1 code never run on a device.

## Next
1. Screens (reminder until = min(verdict.until, checkIn.expires_at); cancel it on check-out) in `src/app/` (logic in `src/features/`) matching canvas v7: `_layout` (QueryClientProvider), `index` (map + parked chip), `spot/[id]`, `post`, `parked`, `saved`, `settings`, `sign-in`, `report`.
2. `web/` share page; then tsc, lint, test.

## Gotchas
- Canvas edits: Artifact `read` + `paths` (saves under scratchpad `artifact-files/<id>/`), edit there, publish with `url`, `root` = that folder. If publish says "haven't viewed the latest version", plain `read` the url, then publish again.
- Bash heredocs are blocked by a hook; write scripts with the Write tool (scratchpad) and run them.
- GateGuard hook blocks each first Write/Edit/Bash/PowerShell per file until you state importers, API, data schema, and the user's verbatim instruction; then retry the same call. A blocked call doesn't stop other calls sent with it, so don't chain dependent steps in one batch.
- Fetch docs.expo.dev/versions/v58.0.0 before using an Expo API (AGENTS.md). Use expo-maps, image-picker `mediaTypes: ['images']`, `useImageManipulator`, new file-system `File`/`Paths`, Notifications DATE trigger.
- `npx expo install` ERESOLVEs if react-dom drifts from react 19.3.0; keep pinned together.
- `expo-sqlite/localStorage/install` is a no-op on web. `queries.ts` imports supabase (react-native), so it can't run under `node --test`; keep pure logic in separate files.
- Never touch `ios/`/`android/`; use EAS. Postgres: revoke function execution from `public, anon`.
- DB check: `node supabase/check.mjs supabase/migrations/0001_init.sql` (pglite 0.6.1 + pglite-postgis 0.3.1).
- Design rules: no emoji/gradients/celebrations; 8 pt grid; 4 font sizes, 2 weights; tabular digits; red only for no stopping/clearway/can't-park; 44 pt+ targets; thumb-zone actions; loading/error/empty states. Disclaimer: "Posted by users. May be wrong or out of date. Always check the sign."
- New tests must be added to the `test` script in package.json explicitly.

## Key files
`src/queries.ts`, `src/rules.ts`, `src/theme.ts`, `src/supabase.ts`, `supabase/migrations/0001_init.sql`, `app.json`, `AGENTS.md`
